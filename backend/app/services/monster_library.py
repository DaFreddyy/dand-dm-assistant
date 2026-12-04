"""Monster-Bibliothek: eigene Stat-Blöcke als JSON-Dateien in einem lokalen Ordner.

Die Bibliothek gilt für alle Kampagnen und liegt nie in der Datenbank, nie in der exe und nie
im Repo – nur auf dem Rechner des DM (Standard: `<Datenordner>/monster`, abweichend wählbar).
Benutzt der DM ein Monster in einer Kampagne, wird es dort als Stat-Vorlage **kopiert**
(`source_rule_id = "lib:<datei>#<name>"`); spätere Änderungen an der Datei wirken nicht zurück.

Dateiformat (Feldnamen englisch wie die Vorlagen, deutsche Kurzformen werden auch erkannt):
eine Datei mit einem Monster-Objekt, einer Liste von Monstern oder `{"monsters": [...]}`.
"""

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from app.config import Settings
from app.schemas import StatTemplateCreate
from app.services.app_settings import read_app_settings, write_app_settings
from app.services.damage_types import parse_damage_types

log = logging.getLogger("dm.monster_library")

SETTINGS_KEY = "monster_folder"
ID_PREFIX = "lib:"
MAX_FILE_BYTES = 5 * 1024 * 1024  # Schutz vor versehentlich riesigen Dateien

README_NAME = "LIESMICH.txt"
README_TEXT = """Monster-Bibliothek für den DM-Assistenten
=========================================

Lege hier eigene Monster als JSON-Dateien ab (Unterordner sind erlaubt).
Sie stehen in allen Kampagnen unter „Vorlagen“ → „Bibliothek“ bereit.
„Als Vorlage“ oder „Als NPC“ kopiert ein Monster in die aktuelle Kampagne.
Nach Änderungen in der App auf „Neu einlesen“ klicken.

Eine Datei darf enthalten: ein Monster  { "name": "…", … }
                    oder eine Liste   [ { … }, { … } ]
                    oder              { "monsters": [ … ] }

Felder (nur "name" ist Pflicht):
  name           Name                         "Sumpfschrat"
  creature_type  Typ / Gesinnung              "Kleines Feenwesen, chaotisch neutral"
  size           tiny, small, medium, large, huge, gargantuan
                 (oder winzig, klein, mittelgroß, groß, riesig, gigantisch)
  ac             Rüstungsklasse (Zahl)        13      (auch "rk")
  hp_max         Trefferpunkte (Zahl)         27      (auch "hp", "tp")
  speed          Bewegungsrate (Text)         "9 m, Schwimmen 9 m"   (auch "bewegung")
  str dex con int wis cha   Attributswerte 1–30
                 (auch "stä", "ges", "kon", "int", "wei", "cha")
  challenge      Herausforderungsgrad         "1/2"   (auch "hg", "cr")
  key_bonuses    wichtige Boni (Text)         "Heimlichkeit +5, Wahrnehmung +3"   (auch "boni")
  notes          Notizen (Text)                                         (auch "notizen")
  actions        Liste von Aktionen                                     (auch "aktionen"):
    kind         attack, ability, reaction, bonus, legendary
                 (oder angriff, fähigkeit, reaktion, bonusaktion, legendär)
    name         Name der Aktion              "Biss"
    to_hit       Angriffsbonus (Zahl)         5
    damage       Schaden (Text)               "1W6 + 3 Stich"
    save_dc      SG eines Rettungswurfs       12      (auch "sg")
    save_ability Attribut des Rettungswurfs   "GES"
    description  Beschreibung                                           (auch "beschreibung")

Familien-Format (mehrere Monster mit gemeinsamem Hintergrund):
  { "family": "Zombies", "source": {"book": "Monsterbuch", "page": 345},
    "habitat": [...], "treasure": [...], "lore": "Fließtext (Markdown)",
    "tables": [{"title": "...", "dice": "1W6", "rows": [{"roll": "1", "text": "..."}]}],
    "quotes": [{"text": "...", "by": "..."}], "sidebars": [{"title": "...", "text": "..."}],
    "lair": {"title": "...", "intro": "...", "effects": [{"name": "...", "description": "..."}]},
    "image": "zombies.webp",
    "monsters": [ { "name": "Zombie", "lore": "...", "page": 345, "type": "Untoter",
                    "initiative": -2, "hp_dice": "2W8+6", "saves": {"wis": 0},
                    "skills": "...", "resistances": "...", "immunities": "...",
                    "senses": "...", "languages": "...", "xp": 50, "proficiency_bonus": 2,
                    "traits": [{"name": "...", "description": "..."}],
                    "legendary": {"uses": 3, "actions": [{"name": "...", "description": "..."}]},
                    "image": "eigenes-bild.webp", ... } ] }
Bilder (WebP/PNG/JPG) liegen neben der JSON-Datei; beim Kopieren in eine Kampagne
wird das Bild zum Porträt der Vorlage.

Siehe die Beispieldatei in diesem Ordner. Monster aus gekauften Büchern nur für den
eigenen Gebrauch hier ablegen – der Ordner wird nirgends hochgeladen.
"""

