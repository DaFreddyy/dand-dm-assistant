"""Abenteuer aus einer Datei importieren (Format: `app/adventure_format.py`).

Alles landet in einer Transaktion in der gewählten Kampagne – entweder ganz oder gar nicht.
Der Probelauf (`dry_run`) legt alles an, zählt und rollt zurück: So sieht der DM vorher, was
entsteht und welche Hinweise es gibt.
"""

import re
from typing import Any

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.adventure_format import (
    AdventureFile,
    AdventureImportResult,
    DialogueIn,
    LocationNpcIn,
    NpcIn,
)
from app.models import (
    NPC,
    Adventure,
    Faction,
    GameMap,
    Handout,
    Location,
    Quest,
    RandomTable,
    Scene,
)
from app.models.adventure import AdventureFaction, AdventureHook, Reward, SceneBranch, SceneNPC
from app.models.characters import NPCAction
from app.models.world import BUILT_CELL_PX, LocationNPC, LocationSecret, MapLayout
from app.schemas import LayoutIO
from app.services import map_layout
from app.services.npc_places import ensure_home_presence

# Verweise in Texten: [[typ:schlüssel|Anzeige]] – Schlüssel aus der Datei werden zu IDs
LINK_RE = re.compile(r"\[\[([a-z_]+):([^\]|]+)(\|[^\]]*)?\]\]")
LINK_TYPES = {
    "npc",
    "location",
    "faction",
    "scene",
    "quest",
    "handout",
    "map",
    "random_table",
    "adventure",
}
# Textfelder je Modell, in denen Verweise ersetzt werden
TEXT_FIELDS: dict[type, tuple[str, ...]] = {
    Adventure: ("summary", "main_goal", "possible_outcomes", "dm_notes"),
    Faction: ("description", "goals", "secrets"),
    Location: ("read_aloud", "visible_details", "dm_notes"),
    NPC: ("appearance", "voice", "dialogue", "motivation", "secrets", "backstory", "dm_notes"),
    Scene: ("description", "tactics"),
    Quest: ("description", "player_description", "dm_notes"),
    Handout: ("text", "dm_notes"),
    Reward: ("description",),
    LocationNPC: ("player_description", "dialogue"),
}


class AdventureImportError(ValueError):
    """Datei passt nicht zur Kampagne (z. B. doppelter Schlüssel)."""


def _extras(model: BaseModel, path: str, out: list[str]) -> None:
    """Unbekannte Felder (z. B. Tippfehler oder Zusätze einer KI) als Hinweise sammeln."""
    for name in model.model_extra or {}:
        out.append(f"Unbekanntes Feld „{path}.{name}“ – ignoriert")
    for name, value in model:
        if isinstance(value, BaseModel):
            _extras(value, f"{path}.{name}", out)
        elif isinstance(value, list):
            for i, item in enumerate(value):
                if isinstance(item, BaseModel):
                    _extras(item, f"{path}.{name}[{i}]", out)


def dialogue_markdown(npc: NpcIn | LocationNpcIn) -> str | None:
    """Freier Dialogtext plus strukturierte Dialoge als Markdown („**Begrüßung** – „…““)."""
    parts = [npc.dialogue.strip()] if npc.dialogue and npc.dialogue.strip() else []

    def block(d: DialogueIn) -> str:
        head = f"**{d.situation.strip()}**" + (f" _({d.note.strip()})_" if d.note else "")
        lines = [f"- „{line.strip()}“" for line in d.lines if line.strip()]
        return "\n".join([head, *lines])

    parts += [block(d) for d in npc.dialogues]
    return "\n\n".join(parts) or None


