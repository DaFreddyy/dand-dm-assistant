from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MediaKind = Literal["portrait", "map", "handout", "other"]


class CampaignCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    ingame_calendar: str | None = None


class CampaignUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    ingame_calendar: str | None = None


class CampaignOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    ingame_calendar: str | None
    created_at: datetime
    updated_at: datetime


class MediaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    campaign_id: int
    kind: MediaKind
    original_name: str | None
    mime: str
    width: int | None
    height: int | None
    bytes: int
    created_at: datetime


class Health(BaseModel):
    status: Literal["ok"]
    version: str


# ---------------------------------------------------------------- Phase 1: Charaktere

NpcStatus = Literal["alive", "missing", "dead", "unknown"]
ActionKind = Literal["attack", "ability", "reaction", "bonus", "legendary"]
Proficiency = Literal["none", "proficient", "expertise"]


def Name(required: bool = True):  # noqa: N802
    return Field(... if required else None, min_length=1, max_length=200)


class _Orm(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class _Meta(_Orm):
    id: int
    campaign_id: int
    created_at: datetime
    updated_at: datetime


# Fraktionen
class FactionFields(BaseModel):
    description: str | None = None
    goals: str | None = None
    secrets: str | None = None
    emblem_media_id: int | None = None
    known_to_players: bool = False


class FactionCreate(FactionFields):
    name: str = Name()


class FactionUpdate(FactionFields):
    name: str | None = Name(required=False)
    known_to_players: bool | None = None  # type: ignore[assignment]


class FactionOut(FactionFields, _Meta):
    name: str


# Spielercharaktere
class PCSkillIO(_Orm):
    skill_key: str = Field(min_length=1, max_length=50)
    bonus: int
    proficiency: Proficiency = "proficient"


class PCFields(BaseModel):
    player_name: str | None = None
    character_class: str | None = None
    subclass: str | None = None
    level: int = Field(default=1, ge=1, le=20)
    species: str | None = None
    background: str | None = None
    portrait_media_id: int | None = None
    ac: int | None = None
    hp_max: int | None = None
    hp_current: int | None = None
    hp_temp: int = 0
    speed: str | None = None
    initiative_bonus: int | None = None
    passive_perception: int | None = None
    passive_insight: int | None = None
    passive_investigation: int | None = None
    save_str: int | None = None
    save_dex: int | None = None
    save_con: int | None = None
    save_int: int | None = None
    save_wis: int | None = None
    save_cha: int | None = None
    backstory: str | None = None
    goals: str | None = None
    secrets: str | None = None
    bonds: str | None = None
    dm_notes: str | None = None
    is_active: bool = True
    skills: list[PCSkillIO] = []


class PCCreate(PCFields):
    name: str = Name()


class PCUpdate(PCFields):
    name: str | None = Name(required=False)
    level: int | None = Field(default=None, ge=1, le=20)  # type: ignore[assignment]
    hp_temp: int | None = None  # type: ignore[assignment]
    is_active: bool | None = None  # type: ignore[assignment]
    skills: list[PCSkillIO] | None = None  # type: ignore[assignment]


class PCOut(PCFields, _Meta):
    name: str


# NPCs
class NPCActionIO(_Orm):
    kind: ActionKind = "attack"
    name: str = Name()
    to_hit: int | None = None
    damage: str | None = None
    save_dc: int | None = None
    save_ability: str | None = None
    description: str | None = None


class NPCFields(BaseModel):
    title: str | None = None
    faction_id: int | None = None
    home_location_id: int | None = None
    current_location_id: int | None = None
    status: NpcStatus = "alive"
    is_generic: bool = False
    portrait_media_id: int | None = None
    appearance: str | None = None
    voice: str | None = None
    motivation: str | None = None
    secrets: str | None = None
    backstory: str | None = None
    dm_notes: str | None = None
    ac: int | None = None
    hp_max: int | None = None
    speed: str | None = None
    str_score: int | None = Field(default=None, ge=1, le=30)
    dex_score: int | None = Field(default=None, ge=1, le=30)
    con_score: int | None = Field(default=None, ge=1, le=30)
    int_score: int | None = Field(default=None, ge=1, le=30)
    wis_score: int | None = Field(default=None, ge=1, le=30)
    cha_score: int | None = Field(default=None, ge=1, le=30)
    challenge: str | None = None
    key_bonuses: str | None = None
    known_to_players: bool = False
    public_name: str | None = None
    public_description: str | None = None
    actions: list[NPCActionIO] = []


class NPCCreate(NPCFields):
    name: str = Name()


class NPCUpdate(NPCFields):
    name: str | None = Name(required=False)
    status: NpcStatus | None = None  # type: ignore[assignment]
    is_generic: bool | None = None  # type: ignore[assignment]
    known_to_players: bool | None = None  # type: ignore[assignment]
    actions: list[NPCActionIO] | None = None  # type: ignore[assignment]


class NPCOut(NPCFields, _Meta):
    name: str


# ---------------------------------------------------------------- Phase 2: Begegnungsgedächtnis

Attitude = Literal["allied", "friendly", "neutral", "suspicious", "hostile"]
ThreadKind = Literal["promise", "debt", "rumor", "consequence"]
ThreadStatus = Literal["open", "resolved", "dropped"]
EntityType = Literal["pc", "npc", "faction", "session", "interaction", "thread", "location", "map"]


class SessionFields(BaseModel):
    real_date: date | None = None
    ingame_date: str | None = None
    title: str | None = None
    summary: str | None = None
    notes: str | None = None
    pc_ids: list[int] = []


class SessionCreate(SessionFields):
    number: int | None = Field(default=None, ge=0)  # leer = nächste freie Nummer


class SessionUpdate(SessionFields):
    number: int | None = Field(default=None, ge=0)
    pc_ids: list[int] | None = None  # type: ignore[assignment]


class SessionOut(SessionFields, _Meta):
    number: int


class AttitudeIn(BaseModel):
    npc_id: int
    pc_id: int | None = None  # None = gegenüber der ganzen Gruppe
    attitude: Attitude
    reason: str | None = None


class AttitudeCreate(BaseModel):
    pc_id: int | None = None
    attitude: Attitude
    reason: str | None = None
    session_id: int | None = None
    interaction_id: int | None = None


class AttitudeOut(_Orm):
    id: int
    npc_id: int
    pc_id: int | None
    attitude: Attitude
    reason: str | None
    interaction_id: int | None
    session_id: int | None
    recorded_at: datetime


class ThreadFields(BaseModel):
    kind: ThreadKind = "promise"
    description: str = Field(min_length=1)
    status: ThreadStatus = "open"
    npc_id: int | None = None
    pc_id: int | None = None
    due_note: str | None = None
    origin_interaction_id: int | None = None
    resolved_session_id: int | None = None


class ThreadCreate(ThreadFields):
    pass


class ThreadUpdate(ThreadFields):
    kind: ThreadKind | None = None  # type: ignore[assignment]
    description: str | None = Field(default=None, min_length=1)  # type: ignore[assignment]
    status: ThreadStatus | None = None  # type: ignore[assignment]


class ThreadOut(ThreadFields, _Meta):
    pass


class NewThreadIn(BaseModel):
    kind: ThreadKind = "promise"
    description: str = Field(min_length=1)
    npc_id: int | None = None
    pc_id: int | None = None
    due_note: str | None = None


class InteractionFields(BaseModel):
    session_id: int | None = None
    location_id: int | None = None
    place: str | None = None
    ingame_date: str | None = None
    whole_party: bool = False
    summary: str = Field(min_length=1)
    details: str | None = None
    npc_ids: list[int] = []
    pc_ids: list[int] = []


class InteractionCreate(InteractionFields):
    # Schnellerfassung: Haltungsänderungen und neue Fäden gleich mit anlegen (eine Transaktion)
    attitude_changes: list[AttitudeIn] = []
    new_threads: list[NewThreadIn] = []


class InteractionUpdate(InteractionFields):
    summary: str | None = Field(default=None, min_length=1)  # type: ignore[assignment]
    whole_party: bool | None = None  # type: ignore[assignment]
    npc_ids: list[int] | None = None  # type: ignore[assignment]
    pc_ids: list[int] | None = None  # type: ignore[assignment]


class InteractionOut(InteractionFields, _Meta):
    sort_key: int


class SearchHit(BaseModel):
    type: EntityType
    id: int
    title: str
    subtitle: str | None


class Backlink(BaseModel):
    type: EntityType
    id: int
    title: str
    subtitle: str | None
    field: str


# ---------------------------------------------------------------- Phase 3: Orte & Karten

LocationType = Literal["world", "region", "city", "area", "building", "dungeon", "room", "other"]
MapKind = Literal["overview", "battlemap"]


class LocationSecretIO(_Orm):
    description: str = Field(min_length=1)
    skill_key: str | None = None
    dc: int | None = Field(default=None, ge=0, le=40)
    discovered: bool = False


class LocationFields(BaseModel):
    parent_id: int | None = None
    type: LocationType = "other"
    read_aloud: str | None = None
    visible_details: str | None = None
    dm_notes: str | None = None
    sort_order: int = 0
    known_to_players: bool = False
    secrets: list[LocationSecretIO] = []


class LocationCreate(LocationFields):
    name: str = Name()


class LocationUpdate(LocationFields):
    name: str | None = Name(required=False)
    type: LocationType | None = None  # type: ignore[assignment]
    sort_order: int | None = None  # type: ignore[assignment]
    known_to_players: bool | None = None  # type: ignore[assignment]
    secrets: list[LocationSecretIO] | None = None  # type: ignore[assignment]


class LocationOut(LocationFields, _Meta):
    name: str


class MapPinIO(_Orm):
    id: int | None = None
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    label: str | None = None
    color: str | None = None
    dm_only: bool = True
    note: str | None = None
    target_location_id: int | None = None
    target_npc_id: int | None = None
    target_map_id: int | None = None


class RevealIO(_Orm):
    id: int | None = None
    x1: float = Field(ge=0, le=1)
    y1: float = Field(ge=0, le=1)
    x2: float = Field(ge=0, le=1)
    y2: float = Field(ge=0, le=1)


class MapFields(BaseModel):
    location_id: int | None = None
    kind: MapKind = "overview"
    grid_size_px: int | None = Field(default=None, ge=4, le=1000)
    grid_offset_x: int = 0
    grid_offset_y: int = 0
    show_grid: bool = False
    scale_note: str | None = None
    dm_notes: str | None = None
    fog_enabled: bool = True


class MapCreate(MapFields):
    name: str = Name()
    media_id: int


class MapUpdate(MapFields):
    name: str | None = Name(required=False)
    kind: MapKind | None = None  # type: ignore[assignment]
    grid_offset_x: int | None = None  # type: ignore[assignment]
    grid_offset_y: int | None = None  # type: ignore[assignment]
    show_grid: bool | None = None  # type: ignore[assignment]
    fog_enabled: bool | None = None  # type: ignore[assignment]


class MapOut(MapFields, _Meta):
    name: str
    media_id: int
    width: int | None = None
    height: int | None = None
    pins: list[MapPinIO] = []
    reveals: list[RevealIO] = []


# ---------------------------------------------------------------- Spieleransicht
# Eigene, bewusst schmale Schemas: Hier darf nie ein DM-Feld auftauchen.


class PlayerPin(BaseModel):
    x: float
    y: float
    label: str | None
    color: str | None


class PlayerMap(BaseModel):
    id: int
    name: str
    width: int
    height: int
    image_version: str  # ändert sich mit jedem Aufdecken → Bild neu laden
    pins: list[PlayerPin]
    show_grid: bool
    grid_size_px: int | None
    grid_offset_x: int
    grid_offset_y: int


class PresentationState(BaseModel):
    mode: Literal["blank", "map"]
    map: PlayerMap | None = None
    version: int


class PresentIn(BaseModel):
    mode: Literal["blank", "map"]
    map_id: int | None = None
