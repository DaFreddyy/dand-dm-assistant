"""Updates ohne Neu-Download: neueste Version auf GitHub prüfen und die exe austauschen.

Einziger Netzzugriff der App – nur auf Klick („Nach Updates suchen“) bzw. per Opt-in beim Start.
Ablauf der Installation (nur in der exe):
1. Release-Infos frisch von GitHub holen (keine URLs vom Client übernehmen).
2. exe nach `<exe-Ordner>/<Name>.new.exe` laden und mit der `.sha256` vergleichen.
3. Datenbank-Backup („update“).
4. Hilfsskript `update.cmd` in %TEMP% starten: wartet, bis die App beendet ist, tauscht die
   Dateien (alte exe → `.old.exe`), startet die neue exe und räumt auf.
5. Die App beendet sich selbst (Exit-Handler aus `app/desktop.py`).
Die laufende exe wird nie direkt überschrieben (Windows sperrt sie).
"""

import contextlib
import hashlib
import json
import logging
import os
import re
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Literal

from app.config import APP_NAME, APP_VERSION, FROZEN, Settings
from app.services.app_settings import read_app_settings, write_app_settings  # noqa: F401
from app.services.backup import backup_database

log = logging.getLogger("dm.updates")

GITHUB_REPO = "DaFreddyy/dand-dm-assistant"
LATEST_API_URL = f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest"
RELEASES_PAGE_URL = f"https://github.com/{GITHUB_REPO}/releases/latest"
ASSET_NAME = "DM-Assistent.exe"
CHECKSUM_NAME = f"{ASSET_NAME}.sha256"
TIMEOUT_S = 15  # neue Laptops brauchen für DNS/IPv6 beim ersten Mal manchmal länger
DOWNLOAD_TIMEOUT_S = 30
CHUNK = 256 * 1024
IS_WINDOWS = sys.platform == "win32"


class UpdateError(Exception):
    """Verständliche Fehlermeldung für die Oberfläche."""


# ---------------------------------------------------------------- Versionen


def parse_version(text: str) -> tuple[int, ...]:
    """„v0.8.0“ → (0, 8, 0). Zusätze wie „-beta“ werden ignoriert."""
    match = re.match(r"\s*v?(\d+(?:\.\d+)*)", text or "")
    if not match:
        return (0,)
    parts = [int(p) for p in match.group(1).split(".")]
    while len(parts) > 1 and parts[-1] == 0:
        parts.pop()  # 0.8 == 0.8.0
    return tuple(parts)


def is_newer(latest: str, current: str) -> bool:
    return parse_version(latest) > parse_version(current)


# ---------------------------------------------------------------- GitHub


@dataclass
class ReleaseInfo:
    version: str
    notes: str
    published_at: str | None
    release_url: str
    asset_url: str | None
    sha256_url: str | None


def _request(url: str, accept: str) -> urllib.request.Request:
    return urllib.request.Request(
        url, headers={"User-Agent": f"{APP_NAME}/{APP_VERSION}", "Accept": accept}
    )


def _contexts() -> list[ssl.SSLContext | None]:
    """Zuerst die Zertifikate von Windows; scheitert die Prüfung (frisches Windows lädt
    Stammzertifikate erst bei Bedarf nach, Python sieht sie dann nicht), mit dem
    mitgelieferten Zertifikatsbündel (certifi) erneut versuchen."""
    contexts: list[ssl.SSLContext | None] = [None]
    with contextlib.suppress(Exception):
        import certifi

        contexts.append(ssl.create_default_context(cafile=certifi.where()))
    return contexts


def _is_cert_error(exc: BaseException) -> bool:
    reason = getattr(exc, "reason", exc)
    return isinstance(reason, ssl.SSLCertVerificationError) or "CERTIFICATE_VERIFY_FAILED" in str(
        reason
    )


def _open(request: urllib.request.Request, timeout: float) -> Any:
    """urlopen mit zweitem Versuch und Ausweich-Zertifikaten; HTTP-Fehler gehen direkt durch."""
    last: BaseException | None = None
    for context in _contexts():
        for _ in range(2):
            try:
                return urllib.request.urlopen(request, timeout=timeout, context=context)
            except urllib.error.HTTPError:
                raise
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                last = exc
                if _is_cert_error(exc):
                    break  # nächster Zertifikatssatz statt Wiederholung
    assert last is not None
    raise last


