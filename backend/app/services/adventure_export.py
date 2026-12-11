"""Ein Abenteuer als Datei im Abenteuer-Format exportieren – das Gegenstück zum Import.

Mitgenommen wird, was zum Abenteuer gehört: seine Szenen, Quests und Fraktionen, die Orte der
Szenen und Quests (samt Elternorten und Räumen darin), wer dort anzutreffen ist, die NPCs der
Szenen, die Karten der Szenen (gebaute Karten mit Stockwerken) und alles, worauf Texte verweisen
(Handouts, Zufallstabellen …). IDs werden zu Schlüsseln, Verweise in Texten ebenso. Die Datei
lässt sich in jede Kampagne wieder importieren (Rundreise).

Nicht in der Datei: Bilder (Porträts, Bildkarten, Handout-Bilder) und Spielstand (gespielt,
TP der Gegner bleiben aber erhalten). Bildkarten fehlen; die Szene verweist dann auf keine Karte.
"""

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adventure_format import FORMAT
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
from app.models.adventure import Reward
from app.models.world import LocationNPC
from app.schemas import NPCOut
from app.services import map_layout

LINK_RE = re.compile(r"\[\[([a-z_]+):([^\]|]+)(\|[^\]]*)?\]\]")
NPC_STATS = (
    "ac",
    "hp_max",
    "speed",
    "size",
    "str_score",
    "dex_score",
    "con_score",
    "int_score",
    "wis_score",
    "cha_score",
    "challenge",
    "key_bonuses",
    "damage_resistances",
    "damage_immunities",
    "damage_vulnerabilities",
)
NPC_TEXTS = ("appearance", "voice", "motivation", "secrets", "backstory", "dm_notes", "dialogue")
# über Verweise in Texten mitgenommen
LINKED = {"npc", "location", "faction", "handout", "map", "random_table"}
MODELS: dict[str, Any] = {
    "npc": NPC,
    "location": Location,
    "faction": Faction,
    "scene": Scene,
    "quest": Quest,
    "handout": Handout,
    "map": GameMap,
    "random_table": RandomTable,
}


def _slug(text: str) -> str:
    t = text.lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        t = t.replace(a, b)
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t[:50] or "eintrag"


def _clean(d: dict[str, Any]) -> dict[str, Any]:
    """Leere Werte weglassen – die Datei bleibt lesbar (Standardwerte gelten beim Import)."""
    return {k: v for k, v in d.items() if v not in (None, "", [], {})}


