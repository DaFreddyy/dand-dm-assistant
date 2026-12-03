from typing import Literal

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_session
from app.models import Media
from app.routers.campaigns import get_campaign_or_404
from app.schemas import MediaKind, MediaOut
from app.services.media import MediaError, store_image, variant_path

router = APIRouter(tags=["media"])


@router.post(
    "/api/campaigns/{campaign_id}/media",
    response_model=MediaOut,
    status_code=status.HTTP_201_CREATED,
)
async def upload_media(
    campaign_id: int,
    file: UploadFile,
    kind: MediaKind = Form("other"),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> Media:
    get_campaign_or_404(campaign_id, session)
    data = await file.read()
    try:
        return save_media(session, settings, campaign_id, data, kind, file.filename)
    except MediaError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc


def save_media(
    session: Session,
    settings: Settings,
    campaign_id: int,
    data: bytes,
    kind: str,
    original_name: str | None,
) -> Media:
    """Bild speichern und als Medium der Kampagne anlegen (gleiches Bild nur einmal).
    Wirft MediaError bei ungültigen Dateien."""
    stored = store_image(settings, data)
    existing = session.scalar(
        select(Media).where(Media.campaign_id == campaign_id, Media.sha256 == stored.sha256)
    )
    if existing is not None:  # Deduplizierung: gleiches Bild nur einmal
        existing.deleted_at = None
        session.commit()
        return existing

    media = Media(
        campaign_id=campaign_id,
        kind=kind,
        sha256=stored.sha256,
        original_name=original_name,
        mime=stored.mime,
        ext=stored.ext,
        width=stored.width,
        height=stored.height,
        bytes=stored.bytes,
    )
    session.add(media)
    session.commit()
    return media


@router.get("/api/campaigns/{campaign_id}/media", response_model=list[MediaOut])
def list_media(
    campaign_id: int,
    kind: MediaKind | None = None,
    session: Session = Depends(get_session),
) -> list[Media]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(Media).where(Media.campaign_id == campaign_id, Media.deleted_at.is_(None))
    if kind:
        stmt = stmt.where(Media.kind == kind)
    return list(session.scalars(stmt.order_by(Media.created_at.desc())))


@router.get("/api/media/{media_id}/{variant}", response_class=FileResponse)
def get_media_file(
    media_id: int,
    variant: Literal["original", "preview", "thumb"],
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    media = session.get(Media, media_id)
    if media is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medium nicht gefunden")
    path = variant_path(settings, media.sha256, media.ext, variant)
    if not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Datei fehlt im Medienordner")
    media_type = media.mime if variant == "original" else "image/webp"
    # Inhalt ist über den Hash unveränderlich → aggressiv cachen
    return FileResponse(
        path,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
