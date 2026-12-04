"""Dateiformat für den Abenteuer-Import („dm-assistent/abenteuer“, Version 1).

Ein ganzes Abenteuer in einer JSON-Datei: Abenteuer mit Aufhängern, Fraktionen, Orte und Räume,
NSC mit Dialogen und Werten, Karten, Szenen mit Beteiligten und Verzweigungen, Quests, Handouts
und Zufallstabellen. Einträge verweisen über einen frei gewählten `key` aufeinander (nicht über
IDs). Ein Verweis, der in der Datei nicht vorkommt, wird mit gleichnamigen Einträgen der Kampagne
verbunden (Groß-/Kleinschreibung egal). Texte dürfen Verweise wie `[[npc:schmied|Brann]]`
enthalten – der Import ersetzt den Schlüssel durch die neue ID.

Die Beschreibung für Menschen (und als Vorlage für eine KI) steht in `docs/ABENTEUER-FORMAT.md`,
das JSON-Schema in `docs/abenteuer-format.schema.json` (aus diesen Modellen erzeugt:
`uv run python -m app.adventure_format > ../docs/abenteuer-format.schema.json`).

Unbekannte Felder führen nicht zum Abbruch, sondern zu einer Warnung (Dateien aus einer KI
enthalten gern ein Feld zu viel).
"""

import json
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas import (
    AdventureStatus,
    CreatureSize,
    DamageType,
    LayoutData,
    LocationType,
    NPCActionIO,
    NpcStatus,
    QuestType,
    SceneMemberIO,
    SceneRole,
    SceneType,
    TableCategory,
)

FORMAT = "dm-assistent/abenteuer"

Key = Field(
    pattern=r"^[a-z0-9][a-z0-9_-]{0,59}$",
    description="Eigener Schlüssel für Verweise (klein, ohne Leerzeichen), z. B. „schmied-brann“",
)
Ref = Field(
    default=None,
    description="Schlüssel eines Eintrags aus dieser Datei oder Name eines vorhandenen Eintrags",
)
Text = Field(default=None, description="Markdown; Verweise wie [[npc:schlüssel|Anzeige]] erlaubt")


class _In(BaseModel):
    model_config = ConfigDict(extra="allow")


class SecretIn(_In):
    """Geheimnis eines Orts (nur DM), optional mit Fertigkeitsprobe."""

    description: str = Field(min_length=1)
    skill: str | None = Field(
        default=None, description="Fertigkeit (englischer Schlüssel, z. B. perception, insight)"
    )
    dc: int | None = Field(default=None, ge=0, le=40)


class FactionIn(_In):
    key: str = Key
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Text
    goals: str | None = Text
    secrets: str | None = Text
    known_to_players: bool = False


class DialogueIn(_In):
    """Mögliche Gesprächssituation eines NSC mit typischen Sätzen."""

    situation: str = Field(min_length=1, description="z. B. „Begrüßung“, „Wenn bedroht“")
    lines: list[str] = Field(default=[], description="wörtliche Sätze, je ein Eintrag")
    note: str | None = Field(default=None, description="Hinweis für den DM (Ton, Bedingung)")


class LocationNpcIn(_In):
    """NSC, den man an diesem Ort antrifft (Wache am Tor, Ladenbesitzerin …)."""

    npc: str = Field(description="Schlüssel des NSC")
    role: str | None = Field(default=None, max_length=200, description="z. B. „Torwache“")
    count: int = Field(default=1, ge=1, le=100)
    when: str | None = Field(default=None, max_length=100, description="z. B. „tagsüber“")
    player_description: str | None = Field(
        default=None, description="Was die Spieler hier sehen (zum Zeigen in der Spieleransicht)"
    )
    dialogue: str | None = Field(default=None, description="Dialog-Optionen an diesem Ort")
    dialogues: list[DialogueIn] = Field(
        default=[], description="Strukturiert (werden an `dialogue` angehängt)"
    )


