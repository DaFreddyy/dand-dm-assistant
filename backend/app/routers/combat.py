"""Phase 5: Initiative-Tracker.

GET    /api/campaigns/{cid}/combat          laufender Kampf (oder null)
POST   /api/campaigns/{cid}/combat          Kampf beginnen (SC + Gegner der Szene)
PATCH  /api/combats/{id}                    Runde, Zug, Spieleransicht, Battlemap
POST   /api/combats/{id}/next | prev        Zugwechsel
POST   /api/combats/{id}/roll               fehlende Initiative der NPCs würfeln
POST   /api/combats/{id}/end                Kampf beenden
POST   /api/combats/{id}/combatants         Teilnehmer hinzufügen
PATCH  /api/combatants/{id}                 Initiative, TP, Zustände, Position/Größe …
DELETE /api/combatants/{id}  (+ /restore)   entfernen (Papierkorb)
POST   /api/combats/{id}/areas              Wirkungsbereich anlegen
PATCH  /api/combat-areas/{id}               verschieben, drehen, Größe …
DELETE /api/combat-areas/{id}  (+ /restore) entfernen (Papierkorb)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import NPC, PC, Combat, Combatant, CombatArea, GameMap, GameSession, Scene, SceneNPC
from app.models.templates import effective_actions, stat
from app.routers.campaigns import get_campaign_or_404
from app.schemas import (
    CombatantIn,
    CombatantPatch,
    CombatAreaFields,
    CombatAreaPatch,
    CombatOut,
    CombatPatch,
    CombatStart,
)
from app.services import combat as svc
from app.services import crud

router = APIRouter(tags=["combat"])


def _active(session: Session, campaign_id: int) -> Combat | None:
    stmt = (
        select(Combat)
        .where(
            Combat.campaign_id == campaign_id,
            Combat.status == "active",
            Combat.deleted_at.is_(None),
        )
        .order_by(Combat.id.desc())
    )
    return session.scalars(stmt).first()


def _same_campaign(obj, campaign_id: int, what: str) -> None:
    if obj is None or obj.campaign_id != campaign_id or obj.deleted_at is not None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"{what} nicht gefunden")


def _pc_combatant(pc: PC) -> Combatant:
    return Combatant(
        kind="pc", pc_id=pc.id, pc=pc, name=pc.name, initiative_bonus=pc.initiative_bonus or 0
    )


def _kind(action) -> str | None:
    """Aktion als Modell oder dict (Aktionen aus der Vorlage)."""
    return action.get("kind") if isinstance(action, dict) else action.kind


def _scaled_hp(hp_max: int | None, hp_percent: int) -> tuple[int | None, int | None]:
    """(aktuell, maximal): < 100 % senkt die aktuellen TP, > 100 % erhöht auch das Maximum."""
    if hp_max is None or hp_percent == 100:
        return hp_max, hp_max
    scaled = max(1, (hp_max * hp_percent + 50) // 100)  # kaufmännisch gerundet wie im Frontend
    return scaled, scaled if hp_percent > 100 else hp_max


def _npc_combatants(
    npc: NPC, count: int, hp_percent: int = 100, members: list[dict] | None = None
) -> list[Combatant]:
    """Werte inkl. Stat-Vorlage. hp_percent gilt für die Gruppe, `members[i]` (falls gesetzt)
    für den einzelnen Gegner – mit eigenen Zuständen zu Kampfbeginn."""
    base_max = stat(npc, "hp_max")
    legendary = any(_kind(a) == "legendary" for a in effective_actions(npc))
    out = []
    for i in range(count):
        member = (members or [])[i] if i < len(members or []) else {}
        current, maximum = _scaled_hp(base_max, member.get("hp_percent", hp_percent))
        out.append(
            Combatant(
                kind="npc",
                npc_id=npc.id,
                npc=npc,
                name=f"{npc.name} {i + 1}" if count > 1 else npc.name,
                initiative_bonus=svc.modifier(stat(npc, "dex_score")),
                hp_current=current,
                hp_max=maximum,
                ac=stat(npc, "ac"),
                size=stat(npc, "size") or "medium",
                conditions=list(member.get("conditions") or []),
                # Regeln 2024: legendäre Kreaturen haben in der Regel 3 Einsätze pro Runde
                legendary_max=3 if legendary else None,
            )
        )
    return out


@router.get("/api/campaigns/{campaign_id}/combat", response_model=CombatOut | None)
def get_combat(campaign_id: int, session: Session = Depends(get_session)) -> CombatOut | None:
    get_campaign_or_404(campaign_id, session)
    combat = _active(session, campaign_id)
    return svc.to_out(combat) if combat else None


@router.post(
    "/api/campaigns/{campaign_id}/combat",
    response_model=CombatOut,
    status_code=status.HTTP_201_CREATED,
)
def start_combat(
    campaign_id: int, body: CombatStart, session: Session = Depends(get_session)
) -> CombatOut:
    """Beginnt einen neuen Kampf; ein noch laufender wird beendet."""
    get_campaign_or_404(campaign_id, session)
    old = _active(session, campaign_id)
    if old:
        old.status, old.shown_to_players = "ended", False

    pc_ids = list(body.pc_ids)
    if body.session_id is not None:
        game_session = session.get(GameSession, body.session_id)
        _same_campaign(game_session, campaign_id, "Sitzung")
        if not pc_ids:
            pc_ids = game_session.pc_ids
    combat = Combat(campaign_id=campaign_id, session_id=body.session_id, scene_id=body.scene_id)
    for pc_id in pc_ids:
        pc = session.get(PC, pc_id)
        _same_campaign(pc, campaign_id, "Spielercharakter")
        combat.combatants.append(_pc_combatant(pc))
    if body.scene_id is not None:
        scene = session.get(Scene, body.scene_id)
        _same_campaign(scene, campaign_id, "Szene")
        if scene.map_id is not None:
            scene_map = session.get(GameMap, scene.map_id)
            if scene_map is not None and scene_map.deleted_at is None:
                combat.map_id = scene_map.id
        parts = session.scalars(select(SceneNPC).where(SceneNPC.scene_id == scene.id))
        for part in parts:
            npc = session.get(NPC, part.npc_id)
            if npc is None or npc.deleted_at is not None or part.role not in ("enemy", "ally"):
                continue
            combat.combatants.extend(
                _npc_combatants(npc, part.count, part.hp_percent, part.members)
            )
    session.add(combat)
    session.commit()
    return svc.to_out(combat)


def _combat(session: Session, combat_id: int) -> Combat:
    combat = crud.get_or_404(session, Combat, combat_id)
    if combat.status != "active":
        raise HTTPException(status.HTTP_409_CONFLICT, "Der Kampf ist bereits beendet")
    return combat


@router.patch("/api/combats/{combat_id}", response_model=CombatOut)
def update_combat(
    combat_id: int, body: CombatPatch, session: Session = Depends(get_session)
) -> CombatOut:
    combat = _combat(session, combat_id)
    values = body.model_dump(exclude_unset=True)
    if values.get("current_id") is not None and values["current_id"] not in {
        c.id for c in svc.order(combat)
    }:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Teilnehmer nicht gefunden")
    if "round" in values and values["round"] is None:
        del values["round"]
    if "shown_to_players" in values and values["shown_to_players"] is None:
        del values["shown_to_players"]
    if "player_across" in values:
        if values["player_across"] is None:
            del values["player_across"]
        else:  # nur eigene Teilnehmer, ohne Doppelte
            mine = {c.id for c in combat.combatants}
            values["player_across"] = sorted({i for i in values["player_across"] if i in mine})
    if values.get("map_id") is not None:
        _same_campaign(session.get(GameMap, values["map_id"]), combat.campaign_id, "Karte")
    crud.apply(combat, values)
    session.commit()
    return svc.to_out(combat)


@router.post("/api/combats/{combat_id}/next", response_model=CombatOut)
def next_turn(combat_id: int, session: Session = Depends(get_session)) -> CombatOut:
    combat = _combat(session, combat_id)
    svc.step(combat, +1)
    session.commit()
    return svc.to_out(combat)


@router.post("/api/combats/{combat_id}/prev", response_model=CombatOut)
def previous_turn(combat_id: int, session: Session = Depends(get_session)) -> CombatOut:
    combat = _combat(session, combat_id)
    svc.step(combat, -1)
    session.commit()
    return svc.to_out(combat)


@router.post("/api/combats/{combat_id}/roll", response_model=CombatOut)
def roll_initiative(combat_id: int, session: Session = Depends(get_session)) -> CombatOut:
    combat = _combat(session, combat_id)
    svc.roll_missing(combat)
    session.commit()
    return svc.to_out(combat)


@router.post("/api/combats/{combat_id}/end", response_model=CombatOut)
def end_combat(combat_id: int, session: Session = Depends(get_session)) -> CombatOut:
    combat = _combat(session, combat_id)
    combat.status, combat.shown_to_players = "ended", False
    session.commit()
    return svc.to_out(combat)


@router.post("/api/combats/{combat_id}/combatants", response_model=CombatOut)
def add_combatant(
    combat_id: int, body: CombatantIn, session: Session = Depends(get_session)
) -> CombatOut:
    combat = _combat(session, combat_id)
    if body.kind == "pc":
        pc = session.get(PC, body.pc_id) if body.pc_id else None
        _same_campaign(pc, combat.campaign_id, "Spielercharakter")
        new = [_pc_combatant(pc)]
    elif body.kind == "npc":
        npc = session.get(NPC, body.npc_id) if body.npc_id else None
        _same_campaign(npc, combat.campaign_id, "NPC")
        new = _npc_combatants(npc, body.count)
    else:
        if not body.name:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Name fehlt")
        new = [
            Combatant(kind="other", name=f"{body.name} {i + 1}" if body.count > 1 else body.name)
            for i in range(body.count)
        ]
    for c in new:
        c.initiative = body.initiative
        c.hidden = body.hidden
        combat.combatants.append(c)
    session.commit()
    return svc.to_out(combat)


@router.patch("/api/combatants/{combatant_id}", response_model=CombatOut)
def update_combatant(
    combatant_id: int, body: CombatantPatch, session: Session = Depends(get_session)
) -> CombatOut:
    c = crud.get_or_404(session, Combatant, combatant_id)
    combat = _combat(session, c.combat_id)
    values = crud.patch_values(
        body,
        {
            "name",
            "initiative_bonus",
            "hp_temp",
            "conditions",
            "hidden",
            "size",
            "death_successes",
            "death_failures",
            "legendary_used",
            "reaction_used",
            "resources_used",
            "effects",
            "level",
        },
    )
    lost_concentration = (
        "conditions" in values
        and svc.CONCENTRATION in (c.conditions or [])
        and svc.CONCENTRATION not in (values["conditions"] or [])
    )
    if "col" in values or "row" in values:
        col, row = values.get("col", c.col), values.get("row", c.row)
        if col is None or row is None:  # halb gesetzt = von der Karte nehmen
            col = row = None
        values["col"], values["row"] = col, row
    if c.kind == "pc" and c.pc is not None:
        # TP und RK eines Spielercharakters gehören zum Charakter (eine Quelle für alle Ansichten)
        for field in ("hp_current", "hp_max", "hp_temp", "ac"):
            if field in values:
                setattr(c.pc, field, values.pop(field))
    if "hp_current" in values and values["hp_current"] is not None:
        maximum = values.get("hp_max", c.hp_max)
        if maximum is not None:
            values["hp_current"] = min(values["hp_current"], maximum)
    if "effects" in values and values["effects"] is not None:
        values["effects"] = [
            e.model_dump() if hasattr(e, "model_dump") else e for e in values["effects"]
        ]
    crud.apply(c, values)
    if lost_concentration:
        svc.end_concentration(combat, c.id)
    # wieder über 0 TP (Heilung) → Todesrettungswürfe zurücksetzen
    current, _, _ = svc.hp(c)
    if current is not None and current > 0:
        c.death_successes = c.death_failures = 0
    session.commit()
    session.refresh(combat)
    return svc.to_out(combat)


@router.delete("/api/combatants/{combatant_id}", response_model=CombatOut)
def remove_combatant(combatant_id: int, session: Session = Depends(get_session)) -> CombatOut:
    c = crud.get_or_404(session, Combatant, combatant_id)
    combat = _combat(session, c.combat_id)
    if combat.current_id == c.id:
        svc.step(combat, +1)
        if combat.current_id == c.id:
            combat.current_id = None
    crud.soft_delete(session, c)
    session.refresh(combat)
    return svc.to_out(combat)


@router.post("/api/combatants/{combatant_id}/restore", response_model=CombatOut)
def restore_combatant(combatant_id: int, session: Session = Depends(get_session)) -> CombatOut:
    c = crud.get_or_404(session, Combatant, combatant_id, deleted=True)
    combat = _combat(session, c.combat_id)
    crud.restore(session, c)
    session.refresh(combat)
    return svc.to_out(combat)


# ---------------------------------------------------------------- Wirkungsbereiche


@router.post("/api/combats/{combat_id}/areas", response_model=CombatOut)
def add_area(
    combat_id: int, body: CombatAreaFields, session: Session = Depends(get_session)
) -> CombatOut:
    combat = _combat(session, combat_id)
    combat.areas.append(CombatArea(**body.model_dump()))
    session.commit()
    return svc.to_out(combat)


@router.patch("/api/combat-areas/{area_id}", response_model=CombatOut)
def update_area(
    area_id: int, body: CombatAreaPatch, session: Session = Depends(get_session)
) -> CombatOut:
    area = crud.get_or_404(session, CombatArea, area_id)
    combat = _combat(session, area.combat_id)
    crud.apply(
        area,
        crud.patch_values(
            body, {"origin_x", "origin_y", "direction", "size_m", "width_m", "hidden"}
        ),
    )
    session.commit()
    session.refresh(combat)
    return svc.to_out(combat)


@router.delete("/api/combat-areas/{area_id}", response_model=CombatOut)
def remove_area(area_id: int, session: Session = Depends(get_session)) -> CombatOut:
    area = crud.get_or_404(session, CombatArea, area_id)
    combat = _combat(session, area.combat_id)
    crud.soft_delete(session, area)
    session.refresh(combat)
    return svc.to_out(combat)


@router.post("/api/combat-areas/{area_id}/restore", response_model=CombatOut)
def restore_area(area_id: int, session: Session = Depends(get_session)) -> CombatOut:
    area = crud.get_or_404(session, CombatArea, area_id, deleted=True)
    combat = _combat(session, area.combat_id)
    crud.restore(session, area)
    session.refresh(combat)
    return svc.to_out(combat)