class _Export:
    def __init__(
        self, session: Session, adventure: Adventure, extra: dict[str, list[int]] | None = None
    ) -> None:
        self.s = session
        self.adv = adventure
        self.extra = extra or {}
        self.cid = adventure.campaign_id
        self.ids: dict[str, set[int]] = {k: set() for k in MODELS}
        self.keys: dict[tuple[str, int], str] = {}
        self.used: set[str] = set()

    # -------------------------------------------------------------- Sammeln

    def _get(self, kind: str, obj_id: int | None) -> Any:
        if obj_id is None:
            return None
        obj = self.s.get(MODELS[kind], obj_id)
        if obj is None or obj.deleted_at is not None or obj.campaign_id != self.cid:
            return None
        return obj

    def _add(self, kind: str, obj_id: int | None) -> bool:
        obj = self._get(kind, obj_id)
        if obj is None or obj_id in self.ids[kind]:
            return False
        if kind == "map" and obj.layout is None:  # Bildkarte: Bild gehört nicht in die Datei
            return False
        self.ids[kind].add(obj_id)  # type: ignore[arg-type]
        return True

    def _texts(self, obj: Any) -> list[str]:
        fields = (
            "summary",
            "main_goal",
            "possible_outcomes",
            "dm_notes",
            "description",
            "goals",
            "secrets",
            "read_aloud",
            "visible_details",
            "appearance",
            "voice",
            "dialogue",
            "motivation",
            "backstory",
            "tactics",
            "player_description",
            "text",
            "entries",
            "notes",
            "public_description",
        )
        return [v for f in fields if isinstance(v := getattr(obj, f, None), str) and "[[" in v]

    def collect(self) -> None:
        a = self.adv
        scenes = self._scenes()
        quests = self._quests()
        for f in a.factions:
            self._add("faction", f.faction_id)
        # vom DM zusätzlich gewählt (Handouts, Tabellen ohne Verweis im Text)
        for kind, ids in self.extra.items():
            for i in ids:
                if kind in LINKED:
                    self._add(kind, i)
        for sc in scenes:
            self.ids["scene"].add(sc.id)
            self._add("location", sc.location_id)
            self._add("map", sc.map_id)
            for p in sc.participants:
                self._add("npc", p.npc_id)
        for q in quests:
            self.ids["quest"].add(q.id)
            self._add("npc", q.giver_npc_id)
            self._add("location", q.location_id)
        # bis nichts mehr dazukommt: Verweise in Texten, Orte der NPCs, Elternorte …
        changed = True
        while changed:
            changed = False
            for kind in ("location", "npc", "map"):
                for obj_id in list(self.ids[kind]):
                    obj = self._get(kind, obj_id)
                    if kind == "location":
                        changed |= self._add("location", obj.parent_id)
                        for e in self._presences(obj.id):
                            changed |= self._add("npc", e.npc_id)
                        # Teile eines Orts (Gebäude der Burg, Räume des Dungeons) – nicht aber
                        # alles in einer Welt oder Region
                        if obj.type not in ("world", "region"):
                            for child in self._children(obj.id):
                                changed |= self._add("location", child)
                    elif kind == "npc":
                        changed |= self._add("faction", obj.faction_id)
                        changed |= self._add("location", obj.home_location_id)
                        changed |= self._add("location", obj.current_location_id)
                    elif kind == "map":
                        changed |= self._add("location", obj.location_id)
            # Mitglieder der beteiligten Fraktionen
            if self.ids["faction"]:
                members = select(NPC.id).where(
                    NPC.campaign_id == self.cid,
                    NPC.deleted_at.is_(None),
                    NPC.faction_id.in_(self.ids["faction"]),
                )
                for npc_id in self.s.scalars(members):
                    changed |= self._add("npc", npc_id)
            objs: list[Any] = [a]
            for kind, ids in self.ids.items():
                objs += [self._get(kind, i) for i in ids]
            objs += [e for loc_id in self.ids["location"] for e in self._presences(loc_id)]
            for obj in objs:
                if obj is None:
                    continue
                for text in self._texts(obj):
                    for m in LINK_RE.finditer(text):
                        kind, ident = m.group(1), m.group(2).strip()
                        # Szenen und Quests nur aus diesem Abenteuer (oben gesammelt)
                        if kind in LINKED and ident.isdigit():
                            changed |= self._add(kind, int(ident))

    def _children(self, location_id: int) -> list[int]:
        stmt = select(Location.id).where(
            Location.campaign_id == self.cid,
            Location.deleted_at.is_(None),
            Location.parent_id == location_id,
        )
        return list(self.s.scalars(stmt))

    def _scenes(self) -> list[Scene]:
        stmt = select(Scene).where(Scene.adventure_id == self.adv.id, Scene.deleted_at.is_(None))
        return sorted(self.s.scalars(stmt), key=lambda s: (s.sort_order or 0, s.id))

    def _quests(self) -> list[Quest]:
        stmt = select(Quest).where(Quest.adventure_id == self.adv.id, Quest.deleted_at.is_(None))
        return sorted(self.s.scalars(stmt), key=lambda q: q.id)

    def _presences(self, location_id: int) -> list[LocationNPC]:
        loc = self.s.get(Location, location_id)
        return [e for e in (loc.npcs if loc else []) if self._get("npc", e.npc_id) is not None]

    # -------------------------------------------------------------- Schlüssel & Texte

    def key(self, kind: str, obj_id: int | None) -> str | None:
        if obj_id is None or obj_id not in self.ids.get(kind, set()):
            return None
        if (kind, obj_id) not in self.keys:
            obj = self._get(kind, obj_id)
            base = _slug(getattr(obj, "name", None) or getattr(obj, "title", None) or kind)
            k, n = base, 2
            while k in self.used:
                k, n = f"{base}-{n}", n + 1
            self.used.add(k)
            self.keys[(kind, obj_id)] = k
        return self.keys[(kind, obj_id)]

    def text(self, value: str | None) -> str | None:
        """IDs in Verweisen durch Schlüssel ersetzen; Verweise auf nicht Exportiertes als Text."""
        if not value or "[[" not in value:
            return value

        def repl(m: re.Match[str]) -> str:
            kind, ident, label = m.group(1), m.group(2).strip(), m.group(3)
            if kind == "adventure" and ident == str(self.adv.id):
                return f"[[adventure:abenteuer{label or ''}]]"
            if kind not in MODELS or not ident.isdigit():
                return m.group(0)  # Regelverweise u. Ä. bleiben
            k = self.key(kind, int(ident))
            if k is None:
                return label[1:] if label else ident
            return f"[[{kind}:{k}{label or ''}]]"

        return LINK_RE.sub(repl, value)

    # -------------------------------------------------------------- Datei

    def rewards(self, **owner: int) -> list[dict[str, Any]]:
        stmt = select(Reward).filter_by(**owner).where(Reward.deleted_at.is_(None))
        return [
            _clean(
                {"name": r.name, "description": self.text(r.description), "value_gp": r.value_gp}
            )
            for r in self.s.scalars(stmt)
        ]

    def build(self) -> dict[str, Any]:
        self.collect()
        a = self.adv
        # Schlüssel in fester Reihenfolge vergeben (lesbar, stabil)
        for kind in MODELS:
            for i in sorted(self.ids[kind]):
                self.key(kind, i)
        out: dict[str, Any] = {
            "format": FORMAT,
            "version": 1,
            "adventure": _clean(
                {
                    "title": a.title,
                    "summary": self.text(a.summary),
                    "main_goal": self.text(a.main_goal),
                    "possible_outcomes": self.text(a.possible_outcomes),
                    "dm_notes": self.text(a.dm_notes),
                    "status": a.status,
                    "hooks": [h.text for h in a.hooks if h.text and h.text.strip()],
                    "factions": [
                        _clean({"faction": self.key("faction", f.faction_id), "role": f.role})
                        for f in a.factions
                        if self.key("faction", f.faction_id)
                    ],
                }
            ),
        }
        out["factions"] = [
            _clean(
                {
                    "key": self.key("faction", f.id),
                    "name": f.name,
                    "description": self.text(f.description),
                    "goals": self.text(f.goals),
                    "secrets": self.text(f.secrets),
                    "known_to_players": f.known_to_players or None,
                }
            )
            for f in self._objs("faction")
        ]
        out["locations"] = [self._location(loc) for loc in self._objs("location")]
        out["npcs"] = [self._npc(n) for n in self._objs("npc")]
        out["maps"] = [self._map(m) for m in self._objs("map")]
        out["scenes"] = [self._scene(sc) for sc in self._scenes()]
        out["quests"] = [
            _clean(
                {
                    "key": self.key("quest", q.id),
                    "title": q.title,
                    "type": q.type,
                    "giver": self.key("npc", q.giver_npc_id),
                    "location": self.key("location", q.location_id),
                    "description": self.text(q.description),
                    "player_description": self.text(q.player_description),
                    "dm_notes": self.text(q.dm_notes),
                    "rewards": self.rewards(quest_id=q.id),
                }
            )
            for q in self._quests()
        ]
        out["handouts"] = [
            _clean(
                {
                    "key": self.key("handout", h.id),
                    "title": h.title,
                    "text": self.text(h.text),
                    "dm_notes": self.text(h.dm_notes),
                }
            )
            for h in self._objs("handout")
        ]
        out["random_tables"] = [
            _clean(
                {
                    "key": self.key("random_table", t.id),
                    "name": t.name,
                    "category": t.category,
                    "entries": [e for e in (self.text(t.entries) or "").split("\n") if e.strip()],
                    "notes": t.notes,
                }
            )
            for t in self._objs("random_table")
        ]
        return {k: v for k, v in out.items() if v not in ([], None)}

    def _objs(self, kind: str) -> list[Any]:
        objs = [self._get(kind, i) for i in self.ids[kind]]
        return sorted(
            (o for o in objs if o is not None),
            key=lambda o: (getattr(o, "sort_order", 0) or 0, o.id),
        )

    def _location(self, loc: Location) -> dict[str, Any]:
        return _clean(
            {
                "key": self.key("location", loc.id),
                "name": loc.name,
                "type": loc.type,
                "parent": self.key("location", loc.parent_id),
                "read_aloud": self.text(loc.read_aloud),
                "visible_details": self.text(loc.visible_details),
                "dm_notes": self.text(loc.dm_notes),
                "known_to_players": loc.known_to_players or None,
                "secrets": [
                    _clean({"description": s.description, "skill": s.skill_key, "dc": s.dc})
                    for s in loc.secrets
                ],
                "npcs": [
                    _clean(
                        {
                            "npc": self.key("npc", e.npc_id),
                            "role": e.role,
                            "count": e.count if (e.count or 1) > 1 else None,
                            "when": e.when,
                            "player_description": self.text(e.player_description),
                            "dialogue": self.text(e.dialogue),
                        }
                    )
                    for e in self._presences(loc.id)
                ],
            }
        )

    def _npc(self, n: NPC) -> dict[str, Any]:
        eff = NPCOut.model_validate(n)  # mit Werten aus der Vorlage
        d: dict[str, Any] = {
            "key": self.key("npc", n.id),
            "name": n.name,
            "title": n.title,
            "faction": self.key("faction", n.faction_id),
            "home_location": self.key("location", n.home_location_id),
            "current_location": self.key("location", n.current_location_id),
            "status": n.status if n.status != "alive" else None,
            "is_generic": n.is_generic or None,
            "known_to_players": n.known_to_players or None,
            "public_name": n.public_name,
            "public_description": self.text(n.public_description),
        }
        for f in (
            "appearance",
            "voice",
            "motivation",
            "secrets",
            "backstory",
            "dm_notes",
            "dialogue",
        ):
            d[f] = self.text(getattr(n, f))
        for f in NPC_STATS:
            d[f] = getattr(eff, f, None)
        d["actions"] = [_clean(a.model_dump()) for a in eff.actions or []]
        return _clean(d)

    def _map(self, m: GameMap) -> dict[str, Any]:
        layout = map_layout.to_io(m.layout)
        floors = self.s.scalars(
            select(GameMap).where(
                GameMap.building_id == m.id,
                GameMap.deleted_at.is_(None),
                GameMap.layout.has(),
            )
        )
        return _clean(
            {
                "key": self.key("map", m.id),
                "name": m.name,
                "location": self.key("location", m.location_id),
                "fog": m.fog_enabled,
                "cols": layout.cols,
                "rows": layout.rows,
                "data": layout.data.model_dump(exclude_none=True),
                "floors": [
                    {
                        "level": f.level,
                        "name": f.name,
                        "data": map_layout.to_io(f.layout).data.model_dump(exclude_none=True),
                    }
                    for f in sorted(floors, key=lambda f: f.level)
                ],
            }
        )

    def _scene(self, sc: Scene) -> dict[str, Any]:
        return _clean(
            {
                "key": self.key("scene", sc.id),
                "title": sc.title,
                "type": sc.type,
                "location": self.key("location", sc.location_id),
                "map": self.key("map", sc.map_id),
                "description": self.text(sc.description),
                "tactics": self.text(sc.tactics),
                "music_mood": sc.music_mood,
                "participants": [
                    _clean(
                        {
                            "npc": self.key("npc", p.npc_id),
                            "role": p.role,
                            "count": p.count if (p.count or 1) > 1 else None,
                            "hp_percent": p.hp_percent if (p.hp_percent or 100) != 100 else None,
                            "members": p.members,
                        }
                    )
                    for p in sc.participants
                    if self.key("npc", p.npc_id)
                ],
                "branches": [
                    _clean({"condition": b.condition, "to": self.key("scene", b.to_scene_id)})
                    for b in sc.branches
                    if b.condition and b.condition.strip()
                ],
                "rewards": self.rewards(scene_id=sc.id),
            }
        )


