"""Phase 5: Zeitleiste der In-Game-Daten – Sitzungen, Begegnungen und eigene Ereignisse."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import EntityTag, GameSession, Interaction, TimelineEvent
from app.routers.campaigns import get_campaign_or_404
from app.schemas import (
    TimelineEntry,
    TimelineEventCreate,
    TimelineEventOut,
    TimelineEventUpdate,
)
from app.services import crud
from app.services.indexing import plain_text
from app.services.ingame_dates import date_key

router = APIRouter(tags=["timeline"])

_KIND_RANK = {"session": 0, "interaction": 1, "event": 2}


def _excerpt(*values: str | None, limit: int = 280) -> str | None:
    text = " ".join(plain_text(v).strip() for v in values if v).strip()
    if not text:
        return None
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _check_session(session: Session, campaign_id: int, session_id: int | None) -> None:
    if session_id is None:
        return
    game = session.get(GameSession, session_id)
    if game is None or game.campaign_id != campaign_id or game.deleted_at is not None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Sitzung nicht gefunden")


@router.get("/api/campaigns/{campaign_id}/timeline", response_model=list[TimelineEntry])
def timeline(
    campaign_id: int, tag_id: int | None = None, session: Session = Depends(get_session)
) -> list[TimelineEntry]:
    """Alles mit In-Game-Bezug, chronologisch nach In-Game-Datum.

    Begegnungen ohne eigenes Datum übernehmen das der Sitzung. Einträge ohne erkennbares
    Datum stehen am Ende, nach Sitzung geordnet.
    """
    get_campaign_or_404(campaign_id, session)
    tagged: dict[str, set[int]] | None = None
    if tag_id is not None:
        tagged = {}
        for kind, ident in session.execute(
            select(EntityTag.entity_type, EntityTag.entity_id).where(EntityTag.tag_id == tag_id)
        ):
            tagged.setdefault(kind, set()).add(ident)

    def wanted(kind: str, ident: int) -> bool:
        return tagged is None or ident in tagged.get(kind, set())

    sessions = list(
        session.scalars(
            select(GameSession).where(
                GameSession.campaign_id == campaign_id, GameSession.deleted_at.is_(None)
            )
        )
    )
    by_id = {s.id: s for s in sessions}
    entries: list[tuple[tuple, TimelineEntry]] = []

    def add(entry: TimelineEntry, order: int) -> None:
        key = (
            entry.sort_key is None,
            entry.sort_key or 0,
            entry.session_number if entry.session_number is not None else 10**9,
            _KIND_RANK[entry.kind],
            order,
            entry.id,
        )
        entries.append((key, entry))

    for s in sessions:
        if not wanted("session", s.id):
            continue
        title = f"Sitzung {s.number}" + (f": {s.title}" if s.title else "")
        real = s.real_date.strftime("%d.%m.%Y") if s.real_date else None
        add(
            TimelineEntry(
                kind="session",
                id=s.id,
                title=title,
                subtitle=f"gespielt am {real}" if real else None,
                text=_excerpt(s.summary),
                ingame_date=s.ingame_date,
                sort_key=date_key(s.ingame_date),
                session_id=s.id,
                session_number=s.number,
            ),
            0,
        )

    interactions = session.scalars(
        select(Interaction).where(
            Interaction.campaign_id == campaign_id, Interaction.deleted_at.is_(None)
        )
    )
    for i in interactions:
        if not wanted("interaction", i.id):
            continue
        game = by_id.get(i.session_id) if i.session_id else None
        date = i.ingame_date
        inherited = False
        if not (date and date.strip()) and game is not None and game.ingame_date:
            date, inherited = game.ingame_date, True
        add(
            TimelineEntry(
                kind="interaction",
                id=i.id,
                title=_excerpt(i.summary, limit=120) or "Begegnung",
                subtitle=i.place,
                text=_excerpt(i.details),
                ingame_date=date,
                date_inherited=inherited,
                sort_key=date_key(date),
                session_id=game.id if game else None,
                session_number=game.number if game else None,
            ),
            i.sort_key,
        )

    events = session.scalars(
        select(TimelineEvent).where(
            TimelineEvent.campaign_id == campaign_id, TimelineEvent.deleted_at.is_(None)
        )
    )
    for e in events:
        if not wanted("timeline_event", e.id):
            continue
        game = by_id.get(e.session_id) if e.session_id else None
        add(
            TimelineEntry(
                kind="event",
                id=e.id,
                title=e.title,
                text=_excerpt(e.description),
                ingame_date=e.ingame_date,
                sort_key=date_key(e.ingame_date),
                session_id=game.id if game else None,
                session_number=game.number if game else None,
            ),
            0,
        )

    return [entry for _key, entry in sorted(entries, key=lambda x: x[0])]


@router.get("/api/campaigns/{campaign_id}/timeline-events", response_model=list[TimelineEventOut])
def list_events(campaign_id: int, session: Session = Depends(get_session)) -> list[TimelineEvent]:
    get_campaign_or_404(campaign_id, session)
    events = session.scalars(
        select(TimelineEvent)
        .where(TimelineEvent.campaign_id == campaign_id, TimelineEvent.deleted_at.is_(None))
        .order_by(TimelineEvent.id)
    )
    return sorted(
        events, key=lambda e: (date_key(e.ingame_date) is None, date_key(e.ingame_date) or 0)
    )


@router.post(
    "/api/campaigns/{campaign_id}/timeline-events",
    response_model=TimelineEventOut,
    status_code=status.HTTP_201_CREATED,
)
def create_event(
    campaign_id: int, body: TimelineEventCreate, session: Session = Depends(get_session)
) -> TimelineEvent:
    get_campaign_or_404(campaign_id, session)
    _check_session(session, campaign_id, body.session_id)
    event = TimelineEvent(campaign_id=campaign_id, **body.model_dump())
    session.add(event)
    session.commit()
    return event


@router.get("/api/timeline-events/{event_id}", response_model=TimelineEventOut)
def get_event(event_id: int, session: Session = Depends(get_session)) -> TimelineEvent:
    return crud.get_or_404(session, TimelineEvent, event_id)


@router.patch("/api/timeline-events/{event_id}", response_model=TimelineEventOut)
def update_event(
    event_id: int, body: TimelineEventUpdate, session: Session = Depends(get_session)
) -> TimelineEvent:
    event = crud.get_or_404(session, TimelineEvent, event_id)
    values = crud.patch_values(body, {"title"})
    _check_session(session, event.campaign_id, values.get("session_id"))
    crud.apply(event, values)
    session.commit()
    return event


@router.delete("/api/timeline-events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(event_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, TimelineEvent, event_id))


@router.post("/api/timeline-events/{event_id}/restore", response_model=TimelineEventOut)
def restore_event(event_id: int, session: Session = Depends(get_session)) -> TimelineEvent:
    event = crud.get_or_404(session, TimelineEvent, event_id, deleted=True)
    crud.restore(session, event)
    return event
