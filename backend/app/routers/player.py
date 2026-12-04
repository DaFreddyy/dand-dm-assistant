"""Spieleransicht.

/api/presentation  – DM steuert, was gezeigt wird: Schwarzbild, Karte, Porträt, Vorlesetext,
                     Handout, Quests oder die Kampfkarte (battle).
/api/player/*      – liest NUR freigegebene Inhalte. Eigene schmale Schemas, keine DM-Felder;
                     verdeckte Kartenteile werden serverseitig geschwärzt, Verweise im Text
                     zu Klartext aufgelöst.
"""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_session
from app.models import NPC, PC, Combat, Combatant, GameMap, Handout, Location, Media, Quest
from app.routers.campaigns import get_campaign_or_404
from app.schemas import (
    PlayerBattle,
    PlayerHandout,
    PlayerInitiative,
    PlayerMap,
    PlayerPin,
    PlayerPortrait,
    PlayerQuest,
    PlayerText,
    PresentationState,
    PresentationTarget,
    PresentIn,
)
from app.services import combat as combat_svc
from app.services import crud, map_layout
from app.services.combat import UNKNOWN_NAME
from app.services.fog import fog_version, is_visible, player_image
from app.services.indexing import plain_text
from app.services.media import variant_path

router = APIRouter(tags=["player"])


# Eine App-Instanz = ein Spieltisch → Zustand im Speicher genügt (Start = Schwarzbild)
_state = PresentationTarget(mode="blank", version=0)


def _alive[T](session: Session, model: type[T], obj_id: int | None) -> T | None:
    if obj_id is None:
        return None
    obj = session.get(model, obj_id)
    return obj if obj is not None and obj.deleted_at is None else None  # type: ignore[attr-defined]


def _player_map(game_map: GameMap) -> PlayerMap:
    return PlayerMap(
        id=game_map.id,
        name=game_map.name,
        width=game_map.width or 1,
        height=game_map.height or 1,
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
        layout=map_layout.to_player(game_map),
    )


def _current_map(session: Session) -> GameMap | None:
    """Gezeigte Karte – im Kampfmodus die Battlemap des laufenden Kampfes."""
    if _state.mode == "battle":
        combat = _current_combat(session)
        return _battle_map(session, combat) if combat else None
    if _state.mode != "map":
        return None
    return _alive(session, GameMap, _state.map_id)


def _active_combat(session: Session, campaign_id: int | None) -> Combat | None:
    if campaign_id is None:
        return None
    stmt = (
        select(Combat)
        .where(
            Combat.campaign_id == campaign_id,
            Combat.status == "active",
            Combat.deleted_at.is_(None),
        )
        .order_by(Combat.id.desc())
    )
    return session.scalars(stmt).first()


def _current_combat(session: Session) -> Combat | None:
    return _active_combat(session, _state.campaign_id) if _state.mode == "battle" else None


def _battle_map(session: Session, combat: Combat) -> GameMap | None:
    """Battlemap des Kampfes – nur mit Raster (ohne Raster keine Figuren)."""
    game_map = _alive(session, GameMap, combat.map_id)
    if game_map is None or not game_map.grid_size_px or game_map.campaign_id != combat.campaign_id:
        return None
    return game_map


def _player_battle(session: Session, combat: Combat) -> PlayerBattle:
    game_map = _battle_map(session, combat)
    if game_map is None:
        return PlayerBattle(round=combat.round, map=None, tokens=[])
    player_map = _player_map(game_map)
    player_map.show_grid = True  # auf der Kampfkarte immer: Abstände zählen
    return PlayerBattle(
        round=combat.round,
        map=player_map,
        tokens=combat_svc.to_player_tokens(combat, game_map),
        areas=combat_svc.to_player_areas(combat, game_map.level or 0),
    )


def npc_public_name(npc: NPC) -> str:
    """Wie bei Initiative und Kampfkarte (`combat.player_name`): öffentlicher Name immer,
    echter Name nur für bekannte oder generische NPCs."""
    if npc.public_name:
        return npc.public_name
    if npc.known_to_players or npc.is_generic:
        return npc.name
    return UNKNOWN_NAME


