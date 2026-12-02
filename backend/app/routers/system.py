"""System-Endpunkte: Export aller Daten als ZIP, Updates, App-Einstellungen."""

import shutil
import sqlite3
import tempfile
import webbrowser
import zipfile
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, status
from fastapi.responses import FileResponse

from app.config import APP_VERSION, Settings, get_settings
from app.schemas import AppSettings, AppSettingsUpdate, BackupOut, UpdateInfo, UpdateProgress
from app.services import updates
from app.services.app_settings import read_app_settings, write_app_settings
from app.services.backup import external_folder, run_backup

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


# ---------------------------------------------------------------- Einstellungen


def _app_settings(settings: Settings) -> AppSettings:
    data = read_app_settings(settings)
    folder = external_folder(settings)
    return AppSettings(
        check_updates_on_start=bool(data.get("check_updates_on_start", False)),
        backup_folder=str(folder) if folder else None,
        backup_folder_reachable=folder.is_dir() if folder else None,
    )


@router.get("/api/system/settings", response_model=AppSettings)
def get_app_settings(settings: Settings = Depends(get_settings)) -> AppSettings:
    """App-weite Einstellungen (`<Datenordner>/einstellungen.json`)."""
    return _app_settings(settings)


@router.put("/api/system/settings", response_model=AppSettings)
def update_app_settings(
    body: AppSettingsUpdate, settings: Settings = Depends(get_settings)
) -> AppSettings:
    values = body.model_dump(exclude_none=True)
    if "backup_folder" in values:
        values["backup_folder"] = _checked_folder(values["backup_folder"])
    write_app_settings(settings, values)
    return _app_settings(settings)


def _checked_folder(value: str) -> str | None:
    """Leer = kein eigener Backup-Ordner. Sonst: absoluter, vorhandener, beschreibbarer Ordner."""
    value = value.strip().strip('"')
    if not value:
        return None
    folder = Path(value).expanduser()
    if not folder.is_absolute():
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Bitte einen vollständigen Pfad angeben"
        )
    if not folder.is_dir():
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, f"Ordner nicht gefunden: {folder}"
        )
    if not updates.folder_writable(folder):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, f"Ordner nicht beschreibbar: {folder}"
        )
    return str(folder)


@router.post("/api/system/backup", response_model=BackupOut)
def backup_now(settings: Settings = Depends(get_settings)) -> BackupOut:
    """Backup jetzt anlegen (lokal und – falls eingestellt – im eigenen Ordner)."""
    result = run_backup(settings, "manuell")
    return BackupOut(
        file=result.file.name if result.file else None,
        external=str(result.external) if result.external else None,
        external_error=result.external_error,
    )


# ---------------------------------------------------------------- Updates


@router.get("/api/system/update", response_model=UpdateInfo)
def check_update() -> UpdateInfo:
    """Fragt GitHub nach der neuesten Version. Offline/Fehler → `error`, nie ein Absturz."""
    exe = updates.exe_path()
    blocker = updates.install_blocker(exe)
    try:
        release = updates.fetch_latest()
    except updates.UpdateError as exc:
        return UpdateInfo(
            current=APP_VERSION, release_url=updates.RELEASES_PAGE_URL, error=str(exc)
        )
    newer = updates.is_newer(release.version, APP_VERSION)
    if blocker is None and newer and not (release.asset_url and release.sha256_url):
        blocker = "Dem Release fehlt die exe oder ihre Prüfsumme – bitte im Browser laden."
    return UpdateInfo(
        current=APP_VERSION,
        latest=release.version,
        newer=newer,
        notes=release.notes,
        published_at=release.published_at,
        release_url=release.release_url,
        asset_url=release.asset_url,
        sha256_url=release.sha256_url,
        can_install=newer and blocker is None,
        install_hint=blocker,
    )


@router.post(
    "/api/system/update/install",
    response_model=UpdateProgress,
    status_code=status.HTTP_202_ACCEPTED,
)
def install_update(settings: Settings = Depends(get_settings)) -> UpdateProgress:
    """Lädt die neue exe, prüft SHA256, legt ein Backup an und startet die App neu."""
    exe = updates.exe_path()
    blocker = updates.install_blocker(exe)
    if blocker is not None or exe is None:
        raise HTTPException(status.HTTP_409_CONFLICT, blocker)
    try:
        release = updates.fetch_latest()
    except updates.UpdateError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from exc
    if not updates.is_newer(release.version, APP_VERSION):
        raise HTTPException(status.HTTP_409_CONFLICT, "Du hast schon die neueste Version.")
    if not (release.asset_url and release.sha256_url):
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Dem Release fehlt die exe oder ihre Prüfsumme."
        )
    try:
        state = updates.start_install(settings, release, exe)
    except updates.UpdateError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc
    return UpdateProgress.model_validate(state.public())


@router.get("/api/system/update/progress", response_model=UpdateProgress)
def update_progress() -> UpdateProgress:
    return UpdateProgress.model_validate(updates.state().public())


@router.post("/api/system/update/open-page", status_code=status.HTTP_204_NO_CONTENT)
def open_release_page() -> Response:
    """Öffnet die Release-Seite im Standardbrowser (aus dem App-Fenster heraus)."""
    if not webbrowser.open(updates.RELEASES_PAGE_URL):
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Browser ließ sich nicht öffnen")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