def connection_reason(exc: BaseException) -> str:
    """Technischer Grund in verständlichen Worten – damit man Firewall, Zertifikat oder DNS
    unterscheiden kann."""
    reason = getattr(exc, "reason", exc)
    if _is_cert_error(exc):
        return "Zertifikat von GitHub nicht prüfbar (Virenscanner oder Proxy prüft Verbindungen?)"
    if isinstance(reason, (TimeoutError, socket.timeout)) or "timed out" in str(reason):
        return "Zeitüberschreitung"
    if isinstance(reason, socket.gaierror):
        return "github.com konnte nicht aufgelöst werden (DNS)"
    if isinstance(reason, ConnectionRefusedError):
        return "Verbindung abgelehnt (Firewall?)"
    if isinstance(reason, ConnectionResetError):
        return "Verbindung unterbrochen (Firewall oder Virenscanner?)"
    if isinstance(reason, PermissionError):
        return "Zugriff verweigert (Firewall blockiert die App?)"
    return f"{reason.__class__.__name__}: {reason}"[:200]


def fetch_latest(timeout: float = TIMEOUT_S) -> ReleaseInfo:
    """Neuestes Release von GitHub. Wirft UpdateError mit verständlicher Meldung."""
    try:
        with _open(_request(LATEST_API_URL, "application/vnd.github+json"), timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise UpdateError("Es ist noch keine Version veröffentlicht.") from exc
        if exc.code in (403, 429):
            raise UpdateError(
                "GitHub begrenzt gerade die Abfragen. Bitte später erneut versuchen."
            ) from exc
        raise UpdateError(f"GitHub antwortet mit Fehler {exc.code}.") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        log.warning("Update-Prüfung ohne Verbindung: %r", exc)
        raise UpdateError(
            "Keine Verbindung zu GitHub – bist du offline? Die App funktioniert trotzdem. "
            f"(Grund: {connection_reason(exc)})"
        ) from exc
    except ValueError as exc:
        raise UpdateError("Unerwartete Antwort von GitHub.") from exc

    if not isinstance(data, dict) or not isinstance(data.get("tag_name"), str):
        raise UpdateError("Unerwartete Antwort von GitHub.")
    assets = {
        a.get("name"): a.get("browser_download_url")
        for a in data.get("assets") or []
        if isinstance(a, dict)
    }
    return ReleaseInfo(
        version=data["tag_name"].lstrip("v"),
        notes=data.get("body") or "",
        published_at=data.get("published_at"),
        release_url=data.get("html_url") or RELEASES_PAGE_URL,
        asset_url=assets.get(ASSET_NAME),
        sha256_url=assets.get(CHECKSUM_NAME),
    )


# ---------------------------------------------------------------- Installierbarkeit


def exe_path() -> Path | None:
    """Pfad der laufenden exe – nur, wenn die App als exe läuft."""
    return Path(sys.executable).resolve() if FROZEN else None


def folder_writable(folder: Path) -> bool:
    """Echter Schreibtest (os.access ist unter Windows unzuverlässig, z. B. Program Files)."""
    try:
        with tempfile.NamedTemporaryFile(dir=folder, prefix=".dm-write-test-"):
            pass
        return True
    except OSError:
        return False


def install_blocker(exe: Path | None) -> str | None:
    """Grund, warum nicht per Knopf aktualisiert werden kann – oder None."""
    if exe is None:
        return "Automatisches Aktualisieren geht nur in der Windows-App (exe)."
    if not IS_WINDOWS:
        return "Automatisches Aktualisieren gibt es nur unter Windows."
    if not folder_writable(exe.parent):
        return (
            "Der Ordner der App ist nicht beschreibbar. Bitte im Browser herunterladen "
            "und die exe von Hand austauschen."
        )
    return None


# ---------------------------------------------------------------- Installation

Phase = Literal["idle", "downloading", "verifying", "restarting", "error"]


@dataclass
class InstallState:
    phase: Phase = "idle"
    version: str | None = None
    received: int = 0
    total: int | None = None
    message: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)

    def public(self) -> dict[str, Any]:
        out = asdict(self)
        out.pop("extra")
        return out