def export_adventure(
    session: Session, adventure: Adventure, extra: dict[str, list[int]] | None = None
) -> dict[str, Any]:
    """Abenteuer als Datei im Abenteuer-Format (zum Teilen, Sichern, Wiederimportieren).
    `extra`: zusätzliche Einträge je Art (z. B. Handouts ohne Verweis im Text)."""
    return _Export(session, adventure, extra).build()


def export_info(session: Session, adventure: Adventure) -> dict[str, Any]:
    """Für den Export-Dialog: NPCs, Orte, Handouts und Tabellen der Kampagne mit „ohnehin dabei“
    (`linked`), Umfang der Datei und Bildkarten, die nicht mitkommen."""
    ex = _Export(session, adventure)
    ex.collect()
    cid = adventure.campaign_id

    def listing(model: Any, kind: str, field: str) -> list[dict[str, Any]]:
        stmt = select(model).where(model.campaign_id == cid, model.deleted_at.is_(None))
        rows = sorted(session.scalars(stmt), key=lambda o: getattr(o, field).lower())
        return [
            {"id": o.id, "title": getattr(o, field), "linked": o.id in ex.ids[kind]} for o in rows
        ]

    image_maps: list[str] = []
    for sc in ex._scenes():
        m = ex._get("map", sc.map_id)
        if m is not None and m.layout is None and m.name not in image_maps:
            image_maps.append(m.name)
    return {
        "picks": {
            "npc": listing(NPC, "npc", "name"),
            "location": listing(Location, "location", "name"),
            "handout": listing(Handout, "handout", "title"),
            "random_table": listing(RandomTable, "random_table", "name"),
        },
        "counts": {k: len(v) for k, v in ex.ids.items() if v},
        "image_maps": image_maps,
    }


def file_name(adventure: Adventure) -> str:
    return f"{_slug(adventure.title)}.json"