class _Importer:
    def __init__(self, session: Session, campaign_id: int, data: AdventureFile) -> None:
        self.s = session
        self.cid = campaign_id
        self.data = data
        self.warnings: list[str] = []
        self.keys: dict[str, dict[str, Any]] = {t: {} for t in LINK_TYPES}
        self.created: dict[str, int] = {}
        self.rewards: list[Reward] = []
        self.presences: list[tuple[LocationNPC, Location]] = []

    # -------------------------------------------------------------- Verweise

    def _count(self, kind: str) -> None:
        self.created[kind] = self.created.get(kind, 0) + 1

    def _register(self, kind: str, key: str | None, obj: Any) -> None:
        if key is None:
            return
        if key in self.keys[kind]:
            raise AdventureImportError(f"Schlüssel „{key}“ kommt bei {kind} doppelt vor")
        self.keys[kind][key] = obj

    def _existing(self, model: type, field: str, name: str) -> Any:
        stmt = select(model).where(
            model.campaign_id == self.cid,
            model.deleted_at.is_(None),
            func.lower(getattr(model, field)) == name.strip().lower(),
        )
        return self.s.scalars(stmt).first()

    def ref(self, kind: str, value: str | None, where: str) -> Any:
        """Eintrag zu einem Verweis: Schlüssel der Datei, sonst gleichnamiger der Kampagne."""
        if not value:
            return None
        if value in self.keys[kind]:
            return self.keys[kind][value]
        model, field = {
            "npc": (NPC, "name"),
            "location": (Location, "name"),
            "faction": (Faction, "name"),
            "map": (GameMap, "name"),
            "scene": (Scene, "title"),
        }[kind]
        found = self._existing(model, field, value)
        if found is None:
            self.warnings.append(f"{where}: „{value}“ nicht gefunden – Verweis weggelassen")
        return found

    # -------------------------------------------------------------- Anlegen

    def run(self) -> Adventure:
        d = self.data
        for f in d.factions:
            obj = Faction(
                campaign_id=self.cid,
                **f.model_dump(include={"name", "description", "goals", "secrets"}),
                known_to_players=f.known_to_players,
            )
            self.s.add(obj)
            self._register("faction", f.key, obj)
            self._count("factions")

        # Orte zuerst anlegen, dann Eltern setzen (Reihenfolge in der Datei egal)
        for loc in d.locations:
            obj = Location(
                campaign_id=self.cid,
                name=loc.name,
                type=loc.type,
                read_aloud=loc.read_aloud,
                visible_details=loc.visible_details,
                dm_notes=loc.dm_notes,
                known_to_players=loc.known_to_players,
                secrets=[
                    LocationSecret(
                        description=x.description, skill_key=x.skill, dc=x.dc, sort_order=i
                    )
                    for i, x in enumerate(loc.secrets)
                ],
            )
            self.s.add(obj)
            self._register("location", loc.key, obj)
            self._count("locations")
        self.s.flush()
        for i, loc in enumerate(d.locations):
            obj = self.keys["location"][loc.key]
            obj.sort_order = i
            if loc.parent:
                if loc.parent == loc.key:
                    self.warnings.append(
                        f"Ort „{loc.name}“: ist sein eigener Elternort – ignoriert"
                    )
                    continue
                parent = self.ref("location", loc.parent, f"Ort „{loc.name}“")
                obj.parent_id = parent.id if parent else None
        self._check_location_cycles()

        for n in d.npcs:
            if n.creature and n.hp_max is None and not n.actions:
                self.warnings.append(
                    f"NSC „{n.name}“: Kreatur „{n.creature}“ wurde nicht übernommen – Werte fehlen"
                )
            faction = self.ref("faction", n.faction, f"NSC „{n.name}“")
            home = self.ref("location", n.home_location, f"NSC „{n.name}“")
            current = self.ref("location", n.current_location, f"NSC „{n.name}“")
            values = n.model_dump(
                exclude={
                    "key",
                    "faction",
                    "home_location",
                    "current_location",
                    "dialogue",
                    "dialogues",
                    "creature",
                    "actions",
                },
                exclude_unset=False,
            )
            values = {k: v for k, v in values.items() if k in NpcIn.model_fields}
            obj = NPC(
                campaign_id=self.cid,
                **values,
                dialogue=dialogue_markdown(n),
                faction_id=faction.id if faction else None,
                home_location_id=home.id if home else None,
                current_location_id=current.id if current else None,
                actions=[
                    NPCAction(sort_order=i, **a.model_dump()) for i, a in enumerate(n.actions)
                ],
            )
            self.s.add(obj)
            self._register("npc", n.key, obj)
            self._count("npcs")

        # wer an welchem Ort anzutreffen ist (NSC gibt es erst jetzt)
        self.s.flush()
        for loc in d.locations:
            obj = self.keys["location"][loc.key]
            for i, p in enumerate(loc.npcs):
                npc = self.ref("npc", p.npc, f"Ort „{loc.name}“")
                if npc is None:
                    continue
                entry = LocationNPC(
                    npc_id=npc.id,
                    role=p.role,
                    count=p.count,
                    when=p.when,
                    player_description=p.player_description,
                    dialogue=dialogue_markdown(p),
                    sort_order=i,
                )
                obj.npcs.append(entry)
                self.presences.append((entry, obj))
                self._count("location_npcs")

        # früherer Wohnort → Eintrag „wohnt hier“ (wenn die Datei ihn nicht schon unter npcs hat)
        self.s.flush()
        for npc in self.keys["npc"].values():
            if ensure_home_presence(self.s, npc):
                self._count("location_npcs")

        for m in d.maps:
            self._map(m)

        adventure = Adventure(
            campaign_id=self.cid,
            title=d.adventure.title,
            summary=d.adventure.summary,
            main_goal=d.adventure.main_goal,
            possible_outcomes=d.adventure.possible_outcomes,
            dm_notes=d.adventure.dm_notes,
            status=d.adventure.status,
            hooks=[
                AdventureHook(text=h, sort_order=i)
                for i, h in enumerate(d.adventure.hooks)
                if h.strip()
            ],
        )
        self.s.add(adventure)
        self.s.flush()
        seen_factions: set[int] = set()
        for af in d.adventure.factions:
            faction = self.ref("faction", af.faction, "Abenteuer")
            if faction is None or faction.id in seen_factions:
                continue
            seen_factions.add(faction.id)
            adventure.factions.append(AdventureFaction(faction_id=faction.id, role=af.role))
        self.keys["adventure"]["abenteuer"] = adventure

        scenes: list[tuple[Scene, Any]] = []
        for i, sc in enumerate(d.scenes):
            loc = self.ref("location", sc.location, f"Szene „{sc.title}“")
            game_map = self.ref("map", sc.map, f"Szene „{sc.title}“")
            obj = Scene(
                campaign_id=self.cid,
                adventure_id=adventure.id,
                title=sc.title,
                type=sc.type,
                location_id=loc.id if loc else None,
                map_id=game_map.id if game_map else None,
                description=sc.description,
                tactics=sc.tactics,
                music_mood=sc.music_mood,
                sort_order=i,
            )
            self.s.add(obj)
            self._register("scene", sc.key, obj)
            scenes.append((obj, sc))
            self._count("scenes")
        self.s.flush()
        for obj, sc in scenes:
            parts: dict[int, SceneNPC] = {}
            for p in sc.participants:
                npc = self.ref("npc", p.npc, f"Szene „{sc.title}“")
                if npc is None:
                    continue
                if npc.id in parts:
                    self.warnings.append(
                        f"Szene „{sc.title}“: „{p.npc}“ doppelt – nur einmal übernommen"
                    )
                    continue
                members = [m.model_dump() for m in p.members] if p.members else None
                parts[npc.id] = SceneNPC(
                    npc_id=npc.id,
                    role=p.role,
                    count=p.count,
                    hp_percent=p.hp_percent,
                    members=members,
                )
            obj.participants = list(parts.values())
            obj.branches = [
                SceneBranch(
                    condition=b.condition,
                    to_scene_id=(
                        t.id if (t := self.ref("scene", b.to, f"Szene „{sc.title}“")) else None
                    ),
                )
                for b in sc.branches
            ]
            for r in sc.rewards:
                self._reward(r, scene_id=obj.id)
                self._count("rewards")

        for q in d.quests:
            giver = self.ref("npc", q.giver, f"Quest „{q.title}“")
            loc = self.ref("location", q.location, f"Quest „{q.title}“")
            obj = Quest(
                campaign_id=self.cid,
                adventure_id=adventure.id,
                title=q.title,
                type=q.type,
                giver_npc_id=giver.id if giver else None,
                location_id=loc.id if loc else None,
                description=q.description,
                player_description=q.player_description,
                dm_notes=q.dm_notes,
            )
            self.s.add(obj)
            self.s.flush()
            self._register("quest", q.key, obj)
            self._count("quests")
            for r in q.rewards:
                self._reward(r, quest_id=obj.id)
                self._count("rewards")

        for h in d.handouts:
            obj = Handout(campaign_id=self.cid, title=h.title, text=h.text, dm_notes=h.dm_notes)
            self.s.add(obj)
            self._register("handout", h.key, obj)
            self._count("handouts")

        for t in d.random_tables:
            obj = RandomTable(
                campaign_id=self.cid,
                name=t.name,
                category=t.category,
                entries="\n".join(e.strip() for e in t.entries if e.strip()) or None,
                notes=t.notes,
            )
            self.s.add(obj)
            self._register("random_table", t.key, obj)
            self._count("random_tables")

        self.s.flush()
        self._rewrite_links()
        self.s.flush()
        self.created["adventures"] = 1
        return adventure

    def _reward(self, r: Any, **owner: int) -> None:
        obj = Reward(
            campaign_id=self.cid,
            name=r.name,
            description=r.description,
            value_gp=r.value_gp,
            **owner,
        )
        self.s.add(obj)
        self.rewards.append(obj)

    def _check_location_cycles(self) -> None:
        by_id = {o.id: o for o in self.keys["location"].values()}
        for obj in by_id.values():
            seen = {obj.id}
            cur = obj
            while cur.parent_id is not None and cur.parent_id in by_id:
                if cur.parent_id in seen:
                    self.warnings.append(
                        f"Ort „{obj.name}“: Kreis bei den Elternorten – Elternort entfernt"
                    )
                    obj.parent_id = None
                    break
                seen.add(cur.parent_id)
                cur = by_id[cur.parent_id]

    def _map(self, m: Any) -> None:
        loc = self.ref("location", m.location, f"Karte „{m.name}“")
        if m.data is None or m.cols is None or m.rows is None:
            what = f"Vorlage „{m.template}“" if m.template else "kein Layout"
            self.warnings.append(f"Karte „{m.name}“: {what} – Karte übersprungen")
            return
        LayoutIO(cols=m.cols, rows=m.rows, data=m.data)  # Größe/Wände prüfen

        def make(name: str, data: Any, level: int, building: GameMap | None) -> GameMap:
            game_map = GameMap(
                campaign_id=self.cid,
                location_id=loc.id if loc else None,
                name=name,
                kind="battlemap",
                grid_size_px=BUILT_CELL_PX,
                show_grid=True,
                fog_enabled=m.fog,
                level=level,
                building_id=building.id if building else None,
                layout=MapLayout(cols=m.cols, rows=m.rows, data=map_layout.dump(data)),
            )
            self.s.add(game_map)
            return game_map

        base = make(m.name, m.data, 0, None)
        self.s.flush()
        self._register("map", m.key, base)
        self._count("maps")
        levels = {0}
        for f in m.floors:
            if f.level in levels:
                self.warnings.append(
                    f"Karte „{m.name}“: Stockwerk {f.level} doppelt – übersprungen"
                )
                continue
            LayoutIO(cols=m.cols, rows=m.rows, data=f.data)
            levels.add(f.level)
            make(f.name, f.data, f.level, base)
            self._count("maps")

    def _rewrite_links(self) -> None:
        def repl(match: re.Match[str]) -> str:
            kind, ident, label = match.group(1), match.group(2).strip(), match.group(3)
            if kind not in LINK_TYPES or ident.isdigit():
                return match.group(0)
            obj = self.keys[kind].get(ident)
            if obj is None:
                self.warnings.append(
                    f"Verweis [[{kind}:{ident}]] ohne passenden Eintrag – als Text übernommen"
                )
                return label[1:] if label else ident
            return f"[[{kind}:{obj.id}{label or ''}]]"

        objs: list[Any] = [o for kind in self.keys.values() for o in kind.values()]
        objs += self.rewards
        objs += [entry for entry, _ in self.presences]
        for obj in objs:
            for field in TEXT_FIELDS.get(type(obj), ()):
                value = getattr(obj, field)
                if value and "[[" in value:
                    setattr(obj, field, LINK_RE.sub(repl, value))
        # Orte neu indizieren, wenn sich die Texte ihrer NSC geändert haben (Suche, Verweise)
        for entry, loc in self.presences:
            if entry in self.s.dirty:
                flag_modified(loc, "dm_notes")


def import_adventure(
    session: Session, campaign_id: int, data: AdventureFile, dry_run: bool
) -> AdventureImportResult:
    warnings: list[str] = []
    _extras(data, "datei", warnings)
    imp = _Importer(session, campaign_id, data)
    adventure = imp.run()
    warnings += imp.warnings
    if dry_run:
        session.rollback()
        return AdventureImportResult(adventure_id=None, created=imp.created, warnings=warnings)
    session.commit()
    return AdventureImportResult(adventure_id=adventure.id, created=imp.created, warnings=warnings)
