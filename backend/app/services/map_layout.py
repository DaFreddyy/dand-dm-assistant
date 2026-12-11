"""Kartenbau: Layout gebauter Karten lesen, anlegen und für die Spieleransicht filtern.

Für die Spieler gilt dasselbe wie beim Kartenbild: Was nicht aufgedeckt ist, verlässt den
Server nicht. Gefiltert wird je Feld (Mittelpunkt im aufgedeckten Bereich), dazu fallen
verborgene Objekte und DM-Beschriftungen weg, Geheimtüren werden zu Wänden und
verschlossene Türen zu Türen.
"""

import json

from app.models import GameMap, MapLayout
from app.schemas import LayoutData, LayoutIO, LayoutWall, PlayerLayout
from app.services.fog import is_visible

PLAYER_WALL_KIND = {"secret_door": "wall", "door_locked": "door"}


def load(layout: MapLayout) -> LayoutData:
    return LayoutData.model_validate(json.loads(layout.data))


def dump(data: LayoutData) -> str:
    return data.model_dump_json(exclude_defaults=False)


def to_io(layout: MapLayout) -> LayoutIO:
    return LayoutIO(cols=layout.cols, rows=layout.rows, data=load(layout), revision=layout.revision)


def initial_data(cols: int, rows: int, fill: str | None) -> LayoutData:
    if not fill:
        return LayoutData()
    return LayoutData(palette=[fill], terrain=[0] * (cols * rows))


def frac(game_map: GameMap, cols: int, rows: int, col: float, row: float) -> tuple[float, float]:
    """Feldkoordinate (auch Bruchteile, z. B. Feldmitte) → Anteil an Kartenbreite/-höhe (0–1).

    Gebaute Karten füllen das ganze Bild (Feld = 1/cols). Liegt das Layout über einer Bildkarte,
    zählen Raster-Versatz und Feldgröße des Bilds – so passen Nebel und Aufgedecktes zum Bild.
    """
    g, w, h = game_map.grid_size_px, game_map.width, game_map.height
    if game_map.media is not None and g and w and h:
        return (game_map.grid_offset_x + col * g) / w, (game_map.grid_offset_y + row * g) / h
    return col / cols, row / rows


def _cell_visible(game_map: GameMap, cols: int, rows: int, col: float, row: float) -> bool:
    return is_visible(game_map, *frac(game_map, cols, rows, col + 0.5, row + 0.5))


def overlay_size(game_map: GameMap) -> tuple[int, int]:
    """Ganze Felder, die auf das Bild einer Bildkarte passen (Raster der Karte)."""
    g = game_map.grid_size_px or 0
    if game_map.media is None or g <= 0:
        return 0, 0
    cols = ((game_map.width or 0) - game_map.grid_offset_x) // g
    rows = ((game_map.height or 0) - game_map.grid_offset_y) // g
    return max(0, cols), max(0, rows)


def _unit_walls(wall: LayoutWall) -> list[tuple[int, int, int, int]]:
    """Wand in Teilstücke von einem Feld Länge zerlegen (für die Sichtbarkeit je Feld)."""
    n = max(abs(wall.x2 - wall.x1), abs(wall.y2 - wall.y1))
    sx = (wall.x2 > wall.x1) - (wall.x2 < wall.x1)
    sy = (wall.y2 > wall.y1) - (wall.y2 < wall.y1)
    return [
        (wall.x1 + i * sx, wall.y1 + i * sy, wall.x1 + (i + 1) * sx, wall.y1 + (i + 1) * sy)
        for i in range(n)
    ]


def _wall_visible(game_map: GameMap, cols: int, rows: int, seg: tuple[int, int, int, int]):
    """Sichtbar, wenn eines der angrenzenden Felder aufgedeckt ist."""
    x1, y1, x2, y2 = seg
    mx, my = (x1 + x2) / 2, (y1 + y2) / 2
    if x1 == x2:  # senkrecht: Felder links und rechts
        cells = [(mx - 1, my - 0.5), (mx, my - 0.5)]
    elif y1 == y2:  # waagerecht: Felder oben und unten
        cells = [(mx - 0.5, my - 1), (mx - 0.5, my)]
    else:  # diagonal: das Feld, das sie schneidet
        cells = [(mx - 0.5, my - 0.5)]
    return any(
        0 <= c < cols and 0 <= r < rows and _cell_visible(game_map, cols, rows, c, r)
        for c, r in cells
    )


def to_player(game_map: GameMap) -> PlayerLayout | None:
    layout = game_map.layout
    if layout is None:
        return None
    data = load(layout)
    cols, rows = layout.cols, layout.rows
    fog = game_map.fog_enabled

    def visible(col: float, row: float) -> bool:
        return not fog or _cell_visible(game_map, cols, rows, col, row)

    terrain = list(data.terrain)
    if fog and terrain:
        for i in range(len(terrain)):
            if not visible(i % cols, i // cols):
                terrain[i] = -1

    walls: list[LayoutWall] = []
    for w in data.walls:
        kind = PLAYER_WALL_KIND.get(w.kind, w.kind)
        if not fog:
            walls.append(w.model_copy(update={"kind": kind}))
            continue
        for n, seg in enumerate(_unit_walls(w)):
            if _wall_visible(game_map, cols, rows, seg):
                x1, y1, x2, y2 = seg
                walls.append(
                    LayoutWall(id=f"{w.id}-{n}"[:40], x1=x1, y1=y1, x2=x2, y2=y2, kind=kind)
                )

    objects = [
        o.model_copy(update={"label": None})
        for o in data.objects
        if not o.hidden and visible(o.col + o.w / 2 - 0.5, o.row + o.h / 2 - 0.5)
    ]
    labels = [lb for lb in data.labels if not lb.dm_only and visible(lb.col, lb.row)]
    return PlayerLayout(
        cols=cols,
        rows=rows,
        data=LayoutData(
            palette=data.palette, terrain=terrain, walls=walls, objects=objects, labels=labels
        ),
    )
