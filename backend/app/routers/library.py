"""Monster-Bibliothek: lokaler Ordner mit JSON-Stat-Blöcken für alle Kampagnen (offline)."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.config import Settings, get_settings
from app.schemas import (
    LibraryErrorOut,
    LibraryMonsterOut,
    MonsterLibraryOut,
    MonsterLibrarySettingsIn,
)
from app.services import monster_library as lib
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
            LibraryMonsterOut(id=m.id, file=m.file, **m.template.model_dump())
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