EXAMPLE_NAME = "beispiel-sumpfschrat.json"
EXAMPLE: dict[str, Any] = {
    "name": "Sumpfschrat (Beispiel)",
    "creature_type": "Kleines Feenwesen, chaotisch neutral",
    "size": "small",
    "ac": 13,
    "hp_max": 27,
    "speed": "9 m, Schwimmen 9 m",
    "str": 10,
    "dex": 16,
    "con": 13,
    "int": 9,
    "wis": 12,
    "cha": 11,
    "challenge": "1/2",
    "key_bonuses": "Heimlichkeit +5, Wahrnehmung +3",
    "actions": [
        {"kind": "attack", "name": "Biss", "to_hit": 5, "damage": "1W6 + 3 Stich"},
        {
            "kind": "ability",
            "name": "Morastwolke",
            "save_dc": 12,
            "save_ability": "KON",
            "description": "Kreaturen im Umkreis von 3 m sind bei misslungenem Rettungswurf "
            "vergiftet.",
        },
        {
            "kind": "reaction",
            "name": "Untertauchen",
            "description": "Taucht im Wasser unter und ist bis zum nächsten Zug verborgen.",
        },
    ],
}

# Alternative Feldnamen (klein geschrieben) → Feld der Vorlage
FIELD_ALIASES: dict[str, str] = {
    "type": "creature_type",
    "typ": "creature_type",
    "größe": "size",
    "groesse": "size",
    "rk": "ac",
    "hp": "hp_max",
    "tp": "hp_max",
    "bewegung": "speed",
    "str": "str_score",
    "stä": "str_score",
    "stae": "str_score",
    "dex": "dex_score",
    "ges": "dex_score",
    "con": "con_score",
    "kon": "con_score",
    "int": "int_score",
    "wis": "wis_score",
    "wei": "wis_score",
    "cha": "cha_score",
    "hg": "challenge",
    "cr": "challenge",
    "boni": "key_bonuses",
    "notizen": "notes",
    "aktionen": "actions",
    "resistenzen": "resistances",
    "immunitäten": "immunities",
    "immunitaeten": "immunities",
    "anfälligkeiten": "vulnerabilities",
    "anfaelligkeiten": "vulnerabilities",
}
ACTION_ALIASES: dict[str, str] = {
    "art": "kind",
    "treffer": "to_hit",
    "angriffsbonus": "to_hit",
    "schaden": "damage",
    "sg": "save_dc",
    "rettungswurf": "save_ability",
    "beschreibung": "description",
}
SIZE_ALIASES: dict[str, str] = {
    "winzig": "tiny",
    "klein": "small",
    "mittel": "medium",
    "mittelgroß": "medium",
    "mittelgross": "medium",
    "groß": "large",
    "gross": "large",
    "riesig": "huge",
    "gigantisch": "gargantuan",
}
KIND_ALIASES: dict[str, str] = {
    "angriff": "attack",
    "fähigkeit": "ability",
    "faehigkeit": "ability",
    "merkmal": "ability",
    "aktion": "ability",
    "reaktion": "reaction",
    "bonusaktion": "bonus",
    "legendär": "legendary",
    "legendaer": "legendary",
}


@dataclass
class LibraryMonster:
    id: str
    file: str  # relativ zum Ordner, immer mit "/"
    template: StatTemplateCreate
    family: str | None = None
    image: str | None = None  # Bilddatei relativ zum Ordner („untote/zombies.webp“)


@dataclass
class LibraryError:
    file: str
    message: str


@dataclass
class ScanResult:
    monsters: list[LibraryMonster] = field(default_factory=list)
    errors: list[LibraryError] = field(default_factory=list)


# ---------------------------------------------------------------- Ordner


def custom_folder(settings: Settings) -> Path | None:
    value = read_app_settings(settings).get(SETTINGS_KEY)
    return Path(value) if isinstance(value, str) and value.strip() else None


def set_custom_folder(settings: Settings, folder: Path | None) -> None:
    write_app_settings(settings, {SETTINGS_KEY: str(folder) if folder else None})


def library_root(settings: Settings) -> Path:
    return custom_folder(settings) or settings.monster_dir


