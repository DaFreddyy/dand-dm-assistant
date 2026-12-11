"""Papierkorb: alles, was in einer Kampagne gelöscht wurde (Soft Delete), an einem Ort.

Wiederherstellen läuft über die vorhandenen `…/restore`-Endpunkte der jeweiligen Art – die
Liste nennt dafür den Pfad. Endgültig gelöscht wird nichts (Projektregel: Soft Delete).
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import (
    NPC,
    PC,
    Adventure,
    Faction,
    GameMap,
    GameSession,
    Handout,
    HouseRule,
    Interaction,
    Location,
    Quest,
    RandomTable,
    Scene,
    StatTemplate,
    Tag,
    Thread,
    TimelineEvent,
)


@dataclass
class Kind:
    key: str
    label: str
    model: Any
    restore: str  # Pfad mit {id}
    title: Any  # Funktion obj → Titel
    global_ok: bool = False  # auch Einträge ohne Kampagne (zentrale Vorlagen)


def _cut(text: str | None, n: int = 80) -> str:
    t = " ".join((text or "").split())
    return t if len(t) <= n else t[: n - 1] + "…"


KINDS: list[Kind] = [
    Kind("adventure", "Abenteuer", Adventure, "/api/adventures/{id}/restore", lambda o: o.title),
    Kind("scene", "Szene", Scene, "/api/scenes/{id}/restore", lambda o: o.title),
    Kind("quest", "Quest", Quest, "/api/quests/{id}/restore", lambda o: o.title),
    Kind("npc", "NPC", NPC, "/api/npcs/{id}/restore", lambda o: o.name),
    Kind("pc", "Spielercharakter", PC, "/api/pcs/{id}/restore", lambda o: o.name),
    Kind("faction", "Fraktion", Faction, "/api/factions/{id}/restore", lambda o: o.name),
    Kind("location", "Ort", Location, "/api/locations/{id}/restore", lambda o: o.name),
    Kind("map", "Karte", GameMap, "/api/maps/{id}/restore", lambda o: o.name),
    Kind("handout", "Handout", Handout, "/api/handouts/{id}/restore", lambda o: o.title),
    Kind(
        "random_table",
        "Zufallstabelle",
        RandomTable,
        "/api/random-tables/{id}/restore",
        lambda o: o.name,
    ),
    Kind(
        "session",
        "Sitzung",
        GameSession,
        "/api/sessions/{id}/restore",
        lambda o: f"Sitzung {o.number}" + (f": {o.title}" if o.title else ""),
    ),
    Kind(
        "interaction",
        "Begegnung",
        Interaction,
        "/api/interactions/{id}/restore",
        lambda o: _cut(o.summary),
    ),
    Kind(
        "thread",
        "Offener Faden",
        Thread,
        "/api/threads/{id}/restore",
        lambda o: _cut(o.description),
    ),
    Kind(
        "timeline_event",
        "Ereignis",
        TimelineEvent,
        "/api/timeline-events/{id}/restore",
        lambda o: o.title,
    ),
    Kind("house_rule", "Hausregel", HouseRule, "/api/house-rules/{id}/restore", lambda o: o.title),
    Kind(
        "stat_template",
        "Vorlage",
        StatTemplate,
        "/api/stat-templates/{id}/restore",
        lambda o: o.name,
        global_ok=True,
    ),
    Kind("tag", "Tag", Tag, "/api/tags/{id}/restore", lambda o: o.name),
]


@dataclass
class TrashEntry:
    kind: str
    kind_label: str
    id: int
    title: str
    deleted_at: datetime
    restore_path: str


def list_trash(session: Session, campaign_id: int) -> list[TrashEntry]:
    """Gelöschte Einträge der Kampagne, zuletzt gelöschte zuerst."""
    out: list[TrashEntry] = []
    for k in KINDS:
        m = k.model
        where = m.campaign_id == campaign_id
        if k.global_ok:
            where = or_(where, m.campaign_id.is_(None))
        stmt = select(m).where(where, m.deleted_at.is_not(None))
        for obj in session.scalars(stmt):
            out.append(
                TrashEntry(
                    kind=k.key,
                    kind_label=k.label,
                    id=obj.id,
                    title=k.title(obj) or "(ohne Titel)",
                    deleted_at=obj.deleted_at,
                    restore_path=k.restore.format(id=obj.id),
                )
            )
    out.sort(key=lambda e: e.deleted_at, reverse=True)
    return out
