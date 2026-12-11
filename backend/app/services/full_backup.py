"""Komplett-Export und Wiederherstellen – alles von einem Gerät auf ein anderes (z. B. Laptop).

Die ZIP-Datei enthält:
- `manifest.json` – Format, App-Version, Datenbank-Stand (Alembic-Revision), Zähler
- `dm.sqlite` – alle Kampagnen (konsistente Kopie per SQLite-Online-Backup)
- `media/` – Bilder, Porträts, Karten (Hash-Dateinamen)
- `musik/`, `monster/`, `grafiken/` – Musik-, Monster- und Grafikordner (wahlweise; aus dem
  eingestellten Ordner)
- `einstellungen.json` – App-Einstellungen ohne gerätebezogene Pfade

Wiederherstellen ersetzt die Datenbank (vorher automatisches Backup) und **ergänzt** Bilder,
Musik und Monster-Dateien (gleiche Namen werden überschrieben, nichts wird gelöscht). Pfade wie
Backup-, Musik- oder Monster-Ordner bleiben die des Zielgeräts. Eine ältere Sicherung wird nach
dem Einspielen automatisch auf den aktuellen Stand migriert; eine neuere lehnt die App ab.
"""

import json
import shutil
import sqlite3
import tempfile
import time
import uuid
import zipfile
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path, PurePosixPath
from typing import Any

from alembic.script import ScriptDirectory

from app import db
from app.config import APP_VERSION, Settings
from app.services import assets, monster_library, music
from app.services.app_settings import read_app_settings, write_app_settings
from app.services.backup import run_backup
from app.services.migrations import alembic_config, upgrade_to_head

FORMAT = "dm-assistent/komplett"
VERSION = 1
# Bilder und Musik sind schon komprimiert → nur speichern
STORED = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp3", ".ogg", ".m4a", ".flac", ".opus"}


class RestoreError(ValueError):
    """Datei ist keine brauchbare Sicherung."""


@dataclass
class FolderInfo:
    files: int = 0
    bytes: int = 0
    path: str | None = None


@dataclass
class ExportInfo:
    database_bytes: int
    campaigns: int
    media: FolderInfo
    music: FolderInfo
    monsters: FolderInfo
    assets: FolderInfo


def _folder(path: Path) -> FolderInfo:
    info = FolderInfo(path=str(path))
    if path.is_dir():
        for f in path.rglob("*"):
            if f.is_file():
                info.files += 1
                info.bytes += f.stat().st_size
    return info


def _campaign_count(db_file: Path) -> int:
    con = sqlite3.connect(f"file:{db_file}?mode=ro", uri=True)
    try:
        return con.execute("SELECT count(*) FROM campaigns WHERE deleted_at IS NULL").fetchone()[0]
    except sqlite3.DatabaseError:
        return 0
    finally:
        con.close()


def export_info(settings: Settings) -> ExportInfo:
    exists = settings.db_path.exists()
    return ExportInfo(
        database_bytes=settings.db_path.stat().st_size if exists else 0,
        campaigns=_campaign_count(settings.db_path) if exists else 0,
        media=_folder(settings.media_dir),
        music=_folder(music.music_root(settings)),
        monsters=_folder(monster_library.library_root(settings)),
        assets=_folder(assets.asset_root(settings)),
    )


def _revision(db_file: Path) -> str | None:
    con = sqlite3.connect(f"file:{db_file}?mode=ro", uri=True)
    try:
        row = con.execute("SELECT version_num FROM alembic_version").fetchone()
        return row[0] if row else None
    except sqlite3.DatabaseError:
        return None
    finally:
        con.close()


def _portable_settings(settings: Settings) -> dict[str, Any]:
    """App-Einstellungen ohne Pfade dieses Geräts (Backup-, Musik-, Monster-Ordner)."""
    return {k: v for k, v in read_app_settings(settings).items() if not k.endswith("_folder")}


