"""Export und Import einer einzelnen Kampagne als JSON (optional als ZIP mit Bildern).

Das Format ist bewusst generisch: Alle Tabellen werden über die SQLAlchemy-Metadaten
gelesen, eine Kampagne umfasst jede Zeile mit ihrer `campaign_id` sowie alle Zeilen,
die über einen Pflicht-Fremdschlüssel an einer solchen Zeile hängen (Aktionen, Pins,
Zuordnungstabellen …). Neue Tabellen sind damit automatisch dabei.

Beim Import bekommen alle Zeilen neue IDs. Umgeschrieben werden
  - Fremdschlüssel (auch auf sich selbst, z. B. Ortsbaum),
  - polymorphe Verweise (`entity_tags`),
  - Verweise im Text ([[npc:12|Gundren]], [[regel:custom:house/3|…]]).
Vorlagen sind zentral (`campaign_id` NULL): Der Export nimmt die Vorlagen mit, die NPCs der
Kampagne nutzen; der Import verknüpft mit einer vorhandenen zentralen Vorlage gleichen Namens
und gleicher Herkunft oder legt sie zentral an.
Fehlende Bilder werden übersprungen; hängt eine Pflichtspalte daran (Karte ohne Bild),
entfällt die Zeile samt abhängigen Zeilen. Unbekannte Spalten/Tabellen (aus neueren
Versionen) werden ignoriert, fehlende bekommen ihren Standardwert.
"""

import io
import json
import re
import zipfile
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import JSON, Date, DateTime, Table, or_, select, update
from sqlalchemy.orm import Session

from app.config import Settings
from app.models import NPC, Base, Campaign, StatTemplate
from app.services import indexing
from app.services.media import MediaError, store_image, variant_path

FORMAT = "dm-assistent-kampagne"
VERSION = 1
JSON_NAME = "kampagne.json"
SKIP_TABLES = {"campaigns", "entity_links"}  # Kampagne separat, Backlinks werden neu aufgebaut
# Optionale Spalten, ohne deren (gesetztes) Ziel die Zeile wertlos ist: Bildkarte ohne Bild.
# Gebaute Karten haben media_id NULL und bleiben erhalten.
REQUIRED_IF_SET = {("maps", "media_id")}
HOUSE_RULE_RE = re.compile(r"custom:house/(\d+)")
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
EXT_RE = re.compile(r"^[a-z0-9]{1,10}$")


class ImportError_(ValueError):  # noqa: N801 – eigener Name, damit builtins.ImportError frei bleibt
    pass


def _tables() -> list[Table]:
    return [t for t in Base.metadata.sorted_tables if t.name not in SKIP_TABLES]


def _owner_fk(table: Table):
    """Pflicht-Fremdschlüssel, über den eine Tabelle ohne campaign_id an der Kampagne hängt."""
    for fk in sorted(table.foreign_keys, key=lambda f: f.parent.name):
        if not fk.parent.nullable and fk.column.table.name != table.name:
            return fk
    return None


def _jsonable(value: Any) -> Any:
    if isinstance(value, datetime | date):
        return value.isoformat()
    return value


# ---------------------------------------------------------------- Export


def export_data(session: Session, campaign_id: int, app_version: str) -> dict:
    campaign = session.get(Campaign, campaign_id)
    assert campaign is not None
    conn = session.connection()
    ids: dict[str, set[int]] = {"campaigns": {campaign_id}}
    tables: dict[str, list[dict]] = {}
    used_templates = select(NPC.template_id).where(
        NPC.campaign_id == campaign_id, NPC.template_id.is_not(None)
    )
    for table in _tables():
        if table.name == "stat_templates":  # zentral: die, die NPCs der Kampagne nutzen
            stmt = select(table).where(
                or_(table.c.campaign_id == campaign_id, table.c.id.in_(used_templates))
            )
        elif "campaign_id" in table.c:
            stmt = select(table).where(table.c.campaign_id == campaign_id)
        else:
            fk = _owner_fk(table)
            parent_ids = ids.get(fk.column.table.name) if fk is not None else None
            if not parent_ids:
                continue
            stmt = select(table).where(fk.parent.in_(parent_ids))
        rows = [dict(r._mapping) for r in conn.execute(stmt)]
        if "id" in table.c:
            ids[table.name] = {r["id"] for r in rows}
        if rows:
            tables[table.name] = [{k: _jsonable(v) for k, v in r.items()} for r in rows]
    return {
        "format": FORMAT,
        "version": VERSION,
        "app_version": app_version,
        "exported_at": datetime.now(UTC).isoformat(),
        "campaign": {
            "name": campaign.name,
            "description": campaign.description,
            "ingame_calendar": campaign.ingame_calendar,
        },
        "tables": tables,
    }


