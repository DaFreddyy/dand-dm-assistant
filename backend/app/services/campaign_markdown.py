"""Markdown-Export einer Kampagne: ein Ordner je Eintragstyp, eine Datei je Eintrag.

Gedacht zum Lesen, Drucken oder Weiterarbeiten in Markdown-Werkzeugen (z. B. Obsidian):
Verweise [[npc:12|Gundren]] werden zu Wiki-Links [[NPCs/Gundren Steinsucher|Gundren]],
Regelverweise zu Klartext. Begegnungen und offene Fäden stehen gesammelt in je einer Datei.
Enthält DM-Daten (Geheimnisse, Notizen) – der Export ist für den DM, nicht für Spieler.
"""

import io
import re
import zipfile
from collections import defaultdict

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import Campaign, GameSession, Interaction, Thread
from app.services.indexing import LINK_RE, SPECS, plain_text

FOLDERS = {
    "pc": "Spielercharaktere",
    "npc": "NPCs",
    "faction": "Fraktionen",
    "session": "Sitzungen",
    "location": "Orte",
    "map": "Karten",
    "adventure": "Abenteuer",
    "scene": "Szenen",
    "quest": "Quests",
    "house_rule": "Hausregeln",
    "handout": "Handouts",
    "timeline_event": "Ereignisse",
    "stat_template": "Vorlagen",
    "random_table": "Zufallstabellen",
}
COLLECTED = {"interaction": "Begegnungen", "thread": "Offene Fäden"}
FIELD_LABELS = {
    "appearance": "Aussehen",
    "voice": "Stimme & Eigenheiten",
    "motivation": "Motivation",
    "backstory": "Hintergrundgeschichte",
    "goals": "Ziele",
    "bonds": "Bindungen",
    "secrets": "Geheimnisse (DM)",
    "dm_notes": "DM-Notizen",
    "public_name": "Name für Spieler",
    "public_description": "Beschreibung für Spieler",
    "key_bonuses": "Wichtige Boni",
    "description": "Beschreibung",
    "summary": "Zusammenfassung",
    "notes": "Notizen",
    "entries": "Einträge",
    "details": "Details",
    "read_aloud": "Vorlesetext",
    "visible_details": "Sichtbare Details",
    "main_goal": "Hauptziel",
    "possible_outcomes": "Mögliche Ausgänge",
    "tactics": "Taktik",
    "player_description": "Beschreibung für Spieler",
    "text": "Text für Spieler",
}
THREAD_LABELS = {
    "promise": "Versprechen",
    "debt": "Schuld",
    "rumor": "Gerücht",
    "consequence": "Konsequenz",
}
THREAD_STATUS = {"open": "offen", "resolved": "erledigt", "dropped": "verworfen"}
_BAD = re.compile(r'[<>:"/\\|?*\x00-\x1f#^\[\]]')


def _filename(title: str) -> str:
    name = _BAD.sub(" ", title).strip(" .")
    name = re.sub(r"\s+", " ", name)[:100].strip()
    return name or "Unbenannt"


def export_markdown(session: Session, campaign_id: int) -> bytes:
    campaign = session.get(Campaign, campaign_id)
    assert campaign is not None

    # 1. Dateinamen vergeben (eindeutig je Ordner), damit Links aufgelöst werden können
    paths: dict[tuple[str, int], str] = {}
    entries: dict[str, list] = defaultdict(list)
    for model, (kind, spec) in SPECS.items():
        if kind not in FOLDERS:
            continue
        objs = session.scalars(
            select(model).where(model.campaign_id == campaign_id, model.deleted_at.is_(None))
        ).all()
        used: set[str] = set()
        for obj in sorted(objs, key=lambda o: (spec.title(o) or "").lower()):
            base = _filename(spec.title(obj))
            name = base if base.lower() not in used else f"{base} ({obj.id})"
            used.add(name.lower())
            paths[(kind, obj.id)] = f"{FOLDERS[kind]}/{name}"
            entries[kind].append((obj, spec))

    tags = _tags(session, campaign_id)

    def links(value: str | None) -> str:
        if not value:
            return ""

        def repl(m: re.Match) -> str:
            kind, ident, label = m.group(1), m.group(2), m.group(3)
            shown = label or ident
            if kind in COLLECTED:
                return f"[[{COLLECTED[kind]}|{shown}]]"
            if ident.isdigit() and (kind, int(ident)) in paths:
                return f"[[{paths[(kind, int(ident))]}|{shown}]]"
            return shown

        return LINK_RE.sub(repl, value)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        index = [f"# {campaign.name}", ""]
        if campaign.description:
            index += [links(campaign.description), ""]
        if campaign.ingame_calendar:
            index += [f"Kalender: {campaign.ingame_calendar}", ""]

        for kind, folder in FOLDERS.items():
            items = entries.get(kind, [])
            if not items:
                continue
            index += [f"## {folder}", ""]
            for obj, spec in items:
                path = paths[(kind, obj.id)]
                index.append(f"- [[{path}|{spec.title(obj)}]]")
                zf.writestr(f"{path}.md", _entry(obj, spec, tags.get((kind, obj.id), []), links))
            index.append("")

        sessions = {
            s.id: s
            for s in session.scalars(
                select(GameSession).where(
                    GameSession.campaign_id == campaign_id, GameSession.deleted_at.is_(None)
                )
            )
        }
        interactions = _interactions_md(session, campaign_id, sessions, links)
        if interactions:
            zf.writestr("Begegnungen.md", interactions)
            index += ["## Gesammelt", "", "- [[Begegnungen]]"]
        threads = _threads_md(session, campaign_id, links)
        if threads:
            if "## Gesammelt" not in index:
                index += ["## Gesammelt", ""]
            index.append("- [[Offene Fäden]]")
        if threads:
            zf.writestr("Offene Fäden.md", threads)
        zf.writestr(f"{_filename(campaign.name)}.md", "\n".join(index).rstrip() + "\n")
    return buf.getvalue()


