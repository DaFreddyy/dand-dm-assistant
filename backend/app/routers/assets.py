"""Eigene Grafiken für den Kartenbau: Ordner einlesen und Dateien lokal ausliefern (offline)."""

from dataclasses import asdict
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import FileResponse

from app.config import Settings, get_settings
from app.schemas import AssetLibrary, AssetOut, AssetSettingsIn
from app.services import assets
from app.services.music import open_in_file_manager

router = APIRouter(tags=["assets"])


def _library(settings: Settings) -> AssetLibrary:
    custom = assets.custom_folder(settings)
    if custom is None:
        assets.ensure_default_folder(settings)
    root = custom or settings.asset_dir
    px = assets.cell_px(settings)
    return AssetLibrary(
        folder=str(root),
        default_folder=str(settings.asset_dir),
        is_default=custom is None,
        exists=root.is_dir(),
        cell_px=px,
        assets=[AssetOut.model_validate(asdict(a)) for a in assets.scan(root, px)],
    )


@router.get("/api/assets", response_model=AssetLibrary)
def get_assets(settings: Settings = Depends(get_settings)) -> AssetLibrary:
    """Eigene Grafiken (Unterordner = Gruppen) mit Größe in Feldern."""
    return _library(settings)


@router.put("/api/assets/settings", response_model=AssetLibrary)
def update_asset_settings(
    body: AssetSettingsIn, settings: Settings = Depends(get_settings)
) -> AssetLibrary:
    """Eigenen Grafikordner wählen (leer = Standardordner) und Pixel je Feld einstellen."""
    px = body.cell_px or assets.cell_px(settings)
    folder = (body.folder or "").strip().strip('"')
    path: Path | None = None
    if folder:
        path = Path(folder).expanduser()
        if not path.is_absolute() or not path.is_dir():
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Ordner nicht gefunden")
    assets.save_config(settings, path, px)
    return _library(settings)


@router.post("/api/assets/open-folder", status_code=status.HTTP_204_NO_CONTENT)
def open_asset_folder(settings: Settings = Depends(get_settings)) -> Response:
    """Öffnet den Grafikordner im Datei-Explorer (Backend läuft auf demselben Rechner)."""
    if assets.custom_folder(settings) is None:
        assets.ensure_default_folder(settings)
    root = assets.asset_root(settings)
    if not root.is_dir():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Grafikordner nicht gefunden")
    try:
        open_in_file_manager(root)
    except OSError as exc:
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Ordner ließ sich nicht öffnen"
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/api/assets/file/{path:path}", response_class=FileResponse)
def get_asset_file(path: str, settings: Settings = Depends(get_settings)) -> FileResponse:
    """Liefert eine Grafik aus dem Grafikordner (nur Bilddateien darin)."""
    file = assets.resolve(assets.asset_root(settings), path)
    if file is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Grafik nicht gefunden")
    return FileResponse(
        file,
        media_type=assets.IMAGE_TYPES[file.suffix.lower()],
        headers={"Cache-Control": "no-cache"},
    )
