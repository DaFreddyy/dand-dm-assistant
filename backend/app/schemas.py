from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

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


class UpdateInfo(BaseModel):
    current: str
    latest: str | None = None
    newer: bool = False
    notes: str = ""
    published_at: str | None = None
    release_url: str
    asset_url: str | None = None
    sha256_url: str | None = None
    can_install: bool = False
    install_hint: str | None = None
    error: str | None = None


class UpdateProgress(BaseModel):
    phase: Literal["idle", "downloading", "verifying", "restarting", "error"]
    version: str | None = None
    received: int = 0
    total: int | None = None
    message: str | None = None


class AppSettings(BaseModel):
    check_updates_on_start: bool = False
    # zusätzlicher Backup-Ordner (OneDrive, USB …); None = nur lokal
    backup_folder: str | None = None
    backup_folder_reachable: bool | None = None


class AppSettingsUpdate(BaseModel):
    check_updates_on_start: bool | None = None
    backup_folder: str | None = Field(default=None, max_length=1000)  # "" = keiner


class BackupOut(BaseModel):
    file: str | None
    external: str | None
    external_error: str | None


class FolderInfoOut(BaseModel):
    files: int
    bytes: int
    path: str | None


class ExportInfoOut(BaseModel):
    """Was ein Komplett-Export enthält (Größen für die Auswahl im Dialog)."""

    database_bytes: int
    campaigns: int
    media: FolderInfoOut
    music: FolderInfoOut
    monsters: FolderInfoOut
    assets: FolderInfoOut


class RestoreCheckOut(BaseModel):
    """Geprüfte Sicherung, bereit zum Einspielen über `token`."""

    token: str
    app_version: str | None
    created: str | None
    campaigns: int
    files: dict[str, int]
    older_schema: bool


class RestoreDoneOut(BaseModel):
    files: dict[str, int]


# ---------------------------------------------------------------- Phase 1: Charaktere

CreatureSize = Literal["tiny", "small", "medium", "large", "huge", "gargantuan"]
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


# ---------------------------------------------------------------- Charakterbogen (Regeln 2024)

Ability = Literal["str", "dex", "con", "int", "wis", "cha"]
DamageType = Literal[
    "acid",
    "bludgeoning",
    "cold",
    "fire",
    "force",
    "lightning",
    "necrotic",
    "piercing",
    "poison",
    "psychic",
    "radiant",
    "slashing",
    "thunder",
]
SheetId = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")
Short = Field(default=None, max_length=200)


_Score = int  # eigener Name: die Felder heißen str/int und würden die Typen überdecken


class SheetAbilities(BaseModel):
    str: _Score = Field(default=10, ge=1, le=30)
    dex: _Score = Field(default=10, ge=1, le=30)
    con: _Score = Field(default=10, ge=1, le=30)
    int: _Score = Field(default=10, ge=1, le=30)
    wis: _Score = Field(default=10, ge=1, le=30)
    cha: _Score = Field(default=10, ge=1, le=30)


class SheetArmor(BaseModel):
    name: str | None = Short
    kind: Literal["none", "light", "medium", "heavy"] = "none"
    base: int = Field(default=10, ge=0, le=30)
    bonus: int = Field(default=0, ge=-10, le=10)  # magisch (+1 …)
    rule_id: str | None = Short


class SheetWeapon(BaseModel):
    id: str = SheetId
    name: str = Field(min_length=1, max_length=200)
    # finesse = höherer Wert aus STÄ und GES
    ability: Literal["str", "dex", "finesse", "int", "wis", "cha"] = "str"
    proficient: bool = True
    bonus: int = Field(default=0, ge=-10, le=10)  # magisch / sonstiger Angriffsbonus
    damage: str | None = Field(default=None, max_length=50)  # „1W8“
    damage_type: DamageType | None = None
    extra_damage: str | None = Field(default=None, max_length=100)  # „+1W6 Feuer“
    add_modifier: bool = True  # Attributsmodifikator zum Schaden
    range: str | None = Short
    properties: list[str] = Field(default=[], max_length=12)
    rule_id: str | None = Short
    notes: str | None = Field(default=None, max_length=2000)


AreaShapeLit = Literal["cone", "sphere", "line", "cube", "cylinder"]


class SheetArea(BaseModel):
    shape: AreaShapeLit
    size_m: float = Field(gt=0, le=300)


class SheetSpell(BaseModel):
    id: str = SheetId
    name: str = Field(min_length=1, max_length=200)
    level: int = Field(default=0, ge=0, le=9)
    prepared: bool = True
    kind: Literal["attack", "save", "heal", "utility"] = "utility"
    save_ability: Ability | None = None
    damage: str | None = Field(default=None, max_length=50)
    damage_type: DamageType | None = None
    half_on_save: bool = False
    concentration: bool = False
    ritual: bool = False
    area: SheetArea | None = None
    range: str | None = Short
    rule_id: str | None = Short
    notes: str | None = Field(default=None, max_length=2000)


class SheetResource(BaseModel):
    id: str = SheetId
    name: str = Field(min_length=1, max_length=200)
    max: int = Field(default=1, ge=0, le=99)
    used: int = Field(default=0, ge=0, le=99)
    recharge: Literal["short", "long", "none"] = "long"


class SheetSlot(BaseModel):
    max: int = Field(default=0, ge=0, le=9)
    used: int = Field(default=0, ge=0, le=9)


class SheetPact(BaseModel):
    level: int = Field(default=1, ge=1, le=5)
    max: int = Field(default=0, ge=0, le=4)
    used: int = Field(default=0, ge=0, le=4)


