"""Stat-Vorlagen: anlegen, pflegen, mit NPCs verknüpfen, NPCs daraus erzeugen.

Vorlagen sind zentral (`campaign_id` NULL) und in allen Kampagnen nutzbar. Die Routen unter
`/api/campaigns/{id}/stat-templates` bleiben für ältere Clients und liefern dieselbe Liste."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import NPC, NPCAction, StatTemplate, StatTemplateAction
from app.models.templates import STAT_FIELDS, effective_actions, stat
from app.routers.campaigns import get_campaign_or_404
from app.schemas import (
    NpcFromTemplate,
    NPCOut,
    StatTemplateCreate,
    StatTemplateOut,
    StatTemplateUpdate,
)
from app.services import crud

router = APIRouter(tags=["stat-templates"])


def _npc_counts(session: Session, template_ids: list[int]) -> dict[int, int]:
    if not template_ids:
        return {}
    rows = session.execute(
        select(NPC.template_id, func.count())
        .where(NPC.template_id.in_(template_ids), NPC.deleted_at.is_(None))
        .group_by(NPC.template_id)
    )
    return {tid: n for tid, n in rows}


def _out(session: Session, t: StatTemplate) -> StatTemplateOut:
    out = StatTemplateOut.model_validate(t)
    out.npc_count = _npc_counts(session, [t.id]).get(t.id, 0)
    return out


def _set_actions(t: StatTemplate, actions: list[dict]) -> None:
    t.actions = [StatTemplateAction(sort_order=i, **a) for i, a in enumerate(actions)]


def get_template_for_campaign(session: Session, template_id: int, campaign_id: int) -> StatTemplate:
    """Vorlage, die ein NPC dieser Kampagne nutzen darf: zentral oder (alt) aus der Kampagne."""
    t = session.get(StatTemplate, template_id)
    if t is None or t.campaign_id not in (None, campaign_id) or t.deleted_at is not None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Vorlage nicht gefunden")
    return t


def _list(session: Session, q: str | None) -> list[StatTemplateOut]:
    stmt = select(StatTemplate).where(
        StatTemplate.campaign_id.is_(None), StatTemplate.deleted_at.is_(None)
    )
    stmt = crud.search(stmt, q, StatTemplate.name, StatTemplate.creature_type)
    templates = list(session.scalars(stmt.order_by(func.lower(StatTemplate.name))))
    counts = _npc_counts(session, [t.id for t in templates])
    out = []
    for t in templates:
        o = StatTemplateOut.model_validate(t)
        o.npc_count = counts.get(t.id, 0)
        out.append(o)
    return out


def _create(session: Session, body: StatTemplateCreate) -> StatTemplateOut:
    values = body.model_dump()
    actions = values.pop("actions")
    t = StatTemplate(campaign_id=None, **values)
    _set_actions(t, actions)
    session.add(t)
    session.commit()
    return _out(session, t)


@router.get("/api/stat-templates", response_model=list[StatTemplateOut])
def list_templates(q: str | None = None, session: Session = Depends(get_session)):
    """Alle Vorlagen – zentral, für alle Kampagnen."""
    return _list(session, q)


@router.post(
    "/api/stat-templates", response_model=StatTemplateOut, status_code=status.HTTP_201_CREATED
)
def create_template(body: StatTemplateCreate, session: Session = Depends(get_session)):
    return _create(session, body)


@router.get("/api/campaigns/{campaign_id}/stat-templates", response_model=list[StatTemplateOut])
def list_campaign_templates(
    campaign_id: int, q: str | None = None, session: Session = Depends(get_session)
) -> list[StatTemplateOut]:
    """Wie `/api/stat-templates` (Vorlagen sind zentral)."""
    get_campaign_or_404(campaign_id, session)
    return _list(session, q)


@router.post(
    "/api/campaigns/{campaign_id}/stat-templates",
    response_model=StatTemplateOut,
    status_code=status.HTTP_201_CREATED,
)
def create_campaign_template(
    campaign_id: int, body: StatTemplateCreate, session: Session = Depends(get_session)
) -> StatTemplateOut:
    """Wie `POST /api/stat-templates` – die Vorlage ist zentral."""
    get_campaign_or_404(campaign_id, session)
    return _create(session, body)


@router.get("/api/stat-templates/{template_id}", response_model=StatTemplateOut)
def get_template(template_id: int, session: Session = Depends(get_session)) -> StatTemplateOut:
    return _out(session, crud.get_or_404(session, StatTemplate, template_id))


@router.patch("/api/stat-templates/{template_id}", response_model=StatTemplateOut)
def update_template(
    template_id: int, body: StatTemplateUpdate, session: Session = Depends(get_session)
) -> StatTemplateOut:
    t = crud.get_or_404(session, StatTemplate, template_id)
    values = crud.patch_values(body, {"name", "actions"})
    if "actions" in values:
        _set_actions(t, values.pop("actions"))
    crud.apply(t, values)
    session.commit()
    return _out(session, t)


@router.delete("/api/stat-templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(template_id: int, session: Session = Depends(get_session)) -> None:
    """Papierkorb. Verknüpfte NPCs behalten ihre Werte, bis die Vorlage endgültig weg ist."""
    crud.soft_delete(session, crud.get_or_404(session, StatTemplate, template_id))


@router.post("/api/stat-templates/{template_id}/restore", response_model=StatTemplateOut)
def restore_template(template_id: int, session: Session = Depends(get_session)) -> StatTemplateOut:
    t = crud.get_or_404(session, StatTemplate, template_id, deleted=True)
    crud.restore(session, t)
    return _out(session, t)


@router.post(
    "/api/stat-templates/{template_id}/npcs",
    response_model=NPCOut,
    status_code=status.HTTP_201_CREATED,
)
def create_npc_from_template(
    template_id: int, body: NpcFromTemplate, session: Session = Depends(get_session)
) -> NPC:
    """Neuer NPC, der alle Werte von der Vorlage erbt – in `campaign_id` (Pflicht bei zentralen
    Vorlagen; alte Kampagnen-Vorlagen legen ihn in ihrer Kampagne an)."""
    t = crud.get_or_404(session, StatTemplate, template_id)
    campaign_id = t.campaign_id or body.campaign_id
    if campaign_id is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Kampagne fehlt")
    get_campaign_or_404(campaign_id, session)
    npc = NPC(
        campaign_id=campaign_id,
        name=body.name or t.name,
        title=t.creature_type,
        is_generic=body.is_generic,
        portrait_media_id=t.portrait_media_id,
        template=t,
    )
    session.add(npc)
    session.commit()
    return npc


@router.post("/api/npcs/{npc_id}/detach-template", response_model=NPCOut)
def detach_template(npc_id: int, session: Session = Depends(get_session)) -> NPC:
    """Von der Vorlage lösen: die geerbten Werte werden fest in den NPC übernommen."""
    npc = crud.get_or_404(session, NPC, npc_id)
    if npc.template is None:
        return npc
    values = {f: stat(npc, f) for f in STAT_FIELDS}
    actions = effective_actions(npc)
    crud.apply(npc, values)
    npc.actions = [NPCAction(sort_order=i, **a) for i, a in enumerate(actions)]
    npc.template = None
    session.commit()
    return npc


@router.post(
    "/api/npcs/{npc_id}/to-template",
    response_model=StatTemplateOut,
    status_code=status.HTTP_201_CREATED,
)
def npc_to_template(npc_id: int, session: Session = Depends(get_session)) -> StatTemplateOut:
    """Die Werte eines NPCs als neue Vorlage speichern und den NPC damit verknüpfen.
    Seine eigenen Stat-Felder werden geleert – er erbt sie ab jetzt von der Vorlage."""
    npc = crud.get_or_404(session, NPC, npc_id)
    t = StatTemplate(
        campaign_id=None,
        name=npc.name,
        creature_type=npc.title,
        **{f: stat(npc, f) for f in STAT_FIELDS},
    )
    _set_actions(t, effective_actions(npc))
    session.add(t)
    crud.apply(npc, dict.fromkeys(STAT_FIELDS))
    npc.actions = []
    npc.template = t
    session.commit()
    return _out(session, t)