def export_zip(session: Session, settings: Settings, campaign_id: int, app_version: str) -> bytes:
    data = export_data(session, campaign_id, app_version)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(JSON_NAME, json.dumps(data, ensure_ascii=False, indent=1))
        for media in data["tables"].get("media", []):
            path = variant_path(settings, media["sha256"], media["ext"], "original")
            name = f"media/{media['sha256']}.{media['ext']}"
            if path.exists() and name not in zf.namelist():
                zf.write(path, name, compress_type=zipfile.ZIP_STORED)
    return buf.getvalue()


# ---------------------------------------------------------------- Import


def read_upload(raw: bytes, settings: Settings) -> tuple[dict, dict[str, bytes]]:
    """JSON oder ZIP (kampagne.json + media/<sha256>.<ext>) → (Daten, Bilddateien)."""
    limit = settings.max_upload_mb * 1024 * 1024
    files: dict[str, bytes] = {}
    if raw[:2] == b"PK":
        try:
            zf = zipfile.ZipFile(io.BytesIO(raw))
        except zipfile.BadZipFile as exc:
            raise ImportError_("ZIP-Datei ist beschädigt") from exc
        with zf:
            try:
                info = zf.getinfo(JSON_NAME)
            except KeyError as exc:
                raise ImportError_(f"{JSON_NAME} fehlt im ZIP") from exc
            if info.file_size > limit:
                raise ImportError_("Kampagnendatei ist zu groß")
            text = zf.read(info).decode("utf-8")
            for item in zf.infolist():
                name = item.filename
                if not name.startswith("media/") or item.file_size > limit:
                    continue
                stem, _, ext = name[len("media/") :].partition(".")
                if SHA_RE.match(stem) and EXT_RE.match(ext):
                    files[stem] = zf.read(item)
    else:
        text = raw.decode("utf-8-sig", errors="strict")
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ImportError_("Keine gültige JSON-Datei") from exc
    if not isinstance(data, dict) or data.get("format") != FORMAT:
        raise ImportError_("Keine Kampagnen-Exportdatei des DM-Assistenten")
    if not isinstance(data.get("version"), int) or data["version"] > VERSION:
        raise ImportError_("Datei stammt aus einer neueren Version – bitte die App aktualisieren")
    if not isinstance(data.get("tables"), dict):
        raise ImportError_("Datei enthält keine Tabellen")
    return data, files


def _convert(table: Table, row: dict) -> dict:
    out = {}
    for key, value in row.items():
        if key not in table.c:
            continue  # Spalte aus neuerer Version
        col_type = table.c[key].type
        if value is not None and isinstance(value, str):
            if isinstance(col_type, DateTime):
                value = datetime.fromisoformat(value)
            elif isinstance(col_type, Date):
                value = date.fromisoformat(value)
        if isinstance(col_type, JSON) and isinstance(value, str):
            value = json.loads(value)
        out[key] = value
    return out


def _unique_name(session: Session, name: str) -> str:
    existing = set(session.scalars(select(Campaign.name).where(Campaign.deleted_at.is_(None))))
    if name not in existing:
        return name
    candidate = f"{name} (Import)"
    n = 2
    while candidate in existing:
        candidate = f"{name} (Import {n})"
        n += 1
    return candidate


