"""Rotierende Backups der Datenbank (beim Start, bei „Sitzung abschließen“, vor Updates, per Knopf).

Zusätzlich optional in einen eigenen Ordner (z. B. OneDrive, USB-Stick), eingestellt in
`<Datenordner>/einstellungen.json` unter `backup_folder`. Fehlt der Ordner (Stick abgezogen),
bleibt es beim lokalen Backup – nie ein Fehler beim Start.
"""

import logging
import shutil
import sqlite3
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from app.config import Settings
from app.services.app_settings import read_app_settings

log = logging.getLogger("dm.backup")


@dataclass
class BackupResult:
    file: Path | None
    external: Path | None = None  # Kopie im eigenen Ordner
    external_error: str | None = None


def external_folder(settings: Settings) -> Path | None:
    value = read_app_settings(settings).get("backup_folder")
    return Path(value) if isinstance(value, str) and value.strip() else None


def _rotate(folder: Path, keep: int) -> None:
    for old in sorted(folder.glob("dm-*.sqlite"))[:-keep]:
        old.unlink(missing_ok=True)


def copy_external(settings: Settings, source: Path) -> tuple[Path | None, str | None]:
    folder = external_folder(settings)
    if folder is None:
        return None, None
    try:
        if not folder.is_dir():
            return None, f"Backup-Ordner nicht erreichbar: {folder}"
        target = folder / source.name
        shutil.copy2(source, target)
        _rotate(folder, settings.backups_to_keep)
        return target, None
    except OSError as exc:
        log.warning("Backup in %s fehlgeschlagen: %s", folder, exc)
        return None, f"Backup in {folder} fehlgeschlagen ({exc.__class__.__name__})"


def run_backup(settings: Settings, reason: str = "start") -> BackupResult:
    if not settings.db_path.exists():
        return BackupResult(file=None)
    settings.backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    target = settings.backup_dir / f"dm-{stamp}-{reason}.sqlite"

    # SQLite-Online-Backup: konsistent, auch während WAL aktiv ist
    src = sqlite3.connect(settings.db_path)
    dst = sqlite3.connect(target)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()

    _rotate(settings.backup_dir, settings.backups_to_keep)
    external, error = copy_external(settings, target)
    return BackupResult(file=target, external=external, external_error=error)


def backup_database(settings: Settings, reason: str = "start") -> Path | None:
    return run_backup(settings, reason).file
