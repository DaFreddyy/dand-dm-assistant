"""Backlinks und Volltextsuche – werden bei jedem Speichern automatisch aktualisiert.

Texte enthalten Verweise im Format [[typ:id|Anzeige]], z. B. [[npc:12|Gundren]].
Nach jedem Flush werden für geänderte Einträge
  - entity_links (wer verweist auf wen) und
  - search_index (FTS5-Volltextsuche)
neu geschrieben. Gelöschte (auch im Papierkorb liegende) Einträge verschwinden aus beiden.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy import delete, event, insert, select, text
from sqlalchemy.orm import Session

from app.models import (
    NPC,
    PC,
    Adventure,
    EntityLink,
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
    Thread,
    TimelineEvent,
)

LINK_RE = re.compile(r"\[\[([a-z_]+):([^\]|]+)(?:\|([^\]]*))?\]\]")
ENTITY_TYPES = {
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
}
SCENE_TYPE_LABELS = {
    "combat": "Kampf",
    "social": "Sozial",
    "exploration": "Erkundung",
    "mixed": "Gemischt",
}
QUEST_LABELS = {"main": "Hauptquest", "side": "Nebenquest", "personal": "Persönliche Quest"}
LOCATION_TYPE_LABELS = {
    "world": "Welt",
    "region": "Region",
    "city": "Stadt",
    "area": "Gebiet",
    "building": "Gebäude",
    "dungeon": "Dungeon",
    "room": "Raum",
    "other": "Ort",
}


def find_links(value: str | None) -> set[tuple[str, int]]:
    """Alle Verweise auf Einträge (Regelbegriffe [[regel:…]] zählen nicht)."""
    if not value:
        return set()
    found = set()
    for kind, ident, _label in LINK_RE.findall(value):
        if kind in ENTITY_TYPES and ident.isdigit():
            found.add((kind, int(ident)))
    return found


def find_rule_refs(value: str | None) -> list[tuple[str, str]]:
    """Regelverweise [[regel:<id>|Anzeige]] in Reihenfolge: (Regel-ID bzw. alter Slug, Anzeige)."""
    if not value:
        return []
    return [
        (ident, label or ident) for kind, ident, label in LINK_RE.findall(value) if kind == "regel"
    ]


# **fett** und _kursiv_ (nur an Wortgrenzen) wie im Frontend (`lib/richtext.ts`)
MARK_RE = re.compile(r"\*\*([^*\n]+?)\*\*|(?<!\w)_([^_\n]+?)_(?!\w)")


def plain_text(value: str | None) -> str:
    """Verweise durch ihren Anzeigenamen ersetzen und Hervorhebungen entfernen – für Suche,
    Vorschauen und die Spieleransicht."""
    if not value:
        return ""
    text = LINK_RE.sub(lambda m: m.group(3) or m.group(2), value)
    return MARK_RE.sub(lambda m: m.group(1) or m.group(2), text)


@dataclass
class Spec:
    title: Callable[[object], str]
    subtitle: Callable[[object], str | None]
    fields: tuple[str, ...]  # Textfelder, die durchsucht und auf Verweise geprüft werden


SPECS: dict[type, tuple[str, Spec]] = {
    PC: (
        "pc",
        Spec(
            lambda o: o.name,
            lambda o: (
                " · ".join(
                    x
                    for x in (o.species, o.character_class, o.player_name and f"({o.player_name})")
                    if x
                )
                or "Spielercharakter"
            ),
            ("backstory", "goals", "secrets", "bonds", "dm_notes"),
        ),
    ),
    NPC: (
        "npc",
        Spec(
            lambda o: o.name,
            lambda o: o.title or "NPC",
            (
                "appearance",
                "voice",
                "dialogue",
                "motivation",
                "secrets",
                "backstory",
                "dm_notes",
                "public_name",
                "public_description",
                "key_bonuses",
            ),
        ),
    ),
    Faction: (
        "faction",
        Spec(lambda o: o.name, lambda o: "Fraktion", ("description", "goals", "secrets")),
    ),
    GameSession: (
        "session",
        Spec(
            lambda o: f"Sitzung {o.number}" + (f": {o.title}" if o.title else ""),
            lambda o: (
                o.ingame_date or (o.real_date.strftime("%d.%m.%Y") if o.real_date else "Sitzung")
            ),
            ("summary", "notes"),
        ),
    ),
    Interaction: (
        "interaction",
        Spec(
            lambda o: plain_text(o.summary)[:120],
            lambda o: "Begegnung" + (f" · {o.place}" if o.place else ""),
            ("summary", "details"),
        ),
    ),
    Location: (
        "location",
        Spec(
            lambda o: o.name,
            lambda o: LOCATION_TYPE_LABELS.get(o.type, "Ort"),
            ("read_aloud", "visible_details", "dm_notes", "npc_texts"),
        ),
    ),
    GameMap: (
        "map",
        Spec(
            lambda o: o.name,
            lambda o: "Battlemap" if o.kind == "battlemap" else "Karte",
            ("dm_notes",),
        ),
    ),
    Adventure: (
        "adventure",
        Spec(
            lambda o: o.title,
            lambda o: "Abenteuer",
            ("main_goal", "summary", "possible_outcomes", "dm_notes"),
        ),
    ),
    Scene: (
        "scene",
        Spec(
            lambda o: o.title,
            lambda o: f"Szene · {SCENE_TYPE_LABELS.get(o.type, 'Szene')}",
            ("description", "tactics"),
        ),
    ),
    Quest: (
        "quest",
        Spec(
            lambda o: o.title,
            lambda o: QUEST_LABELS.get(o.type, "Quest"),
            ("description", "player_description", "dm_notes"),
        ),
    ),
    HouseRule: (
        "house_rule",
        Spec(lambda o: o.title, lambda o: "Hausregel", ("summary", "details")),
    ),
    RandomTable: (
        "random_table",
        Spec(lambda o: o.name, lambda o: "Zufallstabelle", ("entries", "notes")),
    ),
    Handout: (
        "handout",
        Spec(lambda o: o.title, lambda o: "Handout", ("text", "dm_notes")),
    ),
    StatTemplate: (
        "stat_template",
        Spec(
            lambda o: o.name,
            lambda o: "Vorlage" + (f" · HG {o.challenge}" if o.challenge else ""),
            ("notes", "key_bonuses"),
        ),
    ),
    TimelineEvent: (
        "timeline_event",
        Spec(
            lambda o: o.title,
            lambda o: "Ereignis" + (f" · {o.ingame_date}" if o.ingame_date else ""),
            ("description",),
        ),
    ),
    Thread: (
        "thread",
        Spec(
            lambda o: plain_text(o.description)[:120],
            lambda o: {
                "promise": "Versprechen",
                "debt": "Schuld",
                "rumor": "Gerücht",
                "consequence": "Konsequenz",
            }.get(o.kind, "Faden"),
            ("description",),
        ),
    ),
}


def _clear(conn, kind: str, obj_id: int) -> None:
    conn.execute(
        delete(EntityLink).where(EntityLink.source_type == kind, EntityLink.source_id == obj_id)
    )
    conn.execute(
        text("DELETE FROM search_index WHERE entity_type = :t AND entity_id = :i"),
        {"t": kind, "i": obj_id},
    )


def _write(conn, kind: str, spec: Spec, obj) -> None:
    rows = []
    # Zentrale Einträge (Vorlagen, campaign_id NULL) gehören keiner Kampagne → keine Backlinks
    for field in spec.fields if obj.campaign_id is not None else ():
        for target_type, target_id in find_links(getattr(obj, field)):
            rows.append(
                {
                    "source_type": kind,
                    "source_id": obj.id,
                    "source_field": field,
                    "target_type": target_type,
                    "target_id": target_id,
                    "campaign_id": obj.campaign_id,
                }
            )
    if rows:
        conn.execute(insert(EntityLink), rows)
    subtitle = spec.subtitle(obj)
    tags = conn.execute(
        text(
            "SELECT t.name FROM entity_tags et JOIN tags t ON t.id = et.tag_id "
            "WHERE et.entity_type = :t AND et.entity_id = :i AND t.deleted_at IS NULL"
        ),
        {"t": kind, "i": obj.id},
    ).scalars()
    texts = [
        subtitle or "",
        *(plain_text(getattr(obj, f)) for f in spec.fields if getattr(obj, f)),
        " ".join(tags),  # Tags sind mit durchsuchbar
    ]
    body = "\n".join(t for t in texts if t)
    conn.execute(
        text(
            "INSERT INTO search_index (entity_type, entity_id, campaign_id, title, subtitle, body) "
            "VALUES (:t, :i, :c, :title, :sub, :body)"
        ),
        {
            "t": kind,
            "i": obj.id,
            "c": obj.campaign_id,
            "title": spec.title(obj),
            "sub": subtitle,
            "body": body,
        },
    )


def index_object(conn, obj, removed: bool = False) -> None:
    entry = SPECS.get(type(obj))
    if entry is None:
        return
    kind, spec = entry
    _clear(conn, kind, obj.id)
    if not removed and obj.deleted_at is None:
        _write(conn, kind, spec, obj)


@event.listens_for(Session, "after_flush")
def _after_flush(session: Session, _ctx) -> None:
    changed = [o for o in (*session.new, *session.dirty) if type(o) in SPECS]
    removed = [o for o in session.deleted if type(o) in SPECS]
    if not changed and not removed:
        return
    conn = session.connection()
    with session.no_autoflush:
        for obj in changed:
            index_object(conn, obj)
        for obj in removed:
            index_object(conn, obj, removed=True)


def rebuild_all(session: Session) -> int:
    """Kompletter Neuaufbau (beim Start) – hält den Index garantiert konsistent."""
    conn = session.connection()
    conn.execute(delete(EntityLink))
    conn.execute(text("DELETE FROM search_index"))
    count = 0
    for model, (kind, spec) in SPECS.items():
        for obj in session.scalars(select(model).where(model.deleted_at.is_(None))):
            _write(conn, kind, spec, obj)
            count += 1
    session.commit()
    return count


def reindex(session: Session, kind: str, ids: set[int] | list[int]) -> None:
    """Einzelne Einträge neu indizieren, z. B. nachdem sich ihre Tags geändert haben."""
    entry = model_for(kind)
    if entry is None:
        return
    conn = session.connection()
    for obj_id in ids:
        obj = session.get(entry[0], obj_id)
        if obj is not None:
            index_object(conn, obj)


def model_for(kind: str) -> tuple[type, Spec] | None:
    for model, (k, spec) in SPECS.items():
        if k == kind:
            return model, spec
    return None


def rule_refs_of(obj) -> list[tuple[str, str, str]]:
    """Alle Regelverweise eines Eintrags (ohne Dubletten): (Regel, Anzeige, Feld)."""
    entry = SPECS.get(type(obj))
    if entry is None:
        return []
    seen: set[str] = set()
    refs = []
    for field in entry[1].fields:
        for ref, label in find_rule_refs(getattr(obj, field)):
            if ref not in seen:
                seen.add(ref)
                refs.append((ref, label, field))
    return refs


def fts_query(q: str) -> str | None:
    """Benutzereingabe → sichere FTS5-Abfrage mit Präfixsuche ("gund" findet "Gundren")."""
    tokens = re.findall(r"\w+", q.lower())
    if not tokens:
        return None
    return " ".join(f'"{t}"*' for t in tokens)
