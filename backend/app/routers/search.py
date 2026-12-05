"""Volltextsuche (Strg+K, @-Erwähnungen) und Backlinks („Erwähnt in …“)."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_session
from app.routers.campaigns import get_campaign_or_404
from app.schemas import Backlink, EntityType, RuleRef, SearchHit
from app.services.indexing import fts_query, model_for, rule_refs_of

router = APIRouter(tags=["search"])


@router.get("/api/campaigns/{campaign_id}/search", response_model=list[SearchHit])
def search(
    campaign_id: int,
    q: str,
    types: list[EntityType] = Query(default=[]),
    limit: int = Query(default=20, ge=1, le=100),
    session: Session = Depends(get_session),
) -> list[SearchHit]:
    get_campaign_or_404(campaign_id, session)
    match = fts_query(q)
    if match is None:
        return []
    # Treffer im Titel stark bevorzugen (bm25-Gewichte: title 10, body 1)
    sql = (
        "SELECT entity_type, entity_id, title, subtitle FROM search_index "
        "WHERE search_index MATCH :m AND (campaign_id = :c OR campaign_id IS NULL)"
    )
    params: dict = {"m": match, "c": campaign_id, "limit": limit}
    if types:
        placeholders = ", ".join(f":t{i}" for i in range(len(types)))
        sql += f" AND entity_type IN ({placeholders})"
        params.update({f"t{i}": t for i, t in enumerate(types)})
    sql += " ORDER BY bm25(search_index, 0, 0, 0, 10.0, 0, 1.0) LIMIT :limit"
    rows = session.execute(text(sql), params)
    return [SearchHit(type=r[0], id=r[1], title=r[2], subtitle=r[3]) for r in rows]


@router.get("/api/campaigns/{campaign_id}/backlinks", response_model=list[Backlink])
def backlinks(
    campaign_id: int,
    type: EntityType,  # noqa: A002
    id: int,  # noqa: A002
    session: Session = Depends(get_session),
) -> list[Backlink]:
    """Alle Einträge, die auf den angegebenen Eintrag verweisen."""
    get_campaign_or_404(campaign_id, session)
    rows = session.execute(
        text(
            "SELECT l.source_type, l.source_id, s.title, s.subtitle, MIN(l.source_field) "
            "FROM entity_links l "
            "JOIN search_index s ON s.entity_type = l.source_type AND s.entity_id = l.source_id "
            "WHERE l.campaign_id = :c AND l.target_type = :t AND l.target_id = :i "
            "AND NOT (l.source_type = :t AND l.source_id = :i) "
            "GROUP BY l.source_type, l.source_id ORDER BY s.title"
        ),
        {"c": campaign_id, "t": type, "i": id},
    )
    return [Backlink(type=r[0], id=r[1], title=r[2], subtitle=r[3], field=r[4]) for r in rows]


@router.get("/api/campaigns/{campaign_id}/rule-refs", response_model=list[RuleRef])
def rule_refs(
    campaign_id: int,
    type: EntityType,  # noqa: A002
    id: int,  # noqa: A002
    session: Session = Depends(get_session),
) -> list[RuleRef]:
    """Regeln, auf die ein Eintrag in seinen Texten verweist (#-Verweise), z. B. für Pins."""
    get_campaign_or_404(campaign_id, session)
    entry = model_for(type)
    obj = session.get(entry[0], id) if entry else None
    if obj is None or obj.campaign_id != campaign_id or obj.deleted_at is not None:
        raise HTTPException(404, "Eintrag nicht gefunden")
    return [RuleRef(ref=r, label=label, field=f) for r, label, f in rule_refs_of(obj)]
