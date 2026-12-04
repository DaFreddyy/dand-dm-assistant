"""Fog of War serverseitig: Die Spieleransicht bekommt ein Bild, in dem alles
Nicht-Aufgedeckte schon schwarz ist. Verdeckte Kartenteile verlassen den Server nie.
"""

import hashlib
from pathlib import Path

from PIL import Image

from app.config import Settings
from app.models import GameMap
from app.services.media import variant_path

MAX_SIDE = 4096  # Spieleransicht braucht keine 20k-Pixel – hält Erzeugung schnell


def fog_version(game_map: GameMap) -> str:
    """Ändert sich, sobald sich Bild, Nebel-Einstellung oder aufgedeckte Bereiche ändern."""
    if game_map.media is not None:
        source = game_map.media.sha256
    else:  # gebaute Karte: Layout-Stand zählt (Spieler laden das gefilterte Layout neu)
        source = f"layout{game_map.layout.revision if game_map.layout else 0}"
    parts = [source, str(game_map.fog_enabled)]
    parts += [f"{r.x1:.4f},{r.y1:.4f},{r.x2:.4f},{r.y2:.4f}" for r in game_map.reveals]
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:16]


def is_visible(game_map: GameMap, x: float, y: float) -> bool:
    if not game_map.fog_enabled:
        return True
    return any(r.x1 <= x <= r.x2 and r.y1 <= y <= r.y2 for r in game_map.reveals)


def player_image(settings: Settings, game_map: GameMap) -> Path:
    """Liefert (und cached) das Spielerbild der Karte."""
    version = fog_version(game_map)
    cache_dir = settings.data_dir / "cache" / "player"
    cache_dir.mkdir(parents=True, exist_ok=True)
    target = cache_dir / f"map{game_map.id}_{version}.webp"
    if target.exists():
        return target

    # alte Versionen dieser Karte aufräumen
    for old in cache_dir.glob(f"map{game_map.id}_*.webp"):
        old.unlink(missing_ok=True)

    media = game_map.media
    if media is None:
        # gebaute Karte: schwarzer Hintergrund, das (gefilterte) Layout zeichnet die Ansicht
        img = Image.new("RGB", (max(1, game_map.width or 1), max(1, game_map.height or 1)))
        img.thumbnail((MAX_SIDE, MAX_SIDE))
        img.save(target, "WEBP", quality=85)
        return target
    with Image.open(variant_path(settings, media.sha256, media.ext, "original")) as src:
        img = src.convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)

    if game_map.fog_enabled:
        w, h = img.size
        out = Image.new("RGB", img.size, (0, 0, 0))
        for r in game_map.reveals:
            box = (int(r.x1 * w), int(r.y1 * h), int(round(r.x2 * w)), int(round(r.y2 * h)))
            if box[2] > box[0] and box[3] > box[1]:
                out.paste(img.crop(box), box[:2])
        img = out

    img.save(target, "WEBP", quality=85)
    return target


def merge_cells(cells: set[tuple[int, int]]) -> list[tuple[int, int, int, int]]:
    """Felder zu Rechtecken (c0, r0, c1, r1 inklusive): erst Läufe je Zeile, dann gleiche Läufe
    in den folgenden Zeilen anhängen. Genügt für Sichtbereiche (wenige hundert Rechtecke)."""
    runs: dict[int, list[tuple[int, int]]] = {}
    for r in sorted({r for _, r in cells}):
        cs = sorted(c for c, rr in cells if rr == r)
        row_runs: list[tuple[int, int]] = []
        for c in cs:
            if row_runs and row_runs[-1][1] == c - 1:
                row_runs[-1] = (row_runs[-1][0], c)
            else:
                row_runs.append((c, c))
        runs[r] = row_runs
    rects: list[tuple[int, int, int, int]] = []
    open_rects: dict[tuple[int, int], int] = {}  # Lauf → Startzeile, solange er weitergeht
    last_row = None
    for r in sorted(runs):
        current = set(runs[r])
        continues = last_row is not None and r == last_row + 1
        for span, start in list(open_rects.items()):
            if not continues or span not in current:
                rects.append((span[0], start, span[1], last_row))
                del open_rects[span]
        for span in current:
            open_rects.setdefault(span, r)
        last_row = r
    for span, start in open_rects.items():
        rects.append((span[0], start, span[1], last_row))
    return rects