class SheetItem(BaseModel):
    id: str = SheetId
    name: str = Field(min_length=1, max_length=200)
    qty: int = Field(default=1, ge=0, le=99999)
    notes: str | None = Short


class SheetCurrency(BaseModel):
    pm: int = Field(default=0, ge=0)
    gm: int = Field(default=0, ge=0)
    em: int = Field(default=0, ge=0)
    sm: int = Field(default=0, ge=0)
    km: int = Field(default=0, ge=0)


class CharacterSheet(BaseModel):
    """Charakterbogen eines SC. Berechnete Werte (RK, Angriffe, SG …) stehen nicht hier,
    sondern entstehen im Frontend (`lib/character.ts`)."""

    version: Literal[1] = 1
    abilities: SheetAbilities = SheetAbilities()
    save_proficiencies: list[Ability] = Field(default=[], max_length=6)
    skills: dict[str, Literal["half", "proficient", "expertise"]] = Field(default={}, max_length=40)
    armor: SheetArmor = SheetArmor()
    shield: bool = False
    ac_formula: Literal["armor", "barbarian", "monk", "natural"] = "armor"
    ac_bonus: int = Field(default=0, ge=-10, le=20)
    ac_override: int | None = Field(default=None, ge=0, le=50)
    hit_die: Literal["W6", "W8", "W10", "W12"] | None = None
    hit_dice_used: int = Field(default=0, ge=0, le=20)
    speed_m: float | None = Field(default=None, ge=0, le=300)
    initiative_extra: int = Field(default=0, ge=-10, le=20)
    spell_ability: Ability | None = None
    spell_bonus: int = Field(default=0, ge=-10, le=10)
    slots: list[SheetSlot] = Field(default=[], max_length=9)
    pact: SheetPact | None = None
    weapons: list[SheetWeapon] = Field(default=[], max_length=40)
    spells: list[SheetSpell] = Field(default=[], max_length=300)
    resources: list[SheetResource] = Field(default=[], max_length=40)
    items: list[SheetItem] = Field(default=[], max_length=300)
    currency: SheetCurrency = SheetCurrency()
    resistances: list[DamageType] = Field(default=[], max_length=13)
    immunities: list[DamageType] = Field(default=[], max_length=13)
    vulnerabilities: list[DamageType] = Field(default=[], max_length=13)
    condition_immunities: list[str] = Field(default=[], max_length=20)
    features: str | None = Field(default=None, max_length=50000)
    proficiencies_text: str | None = Field(default=None, max_length=5000)
    languages: str | None = Field(default=None, max_length=1000)
    inspiration: bool = False
    exhaustion: int = Field(default=0, ge=0, le=6)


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
    sheet: CharacterSheet | None = None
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
    dialogue: str | None = None  # mögliche Dialoge und typische Sätze (nur DM)
    motivation: str | None = None
    secrets: str | None = None
    backstory: str | None = None
    dm_notes: str | None = None
    ac: int | None = None
    hp_max: int | None = None
    speed: str | None = None
    size: CreatureSize | None = None
    str_score: int | None = Field(default=None, ge=1, le=30)
    dex_score: int | None = Field(default=None, ge=1, le=30)
    con_score: int | None = Field(default=None, ge=1, le=30)
    int_score: int | None = Field(default=None, ge=1, le=30)
    wis_score: int | None = Field(default=None, ge=1, le=30)
    cha_score: int | None = Field(default=None, ge=1, le=30)
    challenge: str | None = None
    key_bonuses: str | None = None
    # Schadensarten; None = von der Vorlage erben
    damage_resistances: list[DamageType] | None = Field(default=None, max_length=13)
    damage_immunities: list[DamageType] | None = Field(default=None, max_length=13)
    damage_vulnerabilities: list[DamageType] | None = Field(default=None, max_length=13)
    known_to_players: bool = False
    public_name: str | None = None
    public_description: str | None = None
    # Stat-Vorlage: leere Stat-Felder und fehlende Aktionen kommen von dort
    template_id: int | None = None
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
    """Stat-Felder und Aktionen sind die wirksamen Werte (eigene, sonst aus der Vorlage);
    `inherited` nennt die Felder, die gerade aus der Vorlage stammen."""

    name: str
    template_name: str | None = None
    inherited: list[str] = []
    # Erweiterter Stat-Block der Vorlage (nur lesend, z. B. Merkmale aus der Monster-Bibliothek)
    template_details: dict[str, Any] | None = None

    @model_validator(mode="before")
    @classmethod
    def _apply_template(cls, data: Any) -> Any:
        from app.models import NPC
        from app.models.templates import STAT_FIELDS, effective_actions, inherited_fields, stat

        if not isinstance(data, NPC) or data.template is None:
            return data
        values = {k: getattr(data, k) for k in cls.model_fields if hasattr(data, k)}
        values.update({f: stat(data, f) for f in STAT_FIELDS})
        values["actions"] = effective_actions(data)
        values["template_name"] = data.template.name
        values["inherited"] = inherited_fields(data)
        values["template_details"] = data.template.details
        return values


# ---------------------------------------------------------------- Phase 2: Begegnungsgedächtnis

Attitude = Literal["allied", "friendly", "neutral", "suspicious", "hostile"]
ThreadKind = Literal["promise", "debt", "rumor", "consequence"]
ThreadStatus = Literal["open", "resolved", "dropped"]
EntityType = Literal[
    "pc",
    "npc",
    "faction",
    "session",
    "interaction",
    "thread",
    "location",
    "map",
    "adventure",
    "scene",
    "quest",
    "house_rule",
    "handout",
    "timeline_event",
    "stat_template",
    "random_table",
]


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


