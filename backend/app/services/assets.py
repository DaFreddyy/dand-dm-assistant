"""Eigene Grafiken für den Kartenbau: PNG/WebP/JPG-Dateien in einem lokalen Ordner.

Die Grafiken (z. B. gekaufte Tilesets) liegen nie in der Datenbank, nie in der exe und nie im
Repo – nur auf dem Rechner des DM (Standard: `<Datenordner>/grafiken`, abweichend wählbar).
Im Layout steht nur die Kennung `asset_<hash>` (aus dem Pfad relativ zum Ordner); auf einem
anderen Rechner mit gleichem Ordnerinhalt passen die Karten deshalb weiter.
"""

import hashlib
import json
import logging
import re
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from app.config import Settings

log = logging.getLogger("dm.assets")

IMAGE_TYPES: dict[str, str] = {
    ".png": "image/png",
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}
ID_PREFIX = "asset_"
DEFAULT_CELL_PX = 200  # übliche Auflösung gekaufter Tilesets: 200 px je Feld (1,5 m)
MAX_ASSETS = 5000
MAX_CELLS = 20
DEFAULT_CATEGORY = "Eigene Grafiken"
# „Tisch lang_2x1.png“, „Teppich (3x2).webp“, „baum-4x4.png“ → feste Größe in Feldern
SIZE_RE = re.compile(r"[\s_\-(\[]*(\d{1,2})\s*[x×]\s*(\d{1,2})[)\]]?$", re.IGNORECASE)

README_NAME = "LIESMICH.txt"
README_TEXT = """Eigene Grafiken für den DM-Assistenten
======================================

Lege hier PNG-, WebP- oder JPG-Dateien ab, z. B. gekaufte Tilesets oder eigene
Zeichnungen (am besten mit durchsichtigem Hintergrund). Sie erscheinen im Kartenbau
unter Werkzeug „Gegenstand“ → „Eigene Grafiken“ und lassen sich wie die
mitgelieferten Gegenstände setzen, drehen und verbergen.

Unterordner werden zu eigenen Gruppen (z. B. „Möbel“, „Pflanzen“).

Größe in Feldern:
  - steht sie im Dateinamen, gilt sie: „Tisch_2x1.png“, „Teppich (3x2).webp“
  - sonst rechnet die App aus der Bildgröße (Standard: 200 Pixel = 1 Feld,
    einstellbar in der App)

Nach Änderungen im Kartenbau auf „Neu einlesen“ klicken.

Hinweis: Eigene Grafiken haben keine Regelwirkung (keine Deckung, kein Hindernis).
Für Deckung oder Wände die mitgelieferten Gegenstände bzw. Wandarten verwenden.

Lizenzen: Nur Grafiken verwenden, die du nutzen darfst. Die Dateien bleiben auf
diesem Rechner – der Komplett-Export nimmt sie auf Wunsch mit.
"""


@dataclass
class Asset:
    id: str
    name: str
    category: str
    path: str  # relativ zum Ordner, immer mit "/"
    w: int
    h: int


def _config_file(settings: Settings) -> Path:
    return settings.data_dir / "grafiken.json"


def _config(settings: Settings) -> dict:
    try:
        data = json.loads(_config_file(settings).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def custom_folder(settings: Settings) -> Path | None:
    """Vom DM gewählter Grafikordner oder None (= Standardordner)."""
    folder = _config(settings).get("folder")
    return Path(folder) if isinstance(folder, str) and folder.strip() else None


def cell_px(settings: Settings) -> int:
    value = _config(settings).get("cell_px")
    return value if isinstance(value, int) and 10 <= value <= 2000 else DEFAULT_CELL_PX


def save_config(settings: Settings, folder: Path | None, px: int) -> None:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    payload = {"folder": str(folder) if folder else None, "cell_px": px}
    _config_file(settings).write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")


def asset_root(settings: Settings) -> Path:
    return custom_folder(settings) or settings.asset_dir


def ensure_default_folder(settings: Settings) -> None:
    """Legt den Standardordner mit Anleitung an (nur beim allerersten Mal)."""
    root = settings.asset_dir
    if root.exists():
        return
    root.mkdir(parents=True, exist_ok=True)
    (root / README_NAME).write_text(README_TEXT, encoding="utf-8")


def asset_id(rel_path: str) -> str:
    digest = hashlib.sha1(rel_path.casefold().encode("utf-8")).hexdigest()[:16]
    return f"{ID_PREFIX}{digest}"


def _cells(px: int, per_cell: int) -> int:
    return max(1, min(MAX_CELLS, round(px / per_cell)))


def _name_and_size(stem: str) -> tuple[str, tuple[int, int] | None]:
    m = SIZE_RE.search(stem)
    size = None
    if m and 1 <= int(m.group(1)) <= MAX_CELLS and 1 <= int(m.group(2)) <= MAX_CELLS:
        size = (int(m.group(1)), int(m.group(2)))
        stem = stem[: m.start()]
    name = re.sub(r"[_]+", " ", stem).strip(" -") or "Grafik"
    return name[:80], size


def scan(root: Path, per_cell: int) -> list[Asset]:
    """Alle Grafiken im Ordner (auch in Unterordnern), sortiert nach Gruppe und Name."""
    if not root.is_dir():
        return []
    found: list[Asset] = []
    for file in sorted(root.rglob("*")):
        if len(found) >= MAX_ASSETS:
            log.warning("Mehr als %s Grafiken – der Rest wird ignoriert", MAX_ASSETS)
            break
        if file.suffix.lower() not in IMAGE_TYPES or not file.is_file():
            continue
        rel = file.relative_to(root)
        if any(part.startswith(".") for part in rel.parts):
            continue
        name, size = _name_and_size(file.stem)
        if size is None:
            try:
                with Image.open(file) as img:
                    width, height = img.size
            except (OSError, UnidentifiedImageError):
                continue
            size = (_cells(width, per_cell), _cells(height, per_cell))
        rel_path = rel.as_posix()
        category = rel.parts[0] if len(rel.parts) > 1 else DEFAULT_CATEGORY
        found.append(Asset(asset_id(rel_path), name, category, rel_path, *size))
    found.sort(
        key=lambda a: (a.category != DEFAULT_CATEGORY, a.category.casefold(), a.name.casefold())
    )
    return found


def resolve(root: Path, rel_path: str) -> Path | None:
    """Sicherer Zugriff: nur Bilddateien innerhalb des Grafikordners."""
    try:
        base = root.resolve()
        candidate = (base / rel_path).resolve()
    except (OSError, ValueError):
        return None
    if not candidate.is_relative_to(base) or candidate == base:
        return None
    if candidate.suffix.lower() not in IMAGE_TYPES or not candidate.is_file():
        return None
    return candidate