class LocationIn(_In):
    """Ort oder Raum. Räume eines Dungeons: `type: room` mit `parent` auf den Dungeon."""

    key: str = Key
    name: str = Field(min_length=1, max_length=200)
    type: LocationType = "other"
    parent: str | None = Ref
    read_aloud: str | None = Field(default=None, description="Vorlesetext (Raumbeschreibung)")
    visible_details: str | None = Text
    dm_notes: str | None = Text
    known_to_players: bool = False
    secrets: list[SecretIn] = []
    npcs: list[LocationNpcIn] = Field(default=[], description="NSC, die man hier antrifft")


class NpcIn(_In):
    """NSC oder Gegnertyp. Werte entweder direkt oder über `creature` (Kreatur aus dem
    Regelwerk, z. B. „Goblin-Krieger“ – die App übernimmt deren Werte)."""

    key: str = Key
    name: str = Field(min_length=1, max_length=200)
    title: str | None = Field(default=None, max_length=200)
    faction: str | None = Ref
    home_location: str | None = Ref
    current_location: str | None = Ref
    status: NpcStatus = "alive"
    is_generic: bool = Field(
        default=False, description="Gegnertyp (z. B. „Wolf“), der mehrfach vorkommt"
    )
    appearance: str | None = Text
    voice: str | None = Text
    motivation: str | None = Text
    secrets: str | None = Text
    backstory: str | None = Text
    dm_notes: str | None = Text
    dialogue: str | None = Field(default=None, description="Dialoge als freier Markdown-Text")
    dialogues: list[DialogueIn] = Field(
        default=[], description="Dialoge strukturiert (werden an `dialogue` angehängt)"
    )
    known_to_players: bool = False
    public_name: str | None = None
    public_description: str | None = None
    creature: str | None = Field(
        default=None, description="Kreatur aus dem Regelwerk als Grundlage für die Werte"
    )
    ac: int | None = Field(default=None, ge=0, le=40)
    hp_max: int | None = Field(default=None, ge=1, le=2000)
    speed: str | None = None
    size: CreatureSize | None = None
    str_score: int | None = Field(default=None, ge=1, le=30)
    dex_score: int | None = Field(default=None, ge=1, le=30)
    con_score: int | None = Field(default=None, ge=1, le=30)
    int_score: int | None = Field(default=None, ge=1, le=30)
    wis_score: int | None = Field(default=None, ge=1, le=30)
    cha_score: int | None = Field(default=None, ge=1, le=30)
    challenge: str | None = Field(default=None, description="Herausforderungsgrad, z. B. „1/4“")
    key_bonuses: str | None = Field(
        default=None, description="Rettungswürfe, Fertigkeiten, Sinne, Sprachen …"
    )
    damage_resistances: list[DamageType] | None = None
    damage_immunities: list[DamageType] | None = None
    damage_vulnerabilities: list[DamageType] | None = None
    actions: list[NPCActionIO] = []


class FloorIn(_In):
    level: int = Field(ge=-20, le=20, description="1 = erstes Obergeschoss, -1 = Keller")
    name: str = Field(min_length=1, max_length=200)
    data: LayoutData


class MapIn(_In):
    """Gebaute Karte: Vorlage über `template` oder eigenes Layout (`cols`, `rows`, `data`)."""

    key: str = Key
    name: str = Field(min_length=1, max_length=200)
    location: str | None = Ref
    template: str | None = Field(
        default=None,
        description="Kartenvorlage der App, z. B. „tavern_village“ (Liste in der Doku)",
    )
    fog: bool = Field(default=True, description="Nebel: Spieler sehen nur Aufgedecktes")
    cols: int | None = Field(default=None, ge=1, le=150)
    rows: int | None = Field(default=None, ge=1, le=150)
    data: LayoutData | None = None
    floors: list[FloorIn] = []