def _tags(session: Session, campaign_id: int) -> dict[tuple[str, int], list[str]]:
    rows = session.execute(
        text(
            "SELECT et.entity_type, et.entity_id, t.name FROM entity_tags et "
            "JOIN tags t ON t.id = et.tag_id "
            "WHERE t.campaign_id = :c AND t.deleted_at IS NULL ORDER BY lower(t.name)"
        ),
        {"c": campaign_id},
    )
    out: dict[tuple[str, int], list[str]] = defaultdict(list)
    for kind, ident, name in rows:
        out[(kind, ident)].append(name)
    return out


def _entry(obj, spec, tags: list[str], links) -> str:
    lines = [f"# {spec.title(obj)}", ""]
    subtitle = spec.subtitle(obj)
    if subtitle:
        lines += [f"*{plain_text(subtitle)}*", ""]
    if tags:
        lines += ["Tags: " + ", ".join(tags), ""]
    for field in spec.fields:
        value = getattr(obj, field, None)
        if value and str(value).strip():
            lines += [f"## {FIELD_LABELS.get(field, field)}", "", links(str(value)).strip(), ""]
    return "\n".join(lines).rstrip() + "\n"


def _interactions_md(session: Session, campaign_id: int, sessions: dict, links) -> str:
    rows = session.scalars(
        select(Interaction).where(
            Interaction.campaign_id == campaign_id, Interaction.deleted_at.is_(None)
        )
    ).all()
    if not rows:
        return ""

    def order(i: Interaction):
        s = sessions.get(i.session_id)
        return (s.number if s else 10**9, i.sort_key, i.id)

    lines = ["# Begegnungen", ""]
    current: object = object()
    for i in sorted(rows, key=order):
        s = sessions.get(i.session_id)
        if (s.id if s else None) != current:
            current = s.id if s else None
            heading = f"Sitzung {s.number}" + (f": {s.title}" if s and s.title else "") if s else ""
            if lines[-1]:
                lines.append("")
            lines += [f"## {heading or 'Ohne Sitzung'}", ""]
        meta = " · ".join(x for x in (i.ingame_date, i.place) if x)
        lines.append(f"- {links(i.summary).strip()}" + (f" *({meta})*" if meta else ""))
        if i.details:
            lines += ["", *(f"  {line}" for line in links(i.details).splitlines()), ""]
    return "\n".join(lines).rstrip() + "\n"


def _threads_md(session: Session, campaign_id: int, links) -> str:
    rows = session.scalars(
        select(Thread)
        .where(Thread.campaign_id == campaign_id, Thread.deleted_at.is_(None))
        .order_by(Thread.status, Thread.id)
    ).all()
    if not rows:
        return ""
    lines = ["# Offene Fäden", ""]
    for t in rows:
        due = f" – bis: {t.due_note}" if t.due_note else ""
        lines.append(
            f"- **{THREAD_LABELS.get(t.kind, t.kind)}** ({THREAD_STATUS.get(t.status, t.status)}): "
            f"{links(t.description).strip()}{due}"
        )
    return "\n".join(lines).rstrip() + "\n"