def import_data(
    session: Session, settings: Settings, data: dict, files: dict[str, bytes]
) -> Campaign:
    """Legt aus einem Export eine neue Kampagne an (eine Transaktion)."""
    meta = data.get("campaign") or {}
    name = str(meta.get("name") or "Importierte Kampagne")[:200]
    campaign = Campaign(
        name=_unique_name(session, name),
        description=meta.get("description"),
        ingame_calendar=meta.get("ingame_calendar"),
    )
    session.add(campaign)
    session.flush()
    conn = session.connection()

    id_map: dict[str, dict[int, int]] = {"campaigns": {}}
    incoming: dict[str, list[dict]] = data["tables"]
    old_campaign_ids = {
        r.get("campaign_id") for rows in incoming.values() for r in rows if isinstance(r, dict)
    }
    for old in old_campaign_ids:
        if isinstance(old, int):
            id_map["campaigns"][old] = campaign.id
    deferred: list[tuple[Table, int, str, int]] = []  # (Tabelle, neue ID, Spalte, alte Ziel-ID)
    reused_templates: set[int] = set()  # alte IDs, die auf vorhandene zentrale Vorlagen zeigen
    text_rows: list[tuple[Table, int, dict]] = []

    # Polymorphe Zuordnungen zuletzt, wenn alle Ziel-IDs bekannt sind
    ordered = sorted(_tables(), key=lambda t: t.name == "entity_tags")
    for table in ordered:
        rows = incoming.get(table.name) or []
        id_map.setdefault(table.name, {})
        has_id = "id" in table.c
        for raw in rows:
            if not isinstance(raw, dict):
                continue
            row = _convert(table, raw)
            old_id = row.pop("id", None) if has_id else None

            if table.name == "media" and not _restore_media(settings, row, files):
                continue

            if table.name == "stat_templates":
                row["campaign_id"] = None  # Vorlagen sind zentral
                existing = _central_template(session, row)
                if existing is not None and old_id is not None:
                    id_map[table.name][old_id] = existing
                    reused_templates.add(old_id)
                    continue
            if table.name == "stat_template_actions" and row.get("template_id") in reused_templates:
                continue  # Aktionen hat die vorhandene Vorlage schon

            if table.name == "entity_tags":
                target = indexing.model_for(str(row.get("entity_type")))
                mapped = (
                    id_map.get(target[0].__tablename__, {}).get(row.get("entity_id"))
                    if target
                    else None
                )
                if mapped is None:
                    continue
                row["entity_id"] = mapped

            keep = True
            later: list[tuple[str, int]] = []
            for fk in table.foreign_keys:
                col = fk.parent.name
                value = row.get(col)
                if value is None:
                    continue
                target_table = fk.column.table.name
                new = id_map.get(target_table, {}).get(value)
                if new is not None:
                    row[col] = new
                elif target_table == table.name and fk.parent.nullable:
                    row[col] = None  # Verweis auf sich selbst: nach dem Einfügen setzen
                    later.append((col, value))
                elif fk.parent.nullable and (table.name, col) not in REQUIRED_IF_SET:
                    row[col] = None  # Ziel fehlt (z. B. Bild ohne Datei)
                else:
                    keep = False
                    break
            if not keep:
                continue

            result = conn.execute(table.insert().values(**row))
            if has_id and old_id is not None:
                new_id = result.inserted_primary_key[0]
                id_map[table.name][old_id] = new_id
                deferred.extend((table, new_id, col, value) for col, value in later)
                if any(
                    isinstance(v, str) and ("[[" in v or "custom:house/" in v) for v in row.values()
                ):
                    text_rows.append((table, new_id, row))

    for table, new_id, col, old_target in deferred:
        new_target = id_map[table.name].get(old_target)
        if new_target is not None:
            conn.execute(update(table).where(table.c.id == new_id).values({col: new_target}))

    for table, new_id, row in text_rows:
        changes = {k: _rewrite_links(v, id_map) for k, v in row.items() if _has_refs(v)}
        changes = {k: v for k, v in changes.items() if v != row[k]}
        if changes:
            conn.execute(update(table).where(table.c.id == new_id).values(changes))

    session.commit()
    indexing.rebuild_all(session)  # Suche + Backlinks für die neuen Einträge
    return campaign


def _central_template(session: Session, row: dict) -> int | None:
    """Vorhandene zentrale Vorlage mit gleichem Namen und gleicher Herkunft."""
    source = row.get("source_rule_id")
    return session.scalar(
        select(StatTemplate.id)
        .where(
            StatTemplate.campaign_id.is_(None),
            StatTemplate.deleted_at.is_(None),
            StatTemplate.name == row.get("name"),
            StatTemplate.source_rule_id.is_(None)
            if source is None
            else StatTemplate.source_rule_id == source,
        )
        .order_by(StatTemplate.id)
        .limit(1)
    )


def _has_refs(value: Any) -> bool:
    return isinstance(value, str) and ("[[" in value or "custom:house/" in value)


def _restore_media(settings: Settings, row: dict, files: dict[str, bytes]) -> bool:
    sha, ext = str(row.get("sha256", "")), str(row.get("ext", ""))
    if not SHA_RE.match(sha) or not EXT_RE.match(ext):
        return False
    if sha in files:
        try:
            stored = store_image(settings, files[sha])
        except MediaError:
            return False
        return stored.sha256 == sha
    # Gleiches Bild liegt schon im Datenordner (z. B. Import auf demselben Rechner)
    return variant_path(settings, sha, ext, "original").exists()


def _rewrite_links(value: str, id_map: dict[str, dict[int, int]]) -> str:
    houses = id_map.get("house_rules", {})

    def house(m: re.Match) -> str:
        new = houses.get(int(m.group(1)))
        return f"custom:house/{new}" if new is not None else m.group(0)

    def link(m: re.Match) -> str:
        kind, ident, label = m.group(1), m.group(2), m.group(3)
        if kind == "regel":
            ident = HOUSE_RULE_RE.sub(house, ident)
        elif kind in indexing.ENTITY_TYPES and ident.isdigit():
            target = indexing.model_for(kind)
            new = id_map.get(target[0].__tablename__, {}).get(int(ident)) if target else None
            if new is None:
                return label or ident  # Ziel nicht mehr vorhanden → nur Text
            ident = str(new)
        return f"[[{kind}:{ident}|{label}]]" if label is not None else f"[[{kind}:{ident}]]"

    out = indexing.LINK_RE.sub(link, value)
    if "[[" not in value:  # z. B. house_rules.overrides = "custom:house/3"
        out = HOUSE_RULE_RE.sub(house, out)
    return out
