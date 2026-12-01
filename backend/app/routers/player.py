"""Spieleransicht.

/api/presentation  – DM steuert, was gezeigt wird (Karte oder Schwarzbild).
/api/player/*      – liest NUR freigegebene Inhalte. Eigene schmale Schemas, keine DM-Felder;
                     verdeckte Kartenteile werden serverseitig geschwärzt.
"""

from dataclasses import dataclass

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_session
from app.models import Combat, GameMap
from app.schemas import PlayerInitiative, PlayerMap, PlayerPin, PresentationState, PresentIn
from app.services import combat as combat_svc
from app.services import crud
from app.services.fog import fog_version, is_visible, player_image

router = APIRouter(tags=["player"])


@dataclass
class _Presentation:
    mode: str = "blank"
    map_id: int | None = None
    version: int = 0


# Eine App-Instanz = ein Spieltisch → Zustand im Speicher genügt (Start = Schwarzbild)
_state = _Presentation()


def _player_map(game_map: GameMap) -> PlayerMap:
    return PlayerMap(
        id=game_map.id,
        name=game_map.name,
        width=game_map.media.width or 1,
        height=game_map.media.height or 1,
        image_version=fog_version(game_map),
        pins=[
            PlayerPin(x=p.x, y=p.y, label=p.label, color=p.color)
            for p in game_map.pins
            if not p.dm_only and is_visible(game_map, p.x, p.y)
        ],
        show_grid=game_map.show_grid,
        grid_size_px=game_map.grid_size_px,
        grid_offset_x=game_map.grid_offset_x,
        grid_offset_y=game_map.grid_offset_y,
    )


def _current_map(session: Session) -> GameMap | None:
    if _state.mode != "map" or _state.map_id is None:
        return None
    game_map = session.get(GameMap, _state.map_id)
    if game_map is None or game_map.deleted_at is not None:
        return None
    return game_map


@router.post("/api/presentation", response_model=PresentationState)
def present(body: PresentIn, session: Session = Depends(get_session)) -> PresentationState:
    """DM: Karte an die Spieler senden oder Schwarzbild."""
    if body.mode == "map":
        if body.map_id is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Karte fehlt")
        crud.get_or_404(session, GameMap, body.map_id)
        _state.map_id = body.map_id
    else:
        _state.map_id = None
    _state.mode = body.mode
    _state.version += 1
    return player_state(session)


@router.get("/api/player/state", response_model=PresentationState)
def player_state(session: Session = Depends(get_session)) -> PresentationState:
    game_map = _current_map(session)
    if game_map is None:
        return PresentationState(mode="blank", version=_state.version)
    return PresentationState(mode="map", map=_player_map(game_map), version=_state.version)


@router.get("/api/player/map-image", response_class=FileResponse)
def player_map_image(
    session: Session = Depends(get_session), settings: Settings = Depends(get_settings)
) -> FileResponse:
    """Bild der gerade gezeigten Karte – andere Karten sind hier nicht abrufbar."""
    game_map = _current_map(session)
    if game_map is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Gerade wird keine Karte gezeigt")
    return FileResponse(
        player_image(settings, game_map),
        media_type="image/webp",
        headers={"Cache-Control": "no-store"},
    )


@router.get("/api/player/initiative", response_model=PlayerInitiative | None)
def player_initiative(session: Session = Depends(get_session)) -> PlayerInitiative | None:
    """Initiative-Reihenfolge, wenn der DM sie freigegeben hat – ohne TP, ohne verdeckte Gegner."""
    stmt = (
        select(Combat)
        .where(
            Combat.status == "active",
            Combat.shown_to_players.is_(True),
            Combat.deleted_at.is_(None),
        )
        .order_by(Combat.updated_at.desc())
    )
    combat = session.scalars(stmt).first()
    return combat_svc.to_player(combat) if combat else None


def reset_presentation() -> None:
    """Für Tests."""
    _state.mode, _state.map_id, _state.version = "blank", None, 0