class RuleRef(BaseModel):
    """Regelverweis [[regel:…]] in einem Eintrag; `ref` ist die Regel-ID (alte Texte: Slug)."""

    ref: str
    label: str
    field: str


# ---------------------------------------------------------------- Phase 3: Orte & Karten

LocationType = Literal["world", "region", "city", "area", "building", "dungeon", "room", "other"]
MapKind = Literal["overview", "battlemap"]


class LocationSecretIO(_Orm):
    description: str = Field(min_length=1)
    skill_key: str | None = None
    dc: int | None = Field(default=None, ge=0, le=40)
    discovered: bool = False


class LocationNpcIO(_Orm):
    """NSC, den man an einem Ort antrifft."""

    npc_id: int
    role: str | None = Field(default=None, max_length=200)  # „Wache“, „Ladenbesitzerin“
    count: int = Field(default=1, ge=1, le=100)
    when: str | None = Field(default=None, max_length=100)  # „tagsüber“, „nachts“
    player_description: str | None = None  # was die Spieler sehen
    dialogue: str | None = None  # Dialog-Optionen an diesem Ort (nur DM)


class LocationFields(BaseModel):
    parent_id: int | None = None
    type: LocationType = "other"
    read_aloud: str | None = None
    visible_details: str | None = None
    dm_notes: str | None = None
    sort_order: int = 0
    known_to_players: bool = False
    secrets: list[LocationSecretIO] = []
    npcs: list[LocationNpcIO] = Field(default=[], max_length=200)


class LocationCreate(LocationFields):
    name: str = Name()


class LocationUpdate(LocationFields):
    name: str | None = Name(required=False)
    type: LocationType | None = None  # type: ignore[assignment]
    sort_order: int | None = None  # type: ignore[assignment]
    known_to_players: bool | None = None  # type: ignore[assignment]
    secrets: list[LocationSecretIO] | None = None  # type: ignore[assignment]
    npcs: list[LocationNpcIO] | None = None  # type: ignore[assignment]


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
    vision_auto: bool = False


class FloorRef(BaseModel):
    """Ein Stockwerk eines Gebäudes (Erdgeschoss: level 0)."""

    id: int
    name: str
    level: int


class RevealCells(BaseModel):
    """Felder einer gebauten Karte aufdecken (Sichtlinien), als Rechtecke gespeichert."""

    cols: int = Field(ge=1, le=500)
    rows: int = Field(ge=1, le=500)
    cells: list[tuple[int, int]] = Field(max_length=250_000)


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
    vision_auto: bool | None = None  # type: ignore[assignment]


class MapOut(MapFields, _Meta):
    name: str
    media_id: int | None  # None = gebaute Karte (Layout statt Bild)
    has_layout: bool = False
    width: int | None = None
    height: int | None = None
    pins: list[MapPinIO] = []
    reveals: list[RevealIO] = []
    building_id: int | None = None
    level: int = 0


# ---------------------------------------------------------------- Kartenbau
# Layout einer gebauten Karte. Koordinaten in Feldern; Wände liegen auf Rasterpunkten.

LAYOUT_MAX = 150
WallKind = Literal[
    "wall",
    "door",
    "door_open",
    "door_locked",
    "secret_door",
    "window",
    "portcullis",
    "curtain",
    "railing",
]
CatalogId = Field(pattern=r"^[a-z0-9_]{1,40}$")
ElementId = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")


class LayoutWall(BaseModel):
    id: str = ElementId
    x1: int = Field(ge=0, le=LAYOUT_MAX)
    y1: int = Field(ge=0, le=LAYOUT_MAX)
    x2: int = Field(ge=0, le=LAYOUT_MAX)
    y2: int = Field(ge=0, le=LAYOUT_MAX)
    kind: WallKind = "wall"

    @model_validator(mode="after")
    def _straight(self) -> "LayoutWall":
        dx, dy = abs(self.x2 - self.x1), abs(self.y2 - self.y1)
        if dx == dy == 0 or (dx and dy and dx != dy):
            raise ValueError("Wände verlaufen waagerecht, senkrecht oder im 45°-Winkel")
        return self


class LayoutObject(BaseModel):
    id: str = ElementId
    type: str = CatalogId
    col: float = Field(ge=0, le=LAYOUT_MAX)
    row: float = Field(ge=0, le=LAYOUT_MAX)
    w: float = Field(default=1, gt=0, le=40)
    h: float = Field(default=1, gt=0, le=40)
    rot: int = Field(default=0, ge=0, lt=360)
    hidden: bool = False  # nur der DM sieht es (Falle, versteckte Truhe)
    label: str | None = Field(default=None, max_length=200)
    # Lichtquelle: heller Radius in m (dämmrig noch einmal so weit); None = Vorgabe des Katalogs
    light_m: float | None = Field(default=None, ge=0, le=60)


class LayoutLabel(BaseModel):
    id: str = ElementId
    col: float = Field(ge=0, le=LAYOUT_MAX)
    row: float = Field(ge=0, le=LAYOUT_MAX)
    text: str = Field(min_length=1, max_length=200)
    dm_only: bool = True