_state = InstallState()
_lock = threading.Lock()
_worker: threading.Thread | None = None
_exit_handler: Callable[[], None] | None = None


def set_exit_handler(handler: Callable[[], None] | None) -> None:
    """Von `app/desktop.py` gesetzt: beendet Fenster und Server wie beim normalen Schließen."""
    global _exit_handler
    _exit_handler = handler


def state() -> InstallState:
    return _state


def reset_state() -> None:
    """Nur für Tests."""
    global _state, _worker
    _state = InstallState()
    _worker = None


def _download(url: str, target: Path, on_progress: Callable[[int, int | None], None]) -> None:
    with _open(_request(url, "application/octet-stream"), DOWNLOAD_TIMEOUT_S) as resp:
        length = resp.headers.get("Content-Length")
        total = int(length) if length and length.isdigit() else None
        received = 0
        with target.open("wb") as fh:
            while chunk := resp.read(CHUNK):
                fh.write(chunk)
                received += len(chunk)
                on_progress(received, total)


def _fetch_checksum(url: str) -> str:
    with _open(_request(url, "text/plain"), TIMEOUT_S) as resp:
        text = resp.read().decode("utf-8", errors="replace").strip()
    token = text.split()[0].lower() if text else ""
    if not re.fullmatch(r"[0-9a-f]{64}", token):
        raise UpdateError("Die Prüfsummen-Datei des Releases ist ungültig.")
    return token


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(CHUNK):
            digest.update(chunk)
    return digest.hexdigest()


PYI_ENV_VARS = (
    "_MEIPASS2",
    "_PYI_APPLICATION_HOME_DIR",
    "_PYI_ARCHIVE_FILE",
    "_PYI_PARENT_PROCESS_LEVEL",
    "_PYI_SPLASH_IPC",
)
"""Variablen, mit denen ein PyInstaller-Starter Kindprozesse an seinen _MEI-Ordner bindet."""