def ensure_default_folder(settings: Settings) -> None:
    """Legt den Standardordner mit Anleitung und Beispiel an (nur beim allerersten Mal)."""
    root = settings.monster_dir
    if root.exists():
        return
    root.mkdir(parents=True, exist_ok=True)
    (root / README_NAME).write_text(README_TEXT, encoding="utf-8")
    (root / EXAMPLE_NAME).write_text(
        json.dumps(EXAMPLE, ensure_ascii=False, indent=2), encoding="utf-8"
    )


# ---------------------------------------------------------------- Einlesen


def _visible(name: str) -> bool:
    return not name.startswith(".")


def _key(value: object) -> str:
    return str(value).strip().lower()


def _normalize_action(raw: object) -> object:
    if not isinstance(raw, dict):
        return raw
    out: dict[str, Any] = {}
    for k, v in raw.items():
        out[ACTION_ALIASES.get(_key(k), _key(k))] = v
    if isinstance(out.get("kind"), str):
        out["kind"] = KIND_ALIASES.get(_key(out["kind"]), _key(out["kind"]))
    return out


def normalize(raw: dict[str, Any]) -> dict[str, Any]:
    """Feldnamen und Werte auf das Vorlagen-Schema bringen (Aliase, Zahlen als Text …)."""
    out: dict[str, Any] = {}
    has_full_type = any(_key(k) == "creature_type" for k in raw)
    for k, v in raw.items():
        key = _key(k)
        if key in ("type", "typ") and has_full_type:
            out["type"] = v  # Format 2: „type“ = Kreaturentyp, „creature_type“ = ganze Zeile
            continue
        out[FIELD_ALIASES.get(key, key)] = v
    if isinstance(out.get("size"), str):
        out["size"] = SIZE_ALIASES.get(_key(out["size"]), _key(out["size"]))
    if isinstance(out.get("challenge"), int | float):
        out["challenge"] = f"{out['challenge']:g}"
    if isinstance(out.get("actions"), list):
        out["actions"] = [_normalize_action(a) for a in out["actions"]]
    # Schadensarten zum Rechnen aus dem Text ableiten (der Text bleibt für die Anzeige in `details`)
    for text_key, target in (
        ("resistances", "damage_resistances"),
        ("immunities", "damage_immunities"),
        ("vulnerabilities", "damage_vulnerabilities"),
    ):
        if target not in out and out.get(text_key):
            out[target] = parse_damage_types(out[text_key]) or None
    return out


# Lesbare Feldnamen in Fehlermeldungen (so, wie sie in der Datei stehen dürfen)
FIELD_LABELS = {f"{a}_score": a for a in ("str", "dex", "con", "int", "wis", "cha")}


def _message(err: Any) -> str:
    """Pydantic-Fehler auf Deutsch (die häufigen Fälle), sonst die Originalmeldung."""
    ctx = err.get("ctx") or {}
    match err["type"]:
        case "missing":
            return "fehlt"
        case "less_than_equal":
            return f"höchstens {ctx.get('le')}"
        case "greater_than_equal":
            return f"mindestens {ctx.get('ge')}"
        case "int_parsing" | "int_type" | "int_from_float":
            return "muss eine ganze Zahl sein"
        case "string_type":
            return "muss Text sein"
        case "list_type":
            return "muss eine Liste sein"
        case "literal_error":
            return f"erlaubt: {ctx.get('expected')}"
        case "string_too_long":
            return f"zu lang (höchstens {ctx.get('max_length')} Zeichen)"
        case "string_too_short":
            return "darf nicht leer sein"
    return str(err["msg"])


def _error_text(exc: ValidationError) -> str:
    parts = []
    for err in exc.errors()[:3]:
        loc = ".".join(FIELD_LABELS.get(str(p), str(p)) for p in err["loc"]) or "?"
        parts.append(f"{loc}: {_message(err)}")
    more = len(exc.errors()) - 3
    return "; ".join(parts) + (f" (+{more} weitere)" if more > 0 else "")