class LayoutData(BaseModel):
    """Inhalt einer gebauten Karte (Format-Version 1).

    `terrain` hat cols*rows Einträge (zeilenweise), jeder ein Index in `palette`, -1 = leer.
    """

    version: Literal[1] = 1
    palette: list[str] = Field(default=[], max_length=64)
    terrain: list[int] = Field(default=[], max_length=LAYOUT_MAX * LAYOUT_MAX)
    walls: list[LayoutWall] = Field(default=[], max_length=4000)
    objects: list[LayoutObject] = Field(default=[], max_length=4000)
    labels: list[LayoutLabel] = Field(default=[], max_length=500)
    # Umgebungslicht (Regeln 2024): hell, dämmrig oder dunkel
    ambient: Literal["bright", "dim", "dark"] = "bright"

    @model_validator(mode="after")
    def _palette(self) -> "LayoutData":
        for name in self.palette:
            if not (1 <= len(name) <= 40) or not all(c.isalnum() or c == "_" for c in name):
                raise ValueError(f"Ungültiger Untergrund: {name!r}")
        if any(t < -1 or t >= len(self.palette) for t in self.terrain):
            raise ValueError("Untergrund verweist auf einen unbekannten Paletteneintrag")
        return self


class LayoutIO(BaseModel):
    cols: int = Field(ge=1, le=LAYOUT_MAX)
    rows: int = Field(ge=1, le=LAYOUT_MAX)
    data: LayoutData
    revision: int = 0  # beim Speichern: Stand, auf dem die Änderung beruht

    @model_validator(mode="after")
    def _size(self) -> "LayoutIO":
        if self.data.terrain and len(self.data.terrain) != self.cols * self.rows:
            raise ValueError("Untergrund passt nicht zur Kartengröße")
        for w in self.data.walls:
            if max(w.x1, w.x2) > self.cols or max(w.y1, w.y2) > self.rows:
                raise ValueError("Wand liegt außerhalb der Karte")
        return self


STAMP_MAX = 40


class StampIn(BaseModel):
    name: str = Name()
    campaign_id: int | None = None  # None = für alle Kampagnen
    cols: int = Field(ge=1, le=STAMP_MAX)
    rows: int = Field(ge=1, le=STAMP_MAX)
    data: LayoutData

    @model_validator(mode="after")
    def _size(self) -> "StampIn":
        LayoutIO(cols=self.cols, rows=self.rows, data=self.data)
        return self


class StampUpdate(BaseModel):
    name: str | None = Name(required=False)


class StampOut(BaseModel):
    id: int
    name: str
    campaign_id: int | None
    cols: int
    rows: int
    data: LayoutData


class BuiltMapCreate(BaseModel):
    name: str = Name()
    location_id: int | None = None
    cols: int = Field(default=25, ge=1, le=LAYOUT_MAX)
    rows: int = Field(default=20, ge=1, le=LAYOUT_MAX)
    fog_enabled: bool = False
    fill: str | None = Field(default=None, pattern=r"^[a-z0-9_]{1,40}$")  # Start-Untergrund
    data: LayoutData | None = None  # z. B. vom Schnellkarten-Generator


class FloorCreate(BaseModel):
    """Neues Stockwerk über bzw. unter den vorhandenen; Layout kommt vom Frontend (Umriss)."""

    direction: Literal["up", "down"]
    name: str = Name()
    data: LayoutData | None = None


# Phase-4-Werte (auch von der Spieleransicht genutzt)
AdventureStatus = Literal["planned", "running", "finished", "abandoned"]
SceneType = Literal["combat", "social", "exploration", "mixed"]
SceneStatus = Literal["planned", "played", "skipped"]
SceneRole = Literal["enemy", "ally", "neutral", "quest_giver"]
QuestType = Literal["main", "side", "personal"]
QuestStatus = Literal["open", "active", "completed", "failed"]


# ---------------------------------------------------------------- Spieleransicht
# Eigene, bewusst schmale Schemas: Hier darf nie ein DM-Feld auftauchen.


class PlayerPin(BaseModel):
    x: float
    y: float
    label: str | None
    color: str | None


class PlayerLayout(BaseModel):
    cols: int
    rows: int
    data: LayoutData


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
    # gebaute Karte: nur aufgedeckte Felder, ohne Verborgenes, Geheimtüren als Wand
    layout: PlayerLayout | None = None


class PlayerPortrait(BaseModel):
    """Porträt eines PCs oder NPCs – nur Name und öffentliche Beschreibung."""

    name: str
    description: str | None
    has_image: bool


class PlayerText(BaseModel):
    """Vorlesetext (Ort oder frei vom DM eingegeben) – Verweise sind bereits zu Text aufgelöst."""

    title: str | None
    text: str


class PlayerHandout(BaseModel):
    title: str
    text: str | None
    has_image: bool


class PlayerQuest(BaseModel):
    """Quest in Spielerformulierung: nie DM-Beschreibung oder -Notizen."""

    title: str
    type: QuestType
    status: QuestStatus
    text: str | None


PresentationMode = Literal["blank", "map", "portrait", "read_aloud", "handout", "quests", "battle"]


class PlayerToken(BaseModel):
    """Figur auf der Spieler-Battlemap: keine TP-Zahlen, keine Notizen, verdeckte fehlen ganz."""

    id: int
    name: str
    is_pc: bool
    col: int
    row: int
    size: CreatureSize
    current: bool
    defeated: bool
    # Gegner mit höchstens der Hälfte ihrer TP (grober Hinweis, nie Zahlen)
    badly_hurt: bool
    conditions: list[str]
    has_portrait: bool
    # steht auf einem anderen Stockwerk und ist durch eine Öffnung zu sehen („↓ EG“)
    level_label: str | None = None


class PlayerArea(BaseModel):
    """Wirkungsbereich für die Spieler (nur nicht verborgene)."""

    shape: str
    origin_x: float
    origin_y: float
    direction: float
    size_m: float
    width_m: float
    color: str | None
    label: str | None