def _portrait_subject(session: Session) -> NPC | PC | None:
    if _state.mode != "portrait":
        return None
    return _alive(session, NPC, _state.npc_id) or _alive(session, PC, _state.pc_id)


def _player_portrait(subject: NPC | PC, text: str | None = None) -> PlayerPortrait:
    """`text`: Beschreibung, die der DM mitschickt (z. B. „So seht ihr die Wache am Tor“) –
    ersetzt die öffentliche Beschreibung des NPC."""
    if isinstance(subject, NPC):
        name = npc_public_name(subject)
        description = plain_text(text or subject.public_description) or None
    else:
        name, description = subject.name, None  # PCs: Aussehen usw. kennen die Spieler selbst
    return PlayerPortrait(
        name=name, description=description, has_image=subject.portrait_media_id is not None
    )


def _current_text(session: Session) -> PlayerText | None:
    if _state.mode != "read_aloud":
        return None
    if _state.location_id is not None:
        location = _alive(session, Location, _state.location_id)
        if location is None or not plain_text(location.read_aloud).strip():
            return None
        return PlayerText(title=location.name, text=plain_text(location.read_aloud))
    if _state.text and _state.text.strip():
        return PlayerText(title=_state.title or None, text=plain_text(_state.text))
    return None


def _current_handout(session: Session) -> Handout | None:
    return _alive(session, Handout, _state.handout_id) if _state.mode == "handout" else None


def _player_quest(quest: Quest) -> PlayerQuest:
    return PlayerQuest(
        title=quest.title,
        type=quest.type,  # type: ignore[arg-type]
        status=quest.status,  # type: ignore[arg-type]
        text=plain_text(quest.player_description) or None,
    )


def _current_quests(session: Session) -> list[PlayerQuest] | None:
    if _state.mode != "quests":
        return None
    if _state.quest_id is not None:
        quest = _alive(session, Quest, _state.quest_id)
        return [_player_quest(quest)] if quest else None
    stmt = (
        select(Quest)
        .where(
            Quest.campaign_id == _state.campaign_id,
            Quest.status == "active",
            Quest.deleted_at.is_(None),
        )
        .order_by(
            case({"main": 0, "side": 1, "personal": 2}, value=Quest.type),
            func.lower(Quest.title),
        )
    )
    return [_player_quest(q) for q in session.scalars(stmt)]


def _check_target(session: Session, body: PresentIn) -> None:
    """Fehlende Angaben oder gelöschte Einträge gleich beim Senden melden."""

    def need(model: type, obj_id: int | None, label: str):
        if obj_id is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"{label} fehlt")
        return crud.get_or_404(session, model, obj_id)

    match body.mode:
        case "map":
            need(GameMap, body.map_id, "Karte")
        case "portrait":
            if body.npc_id is not None:
                need(NPC, body.npc_id, "NPC")
            else:
                need(PC, body.pc_id, "Charakter")
        case "read_aloud":
            if body.location_id is not None:
                location = need(Location, body.location_id, "Ort")
                if not plain_text(location.read_aloud).strip():
                    raise HTTPException(
                        status.HTTP_422_UNPROCESSABLE_CONTENT, "Der Ort hat keinen Vorlesetext"
                    )
            elif not (body.text and body.text.strip()):
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Text fehlt")
        case "handout":
            need(Handout, body.handout_id, "Handout")
        case "quests":
            if body.quest_id is not None:
                need(Quest, body.quest_id, "Quest")
            elif body.campaign_id is None:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Kampagne fehlt")
            else:
                get_campaign_or_404(body.campaign_id, session)
        case "battle":
            if body.campaign_id is None:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Kampagne fehlt")
            get_campaign_or_404(body.campaign_id, session)
            if _active_combat(session, body.campaign_id) is None:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Kein laufender Kampf")


