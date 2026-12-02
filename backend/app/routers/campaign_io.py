"""Phase 5: Export/Import einer Kampagne (JSON bzw. ZIP mit Bildern) und Markdown-Export."""

import json
import re
from datetime import datetime
from importlib.metadata import PackageNotFoundError, version
from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_session
from app.models import Campaign
from app.routers.campaigns import get_campaign_or_404
from app.schemas import CampaignOut
from app.services import campaign_io
from app.services.campaign_markdown import export_markdown

router = APIRouter(tags=["campaigns"])

ExportFormat = Literal["zip", "json", "markdown"]


def _app_version() -> str:
    try:
        return version("dm-assistant")
    except PackageNotFoundError:  # pragma: no cover
        return "0.0.0"


def _download(content: bytes, filename: str, media_type: str) -> Response:
    ascii_name = re.sub(r"[^A-Za-z0-9._ -]", "_", filename)
    disposition = f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(filename)}"
    return Response(content, media_type=media_type, headers={"Content-Disposition": disposition})


@router.get(
    "/api/campaigns/{campaign_id}/export",
    response_class=Response,
    responses={200: {"content": {"application/zip": {}, "application/json": {}}}},
)
def export_campaign(
    campaign_id: int,
    format: ExportFormat = "zip",  # noqa: A002
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> Response:
    """zip = JSON + Bilder (zum Wiederherstellen/Übertragen), json = nur Daten,
    markdown = lesbare Dateien je Eintrag (ZIP)."""
    campaign = get_campaign_or_404(campaign_id, session)
    stamp = datetime.now().strftime("%Y-%m-%d")
    base = f"{campaign.name} {stamp}".strip()
    if format == "json":
        data = campaign_io.export_data(session, campaign_id, _app_version())
        body = json.dumps(data, ensure_ascii=False, indent=1).encode()
        return _download(body, f"{base}.json", "application/json")
    if format == "markdown":
        return _download(
            export_markdown(session, campaign_id), f"{base} (Markdown).zip", "application/zip"
        )
    body = campaign_io.export_zip(session, settings, campaign_id, _app_version())
    return _download(body, f"{base}.zip", "application/zip")


@router.post(
    "/api/campaign-import", response_model=CampaignOut, status_code=status.HTTP_201_CREATED
)
async def import_campaign(
    file: UploadFile,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> Campaign:
    """Legt aus einer Exportdatei (ZIP oder JSON) eine neue Kampagne an."""
    raw = await file.read()
    if len(raw) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Datei ist zu groß")
    try:
        data, files = campaign_io.read_upload(raw, settings)
        return campaign_io.import_data(session, settings, data, files)
    except (campaign_io.ImportError_, UnicodeDecodeError) as exc:
        session.rollback()
        message = str(exc) if isinstance(exc, campaign_io.ImportError_) else "Unbekanntes Format"
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, message) from exc