def fresh_environment(env: dict[str, str] | None = None) -> dict[str, str]:
    """Umgebung für einen unabhängigen Neustart der exe (PyInstaller ≥ 6.9)."""
    clean = {k: v for k, v in (os.environ if env is None else env).items() if k not in PYI_ENV_VARS}
    clean["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
    return clean


def helper_script(exe: Path, new: Path, old: Path, pids: list[int]) -> str:
    """Batch-Skript für den Dateitausch. `ping` statt `timeout`: das bricht ohne Konsole ab."""
    image = exe.name
    lines = [
        "@echo off",
        "chcp 65001 >nul",
        "setlocal",
        # Neue exe ohne Erbe der alten starten: sonst sucht ihr PyInstaller-Starter die DLLs im
        # gelöschten _MEI-Ordner der alten Version („Failed to load Python DLL …“).
        'set "PYINSTALLER_RESET_ENVIRONMENT=1"',
        *(f'set "{name}="' for name in PYI_ENV_VARS),
        f'set "EXE={exe}"',
        f'set "NEW={new}"',
        f'set "OLD={old}"',
    ]
    for i, pid in enumerate(pids):
        lines += [
            f":wait{i}",
            f'tasklist /FI "PID eq {pid}" /NH 2>nul | find /I "{image}" >nul',
            f"if not errorlevel 1 ( ping -n 2 127.0.0.1 >nul & goto wait{i} )",
        ]
    lines += [
        "set /a tries=0",
        ":move",
        'move /Y "%EXE%" "%OLD%" >nul 2>&1',
        "if not errorlevel 1 goto swap",
        "set /a tries+=1",
        "if %tries% GEQ 60 goto fail",
        "ping -n 2 127.0.0.1 >nul",
        "goto move",
        ":swap",
        'move /Y "%NEW%" "%EXE%" >nul 2>&1',
        'if errorlevel 1 ( move /Y "%OLD%" "%EXE%" >nul 2>&1 & goto fail )',
        'start "" "%EXE%"',
        "ping -n 6 127.0.0.1 >nul",
        'del /F /Q "%OLD%" >nul 2>&1',
        "goto end",
        ":fail",
        'start "" "%EXE%"',
        ":end",
        '(goto) 2>nul & del "%~f0"',
    ]
    return "\r\n".join(lines) + "\r\n"


def _launch_helper(script: Path) -> None:
    """Startet das Skript losgelöst von der App (überlebt deren Ende)."""
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(
        subprocess, "CREATE_NEW_PROCESS_GROUP", 0
    )
    breakaway = 0x01000000  # CREATE_BREAKAWAY_FROM_JOB – PyInstaller-Starter nutzt evtl. einen Job
    cmd = ["cmd.exe", "/c", str(script)]
    env = fresh_environment()
    try:
        subprocess.Popen(cmd, creationflags=flags | breakaway, close_fds=True, env=env)
    except OSError:
        subprocess.Popen(cmd, creationflags=flags, close_fds=True, env=env)


def _request_exit() -> None:
    if _exit_handler is not None:
        _exit_handler()
    else:  # pragma: no cover – ohne Desktop-Start (sollte in der exe nicht vorkommen)
        os._exit(0)


def run_install(settings: Settings, release: ReleaseInfo, exe: Path) -> None:
    """Herunterladen, prüfen, Backup, Hilfsskript starten, App beenden. Setzt `_state`."""
    assert release.asset_url and release.sha256_url
    new = exe.with_name(f"{exe.stem}.new.exe")
    part = exe.with_name(f"{exe.stem}.new.exe.part")
    old = exe.with_name(f"{exe.stem}.old.exe")

    def progress(received: int, total: int | None) -> None:
        _state.received, _state.total = received, total

    try:
        expected = _fetch_checksum(release.sha256_url)
        _download(release.asset_url, part, progress)
        _state.phase = "verifying"
        if sha256_of(part) != expected:
            part.unlink(missing_ok=True)
            raise UpdateError("Prüfsumme stimmt nicht – Update abgebrochen, nichts geändert.")
        part.replace(new)
        backup_database(settings, "update")
        script = Path(tempfile.gettempdir()) / "dm-assistent-update.cmd"
        pids = [os.getpid()]
        parent = os.getppid()
        if parent and parent != os.getpid():
            pids.append(parent)  # PyInstaller-onefile: Starterprozess hält die exe-Datei
        script.write_text(helper_script(exe, new, old, pids), encoding="utf-8")
        _launch_helper(script)
    except UpdateError as exc:
        _state.phase, _state.message = "error", str(exc)
        return
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        log.exception("Update fehlgeschlagen")
        part.unlink(missing_ok=True)
        _state.phase = "error"
        _state.message = (
            f"Download fehlgeschlagen ({connection_reason(exc)}). Bitte erneut versuchen."
        )
        return

    _state.phase = "restarting"
    _state.message = "Update geladen – die App startet neu."
    log.info("Update auf %s vorbereitet, App beendet sich", release.version)
    # kurz warten, damit die Oberfläche „startet neu“ noch abholen kann
    threading.Timer(1.5, _request_exit).start()


def start_install(settings: Settings, release: ReleaseInfo, exe: Path) -> InstallState:
    """Startet die Installation im Hintergrund. UpdateError, wenn schon eine läuft."""
    global _state, _worker
    with _lock:
        if _state.phase in ("downloading", "verifying", "restarting"):
            raise UpdateError("Das Update läuft bereits.")
        _state = InstallState(phase="downloading", version=release.version)
        _worker = threading.Thread(
            target=run_install, args=(settings, release, exe), name="dm-update", daemon=True
        )
        _worker.start()
        return _state


def wait_for_worker(timeout: float = 10) -> None:
    """Nur für Tests."""
    if _worker is not None:
        _worker.join(timeout)


def cleanup_leftovers(exe: Path) -> None:
    """Beim Start: Reste eines früheren Updates entfernen."""
    for name in (f"{exe.stem}.old.exe", f"{exe.stem}.new.exe", f"{exe.stem}.new.exe.part"):
        with contextlib.suppress(OSError):
            exe.with_name(name).unlink(missing_ok=True)
