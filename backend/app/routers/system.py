"""System-Endpunkte: Export aller Daten als ZIP (Datenbank + Bilder)."""

import shutil
import sqlite3
import tempfile
import zipfile
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends
from fastapi.responses import FileResponse

from app.config import Settings, get_settings

router = APIRouter(tags=["system"])


def build_export_zip(settings: Settings) -> Path:
    tmp = Path(tempfile.mkdtemp(prefix="dm-export-"))
    db_copy = tmp / "dm.sqlite"
    src = sqlite3.connect(settings.db_path)
    dst = sqlite3.connect(db_copy)
    try:
        src.backup(dst)  # konsistente Kopie trotz WAL
    finally:
        dst.close()
        src.close()

    stamp = datetime.now().strftime("%Y-%m-%d_%H-%M")
    archive = tmp / f"DM-Assistent-Export_{stamp}.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.write(db_copy, "dm.sqlite")
        if settings.media_dir.exists():
            for file in settings.media_dir.rglob("*"):
                if file.is_file():
                    # Bilder sind schon komprimiert → nur speichern
                    zf.write(
                        file,
                        Path("media") / file.relative_to(settings.media_dir),
                        compress_type=zipfile.ZIP_STORED,
                    )
    db_copy.unlink()
    return archive


@router.get("/api/export", response_class=FileResponse)
def export_all(
    background: BackgroundTasks, settings: Settings = Depends(get_settings)
) -> FileResponse:
    """Komplette Sicherung. Wiederherstellen: ZIP-Inhalt in den Datenordner kopieren."""
    archive = build_export_zip(settings)
    background.add_task(shutil.rmtree, archive.parent, ignore_errors=True)
    return FileResponse(archive, media_type="application/zip", filename=archive.name)