def _add_folder(zf: zipfile.ZipFile, folder: Path, prefix: str) -> int:
    count = 0
    if not folder.is_dir():
        return 0
    for f in sorted(folder.rglob("*")):
        if f.is_file():
            arc = PurePosixPath(prefix, *f.relative_to(folder).parts)
            compress = zipfile.ZIP_STORED if f.suffix.lower() in STORED else zipfile.ZIP_DEFLATED
            zf.write(f, str(arc), compress_type=compress)
            count += 1
    return count


def build_full_export(
    settings: Settings, include_music: bool, include_monsters: bool, include_assets: bool = True
) -> Path:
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
    archive = tmp / f"DM-Assistent-Komplett_{stamp}.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, allowZip64=True) as zf:
        zf.write(db_copy, "dm.sqlite")
        counts = {"media": _add_folder(zf, settings.media_dir, "media")}
        if include_music:
            counts["music"] = _add_folder(zf, music.music_root(settings), "musik")
        if include_monsters:
            counts["monsters"] = _add_folder(zf, monster_library.library_root(settings), "monster")
        if include_assets:
            counts["assets"] = _add_folder(zf, assets.asset_root(settings), "grafiken")
        zf.writestr(
            "einstellungen.json",
            json.dumps(_portable_settings(settings), ensure_ascii=False, indent=2),
        )
        manifest = {
            "format": FORMAT,
            "version": VERSION,
            "app_version": APP_VERSION,
            "schema_revision": _revision(db_copy),
            "created": datetime.now().isoformat(timespec="seconds"),
            "campaigns": _campaign_count(db_copy),
            "files": counts,
        }
        zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
    db_copy.unlink()
    return archive


# ---------------------------------------------------------------- Wiederherstellen


@dataclass
class RestoreCheck:
    token: str
    app_version: str | None
    created: str | None
    campaigns: int
    files: dict[str, int] = field(default_factory=dict)
    older_schema: bool = False  # wird beim Einspielen migriert


def _staging(settings: Settings) -> Path:
    folder = settings.data_dir / "wiederherstellen"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def _known_revisions(settings: Settings) -> tuple[set[str], str]:
    script = ScriptDirectory.from_config(alembic_config(settings))
    return {r.revision for r in script.walk_revisions()}, script.get_current_head() or ""


def check_archive(settings: Settings, upload: Path) -> RestoreCheck:
    """Hochgeladene Sicherung prüfen und für das Einspielen bereitlegen."""
    # alte, nicht eingespielte Uploads wegräumen
    for old in _staging(settings).glob("*.zip"):
        old.unlink(missing_ok=True)
    try:
        zf = zipfile.ZipFile(upload)
    except zipfile.BadZipFile as exc:
        raise RestoreError("Die Datei ist kein ZIP-Archiv.") from exc
    with zf:
        names = set(zf.namelist())
        if "dm.sqlite" not in names:
            raise RestoreError("In der ZIP-Datei fehlt die Datenbank (dm.sqlite).")
        for name in names:
            parts = PurePosixPath(name).parts
            if name.startswith("/") or "\\" in name or ".." in parts or (parts and ":" in parts[0]):
                raise RestoreError(f"Unzulässiger Pfad in der ZIP-Datei: {name}")
        manifest: dict[str, Any] = {}
        if "manifest.json" in names:
            try:
                manifest = json.loads(zf.read("manifest.json"))
            except ValueError as exc:
                raise RestoreError("manifest.json ist beschädigt.") from exc
            if manifest.get("format") != FORMAT:
                raise RestoreError("Das ist keine Komplett-Sicherung des DM-Assistenten.")
        with tempfile.TemporaryDirectory() as tmp:
            db_file = Path(zf.extract("dm.sqlite", tmp))
            con = sqlite3.connect(db_file)
            try:
                ok = con.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
            except sqlite3.DatabaseError:
                ok = False
            finally:
                con.close()
            if not ok:
                raise RestoreError("Die Datenbank in der Sicherung ist beschädigt.")
            revision = _revision(db_file)
            campaigns = _campaign_count(db_file)
        known, head = _known_revisions(settings)
        if revision is None:
            raise RestoreError("Die Datenbank in der Sicherung hat keinen Versionsstand.")
        if revision not in known:
            raise RestoreError(
                "Die Sicherung stammt aus einer neueren Version des DM-Assistenten "
                f"({manifest.get('app_version', 'unbekannt')}). Bitte zuerst hier aktualisieren."
            )
        files = {
            key: sum(1 for n in names if n.startswith(f"{prefix}/") and not n.endswith("/"))
            for key, prefix in (
                ("media", "media"),
                ("music", "musik"),
                ("monsters", "monster"),
                ("assets", "grafiken"),
            )
        }
    token = uuid.uuid4().hex
    shutil.move(str(upload), _staging(settings) / f"{token}.zip")
    return RestoreCheck(
        token=token,
        app_version=manifest.get("app_version"),
        created=manifest.get("created"),
        campaigns=campaigns,
        files=files,
        older_schema=revision != head,
    )


