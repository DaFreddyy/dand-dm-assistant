"""Rotierende lokale Backups der Datenbank (beim Start und bei „Sitzung abschließen“)."""

import sqlite3
from datetime import datetime
from pathlib import Path

from app.config import Settings


def backup_database(settings: Settings, reason: str = "start") -> Path | None:
    if not settings.db_path.exists():
        return None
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

    backups = sorted(settings.backup_dir.glob("dm-*.sqlite"))
    for old in backups[: -settings.backups_to_keep]:
        old.unlink(missing_ok=True)
    return target
