"""Phase 3: Orte (Baum), Karten, Pins und aufgedeckte Bereiche."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import NPC, GameMap, Location, LocationSecret, MapPin, MapReveal, Media
from app.routers.campaigns import get_campaign_or_404
from app.schemas import (
    LocationCreate,
    LocationOut,
    LocationUpdate,
    MapCreate,
    MapOut,
    MapPinIO,
    MapUpdate,
    RevealIO,
)
from app.services import crud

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
    _check_parent(session, None, campaign_id, values["parent_id"])
    loc = Location(campaign_id=campaign_id, **values)
    _set_secrets(loc, secrets)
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
    values = crud.patch_values(body, {"name", "type", "sort_order", "known_to_players", "secrets"})
    if "parent_id" in values:
        _check_parent(session, loc, loc.campaign_id, values["parent_id"])
    if "secrets" in values:
        _set_secrets(loc, values.pop("secrets"))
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
    crud.apply(game_map, values)
    session.commit()
    return game_map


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
