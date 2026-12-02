"""Stimmungsmusik: Musikordner einlesen und Tracks lokal ausliefern (komplett offline)."""

from dataclasses import asdict
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import FileResponse

from app.config import Settings, get_settings
from app.schemas import MusicLibrary, MusicMoodOut, MusicSettingsIn
from app.services import music

router = APIRouter(tags=["music"])


def _library(settings: Settings) -> MusicLibrary:
    custom = music.custom_folder(settings)
    if custom is None:
        music.ensure_default_folder(settings)
    root = custom or settings.music_dir
    return MusicLibrary(
        folder=str(root),
        default_folder=str(settings.music_dir),
        is_default=custom is None,
        exists=root.is_dir(),
        moods=[MusicMoodOut.model_validate(asdict(m)) for m in music.scan(root)],
    )


@router.get("/api/music", response_model=MusicLibrary)
def get_library(settings: Settings = Depends(get_settings)) -> MusicLibrary:
    """Stimmungen (Unterordner des Musikordners) mit ihren Tracks."""
    return _library(settings)


@router.put("/api/music/settings", response_model=MusicLibrary)
def update_music_settings(
    body: MusicSettingsIn, settings: Settings = Depends(get_settings)
) -> MusicLibrary:
    """Eigenen Musikordner wählen (leer = Standardordner im Datenordner)."""
    folder = (body.folder or "").strip().strip('"')
    if not folder:
        music.set_custom_folder(settings, None)
        return _library(settings)
    path = Path(folder).expanduser()
    if not path.is_absolute() or not path.is_dir():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Ordner nicht gefunden")
    music.set_custom_folder(settings, path)
    return _library(settings)


@router.post("/api/music/open-folder", status_code=status.HTTP_204_NO_CONTENT)
def open_music_folder(settings: Settings = Depends(get_settings)) -> Response:
    """Öffnet den Musikordner im Datei-Explorer (Backend läuft auf demselben Rechner)."""
    if music.custom_folder(settings) is None:
        music.ensure_default_folder(settings)
    root = music.music_root(settings)
    if not root.is_dir():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Musikordner nicht gefunden")
    try:
        music.open_in_file_manager(root)
    except OSError as exc:
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Ordner ließ sich nicht öffnen"
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/api/music/file/{path:path}", response_class=FileResponse)
def get_track(path: str, settings: Settings = Depends(get_settings)) -> FileResponse:
    """Liefert eine Musikdatei (mit Range-Unterstützung zum Spulen)."""
    file = music.resolve_track(music.music_root(settings), path)
    if file is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Musikdatei nicht gefunden")
    return FileResponse(file, media_type=music.AUDIO_TYPES[file.suffix.lower()])
