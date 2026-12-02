"""Desktop-Start (Einstiegspunkt der exe): Server im Hintergrund + eigenes App-Fenster.

- Kein Terminal, keine Kommandozeile: Doppelklick genügt.
- Fenster schließen → Server wird sauber beendet.
- Läuft der DM-Assistent schon, öffnet ein zweiter Start nur ein weiteres Fenster darauf.
- Ohne pywebview (oder wenn das Fenster nicht startet) wird der Standardbrowser geöffnet.
"""

import argparse
import json
import logging
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

import uvicorn

from app.config import APP_NAME, FROZEN, Settings, get_settings
from app.services import updates

log = logging.getLogger("dm.desktop")


def _setup_logging(settings: Settings) -> None:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    handlers: list[logging.Handler] = [logging.FileHandler(settings.log_path, encoding="utf-8")]
    if sys.stderr is not None:  # in der exe (ohne Konsole) gibt es kein stderr
        handlers.append(logging.StreamHandler())
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        handlers=handlers,
        force=True,
    )


def _is_our_server(host: str, port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://{host}:{port}/api/health", timeout=1) as resp:
            return json.load(resp).get("status") == "ok"
    except Exception:
        return False


def _port_free(host: str, port: int) -> bool:
    with socket.socket() as s:
        try:
            s.bind((host, port))
            return True
        except OSError:
            return False


def _free_port(host: str) -> int:
    with socket.socket() as s:
        s.bind((host, 0))
        return s.getsockname()[1]


def start_server(settings: Settings) -> tuple[uvicorn.Server | None, str]:
    """Startet den Server in einem Thread. Liefert (Server oder None, URL)."""
    host, port = settings.host, settings.port
    if _is_our_server(host, port):
        log.info("DM-Assistent läuft bereits auf Port %s – nutze die laufende Instanz", port)
        return None, f"http://{host}:{port}"
    if not _port_free(host, port):
        port = _free_port(host)
        log.info("Port %s belegt, weiche auf %s aus", settings.port, port)
        settings = settings.model_copy(update={"port": port})

    from app.main import create_app  # erst hier importieren: Logging ist dann eingerichtet

    config = uvicorn.Config(
        create_app(settings), host=host, port=port, log_config=None, access_log=False
    )
    server = uvicorn.Server(config)
    updates.set_exit_handler(lambda: _shutdown(server))
    threading.Thread(target=server.run, name="uvicorn", daemon=True).start()

    deadline = time.monotonic() + 30
    while not server.started:
        if time.monotonic() > deadline or not threading.main_thread().is_alive():
            raise RuntimeError("Server ist nicht gestartet – siehe Logdatei")
        time.sleep(0.05)
    url = f"http://{host}:{port}"
    log.info("Server läuft auf %s, Daten in %s", url, settings.data_dir)
    return server, url


def _shutdown(server: uvicorn.Server) -> None:
    """Wie das normale Schließen: Fenster zu → `main` beendet den Server (für das Update)."""
    try:
        import webview

        for window in list(webview.windows):
            window.destroy()
    except Exception:
        log.debug("Keine Fenster zu schließen", exc_info=True)
    server.should_exit = True


class DesktopApi:
    """Aus dem Frontend aufrufbar als window.pywebview.api.<methode>()."""

    def __init__(self, url: str) -> None:
        self._url = url
        self._presentation = None

    def open_presentation(self) -> bool:
        """Zweites Fenster für Beamer/TV/zweiten Monitor – zeigt nur die Spieleransicht."""
        import webview

        if self._presentation is not None:
            try:
                self._presentation.show()
                self._presentation.restore()
                return True
            except Exception:
                self._presentation = None
        self._presentation = webview.create_window(
            f"{APP_NAME} – Spieleransicht", f"{self._url}/praesentation", width=1280, height=800
        )
        self._presentation.events.closed += self._on_presentation_closed
        return True

    def choose_folder(self) -> str | None:
        """Ordner-Dialog von Windows (z. B. für den Backup-Ordner); None = abgebrochen."""
        import webview

        if not webview.windows:
            return None
        picked = webview.windows[0].create_file_dialog(webview.FOLDER_DIALOG)
        if not picked:
            return None
        return picked[0] if isinstance(picked, (list, tuple)) else str(picked)

    def _on_presentation_closed(self) -> None:
        self._presentation = None


def open_window(url: str, settings: Settings) -> bool:
    """Öffnet das App-Fenster und blockiert, bis es geschlossen wird. False = nicht möglich."""
    try:
        import webview
    except ImportError:
        return False
    try:
        webview.settings["ALLOW_DOWNLOADS"] = True  # „Sicherung herunterladen“ im App-Fenster
        main_window = webview.create_window(
            APP_NAME, url, width=1440, height=900, min_size=(1000, 650), js_api=DesktopApi(url)
        )
        # Hauptfenster zu → alles beenden (auch ein offenes Präsentationsfenster)
        main_window.events.closed += lambda: [w.destroy() for w in webview.windows[1:]]
        # private_mode=False: UI-Einstellungen (Tabs, Design) bleiben zwischen Starts erhalten
        webview.start(private_mode=False, storage_path=str(settings.data_dir / "webview"))
        return True
    except Exception:
        log.exception("App-Fenster konnte nicht geöffnet werden – weiche auf Browser aus")
        return False


def main() -> None:
    parser = argparse.ArgumentParser(description=f"{APP_NAME} starten")
    parser.add_argument("--browser", action="store_true", help="im Browser statt im App-Fenster")
    args = parser.parse_args()

    settings = get_settings()
    _setup_logging(settings)
    if FROZEN:
        updates.cleanup_leftovers(updates.exe_path() or Path(sys.executable))
    try:
        server, url = start_server(settings)
    except Exception:
        log.exception("Start fehlgeschlagen")
        raise

    if not args.browser and open_window(url, settings):
        if server is not None:
            server.should_exit = True
        return

    # Fallback: Standardbrowser; Server läuft weiter, bis der Prozess beendet wird
    webbrowser.open(url)
    if server is None:
        return
    try:
        while not server.should_exit:
            time.sleep(0.5)
    except KeyboardInterrupt:
        server.should_exit = True


if __name__ == "__main__":
    main()
