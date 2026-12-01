"""Startbefehl: `uv run dm-assistant` startet die App lokal und öffnet den Browser."""

import argparse
import threading
import webbrowser

import uvicorn

from app.config import get_settings


def main() -> None:
    parser = argparse.ArgumentParser(description="D&D DM-Assistent starten")
    parser.add_argument("--no-browser", action="store_true", help="Browser nicht öffnen")
    parser.add_argument("--reload", action="store_true", help="Entwicklungsmodus")
    args = parser.parse_args()

    settings = get_settings()
    url = f"http://{settings.host}:{settings.port}"
    if not args.no_browser:
        threading.Timer(1.5, webbrowser.open, args=[url]).start()
    print(f"DM-Assistent läuft auf {url}  (Daten: {settings.data_dir})")
    uvicorn.run(
        "app.main:create_app",
        factory=True,
        host=settings.host,
        port=settings.port,
        reload=args.reload,
    )


if __name__ == "__main__":
    main()