# Felder einer Familiendatei (Format 2), die für alle Monster darin gelten
FAMILY_FIELDS = (
    "family",
    "family_subtitle",
    "source",
    "section",
    "habitat",
    "treasure",
    "tables",
    "quotes",
    "sidebars",
    "lair",
    "image_caption",
)
# Monsterfelder, die nicht in eine Vorlagen-Spalte passen und in `details` landen
TEMPLATE_KEYS = set(StatTemplateCreate.model_fields) - {"details", "portrait_media_id"}
IMAGE_SUFFIXES = {
    ".webp": "image/webp",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def _entries(data: object) -> tuple[dict[str, Any], list[object]] | None:
    """(Familienangaben, Einträge). Familienangaben gibt es nur bei `{"monsters": [...]}`."""
    if isinstance(data, list):
        return {}, data
    if isinstance(data, dict):
        inner = data.get("monsters", data.get("monster"))
        if isinstance(inner, list):
            family = {k: v for k, v in data.items() if k not in ("monsters", "monster")}
            return family, inner
        return {}, [data]
    return None


def _image(root: Path, file: Path, name: object) -> str | None:
    """Bild neben der JSON-Datei, relativ zum Ordner – nur vorhandene Bilder im Ordner."""
    if not isinstance(name, str) or not name.strip():
        return None
    candidate = (file.parent / name).resolve()
    try:
        rel = candidate.relative_to(root.resolve())
    except ValueError:
        return None
    if candidate.suffix.lower() not in IMAGE_SUFFIXES or not candidate.is_file():
        return None
    return rel.as_posix()


def _details(family: dict[str, Any], values: dict[str, Any]) -> dict[str, Any] | None:
    """Alles, was keine Vorlagen-Spalte hat: Monsterextras + Familienangaben (ohne `_…`)."""
    out: dict[str, Any] = {k: v for k, v in family.items() if k in FAMILY_FIELDS}
    if isinstance(family.get("lore"), str):
        out["family_lore"] = family["lore"]
    for k, v in values.items():
        if k not in TEMPLATE_KEYS and k != "image" and not k.startswith("_"):
            out[k] = v
    # Zusatzangaben der Aktionen (Reichweite) behalten, die NPCActionIO nicht kennt
    extra = [
        {k: a[k] for k in ("reach", "range") if k in a}
        for a in values.get("actions", [])
        if isinstance(a, dict)
    ]
    if any(extra):
        out["action_extras"] = extra
    out = {k: v for k, v in out.items() if v not in (None, "", [], {})}
    return out or None


def resolve_image(root: Path, rel_path: str) -> Path | None:
    """Sicherer Zugriff auf ein Bild der Bibliothek (nur Bilddateien innerhalb des Ordners)."""
    try:
        base = root.resolve()
        candidate = (base / rel_path).resolve()
    except (OSError, ValueError):
        return None
    if not candidate.is_relative_to(base) or candidate == base:
        return None
    if candidate.suffix.lower() not in IMAGE_SUFFIXES or not candidate.is_file():
        return None
    return candidate


def monster_id(rel: str, name: str) -> str:
    return f"{ID_PREFIX}{rel}#{name}"[:200]


def scan(root: Path) -> ScanResult:
    """Alle `*.json` im Ordner (rekursiv, ohne versteckte) einlesen. Fehler je Datei/Eintrag
    werden gesammelt, nie geworfen."""
    result = ScanResult()
    if not root.is_dir():
        return result
    files = [
        f
        for f in root.rglob("*")
        if f.is_file()
        and f.suffix.lower() == ".json"
        and all(_visible(p) for p in f.relative_to(root).parts)
    ]
    seen: set[str] = set()
    for file in sorted(files, key=lambda f: f.relative_to(root).as_posix().casefold()):
        rel = file.relative_to(root).as_posix()
        try:
            if file.stat().st_size > MAX_FILE_BYTES:
                result.errors.append(LibraryError(rel, "Datei ist größer als 5 MB"))
                continue
            data = json.loads(file.read_text(encoding="utf-8-sig"))
        except OSError as exc:
            result.errors.append(LibraryError(rel, f"Nicht lesbar: {exc.strerror or exc}"))
            continue
        except ValueError as exc:
            result.errors.append(LibraryError(rel, f"Kein gültiges JSON: {exc}"))
            continue
        parsed = _entries(data)
        if parsed is None:
            result.errors.append(LibraryError(rel, "Erwartet ein Monster-Objekt oder eine Liste"))
            continue
        family, entries = parsed
        family_image = _image(root, file, family.get("image"))
        family_name = family.get("family") if isinstance(family.get("family"), str) else None
        for i, raw in enumerate(entries, start=1):
            where = rel if len(entries) == 1 else f"{rel} (Eintrag {i})"
            if not isinstance(raw, dict):
                result.errors.append(LibraryError(where, "Eintrag ist kein Objekt"))
                continue
            try:
                values = normalize(raw)
                values.pop("source_rule_id", None)
                template = StatTemplateCreate.model_validate(
                    {k: v for k, v in values.items() if k in TEMPLATE_KEYS}
                )
            except ValidationError as exc:
                result.errors.append(LibraryError(where, _error_text(exc)))
                continue
            mid = monster_id(rel, template.name)
            if mid in seen:
                result.errors.append(
                    LibraryError(where, f"„{template.name}“ steht doppelt in der Datei")
                )
                continue
            seen.add(mid)
            template.source_rule_id = mid
            template.details = _details(family, values)
            result.monsters.append(
                LibraryMonster(
                    id=mid,
                    file=rel,
                    template=template,
                    family=family_name,
                    image=_image(root, file, values.get("image")) or family_image,
                )
            )
    result.monsters.sort(key=lambda m: (m.template.name.casefold(), m.file.casefold()))
    return result