class PlayerBattle(BaseModel):
    round: int
    map: PlayerMap | None  # None = keine Karte oder kein Raster
    tokens: list[PlayerToken]
    areas: list[PlayerArea] = []


class PresentationState(BaseModel):
    mode: PresentationMode
    map: PlayerMap | None = None
    portrait: PlayerPortrait | None = None
    read_aloud: PlayerText | None = None
    handout: PlayerHandout | None = None
    quests: list[PlayerQuest] | None = None
    battle: PlayerBattle | None = None
    version: int


class PresentIn(BaseModel):
    """Was der DM zeigen will. Je Modus genügt eine Angabe:
    map → map_id · portrait → npc_id oder pc_id · read_aloud → location_id oder text (+ title)
    · handout → handout_id · quests → quest_id (eine Quest) oder campaign_id (alle aktiven)
    · battle → campaign_id (Kampfkarte des laufenden Kampfes).
    """

    mode: PresentationMode
    map_id: int | None = None
    npc_id: int | None = None
    pc_id: int | None = None
    location_id: int | None = None
    handout_id: int | None = None
    quest_id: int | None = None
    campaign_id: int | None = None
    title: str | None = Field(default=None, max_length=200)
    text: str | None = None


class PresentationTarget(PresentIn):
    """Für den DM: was gerade gezeigt wird (zum Hervorheben der Knöpfe)."""

    version: int


# ---------------------------------------------------------------- Spieleransicht v2: Handouts


class HandoutFields(BaseModel):
    media_id: int | None = None
    text: str | None = None
    dm_notes: str | None = None
    shown_session_id: int | None = None


class HandoutCreate(HandoutFields):
    title: str = Name()


class HandoutUpdate(HandoutFields):
    title: str | None = Name(required=False)


class HandoutOut(HandoutFields, _Meta):
    title: str


# ---------------------------------------------------------------- Phase 4: Abenteuer & Quests


class AdventureHookIO(_Orm):
    text: str = Field(min_length=1)
    pc_id: int | None = None
    used: bool = False


class AdventureFactionIO(_Orm):
    faction_id: int
    role: str | None = None


class AdventureFields(BaseModel):
    main_goal: str | None = None
    summary: str | None = None
    possible_outcomes: str | None = None
    dm_notes: str | None = None
    status: AdventureStatus = "planned"
    hooks: list[AdventureHookIO] = []
    factions: list[AdventureFactionIO] = []


class AdventureCreate(AdventureFields):
    title: str = Name()


class AdventureUpdate(AdventureFields):
    title: str | None = Name(required=False)
    status: AdventureStatus | None = None  # type: ignore[assignment]
    hooks: list[AdventureHookIO] | None = None  # type: ignore[assignment]
    factions: list[AdventureFactionIO] | None = None  # type: ignore[assignment]


class AdventureOut(AdventureFields, _Meta):
    title: str


class SceneMemberIO(BaseModel):
    """Ein einzelner Gegner einer Gruppe zu Kampfbeginn."""

    hp_percent: int = Field(default=100, ge=10, le=300)
    conditions: list[str] = Field(default=[], max_length=15)  # Regel-IDs wie im Tracker


class SceneParticipantIO(_Orm):
    npc_id: int
    role: SceneRole = "enemy"
    count: int = Field(default=1, ge=1, le=100)
    # TP zu Kampfbeginn in Prozent: 50 = „Verletzt“, 150 = „Elite“
    hp_percent: int = Field(default=100, ge=10, le=300)
    # Einzeln eingestellt (Index = Gegner 1, 2, …); fehlende Einträge nehmen den Gruppenwert
    members: list[SceneMemberIO] | None = Field(default=None, max_length=100)


class SceneBranchIO(_Orm):
    to_scene_id: int | None = None
    condition: str = Field(min_length=1)


class SceneFields(BaseModel):
    type: SceneType = "combat"
    location_id: int | None = None
    map_id: int | None = None
    description: str | None = None
    tactics: str | None = None
    music_mood: str | None = Field(default=None, max_length=100)
    status: SceneStatus = "planned"
    played_session_id: int | None = None
    sort_order: int = 0
    participants: list[SceneParticipantIO] = []
    branches: list[SceneBranchIO] = []


class SceneCreate(SceneFields):
    title: str = Name()


class SceneUpdate(SceneFields):
    title: str | None = Name(required=False)
    type: SceneType | None = None  # type: ignore[assignment]
    status: SceneStatus | None = None  # type: ignore[assignment]
    sort_order: int | None = None  # type: ignore[assignment]
    participants: list[SceneParticipantIO] | None = None  # type: ignore[assignment]
    branches: list[SceneBranchIO] | None = None  # type: ignore[assignment]


class SceneOut(SceneFields, _Meta):
    title: str
    adventure_id: int


class QuestUpdateIn(BaseModel):
    text: str = Field(min_length=1)
    session_id: int | None = None


class QuestUpdateOut(_Orm):
    id: int
    text: str
    session_id: int | None
    created_at: datetime


class QuestFields(BaseModel):
    adventure_id: int | None = None
    type: QuestType = "side"
    status: QuestStatus = "open"
    giver_npc_id: int | None = None
    location_id: int | None = None
    description: str | None = None
    player_description: str | None = None
    dm_notes: str | None = None
    started_session_id: int | None = None
    ended_session_id: int | None = None


class QuestCreate(QuestFields):
    title: str = Name()


class QuestUpdate(QuestFields):
    title: str | None = Name(required=False)
    type: QuestType | None = None  # type: ignore[assignment]
    status: QuestStatus | None = None  # type: ignore[assignment]


