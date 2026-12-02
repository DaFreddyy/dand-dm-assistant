"""Phase 5: Tags – anlegen, umbenennen, einfärben, Einträgen zuordnen, Einträge je Tag."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, insert, select, text
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import EntityTag, Tag
from app.models.base import utcnow
from app.routers.campaigns import get_campaign_or_404
from app.schemas import EntityTagsSet, EntityType, SearchHit, TagCreate, TagOut, TagUpdate
from app.services import crud, indexing

router = APIRouter(tags=["tags"])

# Nur Einträge zählen, die im Suchindex stehen – also nicht im Papierkorb liegen.
_LIVE = (
    "EXISTS (SELECT 1 FROM search_index s "
    "WHERE s.entity_type = et.entity_type AND s.entity_id = et.entity_id)"
)


def _counts(session: Session, tag_ids: list[int]) -> dict[int, int]:
    if not tag_ids:
        return {}
    marks = ", ".join(f":t{i}" for i in range(len(tag_ids)))
    rows = session.execute(
        text(
            f"SELECT et.tag_id, COUNT(*) FROM entity_tags et "
            f"WHERE et.tag_id IN ({marks}) AND {_LIVE} GROUP BY et.tag_id"
        ),
        {f"t{i}": t for i, t in enumerate(tag_ids)},
    )
    return {r[0]: r[1] for r in rows}


def _out(session: Session, tags: list[Tag]) -> list[TagOut]:
    counts = _counts(session, [t.id for t in tags])
    return [
        TagOut.model_validate(t).model_copy(update={"count": counts.get(t.id, 0)}) for t in tags
    ]


def _check_name(session: Session, campaign_id: int, name: str, own_id: int | None = None) -> None:
    clash = session.scalar(
        select(Tag).where(
            Tag.campaign_id == campaign_id,
            func.lower(Tag.name) == name.lower(),
            Tag.id != (own_id or 0),
        )
    )
    if clash is None:
        return
    if clash.deleted_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Tag „{clash.name}“ gibt es schon")
    # Gleichnamiger Tag im Papierkorb gibt den Namen frei (UNIQUE gilt auch für Gelöschte)
    clash.name = f"{clash.name} (gelöscht {clash.id})"[:60]
    session.flush()


def _tagged_entities(session: Session, tag_id: int) -> dict[str, set[int]]:
    found: dict[str, set[int]] = {}
    for kind, ident in session.execute(
        select(EntityTag.entity_type, EntityTag.entity_id).where(EntityTag.tag_id == tag_id)
    ):
        found.setdefault(kind, set()).add(ident)
    return found


def _reindex_tagged(session: Session, tag_id: int) -> None:
    for kind, ids in _tagged_entities(session, tag_id).items():
        indexing.reindex(session, kind, ids)


@router.get("/api/campaigns/{campaign_id}/tags", response_model=list[TagOut])
def list_tags(campaign_id: int, session: Session = Depends(get_session)) -> list[TagOut]:
    get_campaign_or_404(campaign_id, session)
    tags = session.scalars(
        select(Tag)
        .where(Tag.campaign_id == campaign_id, Tag.deleted_at.is_(None))
        .order_by(func.lower(Tag.name))
    )
    return _out(session, list(tags))


@router.post(
    "/api/campaigns/{campaign_id}/tags",
    response_model=TagOut,
    status_code=status.HTTP_201_CREATED,
)
def create_tag(campaign_id: int, body: TagCreate, session: Session = Depends(get_session)) -> Tag:
    get_campaign_or_404(campaign_id, session)
    name = body.name.strip()
    if not name:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Name fehlt")
    _check_name(session, campaign_id, name)
    tag = Tag(campaign_id=campaign_id, name=name, color=body.color)
    session.add(tag)
    session.commit()
    return tag


@router.patch("/api/tags/{tag_id}", response_model=TagOut)
def update_tag(tag_id: int, body: TagUpdate, session: Session = Depends(get_session)) -> TagOut:
    tag = crud.get_or_404(session, Tag, tag_id)
    values = crud.patch_values(body, {"name"})
    if "name" in values:
        values["name"] = values["name"].strip() or tag.name
        _check_name(session, tag.campaign_id, values["name"], tag.id)
    crud.apply(tag, values)
    session.flush()
    _reindex_tagged(session, tag.id)  # neuer Name muss in der Suche landen
    session.commit()
    return _out(session, [tag])[0]


@router.delete("/api/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(tag_id: int, session: Session = Depends(get_session)) -> None:
    tag = crud.get_or_404(session, Tag, tag_id)
    tag.deleted_at = utcnow()
    session.flush()
    _reindex_tagged(session, tag.id)
    session.commit()


@router.post("/api/tags/{tag_id}/restore", response_model=TagOut)
def restore_tag(tag_id: int, session: Session = Depends(get_session)) -> TagOut:
    tag = crud.get_or_404(session, Tag, tag_id, deleted=True)
    tag.deleted_at = None
    session.flush()
    _reindex_tagged(session, tag.id)
    session.commit()
    return _out(session, [tag])[0]


def _entity_or_404(session: Session, campaign_id: int, kind: str, entity_id: int):
    entry = indexing.model_for(kind)
    obj = session.get(entry[0], entity_id) if entry else None
    if obj is None or obj.campaign_id != campaign_id or obj.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Eintrag nicht gefunden")
    return obj


def _tags_of(session: Session, campaign_id: int, kind: str, entity_id: int) -> list[Tag]:
    return list(
        session.scalars(
            select(Tag)
            .join(EntityTag, EntityTag.tag_id == Tag.id)
            .where(
                Tag.campaign_id == campaign_id,
                Tag.deleted_at.is_(None),
                EntityTag.entity_type == kind,
                EntityTag.entity_id == entity_id,
            )
            .order_by(func.lower(Tag.name))
        )
    )


@router.get("/api/campaigns/{campaign_id}/entity-tags", response_model=list[TagOut])
def entity_tags(
    campaign_id: int,
    type: EntityType,  # noqa: A002
    id: int,  # noqa: A002
    session: Session = Depends(get_session),
) -> list[TagOut]:
    get_campaign_or_404(campaign_id, session)
    _entity_or_404(session, campaign_id, type, id)
    return _out(session, _tags_of(session, campaign_id, type, id))


@router.put("/api/campaigns/{campaign_id}/entity-tags", response_model=list[TagOut])
def set_entity_tags(
    campaign_id: int,
    type: EntityType,  # noqa: A002
    id: int,  # noqa: A002
    body: EntityTagsSet,
    session: Session = Depends(get_session),
) -> list[TagOut]:
    """Setzt die Tags eines Eintrags (komplette Liste)."""
    get_campaign_or_404(campaign_id, session)
    obj = _entity_or_404(session, campaign_id, type, id)
    wanted = set(body.tag_ids)
    valid = set(
        session.scalars(
            select(Tag.id).where(
                Tag.id.in_(wanted), Tag.campaign_id == campaign_id, Tag.deleted_at.is_(None)
            )
        )
    )
    if valid != wanted:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Tag nicht gefunden")
    # Tags im Papierkorb bleiben zugeordnet, damit „Wiederherstellen“ sie zurückbringt
    live_ids = select(Tag.id).where(Tag.campaign_id == campaign_id, Tag.deleted_at.is_(None))
    session.execute(
        delete(EntityTag).where(
            EntityTag.entity_type == type,
            EntityTag.entity_id == id,
            EntityTag.tag_id.in_(live_ids),
        )
    )
    if wanted:
        session.execute(
            insert(EntityTag),
            [{"tag_id": t, "entity_type": type, "entity_id": id} for t in sorted(wanted)],
        )
    indexing.index_object(session.connection(), obj)
    session.commit()
    return _out(session, _tags_of(session, campaign_id, type, id))


@router.get("/api/campaigns/{campaign_id}/tags/{tag_id}/entities", response_model=list[SearchHit])
def tagged_entities(
    campaign_id: int, tag_id: int, session: Session = Depends(get_session)
) -> list[SearchHit]:
    """Alle (nicht gelöschten) Einträge mit diesem Tag, nach Typ und Titel sortiert."""
    tag = crud.get_or_404(session, Tag, tag_id)
    if tag.campaign_id != campaign_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Eintrag nicht gefunden")
    rows = session.execute(
        text(
            "SELECT s.entity_type, s.entity_id, s.title, s.subtitle FROM entity_tags et "
            "JOIN search_index s ON s.entity_type = et.entity_type AND s.entity_id = et.entity_id "
            "WHERE et.tag_id = :t AND s.campaign_id = :c ORDER BY s.entity_type, s.title"
        ),
        {"t": tag_id, "c": campaign_id},
    )
    return [SearchHit(type=r[0], id=r[1], title=r[2], subtitle=r[3]) for r in rows]
