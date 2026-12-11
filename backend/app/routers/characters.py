"""Phase 1: Fraktionen, Spielercharaktere und NPCs.

Muster je Entität:
  GET    /api/campaigns/{cid}/<plural>          Liste (Suche/Filter)
  POST   /api/campaigns/{cid}/<plural>          anlegen
  GET    /api/<plural>/{id}                     laden
  PATCH  /api/<plural>/{id}                     teilweise ändern (Autosave)
  DELETE /api/<plural>/{id}                     in den Papierkorb
  POST   /api/<plural>/{id}/restore             aus dem Papierkorb holen
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import NPC, PC, Faction, Location, NPCAction, PCSkill
from app.routers.campaigns import get_campaign_or_404
from app.routers.stat_templates import get_template_for_campaign
from app.schemas import (
    FactionCreate,
    FactionOut,
    FactionUpdate,
    NPCCreate,
    NPCOut,
    NpcStatus,
    NPCUpdate,
    PCCreate,
    PCOut,
    PCUpdate,
)
from app.services import crud
from app.services.npc_places import ensure_home_presence

router = APIRouter(tags=["characters"])


def _by_name(model):
    return func.lower(model.name)


# ------------------------------------------------------------------ Fraktionen


@router.get("/api/campaigns/{campaign_id}/factions", response_model=list[FactionOut])
def list_factions(
    campaign_id: int, q: str | None = None, session: Session = Depends(get_session)
) -> list[Faction]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(Faction).where(Faction.campaign_id == campaign_id, Faction.deleted_at.is_(None))
    stmt = crud.search(stmt, q, Faction.name)
    return list(session.scalars(stmt.order_by(_by_name(Faction))))


@router.post(
    "/api/campaigns/{campaign_id}/factions",
    response_model=FactionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_faction(
    campaign_id: int, body: FactionCreate, session: Session = Depends(get_session)
) -> Faction:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    crud.check_media(session, campaign_id, values)
    faction = Faction(campaign_id=campaign_id, **values)
    session.add(faction)
    session.commit()
    return faction


@router.get("/api/factions/{faction_id}", response_model=FactionOut)
def get_faction(faction_id: int, session: Session = Depends(get_session)) -> Faction:
    return crud.get_or_404(session, Faction, faction_id)


@router.patch("/api/factions/{faction_id}", response_model=FactionOut)
def update_faction(
    faction_id: int, body: FactionUpdate, session: Session = Depends(get_session)
) -> Faction:
    faction = crud.get_or_404(session, Faction, faction_id)
    values = crud.patch_values(body, {"name", "known_to_players"})
    crud.check_media(session, faction.campaign_id, values)
    crud.apply(faction, values)
    session.commit()
    return faction


@router.delete("/api/factions/{faction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_faction(faction_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, Faction, faction_id))


@router.post("/api/factions/{faction_id}/restore", response_model=FactionOut)
def restore_faction(faction_id: int, session: Session = Depends(get_session)) -> Faction:
    faction = crud.get_or_404(session, Faction, faction_id, deleted=True)
    crud.restore(session, faction)
    return faction


# ------------------------------------------------------------------ Spielercharaktere


def _set_skills(pc: PC, skills: list[dict]) -> None:
    seen: dict[str, dict] = {s["skill_key"]: s for s in skills}  # doppelte Keys: letzter gewinnt
    pc.skills = [PCSkill(**s) for s in seen.values()]


@router.get("/api/campaigns/{campaign_id}/pcs", response_model=list[PCOut])
def list_pcs(
    campaign_id: int,
    q: str | None = None,
    active: bool | None = None,
    session: Session = Depends(get_session),
) -> list[PC]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(PC).where(PC.campaign_id == campaign_id, PC.deleted_at.is_(None))
    if active is not None:
        stmt = stmt.where(PC.is_active == active)
    stmt = crud.search(stmt, q, PC.name, PC.player_name, PC.character_class)
    return list(session.scalars(stmt.order_by(_by_name(PC))))


@router.post(
    "/api/campaigns/{campaign_id}/pcs", response_model=PCOut, status_code=status.HTTP_201_CREATED
)
def create_pc(campaign_id: int, body: PCCreate, session: Session = Depends(get_session)) -> PC:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    skills = values.pop("skills")
    crud.check_media(session, campaign_id, values)
    pc = PC(campaign_id=campaign_id, **values)
    _set_skills(pc, skills)
    session.add(pc)
    session.commit()
    return pc


@router.get("/api/pcs/{pc_id}", response_model=PCOut)
def get_pc(pc_id: int, session: Session = Depends(get_session)) -> PC:
    return crud.get_or_404(session, PC, pc_id)


@router.patch("/api/pcs/{pc_id}", response_model=PCOut)
def update_pc(pc_id: int, body: PCUpdate, session: Session = Depends(get_session)) -> PC:
    pc = crud.get_or_404(session, PC, pc_id)
    values = crud.patch_values(body, {"name", "level", "hp_temp", "is_active", "skills"})
    crud.check_media(session, pc.campaign_id, values)
    if "skills" in values:
        _set_skills(pc, values.pop("skills"))
    if body.sheet is not None:
        values["sheet"] = body.sheet.model_dump()  # vollständig speichern, nicht nur Gesetztes
    crud.apply(pc, values)
    session.commit()
    return pc


@router.delete("/api/pcs/{pc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_pc(pc_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, PC, pc_id))


@router.post("/api/pcs/{pc_id}/restore", response_model=PCOut)
def restore_pc(pc_id: int, session: Session = Depends(get_session)) -> PC:
    pc = crud.get_or_404(session, PC, pc_id, deleted=True)
    crud.restore(session, pc)
    return pc


# ------------------------------------------------------------------ NPCs


def _check_faction(session: Session, campaign_id: int, faction_id: int | None) -> None:
    if faction_id is None:
        return
    faction = session.get(Faction, faction_id)
    if faction is None or faction.campaign_id != campaign_id or faction.deleted_at is not None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Fraktion nicht gefunden")


def _check_locations(session: Session, campaign_id: int, values: dict) -> None:
    for key in ("home_location_id", "current_location_id"):
        loc_id = values.get(key)
        if loc_id is None:
            continue
        loc = session.get(Location, loc_id)
        if loc is None or loc.campaign_id != campaign_id or loc.deleted_at is not None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Ort nicht gefunden")


def _set_actions(npc: NPC, actions: list[dict]) -> None:
    npc.actions = [NPCAction(sort_order=i, **a) for i, a in enumerate(actions)]


@router.get("/api/campaigns/{campaign_id}/npcs", response_model=list[NPCOut])
def list_npcs(
    campaign_id: int,
    q: str | None = None,
    npc_status: NpcStatus | None = None,
    faction_id: int | None = None,
    generic: bool | None = None,
    session: Session = Depends(get_session),
) -> list[NPC]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(NPC).where(NPC.campaign_id == campaign_id, NPC.deleted_at.is_(None))
    if npc_status:
        stmt = stmt.where(NPC.status == npc_status)
    if faction_id is not None:
        stmt = stmt.where(NPC.faction_id == faction_id)
    if generic is not None:
        stmt = stmt.where(NPC.is_generic == generic)
    stmt = crud.search(stmt, q, NPC.name, NPC.title, NPC.public_name)
    return list(session.scalars(stmt.order_by(_by_name(NPC))))


@router.post(
    "/api/campaigns/{campaign_id}/npcs", response_model=NPCOut, status_code=status.HTTP_201_CREATED
)
def create_npc(campaign_id: int, body: NPCCreate, session: Session = Depends(get_session)) -> NPC:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    actions = values.pop("actions")
    crud.check_media(session, campaign_id, values)
    _check_faction(session, campaign_id, values.get("faction_id"))
    _check_locations(session, campaign_id, values)
    if values.get("template_id") is not None:
        get_template_for_campaign(session, values["template_id"], campaign_id)
    npc = NPC(campaign_id=campaign_id, **values)
    _set_actions(npc, actions)
    session.add(npc)
    session.flush()
    ensure_home_presence(session, npc)
    session.commit()
    return npc


@router.get("/api/npcs/{npc_id}", response_model=NPCOut)
def get_npc(npc_id: int, session: Session = Depends(get_session)) -> NPC:
    return crud.get_or_404(session, NPC, npc_id)


@router.patch("/api/npcs/{npc_id}", response_model=NPCOut)
def update_npc(npc_id: int, body: NPCUpdate, session: Session = Depends(get_session)) -> NPC:
    npc = crud.get_or_404(session, NPC, npc_id)
    # actions = null: eigene Aktionen entfernen (mit Vorlage gelten dann deren Aktionen)
    values = crud.patch_values(body, {"name", "status", "is_generic", "known_to_players"})
    if values.get("actions", []) is None:
        values["actions"] = []
    if values.get("template_id") is not None:
        get_template_for_campaign(session, values["template_id"], npc.campaign_id)
    crud.check_media(session, npc.campaign_id, values)
    if "faction_id" in values:
        _check_faction(session, npc.campaign_id, values["faction_id"])
    _check_locations(session, npc.campaign_id, values)
    if "actions" in values:
        _set_actions(npc, values.pop("actions"))
    crud.apply(npc, values)
    if values.get("home_location_id") is not None:
        ensure_home_presence(session, npc)
    session.commit()
    if "template_id" in values:
        session.refresh(npc)  # sonst fehlt die neue Vorlage in der Antwort (geerbte Werte)
    return npc


@router.delete("/api/npcs/{npc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_npc(npc_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, NPC, npc_id))


@router.post("/api/npcs/{npc_id}/restore", response_model=NPCOut)
def restore_npc(npc_id: int, session: Session = Depends(get_session)) -> NPC:
    npc = crud.get_or_404(session, NPC, npc_id, deleted=True)
    crud.restore(session, npc)
    return npc