def _merge(zf: zipfile.ZipFile, prefix: str, target: Path) -> int:
    count = 0
    for info in zf.infolist():
        if info.is_dir() or not info.filename.startswith(f"{prefix}/"):
            continue
        rel = PurePosixPath(info.filename).relative_to(prefix)
        dest = target.joinpath(*rel.parts)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with zf.open(info) as src, dest.open("wb") as out:
            shutil.copyfileobj(src, out)
        count += 1
    return count


def _swap_database(settings: Settings, new_db: Path) -> None:
    """Datenbank tauschen: Verbindungen schließen, WAL-Dateien weg, Datei ersetzen. Unter Windows
    kann eine gerade laufende Anfrage (z. B. die Spieleransicht) die Datei kurz sperren – dann
    nochmal versuchen."""
    for attempt in range(40):
        db.get_engine().dispose()
        try:
            for suffix in ("-wal", "-shm"):
                Path(f"{settings.db_path}{suffix}").unlink(missing_ok=True)
            new_db.replace(settings.db_path)
            return
        except PermissionError:
            if attempt == 39:
                raise RestoreError(
                    "Die Datenbank ist gerade in Benutzung – bitte Spieleransicht schließen "
                    "und erneut versuchen."
                ) from None
            time.sleep(0.25)


def restore(settings: Settings, token: str) -> dict[str, int]:
    """Bereitgelegte Sicherung einspielen: DB ersetzen, Dateien ergänzen, migrieren."""
    if not token.isalnum():
        raise RestoreError("Ungültige Sicherung.")
    archive = _staging(settings) / f"{token}.zip"
    if not archive.exists():
        raise RestoreError("Die Sicherung ist nicht mehr da – bitte erneut hochladen.")
    run_backup(settings, "vor-wiederherstellen")  # Stand dieses Geräts sichern
    with zipfile.ZipFile(archive) as zf:
        tmp_db = settings.db_path.with_suffix(".restore")
        with zf.open("dm.sqlite") as src, tmp_db.open("wb") as out:
            shutil.copyfileobj(src, out)
        _swap_database(settings, tmp_db)
        counts = {
            "media": _merge(zf, "media", settings.media_dir),
            "music": _merge(zf, "musik", music.music_root(settings)),
            "monsters": _merge(zf, "monster", monster_library.library_root(settings)),
            "assets": _merge(zf, "grafiken", assets.asset_root(settings)),
        }
        if "einstellungen.json" in zf.namelist():
            try:
                restored = json.loads(zf.read("einstellungen.json"))
            except ValueError:
                restored = {}
            if isinstance(restored, dict):
                # Pfade bleiben die dieses Geräts
                write_app_settings(
                    settings, {k: v for k, v in restored.items() if not k.endswith("_folder")}
                )
    archive.unlink(missing_ok=True)
    upgrade_to_head(settings)  # ältere Sicherung auf den aktuellen Stand bringen
    db.init_engine(settings)
    return counts
