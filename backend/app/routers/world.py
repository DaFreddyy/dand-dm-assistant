"""Phase 3: Orte (Baum), Karten, Pins und aufgedeckte Bereiche."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import (
    NPC,
    GameMap,
    Location,
    LocationNPC,
    LocationSecret,
    MapLayout,
    MapPin,
    MapReveal,
    MapStamp,
    Media,
)
from app.models.base import utcnow
from app.models.world import BUILT_CELL_PX
from app.routers.campaigns import get_campaign_or_404
from app.schemas import (
    LAYOUT_MAX,
    BuiltMapCreate,
    FloorCreate,
    FloorRef,
    LayoutData,
    LayoutIO,
    LocationCreate,
    LocationOut,
    LocationUpdate,
    MapCreate,
    MapOut,
    MapPinIO,
    MapUpdate,
    RevealCells,
    RevealIO,
    StampIn,
    StampOut,
    StampUpdate,
)
from app.services import crud, map_layout
from app.services import fog as fog_svc
from app.services.fog import is_visible

router = APIRouter(tags=["world"])
UNPROCESSABLE = status.HTTP_422_UNPROCESSABLE_CONTENT


def check_ref(session: Session, model, campaign_id: int, obj_id: int | None, label: str) -> None:
    if obj_id is None:
        return
    obj = session.get(model, obj_id)
    if obj is None or obj.campaign_id != campaign_id or obj.deleted_at is not None:
        raise HTTPException(UNPROCESSABLE, f"{label} nicht gefunden")


# ------------------------------------------------------------------ Orte


def _check_parent(session: Session, loc: Location | None, campaign_id: int, parent_id) -> None:
    """Elternort muss existieren und darf kein eigener Unterort sein (keine Zyklen)."""
    if parent_id is None:
        return
    check_ref(session, Location, campaign_id, parent_id, "Übergeordneter Ort")
    if loc is None:
        return
    current = session.get(Location, parent_id)
    seen: set[int] = set()
    while current is not None and current.id not in seen:
        if current.id == loc.id:
            raise HTTPException(UNPROCESSABLE, "Ein Ort kann nicht in sich selbst liegen")
        seen.add(current.id)
        current = session.get(Location, current.parent_id) if current.parent_id else None


def _set_secrets(loc: Location, secrets: list[dict]) -> None:
    loc.secrets = [LocationSecret(sort_order=i, **s) for i, s in enumerate(secrets)]


def _set_npcs(session: Session, loc: Location, campaign_id: int, npcs: list[dict]) -> None:
    """NSC, die man hier antrifft – nur aus derselben Kampagne."""
    for entry in npcs:
        check_ref(session, NPC, campaign_id, entry["npc_id"], "NPC")
    loc.npcs = [LocationNPC(sort_order=i, **e) for i, e in enumerate(npcs)]


@router.get("/api/campaigns/{campaign_id}/locations", response_model=list[LocationOut])
def list_locations(campaign_id: int, session: Session = Depends(get_session)) -> list[Location]:
    """Alle Orte flach – der Baum wird im Frontend über parent_id aufgebaut."""
    get_campaign_or_404(campaign_id, session)
    stmt = (
        select(Location)
        .where(Location.campaign_id == campaign_id, Location.deleted_at.is_(None))
        .order_by(Location.sort_order, func.lower(Location.name))
    )
    return list(session.scalars(stmt))


@router.post(
    "/api/campaigns/{campaign_id}/locations",
    response_model=LocationOut,
    status_code=status.HTTP_201_CREATED,
)
def create_location(
    campaign_id: int, body: LocationCreate, session: Session = Depends(get_session)
) -> Location:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    secrets = values.pop("secrets")
    npcs = values.pop("npcs")
    _check_parent(session, None, campaign_id, values["parent_id"])
    loc = Location(campaign_id=campaign_id, **values)
    _set_secrets(loc, secrets)
    _set_npcs(session, loc, campaign_id, npcs)
    session.add(loc)
    session.commit()
    return loc


@router.get("/api/locations/{location_id}", response_model=LocationOut)
def get_location(location_id: int, session: Session = Depends(get_session)) -> Location:
    return crud.get_or_404(session, Location, location_id)


@router.patch("/api/locations/{location_id}", response_model=LocationOut)
def update_location(
    location_id: int, body: LocationUpdate, session: Session = Depends(get_session)
) -> Location:
    loc = crud.get_or_404(session, Location, location_id)
    values = crud.patch_values(
        body, {"name", "type", "sort_order", "known_to_players", "secrets", "npcs"}
    )
    if "parent_id" in values:
        _check_parent(session, loc, loc.campaign_id, values["parent_id"])
    if "secrets" in values:
        _set_secrets(loc, values.pop("secrets"))
    if "npcs" in values:
        _set_npcs(session, loc, loc.campaign_id, values.pop("npcs"))
    crud.apply(loc, values)
    session.commit()
    return loc


@router.delete("/api/locations/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_location(location_id: int, session: Session = Depends(get_session)) -> None:
    """Papierkorb. Unterorte bleiben erhalten und hängen dann an der obersten Ebene."""
    loc = crud.get_or_404(session, Location, location_id)
    crud.soft_delete(session, loc)


@router.post("/api/locations/{location_id}/restore", response_model=LocationOut)
def restore_location(location_id: int, session: Session = Depends(get_session)) -> Location:
    loc = crud.get_or_404(session, Location, location_id, deleted=True)
    crud.restore(session, loc)
    return loc


# ------------------------------------------------------------------ Karten


def _check_map_media(session: Session, campaign_id: int, media_id: int) -> None:
    media = session.get(Media, media_id)
    if media is None or media.campaign_id != campaign_id or media.deleted_at is not None:
        raise HTTPException(UNPROCESSABLE, "Kartenbild nicht gefunden")


@router.get("/api/campaigns/{campaign_id}/maps", response_model=list[MapOut])
def list_maps(
    campaign_id: int, location_id: int | None = None, session: Session = Depends(get_session)
) -> list[GameMap]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(GameMap).where(GameMap.campaign_id == campaign_id, GameMap.deleted_at.is_(None))
    if location_id is not None:
        stmt = stmt.where(GameMap.location_id == location_id)
    return list(session.scalars(stmt.order_by(func.lower(GameMap.name))))


@router.post(
    "/api/campaigns/{campaign_id}/maps", response_model=MapOut, status_code=status.HTTP_201_CREATED
)
def create_map(
    campaign_id: int, body: MapCreate, session: Session = Depends(get_session)
) -> GameMap:
    get_campaign_or_404(campaign_id, session)
    _check_map_media(session, campaign_id, body.media_id)
    check_ref(session, Location, campaign_id, body.location_id, "Ort")
    game_map = GameMap(campaign_id=campaign_id, **body.model_dump())
    session.add(game_map)
    session.commit()
    return game_map


@router.get("/api/maps/{map_id}", response_model=MapOut)
def get_map(map_id: int, session: Session = Depends(get_session)) -> GameMap:
    return crud.get_or_404(session, GameMap, map_id)


@router.patch("/api/maps/{map_id}", response_model=MapOut)
def update_map(map_id: int, body: MapUpdate, session: Session = Depends(get_session)) -> GameMap:
    game_map = crud.get_or_404(session, GameMap, map_id)
    values = crud.patch_values(
        body, {"name", "kind", "grid_offset_x", "grid_offset_y", "show_grid", "fog_enabled"}
    )
    if "location_id" in values:
        check_ref(session, Location, game_map.campaign_id, values["location_id"], "Ort")
    if game_map.layout is not None:  # gebaute Karte: Raster liegt fest
        for key in ("grid_size_px", "grid_offset_x", "grid_offset_y"):
            values.pop(key, None)
    crud.apply(game_map, values)
    session.commit()
    return game_map


# ------------------------------------------------------------------ Kartenbau


@router.post(
    "/api/campaigns/{campaign_id}/maps/built",
    response_model=MapOut,
    status_code=status.HTTP_201_CREATED,
)
def create_built_map(
    campaign_id: int, body: BuiltMapCreate, session: Session = Depends(get_session)
) -> GameMap:
    """Neue gebaute Karte (ohne Bild) – leer, mit Start-Untergrund oder fertigem Layout."""
    get_campaign_or_404(campaign_id, session)
    check_ref(session, Location, campaign_id, body.location_id, "Ort")
    data = body.data or map_layout.initial_data(body.cols, body.rows, body.fill)
    LayoutIO(cols=body.cols, rows=body.rows, data=data)  # Größe/Wände prüfen
    game_map = GameMap(
        campaign_id=campaign_id,
        location_id=body.location_id,
        name=body.name,
        kind="battlemap",
        grid_size_px=BUILT_CELL_PX,
        show_grid=True,
        fog_enabled=body.fog_enabled,
        layout=MapLayout(cols=body.cols, rows=body.rows, data=map_layout.dump(data)),
    )
    session.add(game_map)
    session.commit()
    return game_map


def _building(session: Session, game_map: GameMap) -> tuple[GameMap, list[GameMap]]:
    """Erdgeschoss und alle (nicht gelöschten) Stockwerke des Gebäudes, oben zuerst."""
    base = game_map
    if game_map.building_id is not None:
        candidate = session.get(GameMap, game_map.building_id)
        if candidate is not None and candidate.deleted_at is None:
            base = candidate
    stmt = select(GameMap).where(GameMap.building_id == base.id, GameMap.deleted_at.is_(None))
    floors = [base, *session.scalars(stmt)]
    return base, sorted(floors, key=lambda m: -m.level)


@router.get("/api/maps/{map_id}/floors", response_model=list[FloorRef])
def list_floors(map_id: int, session: Session = Depends(get_session)) -> list[GameMap]:
    """Stockwerke des Gebäudes der Karte (oben zuerst); einstöckig: nur sie selbst."""
    _, floors = _building(session, crud.get_or_404(session, GameMap, map_id))
    return floors


@router.post(
    "/api/maps/{map_id}/floors", response_model=MapOut, status_code=status.HTTP_201_CREATED
)
def create_floor(
    map_id: int, body: FloorCreate, session: Session = Depends(get_session)
) -> GameMap:
    """Neues Stockwerk über dem obersten bzw. unter dem untersten (gleiche Größe)."""
    game_map = crud.get_or_404(session, GameMap, map_id)
    layout = _layout_or_404(game_map)
    base, floors = _building(session, game_map)
    levels = [m.level for m in floors]
    level = max(levels) + 1 if body.direction == "up" else min(levels) - 1
    if abs(level) > 20:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Höchstens 20 Stockwerke")
    data = body.data or map_layout.initial_data(layout.cols, layout.rows, None)
    LayoutIO(cols=layout.cols, rows=layout.rows, data=data)
    floor = GameMap(
        campaign_id=base.campaign_id,
        location_id=base.location_id,
        name=body.name,
        kind="battlemap",
        grid_size_px=BUILT_CELL_PX,
        show_grid=True,
        fog_enabled=base.fog_enabled,
        vision_auto=base.vision_auto,
        building_id=base.id,
        level=level,
        layout=MapLayout(cols=layout.cols, rows=layout.rows, data=map_layout.dump(data)),
    )
    session.add(floor)
    session.commit()
    return floor


@router.post("/api/maps/{map_id}/layout", response_model=LayoutIO, status_code=201)
def create_overlay(map_id: int, session: Session = Depends(get_session)) -> LayoutIO:
    """Layout über eine Bildkarte legen: leer (durchsichtig), so groß wie das Raster des Bilds.
    Danach liegt das Raster der Karte fest (wie bei gebauten Karten)."""
    game_map = crud.get_or_404(session, GameMap, map_id)
    if game_map.layout is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Die Karte hat schon ein Layout")
    if game_map.media is None:
        raise HTTPException(UNPROCESSABLE, "Nur für hochgeladene Bildkarten")
    if not game_map.grid_size_px:
        raise HTTPException(UNPROCESSABLE, "Erst das Raster der Karte einstellen")
    cols, rows = map_layout.overlay_size(game_map)
    if cols < 1 or rows < 1:
        raise HTTPException(UNPROCESSABLE, "Das Raster passt nicht aufs Bild")
    if cols > LAYOUT_MAX or rows > LAYOUT_MAX:
        raise HTTPException(
            UNPROCESSABLE, f"Zu viele Felder ({cols} × {rows}, höchstens {LAYOUT_MAX} je Seite)"
        )
    data = LayoutData(terrain=[-1] * (cols * rows))
    game_map.layout = MapLayout(cols=cols, rows=rows, data=map_layout.dump(data))
    game_map.show_grid = True
    game_map.updated_at = utcnow()
    session.commit()
    return map_layout.to_io(game_map.layout)


def _layout_or_404(game_map: GameMap) -> MapLayout:
    if game_map.layout is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Karte ist keine gebaute Karte")
    return game_map.layout


@router.get("/api/maps/{map_id}/layout", response_model=LayoutIO)
def get_layout(map_id: int, session: Session = Depends(get_session)) -> LayoutIO:
    return map_layout.to_io(_layout_or_404(crud.get_or_404(session, GameMap, map_id)))


@router.put("/api/maps/{map_id}/layout", response_model=LayoutIO)
def save_layout(map_id: int, body: LayoutIO, session: Session = Depends(get_session)) -> LayoutIO:
    """Ganzes Layout speichern (Autosave). `revision` muss dem gespeicherten Stand entsprechen,
    sonst 409 – dann hat ein anderes Fenster inzwischen gespeichert."""
    game_map = crud.get_or_404(session, GameMap, map_id)
    layout = _layout_or_404(game_map)
    if body.revision != layout.revision:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Die Karte wurde inzwischen an anderer Stelle geändert"
        )
    layout.cols, layout.rows = body.cols, body.rows
    layout.data = map_layout.dump(body.data)
    layout.revision += 1
    game_map.updated_at = layout.updated_at = utcnow()
    session.commit()
    return map_layout.to_io(layout)


@router.post(
    "/api/maps/{map_id}/duplicate", response_model=MapOut, status_code=status.HTTP_201_CREATED
)
def duplicate_map(map_id: int, session: Session = Depends(get_session)) -> GameMap:
    """Karte kopieren (z. B. gebaute Karte als Vorlage weiterverwenden). Nebel und Pins
    werden nicht übernommen – die Kopie startet unaufgedeckt."""
    src = crud.get_or_404(session, GameMap, map_id)
    copy = GameMap(
        campaign_id=src.campaign_id,
        location_id=src.location_id,
        media_id=src.media_id,
        name=f"{src.name} (Kopie)"[:200],
        kind=src.kind,
        grid_size_px=src.grid_size_px,
        grid_offset_x=src.grid_offset_x,
        grid_offset_y=src.grid_offset_y,
        show_grid=src.show_grid,
        scale_note=src.scale_note,
        dm_notes=src.dm_notes,
        fog_enabled=src.fog_enabled,
    )
    if src.layout is not None:
        copy.layout = MapLayout(cols=src.layout.cols, rows=src.layout.rows, data=src.layout.data)
    session.add(copy)
    session.commit()
    return copy


# ------------------------------------------------------------------ Bausteine


def _stamp_out(stamp: MapStamp) -> StampOut:
    return StampOut(
        id=stamp.id,
        name=stamp.name,
        campaign_id=stamp.campaign_id,
        cols=stamp.cols,
        rows=stamp.rows,
        data=LayoutData.model_validate_json(stamp.data),
    )


@router.get("/api/map-stamps", response_model=list[StampOut])
def list_stamps(
    campaign_id: int | None = None, session: Session = Depends(get_session)
) -> list[StampOut]:
    """Bausteine für alle Kampagnen plus die der angegebenen Kampagne."""
    owner = MapStamp.campaign_id.is_(None)
    if campaign_id is not None:
        owner = owner | (MapStamp.campaign_id == campaign_id)
    stmt = select(MapStamp).where(owner, MapStamp.deleted_at.is_(None))
    return [_stamp_out(s) for s in session.scalars(stmt.order_by(func.lower(MapStamp.name)))]


@router.post("/api/map-stamps", response_model=StampOut, status_code=status.HTTP_201_CREATED)
def create_stamp(body: StampIn, session: Session = Depends(get_session)) -> StampOut:
    if body.campaign_id is not None:
        get_campaign_or_404(body.campaign_id, session)
    stamp = MapStamp(
        campaign_id=body.campaign_id,
        name=body.name,
        cols=body.cols,
        rows=body.rows,
        data=map_layout.dump(body.data),
    )
    session.add(stamp)
    session.commit()
    return _stamp_out(stamp)


@router.patch("/api/map-stamps/{stamp_id}", response_model=StampOut)
def update_stamp(
    stamp_id: int, body: StampUpdate, session: Session = Depends(get_session)
) -> StampOut:
    stamp = crud.get_or_404(session, MapStamp, stamp_id)
    crud.apply(stamp, crud.patch_values(body, {"name"}))
    session.commit()
    return _stamp_out(stamp)


@router.delete("/api/map-stamps/{stamp_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_stamp(stamp_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, MapStamp, stamp_id))


@router.post("/api/map-stamps/{stamp_id}/restore", response_model=StampOut)
def restore_stamp(stamp_id: int, session: Session = Depends(get_session)) -> StampOut:
    stamp = crud.get_or_404(session, MapStamp, stamp_id, deleted=True)
    crud.restore(session, stamp)
    return _stamp_out(stamp)


@router.delete("/api/maps/{map_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_map(map_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, GameMap, map_id))


@router.post("/api/maps/{map_id}/restore", response_model=MapOut)
def restore_map(map_id: int, session: Session = Depends(get_session)) -> GameMap:
    game_map = crud.get_or_404(session, GameMap, map_id, deleted=True)
    crud.restore(session, game_map)
    return game_map


# ------------------------------------------------------------------ Pins


def _check_pin_targets(session: Session, campaign_id: int, values: dict) -> None:
    targets = [k for k in ("target_location_id", "target_npc_id", "target_map_id") if values.get(k)]
    if len(targets) > 1:
        raise HTTPException(UNPROCESSABLE, "Ein Pin kann nur auf ein Ziel verweisen")
    check_ref(session, Location, campaign_id, values.get("target_location_id"), "Ort")
    check_ref(session, NPC, campaign_id, values.get("target_npc_id"), "NPC")
    check_ref(session, GameMap, campaign_id, values.get("target_map_id"), "Karte")


@router.post("/api/maps/{map_id}/pins", response_model=MapPinIO, status_code=201)
def create_pin(map_id: int, body: MapPinIO, session: Session = Depends(get_session)) -> MapPin:
    game_map = crud.get_or_404(session, GameMap, map_id)
    values = body.model_dump(exclude={"id"})
    _check_pin_targets(session, game_map.campaign_id, values)
    pin = MapPin(map_id=map_id, **values)
    session.add(pin)
    session.commit()
    return pin


def _get_pin(session: Session, pin_id: int) -> tuple[MapPin, GameMap]:
    pin = session.get(MapPin, pin_id)
    if pin is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pin nicht gefunden")
    return pin, crud.get_or_404(session, GameMap, pin.map_id)


@router.put("/api/pins/{pin_id}", response_model=MapPinIO)
def update_pin(pin_id: int, body: MapPinIO, session: Session = Depends(get_session)) -> MapPin:
    """Ersetzt den Pin komplett (verschieben, umbenennen, Ziel ändern)."""
    pin, game_map = _get_pin(session, pin_id)
    values = body.model_dump(exclude={"id"})
    _check_pin_targets(session, game_map.campaign_id, values)
    crud.apply(pin, values)
    session.commit()
    return pin


@router.delete("/api/pins/{pin_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_pin(pin_id: int, session: Session = Depends(get_session)) -> None:
    pin, _ = _get_pin(session, pin_id)
    session.delete(pin)
    session.commit()


# ------------------------------------------------------------------ Aufgedeckte Bereiche


@router.post("/api/maps/{map_id}/reveals", response_model=RevealIO, status_code=201)
def add_reveal(map_id: int, body: RevealIO, session: Session = Depends(get_session)) -> MapReveal:
    crud.get_or_404(session, GameMap, map_id)
    x1, x2 = sorted((body.x1, body.x2))
    y1, y2 = sorted((body.y1, body.y2))
    if x2 - x1 < 0.002 or y2 - y1 < 0.002:
        raise HTTPException(UNPROCESSABLE, "Bereich zu klein")
    reveal = MapReveal(map_id=map_id, x1=x1, y1=y1, x2=x2, y2=y2)
    session.add(reveal)
    session.commit()
    return reveal


@router.post("/api/maps/{map_id}/reveals/cells", response_model=list[RevealIO], status_code=201)
def reveal_cells(
    map_id: int, body: RevealCells, session: Session = Depends(get_session)
) -> list[MapReveal]:
    """Felder aufdecken (Sichtlinien der SC). Schon sichtbare Felder werden übersprungen,
    der Rest wird zu möglichst wenigen Rechtecken zusammengefasst."""
    game_map = crud.get_or_404(session, GameMap, map_id)
    cols, rows = body.cols, body.rows
    todo = {
        (c, r)
        for c, r in body.cells
        if 0 <= c < cols
        and 0 <= r < rows
        and not is_visible(game_map, *map_layout.frac(game_map, cols, rows, c + 0.5, r + 0.5))
    }
    created: list[MapReveal] = []
    for c0, r0, c1, r1 in fog_svc.merge_cells(todo):
        x1, y1 = map_layout.frac(game_map, cols, rows, c0, r0)
        x2, y2 = map_layout.frac(game_map, cols, rows, c1 + 1, r1 + 1)
        x1, y1, x2, y2 = max(0.0, x1), max(0.0, y1), min(1.0, x2), min(1.0, y2)
        reveal = MapReveal(map_id=map_id, x1=x1, y1=y1, x2=x2, y2=y2)
        session.add(reveal)
        created.append(reveal)
    session.commit()
    return created


@router.delete("/api/reveals/{reveal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reveal(reveal_id: int, session: Session = Depends(get_session)) -> None:
    reveal = session.get(MapReveal, reveal_id)
    if reveal is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bereich nicht gefunden")
    session.delete(reveal)
    session.commit()


@router.delete("/api/maps/{map_id}/reveals", status_code=status.HTTP_204_NO_CONTENT)
def clear_reveals(map_id: int, session: Session = Depends(get_session)) -> None:
    """Alles wieder verdecken."""
    game_map = crud.get_or_404(session, GameMap, map_id)
    game_map.reveals = []
    session.commit()
