"""Monster-Bibliothek: lokaler Ordner mit JSON-Stat-Blöcken für alle Kampagnen (offline)."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_session
from app.models import StatTemplate, StatTemplateAction
from app.routers.campaigns import get_campaign_or_404
from app.routers.media import save_media
from app.routers.stat_templates import _out as template_out
from app.schemas import (
    LibraryCopyIn,
    LibraryErrorOut,
    LibraryMonsterOut,
    MonsterLibraryOut,
    MonsterLibrarySettingsIn,
    StatTemplateOut,
)
from app.services import monster_library as lib
from app.services.media import MediaError
from app.services.music import open_in_file_manager

router = APIRouter(tags=["library"])


def _library(settings: Settings) -> MonsterLibraryOut:
    custom = lib.custom_folder(settings)
    if custom is None:
        lib.ensure_default_folder(settings)
    root = custom or settings.monster_dir
    result = lib.scan(root)
    return MonsterLibraryOut(
        folder=str(root),
        default_folder=str(settings.monster_dir),
        is_default=custom is None,
        exists=root.is_dir(),
        monsters=[
            LibraryMonsterOut(
                id=m.id, file=m.file, family=m.family, image=m.image, **m.template.model_dump()
            )
            for m in result.monsters
        ],
        errors=[LibraryErrorOut(file=e.file, message=e.message) for e in result.errors],
    )


@router.get("/api/library/monsters", response_model=MonsterLibraryOut)
def get_monster_library(settings: Settings = Depends(get_settings)) -> MonsterLibraryOut:
    """Liest den Bibliotheksordner bei jedem Aufruf neu ein („Neu einlesen“ im Frontend)."""
    return _library(settings)


@router.put("/api/library/settings", response_model=MonsterLibraryOut)
def update_library_settings(
    body: MonsterLibrarySettingsIn, settings: Settings = Depends(get_settings)
) -> MonsterLibraryOut:
    """Eigenen Bibliotheksordner wählen (leer = Standardordner im Datenordner)."""
    folder = (body.folder or "").strip().strip('"')
    if not folder:
        lib.set_custom_folder(settings, None)
        return _library(settings)
    path = Path(folder).expanduser()
    if not path.is_absolute():
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Bitte einen vollständigen Pfad angeben"
        )
    if not path.is_dir():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Ordner nicht gefunden: {path}")
    lib.set_custom_folder(settings, path)
    return _library(settings)


@router.post("/api/library/open-folder", status_code=status.HTTP_204_NO_CONTENT)
def open_library_folder(settings: Settings = Depends(get_settings)) -> Response:
    """Öffnet den Bibliotheksordner im Explorer."""
    if lib.custom_folder(settings) is None:
        lib.ensure_default_folder(settings)
    root = lib.library_root(settings)
    if not root.is_dir():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ordner nicht gefunden")
    try:
        open_in_file_manager(root)
    except OSError as exc:
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Ordner ließ sich nicht öffnen"
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/api/library/image", response_class=FileResponse)
def library_image(path: str, settings: Settings = Depends(get_settings)) -> FileResponse:
    """Bild aus dem Bibliotheksordner (nur Bilddateien innerhalb des Ordners)."""
    file = lib.resolve_image(lib.library_root(settings), path)
    if file is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bild nicht gefunden")
    return FileResponse(file, media_type=lib.IMAGE_SUFFIXES[file.suffix.lower()])


@router.post(
    "/api/campaigns/{campaign_id}/library/copy",
    response_model=StatTemplateOut,
    status_code=status.HTTP_201_CREATED,
)
def copy_to_campaign(
    campaign_id: int,
    body: LibraryCopyIn,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> StatTemplateOut:
    """Monster als zentrale Vorlage übernehmen – samt erweitertem Stat-Block und Bild (als
    Porträt; das Bild liegt in den Medien dieser Kampagne). Gibt es die Kopie schon (gleiche
    Herkunft, nicht im Papierkorb), wird sie zurückgegeben statt doppelt angelegt."""
    get_campaign_or_404(campaign_id, session)
    existing = session.scalar(
        select(StatTemplate).where(
            StatTemplate.campaign_id.is_(None),
            StatTemplate.source_rule_id == body.id,
            StatTemplate.deleted_at.is_(None),
        )
    )
    if existing is not None:
        return template_out(session, existing)

    root = lib.library_root(settings)
    monster = next((m for m in lib.scan(root).monsters if m.id == body.id), None)
    if monster is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, "Monster nicht (mehr) in der Bibliothek – neu einlesen?"
        )
    values = monster.template.model_dump()
    actions = values.pop("actions")
    t = StatTemplate(campaign_id=None, **values)
    t.actions = [StatTemplateAction(sort_order=i, **a) for i, a in enumerate(actions)]
    if monster.image and (file := lib.resolve_image(root, monster.image)) is not None:
        try:
            media = save_media(
                session, settings, campaign_id, file.read_bytes(), "portrait", file.name
            )
            t.portrait_media_id = media.id
        except (MediaError, OSError):
            pass  # Bild kaputt → Vorlage trotzdem anlegen
    session.add(t)
    session.commit()
    return template_out(session, t)
