"""Phase 2: Sitzungen, Begegnungen, Haltungen und offene Fäden."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import NPC, PC, GameSession, Interaction, Location, NPCAttitude, Thread
from app.models.memory import interaction_npcs, interaction_pcs
from app.routers.campaigns import get_campaign_or_404
from app.schemas import (
    AttitudeCreate,
    AttitudeOut,
    InteractionCreate,
    InteractionOut,
    InteractionUpdate,
    SessionCreate,
    SessionOut,
    SessionUpdate,
    ThreadCreate,
    ThreadOut,
    ThreadStatus,
    ThreadUpdate,
)
from app.services import crud

router = APIRouter(tags=["memory"])

UNPROCESSABLE = status.HTTP_422_UNPROCESSABLE_CONTENT


def _members(session: Session, model, campaign_id: int, ids: list[int], label: str) -> list:
    """Lädt PCs/NPCs zu IDs und prüft, dass sie zur Kampagne gehören."""
    if not ids:
        return []
    unique = sorted(set(ids))
    objs = list(
        session.scalars(
            select(model).where(
                model.id.in_(unique), model.campaign_id == campaign_id, model.deleted_at.is_(None)
            )
        )
    )
    if len(objs) != len(unique):
        raise HTTPException(UNPROCESSABLE, f"{label} nicht gefunden")
    return objs


def _check_ref(session: Session, model, campaign_id: int, obj_id: int | None, label: str) -> None:
    if obj_id is None:
        return
    obj = session.get(model, obj_id)
    if obj is None or obj.campaign_id != campaign_id or obj.deleted_at is not None:
        raise HTTPException(UNPROCESSABLE, f"{label} nicht gefunden")


# ------------------------------------------------------------------ Sitzungen


@router.get("/api/campaigns/{campaign_id}/sessions", response_model=list[SessionOut])
def list_sessions(campaign_id: int, session: Session = Depends(get_session)) -> list[GameSession]:
    get_campaign_or_404(campaign_id, session)
    stmt = (
        select(GameSession)
        .where(GameSession.campaign_id == campaign_id, GameSession.deleted_at.is_(None))
        .order_by(GameSession.number.desc())
    )
    return list(session.scalars(stmt))


@router.post(
    "/api/campaigns/{campaign_id}/sessions",
    response_model=SessionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_session(
    campaign_id: int, body: SessionCreate, session: Session = Depends(get_session)
) -> GameSession:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    pc_ids = values.pop("pc_ids")
    if values["number"] is None:
        highest = session.scalar(
            select(func.max(GameSession.number)).where(GameSession.campaign_id == campaign_id)
        )
        values["number"] = (highest or 0) + 1
    _ensure_number_free(session, campaign_id, values["number"])
    obj = GameSession(campaign_id=campaign_id, **values)
    obj.pcs = _members(session, PC, campaign_id, pc_ids, "Spielercharakter")
    session.add(obj)
    session.commit()
    return obj


def _ensure_number_free(
    session: Session, campaign_id: int, number: int, own_id: int | None = None
) -> None:
    clash = session.scalar(
        select(GameSession).where(
            GameSession.campaign_id == campaign_id, GameSession.number == number
        )
    )
    if clash is not None and clash.id != own_id:
        hint = " (liegt im Papierkorb)" if clash.deleted_at else ""
        raise HTTPException(status.HTTP_409_CONFLICT, f"Sitzung {number} gibt es schon{hint}")


@router.get("/api/sessions/{session_id}", response_model=SessionOut)
def get_game_session(session_id: int, session: Session = Depends(get_session)) -> GameSession:
    return crud.get_or_404(session, GameSession, session_id)


@router.patch("/api/sessions/{session_id}", response_model=SessionOut)
def update_session(
    session_id: int, body: SessionUpdate, session: Session = Depends(get_session)
) -> GameSession:
    obj = crud.get_or_404(session, GameSession, session_id)
    values = crud.patch_values(body, {"number", "pc_ids"})
    if "number" in values:
        _ensure_number_free(session, obj.campaign_id, values["number"], obj.id)
    if "pc_ids" in values:
        obj.pcs = _members(session, PC, obj.campaign_id, values.pop("pc_ids"), "Spielercharakter")
    crud.apply(obj, values)
    session.commit()
    return obj


@router.delete("/api/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(session_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, GameSession, session_id))


@router.post("/api/sessions/{session_id}/restore", response_model=SessionOut)
def restore_session(session_id: int, session: Session = Depends(get_session)) -> GameSession:
    obj = crud.get_or_404(session, GameSession, session_id, deleted=True)
    crud.restore(session, obj)
    return obj


# ------------------------------------------------------------------ Begegnungen


def _interaction_order():
    # Chronologisch: nach Sitzungsnummer, innerhalb der Sitzung nach Erfassung
    return (
        select(Interaction)
        .outerjoin(GameSession, GameSession.id == Interaction.session_id)
        .order_by(
            GameSession.number.is_(None), GameSession.number, Interaction.sort_key, Interaction.id
        )
    )


@router.get("/api/campaigns/{campaign_id}/interactions", response_model=list[InteractionOut])
def list_interactions(
    campaign_id: int,
    session_id: int | None = None,
    npc_id: int | None = None,
    pc_id: int | None = None,
    session: Session = Depends(get_session),
) -> list[Interaction]:
    get_campaign_or_404(campaign_id, session)
    stmt = _interaction_order().where(
        Interaction.campaign_id == campaign_id, Interaction.deleted_at.is_(None)
    )
    if session_id is not None:
        stmt = stmt.where(Interaction.session_id == session_id)
    if npc_id is not None:
        stmt = stmt.where(
            Interaction.id.in_(
                select(interaction_npcs.c.interaction_id).where(interaction_npcs.c.npc_id == npc_id)
            )
        )
    if pc_id is not None:
        # Begegnungen der ganzen Gruppe zählen für jeden PC
        stmt = stmt.where(
            or_(
                Interaction.whole_party.is_(True),
                Interaction.id.in_(
                    select(interaction_pcs.c.interaction_id).where(interaction_pcs.c.pc_id == pc_id)
                ),
            )
        )
    return list(session.scalars(stmt))


@router.post(
    "/api/campaigns/{campaign_id}/interactions",
    response_model=InteractionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_interaction(
    campaign_id: int, body: InteractionCreate, session: Session = Depends(get_session)
) -> Interaction:
    """Schnellerfassung am Tisch: Begegnung + Haltungsänderungen + neue Fäden in einem Schritt."""
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    npc_ids, pc_ids = values.pop("npc_ids"), values.pop("pc_ids")
    changes, threads = values.pop("attitude_changes"), values.pop("new_threads")
    _check_ref(session, GameSession, campaign_id, values["session_id"], "Sitzung")
    _check_ref(session, Location, campaign_id, values["location_id"], "Ort")

    last = session.scalar(
        select(func.max(Interaction.sort_key)).where(
            Interaction.campaign_id == campaign_id, Interaction.session_id == values["session_id"]
        )
    )
    obj = Interaction(campaign_id=campaign_id, sort_key=(last or 0) + 1, **values)
    obj.npcs = _members(session, NPC, campaign_id, npc_ids, "NPC")
    obj.pcs = _members(session, PC, campaign_id, pc_ids, "Spielercharakter")
    session.add(obj)
    session.flush()

    for change in changes:
        _check_ref(session, NPC, campaign_id, change["npc_id"], "NPC")
        _check_ref(session, PC, campaign_id, change["pc_id"], "Spielercharakter")
        session.add(NPCAttitude(**change, interaction_id=obj.id, session_id=obj.session_id))
    for thread in threads:
        _check_ref(session, NPC, campaign_id, thread["npc_id"], "NPC")
        _check_ref(session, PC, campaign_id, thread["pc_id"], "Spielercharakter")
        session.add(Thread(campaign_id=campaign_id, origin_interaction_id=obj.id, **thread))
    session.commit()
    return obj


@router.get("/api/interactions/{interaction_id}", response_model=InteractionOut)
def get_interaction(interaction_id: int, session: Session = Depends(get_session)) -> Interaction:
    return crud.get_or_404(session, Interaction, interaction_id)


@router.patch("/api/interactions/{interaction_id}", response_model=InteractionOut)
def update_interaction(
    interaction_id: int, body: InteractionUpdate, session: Session = Depends(get_session)
) -> Interaction:
    obj = crud.get_or_404(session, Interaction, interaction_id)
    values = crud.patch_values(body, {"summary", "whole_party", "npc_ids", "pc_ids"})
    if "session_id" in values:
        _check_ref(session, GameSession, obj.campaign_id, values["session_id"], "Sitzung")
    if "location_id" in values:
        _check_ref(session, Location, obj.campaign_id, values["location_id"], "Ort")
    if "npc_ids" in values:
        obj.npcs = _members(session, NPC, obj.campaign_id, values.pop("npc_ids"), "NPC")
    if "pc_ids" in values:
        obj.pcs = _members(session, PC, obj.campaign_id, values.pop("pc_ids"), "Spielercharakter")
    crud.apply(obj, values)
    session.commit()
    return obj


@router.delete("/api/interactions/{interaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_interaction(interaction_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, Interaction, interaction_id))


@router.post("/api/interactions/{interaction_id}/restore", response_model=InteractionOut)
def restore_interaction(
    interaction_id: int, session: Session = Depends(get_session)
) -> Interaction:
    obj = crud.get_or_404(session, Interaction, interaction_id, deleted=True)
    crud.restore(session, obj)
    return obj


# ------------------------------------------------------------------ Haltungen


@router.get("/api/npcs/{npc_id}/attitudes", response_model=list[AttitudeOut])
def attitude_history(npc_id: int, session: Session = Depends(get_session)) -> list[NPCAttitude]:
    crud.get_or_404(session, NPC, npc_id)
    stmt = (
        select(NPCAttitude)
        .where(NPCAttitude.npc_id == npc_id)
        .order_by(NPCAttitude.recorded_at.desc(), NPCAttitude.id.desc())
    )
    return list(session.scalars(stmt))


@router.post(
    "/api/npcs/{npc_id}/attitudes", response_model=AttitudeOut, status_code=status.HTTP_201_CREATED
)
def set_attitude(
    npc_id: int, body: AttitudeCreate, session: Session = Depends(get_session)
) -> NPCAttitude:
    npc = crud.get_or_404(session, NPC, npc_id)
    _check_ref(session, PC, npc.campaign_id, body.pc_id, "Spielercharakter")
    _check_ref(session, GameSession, npc.campaign_id, body.session_id, "Sitzung")
    _check_ref(session, Interaction, npc.campaign_id, body.interaction_id, "Begegnung")
    obj = NPCAttitude(npc_id=npc_id, **body.model_dump())
    session.add(obj)
    session.commit()
    return obj


@router.get("/api/campaigns/{campaign_id}/attitudes", response_model=list[AttitudeOut])
def current_attitudes(
    campaign_id: int,
    npc_id: int | None = None,
    pc_id: int | None = None,
    session: Session = Depends(get_session),
) -> list[NPCAttitude]:
    """Aktueller Stand je NPC × (Gruppe | PC) – jeweils der jüngste Eintrag."""
    get_campaign_or_404(campaign_id, session)
    ranked = (
        select(
            NPCAttitude.id,
            func.row_number()
            .over(
                partition_by=(NPCAttitude.npc_id, NPCAttitude.pc_id),
                order_by=(NPCAttitude.recorded_at.desc(), NPCAttitude.id.desc()),
            )
            .label("rn"),
        )
        .join(NPC, NPC.id == NPCAttitude.npc_id)
        .where(NPC.campaign_id == campaign_id, NPC.deleted_at.is_(None))
        .subquery()
    )
    stmt = select(NPCAttitude).join(ranked, ranked.c.id == NPCAttitude.id).where(ranked.c.rn == 1)
    if npc_id is not None:
        stmt = stmt.where(NPCAttitude.npc_id == npc_id)
    if pc_id is not None:
        stmt = stmt.where(or_(NPCAttitude.pc_id == pc_id, NPCAttitude.pc_id.is_(None)))
    return list(session.scalars(stmt.order_by(NPCAttitude.npc_id, NPCAttitude.pc_id)))


# ------------------------------------------------------------------ Offene Fäden


@router.get("/api/campaigns/{campaign_id}/threads", response_model=list[ThreadOut])
def list_threads(
    campaign_id: int,
    thread_status: ThreadStatus | None = None,
    npc_id: int | None = None,
    pc_id: int | None = None,
    session: Session = Depends(get_session),
) -> list[Thread]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(Thread).where(Thread.campaign_id == campaign_id, Thread.deleted_at.is_(None))
    if thread_status:
        stmt = stmt.where(Thread.status == thread_status)
    if npc_id is not None:
        stmt = stmt.where(Thread.npc_id == npc_id)
    if pc_id is not None:
        stmt = stmt.where(or_(Thread.pc_id == pc_id, Thread.pc_id.is_(None)))
    return list(session.scalars(stmt.order_by(Thread.status != "open", Thread.created_at.desc())))


@router.post(
    "/api/campaigns/{campaign_id}/threads",
    response_model=ThreadOut,
    status_code=status.HTTP_201_CREATED,
)
def create_thread(
    campaign_id: int, body: ThreadCreate, session: Session = Depends(get_session)
) -> Thread:
    get_campaign_or_404(campaign_id, session)
    _check_ref(session, NPC, campaign_id, body.npc_id, "NPC")
    _check_ref(session, PC, campaign_id, body.pc_id, "Spielercharakter")
    obj = Thread(campaign_id=campaign_id, **body.model_dump())
    session.add(obj)
    session.commit()
    return obj


@router.patch("/api/threads/{thread_id}", response_model=ThreadOut)
def update_thread(
    thread_id: int, body: ThreadUpdate, session: Session = Depends(get_session)
) -> Thread:
    obj = crud.get_or_404(session, Thread, thread_id)
    values = crud.patch_values(body, {"kind", "description", "status"})
    _check_ref(session, NPC, obj.campaign_id, values.get("npc_id"), "NPC")
    _check_ref(session, PC, obj.campaign_id, values.get("pc_id"), "Spielercharakter")
    crud.apply(obj, values)
    session.commit()
    return obj


@router.delete("/api/threads/{thread_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_thread(thread_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, Thread, thread_id))


@router.post("/api/threads/{thread_id}/restore", response_model=ThreadOut)
def restore_thread(thread_id: int, session: Session = Depends(get_session)) -> Thread:
    obj = crud.get_or_404(session, Thread, thread_id, deleted=True)
    crud.restore(session, obj)
    return obj
