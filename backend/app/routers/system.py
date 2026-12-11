"""System-Endpunkte: Komplett-Export und Wiederherstellen, Updates, App-Einstellungen."""

import shutil
import uuid
import webbrowser
from dataclasses import asdict
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse

from app.config import APP_VERSION, Settings, get_settings
from app.schemas import (
    AppSettings,
    AppSettingsUpdate,
    BackupOut,
    ExportInfoOut,
    RestoreCheckOut,
    RestoreDoneOut,
    UpdateInfo,
    UpdateProgress,
)
from app.services import full_backup, updates
from app.services.app_settings import read_app_settings, write_app_settings
from app.services.backup import external_folder, run_backup

router = APIRouter(tags=["system"])


@router.get("/api/export", response_class=FileResponse)
def export_all(
    background: BackgroundTasks,
    music: bool = True,
    monsters: bool = True,
    assets: bool = True,
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    """Komplett-Export: alle Kampagnen, Bilder, Einstellungen, wahlweise Musik, Monster und
    eigene Grafiken.
    Auf dem anderen Gerät über „Sicherung einspielen“ (`/api/system/restore/*`) zurückholen."""
    archive = full_backup.build_full_export(settings, music, monsters, assets)
    background.add_task(shutil.rmtree, archive.parent, ignore_errors=True)
    return FileResponse(archive, media_type="application/zip", filename=archive.name)


@router.get("/api/system/export-info", response_model=ExportInfoOut)
def export_info(settings: Settings = Depends(get_settings)) -> ExportInfoOut:
    return ExportInfoOut.model_validate(asdict(full_backup.export_info(settings)))


@router.post("/api/system/restore/check", response_model=RestoreCheckOut)
def restore_check(file: UploadFile, settings: Settings = Depends(get_settings)) -> RestoreCheckOut:
    """Sicherung hochladen und prüfen – noch nichts wird geändert."""
    upload = settings.data_dir / "wiederherstellen" / f"upload-{uuid.uuid4().hex}.part"
    upload.parent.mkdir(parents=True, exist_ok=True)
    with upload.open("wb") as out:
        shutil.copyfileobj(file.file, out, length=1024 * 1024)
    try:
        return RestoreCheckOut.model_validate(asdict(full_backup.check_archive(settings, upload)))
    except full_backup.RestoreError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    finally:
        upload.unlink(missing_ok=True)


@router.post("/api/system/restore/{token}", response_model=RestoreDoneOut)
def restore_apply(token: str, settings: Settings = Depends(get_settings)) -> RestoreDoneOut:
    """Geprüfte Sicherung einspielen: ersetzt alle Kampagnen dieses Geräts (vorher Backup)."""
    try:
        return RestoreDoneOut(files=full_backup.restore(settings, token))
    except full_backup.RestoreError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc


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
