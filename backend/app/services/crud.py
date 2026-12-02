"""Gemeinsame Bausteine für Router: Laden mit 404, Patchen, Soft Delete, Medienprüfung."""

from typing import Any

from fastapi import HTTPException, status
from pydantic import BaseModel
from sqlalchemy import Select, func, or_
from sqlalchemy.orm import Session

from app.models import Media
from app.models.base import utcnow

MEDIA_FIELDS = ("portrait_media_id", "emblem_media_id", "media_id")


def get_or_404[T](session: Session, model: type[T], obj_id: int, *, deleted: bool = False) -> T:
    obj = session.get(model, obj_id)
    if obj is None or (obj.deleted_at is not None) != deleted:  # type: ignore[attr-defined]
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Eintrag nicht gefunden")
    return obj


def check_media(session: Session, campaign_id: int, values: dict[str, Any]) -> None:
    """Porträts/Embleme/Handout-Bilder dürfen nur auf Bilder derselben Kampagne zeigen."""
    for field in MEDIA_FIELDS:
        media_id = values.get(field)
        if media_id is None:
            continue
        media = session.get(Media, media_id)
        if media is None or media.campaign_id != campaign_id or media.deleted_at is not None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Bild nicht gefunden")


def patch_values(body: BaseModel, non_nullable: set[str]) -> dict[str, Any]:
    """Nur gesetzte Felder; explizites null bei Pflichtfeldern wird ignoriert."""
    values = body.model_dump(exclude_unset=True)
    return {k: v for k, v in values.items() if not (v is None and k in non_nullable)}


def apply(obj: Any, values: dict[str, Any]) -> None:
    for key, value in values.items():
        setattr(obj, key, value)


def soft_delete(session: Session, obj: Any) -> None:
    obj.deleted_at = utcnow()
    session.commit()


def restore(session: Session, obj: Any) -> None:
    obj.deleted_at = None
    session.commit()


def search(stmt: Select, q: str | None, *columns: Any) -> Select:
    if not q or not q.strip():
        return stmt
    pattern = f"%{q.strip().lower()}%"
    return stmt.where(or_(*(func.lower(c).like(pattern) for c in columns)))