class QuestOut(QuestFields, _Meta):
    title: str
    updates: list[QuestUpdateOut] = []


class RewardFields(BaseModel):
    scene_id: int | None = None
    quest_id: int | None = None
    description: str | None = None
    value_gp: int | None = Field(default=None, ge=0)
    given_to_pc_id: int | None = None
    given_session_id: int | None = None


class RewardCreate(RewardFields):
    name: str = Name()


class RewardUpdate(RewardFields):
    name: str | None = Name(required=False)


class RewardOut(RewardFields, _Meta):
    name: str


class SessionCloseIn(BaseModel):
    summary: str | None = None
    played_scene_ids: list[int] = []


TableCategory = Literal["names", "encounters", "loot", "weather", "rumors", "other"]


class RandomTableCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: TableCategory = "other"
    entries: str | None = None
    notes: str | None = None


class RandomTableUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    category: TableCategory | None = None
    entries: str | None = None
    notes: str | None = None


class RandomTableOut(RandomTableCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    campaign_id: int
    updated_at: datetime


class QuickNoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


class SessionCloseOut(BaseModel):
    session: SessionOut
    backup_file: str | None


class LongRestPc(BaseModel):
    id: int
    name: str
    hp_before: int | None
    hp_current: int | None
    hp_max: int | None


class LongRestOut(BaseModel):
    """Ergebnis einer langen Rast: anwesende SC mit TP vorher/nachher."""

    pcs: list[LongRestPc]


# ---------------------------------------------------------------- Phase 5: Regeln

RuleLang = Literal["de", "en"]
RuleCategoryKey = Literal[
    "condition",
    "action",
    "rule",
    "spell",
    "equipment",
    "magic_item",
    "weapon_mastery",
    "creature",
    "character_class",
    "origin",
    "feat",
    "other",
]
OverrideMode = Literal["replace", "supplement"]


class HouseRuleFields(BaseModel):
    lang: RuleLang = "de"
    category: RuleCategoryKey = "other"
    subcategory: str | None = Field(default=None, max_length=100)
    summary: str | None = None
    details: str | None = None
    aliases: list[str] = []
    overrides: str | None = Field(default=None, max_length=200)
    override_mode: OverrideMode = "supplement"
    author: str | None = Field(default=None, max_length=200)


class HouseRuleCreate(HouseRuleFields):
    title: str = Name()


class HouseRuleUpdate(HouseRuleFields):
    title: str | None = Name(required=False)
    lang: RuleLang | None = None  # type: ignore[assignment]
    category: RuleCategoryKey | None = None  # type: ignore[assignment]
    aliases: list[str] | None = None  # type: ignore[assignment]
    override_mode: OverrideMode | None = None  # type: ignore[assignment]


class HouseRuleOut(HouseRuleFields, _Meta):
    title: str


# ---------------------------------------------------------------- Phase 5: Initiative

CombatantKind = Literal["pc", "npc", "other"]


class CombatantIn(BaseModel):
    kind: CombatantKind = "other"
    pc_id: int | None = None
    npc_id: int | None = None
    name: str | None = Field(default=None, max_length=200)
    count: int = Field(default=1, ge=1, le=20)  # mehrere gleiche Gegner auf einmal
    initiative: int | None = None
    hidden: bool = False


class EffectUntil(BaseModel):
    """Ablauf: zu Beginn bzw. am Ende des Zugs von `who` in Runde `round`."""

    who: int
    at: Literal["start", "end"]
    round: int = Field(ge=1, le=10_000)


class EffectSave(BaseModel):
    """Wiederholter Rettungswurf am Ende jedes Zugs des Betroffenen."""

    ability: Ability
    dc: int = Field(ge=1, le=40)


class EffectIO(BaseModel):
    """Zustand oder Effekt mit Dauer an einem Teilnehmer (z. B. Gelähmt durch einen Zauber)."""

    id: str = Field(min_length=1, max_length=40)
    label: str = Field(min_length=1, max_length=200)
    condition: str | None = Field(default=None, max_length=100)
    source_id: int | None = None
    until: EffectUntil | None = None
    save: EffectSave | None = None
    # endet, wenn dieser Teilnehmer die Konzentration verliert
    concentration_of: int | None = None


class CombatantPatch(BaseModel):
    name: str | None = Name(required=False)
    initiative: int | None = None
    initiative_bonus: int | None = None
    hp_current: int | None = Field(default=None, ge=0)
    hp_max: int | None = Field(default=None, ge=0)
    hp_temp: int | None = Field(default=None, ge=0)
    ac: int | None = None
    conditions: list[str] | None = None
    hidden: bool | None = None
    note: str | None = None
    death_successes: int | None = Field(default=None, ge=0, le=3)
    death_failures: int | None = Field(default=None, ge=0, le=3)
    legendary_max: int | None = Field(default=None, ge=0, le=10)
    legendary_used: int | None = Field(default=None, ge=0, le=10)
    reaction_used: bool | None = None
    # Verbrauch begrenzter NPC-Fähigkeiten: Aktionsname → Anzahl (ersetzt den ganzen Eintrag)
    effects: list[EffectIO] | None = Field(default=None, max_length=50)
    light_m: float | None = Field(default=None, ge=0, le=60)
    darkvision_m: float | None = Field(default=None, ge=0, le=120)
    level: int | None = Field(default=None, ge=-20, le=20)
    resources_used: dict[str, Annotated[int, Field(ge=0, le=99)]] | None = Field(
        default=None, max_length=50
    )
    # Battlemap: beide setzen oder beide null (= von der Karte nehmen)
    col: int | None = Field(default=None, ge=0, le=1000)
    row: int | None = Field(default=None, ge=0, le=1000)
    size: CreatureSize | None = None


class CombatantOut(BaseModel):
    id: int
    kind: CombatantKind
    pc_id: int | None
    npc_id: int | None
    name: str
    initiative: int | None
    initiative_bonus: int
    hp_current: int | None
    hp_max: int | None
    hp_temp: int
    ac: int | None
    conditions: list[str]
    hidden: bool
    note: str | None
    portrait_media_id: int | None
    # Battlemap: Position in Feldern (None = nicht platziert), Größe, Bewegungsrate als Text
    col: int | None
    row: int | None
    size: CreatureSize
    speed: str | None
    death_successes: int
    death_failures: int
    legendary_max: int | None
    legendary_used: int
    reaction_used: bool
    resources_used: dict[str, int] = {}
    effects: list[EffectIO] = []
    light_m: float | None = None
    darkvision_m: float | None = None
    level: int = 0
    # So erscheint der Teilnehmer in der Spieleransicht (z. B. „Unbekannte Gestalt“)
    player_name: str
    # False = NPC ist weder bekannt noch Gegnertyp → Spieler sehen nur den Platzhalter
    name_visible_to_players: bool


AreaShape = Literal["cone", "sphere", "line", "cube", "cylinder"]


class CombatAreaFields(BaseModel):
    shape: AreaShape
    # Ursprung in Feldeinheiten (0.5 = Mitte des ersten Felds); Richtung in Grad
    origin_x: float = Field(ge=-1, le=1000)
    origin_y: float = Field(ge=-1, le=1000)
    direction: float = 0
    size_m: float = Field(gt=0, le=300)
    width_m: float = Field(default=1.5, gt=0, le=60)
    color: str | None = Field(default=None, max_length=20)
    label: str | None = Field(default=None, max_length=100)
    hidden: bool = False
    level: int = Field(default=0, ge=-20, le=20)


class CombatAreaPatch(BaseModel):
    origin_x: float | None = Field(default=None, ge=-1, le=1000)
    origin_y: float | None = Field(default=None, ge=-1, le=1000)
    direction: float | None = None
    size_m: float | None = Field(default=None, gt=0, le=300)
    width_m: float | None = Field(default=None, gt=0, le=60)
    color: str | None = Field(default=None, max_length=20)
    label: str | None = Field(default=None, max_length=100)
    hidden: bool | None = None


class CombatAreaOut(BaseModel):
    id: int
    shape: AreaShape
    origin_x: float
    origin_y: float
    direction: float
    size_m: float
    width_m: float
    color: str | None
    label: str | None
    hidden: bool
    level: int = 0


class CombatStart(BaseModel):
    session_id: int | None = None
    scene_id: int | None = None  # Gegner und Verbündete der Szene übernehmen
    pc_ids: list[int] = []


class CombatPatch(BaseModel):
    round: int | None = Field(default=None, ge=1)
    current_id: int | None = None
    shown_to_players: bool | None = None
    map_id: int | None = None  # Battlemap; null = keine Karte
    # Teilnehmer der Nachbarebene, die ein SC durch eine Öffnung sieht (vom DM-Frontend)
    player_across: list[int] | None = Field(default=None, max_length=500)


class CombatOut(BaseModel):
    id: int
    campaign_id: int
    session_id: int | None
    scene_id: int | None
    map_id: int | None
    status: Literal["active", "ended"]
    round: int
    current_id: int | None
    shown_to_players: bool
    combatants: list[CombatantOut]  # in Zugreihenfolge
    areas: list[CombatAreaOut] = []  # Wirkungsbereiche auf der Battlemap
    player_across: list[int] = []


class PlayerCombatant(BaseModel):
    """Für die Spieler: keine TP, keine Notizen, verdeckte Teilnehmer fehlen ganz."""

    id: int
    name: str
    is_pc: bool
    current: bool
    defeated: bool
    conditions: list[str]
    portrait_media_id: int | None


class PlayerInitiative(BaseModel):
    round: int
    combatants: list[PlayerCombatant]


# ---------------------------------------------------------------- Phase 5: Tags

TagColor = Literal["gray", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink"]


class TagCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    color: TagColor | None = None


class TagUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    color: TagColor | None = None


class TagOut(_Orm):
    id: int
    campaign_id: int
    name: str
    color: TagColor | None
    count: int = 0  # Anzahl getaggter (nicht gelöschter) Einträge


class EntityTagsSet(BaseModel):
    tag_ids: list[int]


# ---------------------------------------------------------------- Phase 5: Zeitleiste


class TimelineEventCreate(BaseModel):
    title: str = Name()
    ingame_date: str | None = Field(default=None, max_length=200)
    description: str | None = None
    session_id: int | None = None


class TimelineEventUpdate(BaseModel):
    title: str | None = Name(required=False)
    ingame_date: str | None = Field(default=None, max_length=200)
    description: str | None = None
    session_id: int | None = None


class TimelineEventOut(_Meta):
    title: str
    ingame_date: str | None
    description: str | None
    session_id: int | None


TimelineKind = Literal["session", "interaction", "event"]


class TimelineEntry(BaseModel):
    kind: TimelineKind
    id: int
    title: str
    subtitle: str | None = None
    text: str | None = None  # Klartext-Auszug
    ingame_date: str | None  # angezeigtes Datum (bei Begegnungen ggf. das der Sitzung)
    date_inherited: bool = False  # Datum stammt von der Sitzung
    sort_key: int | None  # None = Datum nicht erkennbar
    session_id: int | None = None
    session_number: int | None = None


# ---------------------------------------------------------------- Phase 5: Beziehungsgraph

GraphNodeType = Literal["pc", "npc", "faction"]
GraphEdgeKind = Literal["attitude", "member", "met", "mention"]


class GraphNode(BaseModel):
    key: str  # „npc:12“
    type: GraphNodeType
    id: int
    label: str
    subtitle: str | None = None
    portrait_media_id: int | None = None
    inactive: bool = False  # NPC tot/verschwunden, PC ausgeschieden
    group_attitude: Attitude | None = None  # NPC: aktuelle Haltung zur ganzen Gruppe


class GraphEdge(BaseModel):
    source: str
    target: str
    kind: GraphEdgeKind
    attitude: Attitude | None = None  # bei kind = attitude
    count: int = 1  # Begegnungen bzw. Erwähnungen
    label: str | None = None


class RelationGraph(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


# ------------------------------------------------------------------ Stimmungsmusik


class MusicTrackOut(BaseModel):
    path: str
    title: str


class MusicMoodOut(BaseModel):
    name: str
    tracks: list[MusicTrackOut]


class MusicLibrary(BaseModel):
    folder: str
    default_folder: str
    is_default: bool
    exists: bool
    moods: list[MusicMoodOut]


class ExportPick(BaseModel):
    id: int
    title: str
    linked: bool  # gehört über Szenen, Orte, Fraktionen oder Verweise ohnehin dazu


class AdventureExportInfo(BaseModel):
    picks: dict[str, list[ExportPick]]  # je Art: npc, location, handout, random_table
    counts: dict[str, int]
    image_maps: list[str]  # Bildkarten der Szenen – nicht in der Datei


class TrashEntryOut(BaseModel):
    """Gelöschter Eintrag im Papierkorb; `restore_path` holt ihn zurück (POST)."""

    kind: str
    kind_label: str
    id: int
    title: str
    deleted_at: datetime
    restore_path: str


class MusicSettingsIn(BaseModel):
    folder: str | None = Field(default=None, max_length=1000)


class AssetOut(BaseModel):
    id: str
    name: str
    category: str
    path: str
    w: int
    h: int


class AssetLibrary(BaseModel):
    folder: str
    default_folder: str
    is_default: bool
    exists: bool
    cell_px: int
    assets: list[AssetOut]


class AssetSettingsIn(BaseModel):
    folder: str | None = Field(default=None, max_length=1000)
    cell_px: int | None = Field(default=None, ge=10, le=2000)


# ---------------------------------------------------------------- Stat-Vorlagen


class StatTemplateFields(BaseModel):
    creature_type: str | None = Field(default=None, max_length=200)
    ac: int | None = Field(default=None, ge=0, le=40)
    hp_max: int | None = Field(default=None, ge=0)
    speed: str | None = Field(default=None, max_length=100)
    size: CreatureSize | None = None
    str_score: int | None = Field(default=None, ge=1, le=30)
    dex_score: int | None = Field(default=None, ge=1, le=30)
    con_score: int | None = Field(default=None, ge=1, le=30)
    int_score: int | None = Field(default=None, ge=1, le=30)
    wis_score: int | None = Field(default=None, ge=1, le=30)
    cha_score: int | None = Field(default=None, ge=1, le=30)
    challenge: str | None = Field(default=None, max_length=20)
    key_bonuses: str | None = None
    damage_resistances: list[DamageType] | None = Field(default=None, max_length=13)
    damage_immunities: list[DamageType] | None = Field(default=None, max_length=13)
    damage_vulnerabilities: list[DamageType] | None = Field(default=None, max_length=13)
    notes: str | None = None
    source_rule_id: str | None = Field(default=None, max_length=200)
    details: dict[str, Any] | None = None
    portrait_media_id: int | None = None
    actions: list[NPCActionIO] = []


class StatTemplateCreate(StatTemplateFields):
    name: str = Name()


class StatTemplateUpdate(StatTemplateFields):
    name: str | None = Name(required=False)
    actions: list[NPCActionIO] | None = None  # type: ignore[assignment]


class StatTemplateOut(StatTemplateFields, _Meta):
    campaign_id: int | None = None  # NULL = zentrale Vorlage (alle Kampagnen)
    name: str
    npc_count: int = 0  # verknüpfte NPCs (ohne Papierkorb)


# ---------------------------------------------------------------- Monster-Bibliothek


class LibraryMonsterOut(StatTemplateFields):
    id: str  # "lib:<datei>#<name>" – steht beim Kopieren als source_rule_id in der Vorlage
    file: str
    name: str
    family: str | None = None
    image: str | None = None  # relativ zum Bibliotheksordner, abrufbar über /api/library/image


class LibraryCopyIn(BaseModel):
    id: str = Field(min_length=1, max_length=500)


class LibraryErrorOut(BaseModel):
    file: str
    message: str


class MonsterLibraryOut(BaseModel):
    folder: str
    default_folder: str
    is_default: bool
    exists: bool
    monsters: list[LibraryMonsterOut]
    errors: list[LibraryErrorOut]


class MonsterLibrarySettingsIn(BaseModel):
    folder: str | None = Field(default=None, max_length=1000)  # leer = Standardordner


class NpcFromTemplate(BaseModel):
    """Aus einer Vorlage einen neuen NPC anlegen."""

    name: str | None = Name(required=False)
    is_generic: bool = True
    campaign_id: int | None = None  # Kampagne des neuen NPCs (Pflicht bei zentralen Vorlagen)