class ParticipantIn(_In):
    npc: str = Field(description="Schlüssel des NSC")
    role: SceneRole = "enemy"
    count: int = Field(default=1, ge=1, le=100)
    hp_percent: int = Field(default=100, ge=10, le=300)
    members: list[SceneMemberIO] | None = Field(default=None, max_length=100)


class BranchIn(_In):
    condition: str = Field(min_length=1, description="Wenn die Gruppe …")
    to: str | None = Field(default=None, description="Schlüssel der nächsten Szene")


class RewardIn(_In):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Text
    value_gp: int | None = Field(default=None, ge=0)


class SceneIn(_In):
    key: str = Key
    title: str = Field(min_length=1, max_length=200)
    type: SceneType = "combat"
    location: str | None = Ref
    map: str | None = Ref
    description: str | None = Field(default=None, description="Beschreibung/Vorlesetext")
    tactics: str | None = Field(default=None, description="Taktik und Ablauf (nur DM)")
    music_mood: str | None = Field(default=None, max_length=100)
    participants: list[ParticipantIn] = []
    branches: list[BranchIn] = []
    rewards: list[RewardIn] = []


class QuestIn(_In):
    key: str | None = Field(default=None, pattern=r"^[a-z0-9][a-z0-9_-]{0,59}$")
    title: str = Field(min_length=1, max_length=200)
    type: QuestType = "side"
    giver: str | None = Ref
    location: str | None = Ref
    description: str | None = Text
    player_description: str | None = Field(default=None, description="So kennen die Spieler sie")
    dm_notes: str | None = Text
    rewards: list[RewardIn] = []


class HandoutIn(_In):
    key: str | None = Field(default=None, pattern=r"^[a-z0-9][a-z0-9_-]{0,59}$")
    title: str = Field(min_length=1, max_length=200)
    text: str | None = Field(default=None, description="Text, den die Spieler sehen")
    dm_notes: str | None = Text


class RandomTableIn(_In):
    key: str | None = Field(default=None, pattern=r"^[a-z0-9][a-z0-9_-]{0,59}$")
    name: str = Field(min_length=1, max_length=200)
    category: TableCategory = "other"
    entries: list[str] = Field(default=[], description="je Eintrag eine Zeile; „3x Text“ = Gewicht")
    notes: str | None = None


class AdventureFactionIn(_In):
    faction: str
    role: str | None = Field(default=None, max_length=200)


class AdventureIn(_In):
    title: str = Field(min_length=1, max_length=200)
    summary: str | None = Text
    main_goal: str | None = Text
    possible_outcomes: str | None = Text
    dm_notes: str | None = Text
    status: AdventureStatus = "planned"
    hooks: list[str] = Field(default=[], description="Aufhänger, je einer ein Eintrag")
    factions: list[AdventureFactionIn] = []


class AdventureFile(_In):
    """Ein Abenteuer zum Import in eine Kampagne."""

    format: Literal["dm-assistent/abenteuer"] = FORMAT
    version: Literal[1] = 1
    adventure: AdventureIn
    factions: list[FactionIn] = []
    locations: list[LocationIn] = []
    npcs: list[NpcIn] = []
    maps: list[MapIn] = []
    scenes: list[SceneIn] = []
    quests: list[QuestIn] = []
    handouts: list[HandoutIn] = []
    random_tables: list[RandomTableIn] = []


class AdventureImportResult(BaseModel):
    adventure_id: int | None  # None beim Probelauf
    created: dict[str, int]
    warnings: list[str]


def json_schema() -> dict[str, Any]:
    schema = AdventureFile.model_json_schema()
    schema["$schema"] = "https://json-schema.org/draft/2020-12/schema"
    schema["title"] = "DM-Assistent: Abenteuer-Datei (Version 1)"
    return schema


if __name__ == "__main__":
    print(json.dumps(json_schema(), ensure_ascii=False, indent=2))