@router.post("/api/presentation", response_model=PresentationState)
def present(body: PresentIn, session: Session = Depends(get_session)) -> PresentationState:
    """DM: Karte, Porträt, Vorlesetext, Handout oder Quests senden – oder Schwarzbild."""
    global _state
    _check_target(session, body)
    _state = PresentationTarget(
        **(body.model_dump() if body.mode != "blank" else {"mode": "blank"}),
        version=_state.version + 1,
    )
    return player_state(session)


@router.get("/api/presentation", response_model=PresentationTarget)
def presentation_target() -> PresentationTarget:
    """DM: was gerade gesendet ist (IDs) – zum Hervorheben der „An Spieler senden“-Knöpfe."""
    return _state


@router.get("/api/player/state", response_model=PresentationState)
def player_state(session: Session = Depends(get_session)) -> PresentationState:
    blank = PresentationState(mode="blank", version=_state.version)
    match _state.mode:
        case "map":
            game_map = _current_map(session)
            if game_map is None:
                return blank
            return PresentationState(mode="map", map=_player_map(game_map), version=_state.version)
        case "portrait":
            subject = _portrait_subject(session)
            if subject is None:
                return blank
            return PresentationState(
                mode="portrait",
                portrait=_player_portrait(subject, _state.text),
                version=_state.version,
            )
        case "read_aloud":
            text = _current_text(session)
            if text is None:
                return blank
            return PresentationState(mode="read_aloud", read_aloud=text, version=_state.version)
        case "handout":
            handout = _current_handout(session)
            if handout is None:
                return blank
            return PresentationState(
                mode="handout",
                handout=PlayerHandout(
                    title=handout.title,
                    text=plain_text(handout.text) or None,
                    has_image=handout.media_id is not None,
                ),
                version=_state.version,
            )
        case "quests":
            quests = _current_quests(session)
            if quests is None:
                return blank
            return PresentationState(mode="quests", quests=quests, version=_state.version)
        case "battle":
            combat = _current_combat(session)
            if combat is None:
                return blank  # Kampf beendet → Spieler sehen Schwarzbild
            return PresentationState(
                mode="battle", battle=_player_battle(session, combat), version=_state.version
            )
    return blank


@router.get("/api/player/image", response_class=FileResponse)
def player_presented_image(
    session: Session = Depends(get_session), settings: Settings = Depends(get_settings)
) -> FileResponse:
    """Bild des gerade gezeigten Porträts oder Handouts – andere Bilder sind hier nicht abrufbar."""
    media_id: int | None = None
    if (subject := _portrait_subject(session)) is not None:
        media_id = subject.portrait_media_id
    elif (handout := _current_handout(session)) is not None:
        media_id = handout.media_id
    media = _alive(session, Media, media_id)
    path: Path | None = None
    if media is not None:
        path = variant_path(settings, media.sha256, media.ext, "original")
    if media is None or path is None or not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Gerade wird kein Bild gezeigt")
    return FileResponse(path, media_type=media.mime, headers={"Cache-Control": "no-store"})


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


@router.get("/api/player/token-image/{combatant_id}", response_class=FileResponse)
def player_token_image(
    combatant_id: int,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    """Porträt einer Figur der gezeigten Kampfkarte – nur sichtbare SC und bekannte NPCs."""
    combat = _current_combat(session)
    game_map = _battle_map(session, combat) if combat else None
    c = session.get(Combatant, combatant_id)
    media_id = None
    if (
        combat is not None
        and game_map is not None
        and c is not None
        and c.combat_id == combat.id
        and combat_svc.token_visible(c, game_map)
    ):
        media_id = combat_svc.token_portrait(c)
    media = _alive(session, Media, media_id)
    path = variant_path(settings, media.sha256, media.ext, "thumb") if media else None
    if media is None or path is None or not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kein Bild")
    return FileResponse(path, media_type="image/webp", headers={"Cache-Control": "no-store"})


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
    global _state
    _state = PresentationTarget(mode="blank", version=0)
