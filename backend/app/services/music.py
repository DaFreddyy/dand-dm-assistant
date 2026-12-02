"""Stimmungsmusik: Musikordner einlesen. Jeder Unterordner ist eine Stimmung (Kampf, Taverne …).

Die Musik liegt nie in der Datenbank und nie in der exe, sondern in einem normalen Ordner
auf dem Rechner des DM (Standard: `<Datenordner>/musik`, abweichend in der App wählbar).
"""

import json
import logging
import os
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path

from app.config import Settings

log = logging.getLogger("dm.music")

# Formate, die Edge WebView2/Chromium ohne Zusatzsoftware abspielt
AUDIO_TYPES: dict[str, str] = {
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".oga": "audio/ogg",
    ".opus": "audio/ogg",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".wav": "audio/wav",
    ".flac": "audio/flac",
    ".webm": "audio/webm",
}

# Werden im Standardordner beim ersten Aufruf angelegt und stehen in dieser Reihenfolge vorn
DEFAULT_MOODS = ("Kampf", "Bosskampf", "Taverne", "Stadt", "Wildnis", "Dungeon", "Spannung", "Rast")

README_NAME = "LIESMICH.txt"
README_TEXT = """Stimmungsmusik für den DM-Assistenten
=====================================

Jeder Unterordner hier ist eine Stimmung (Kampf, Taverne, Dungeon …).
Lege Musikdateien (MP3, OGG, Opus, M4A, WAV, FLAC) in den passenden Ordner –
auch Unterordner darin werden gelesen. Eigene Stimmungen = neuer Ordner.

In der App: Seitenleiste → „Musik“ → „Neu einlesen“.
Tastenkürzel: Alt+M Start/Pause · Alt+1 … Alt+9 Stimmung · Alt+0 ausblenden ·
Alt+. nächster Titel · Alt+↑/Alt+↓ Lautstärke

Lizenzen: Nur Musik verwenden, die du nutzen darfst (z. B. CC0/gemeinfrei
oder selbst gekauft). Am besten die Lizenz als Textdatei neben die Tracks legen.
"""


@dataclass
class MusicTrack:
    path: str  # relativ zum Musikordner, immer mit "/" getrennt
    title: str


@dataclass
class MusicMood:
    name: str
    tracks: list[MusicTrack] = field(default_factory=list)


def _config_file(settings: Settings) -> Path:
    return settings.data_dir / "musik.json"


def custom_folder(settings: Settings) -> Path | None:
    """Vom DM gewählter Musikordner oder None (= Standardordner)."""
    try:
        data = json.loads(_config_file(settings).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    folder = data.get("folder") if isinstance(data, dict) else None
    return Path(folder) if isinstance(folder, str) and folder.strip() else None


def set_custom_folder(settings: Settings, folder: Path | None) -> None:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    payload = {"folder": str(folder) if folder else None}
    _config_file(settings).write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")


def music_root(settings: Settings) -> Path:
    return custom_folder(settings) or settings.music_dir


def ensure_default_folder(settings: Settings) -> None:
    """Legt den Standardordner mit den Stimmungsordnern an (nur beim allerersten Mal)."""
    root = settings.music_dir
    if root.exists():
        return
    for mood in DEFAULT_MOODS:
        (root / mood).mkdir(parents=True, exist_ok=True)
    (root / README_NAME).write_text(README_TEXT, encoding="utf-8")


def _visible(name: str) -> bool:
    return not name.startswith(".")  # versteckte Ordner/Dateien (.git, ._macos …)


def _title(file: Path) -> str:
    return file.stem.replace("_", " ").strip() or file.name


def scan(root: Path) -> list[MusicMood]:
    """Stimmungen (Unterordner) mit ihren Tracks. Bekannte Stimmungen zuerst, Rest alphabetisch."""
    if not root.is_dir():
        return []
    moods: list[MusicMood] = []
    for folder in root.iterdir():
        if not folder.is_dir() or not _visible(folder.name):
            continue
        tracks = [
            MusicTrack(path=file.relative_to(root).as_posix(), title=_title(file))
            for file in folder.rglob("*")
            if file.is_file()
            and file.suffix.lower() in AUDIO_TYPES
            and all(_visible(p) for p in file.relative_to(folder).parts)
        ]
        tracks.sort(key=lambda t: t.path.casefold())
        moods.append(MusicMood(name=folder.name, tracks=tracks))

    order = {name.casefold(): i for i, name in enumerate(DEFAULT_MOODS)}
    moods.sort(key=lambda m: (order.get(m.name.casefold(), len(order)), m.name.casefold()))
    return moods


def resolve_track(root: Path, rel_path: str) -> Path | None:
    """Sicherer Zugriff auf eine Musikdatei: nur Audiodateien innerhalb des Musikordners."""
    try:
        base = root.resolve()
        candidate = (base / rel_path).resolve()
    except (OSError, ValueError):
        return None
    if not candidate.is_relative_to(base) or candidate == base:
        return None
    if candidate.suffix.lower() not in AUDIO_TYPES or not candidate.is_file():
        return None
    return candidate


def open_in_file_manager(folder: Path) -> None:  # pragma: no cover - startet Explorer/Finder
    if sys.platform == "win32":
        os.startfile(folder)  # type: ignore[attr-defined]
    elif sys.platform == "darwin":
        subprocess.Popen(["open", str(folder)])
    else:
        subprocess.Popen(["xdg-open", str(folder)])
