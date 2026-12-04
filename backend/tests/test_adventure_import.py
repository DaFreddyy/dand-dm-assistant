"""Abenteuer-Import aus einer Datei (docs/ABENTEUER-FORMAT.md, docs/beispiel-abenteuer.json)."""

import json
from pathlib import Path

from app.adventure_format import json_schema

ROOT = Path(__file__).resolve().parents[2]
EXAMPLE = ROOT / "docs" / "beispiel-abenteuer.json"
TEMPLATES = json.loads((Path(__file__).parent / "fixtures" / "map_templates.json").read_text())


def with_templates(data: dict) -> dict:
    """Wie das Frontend: Kartenvorlagen durch ihr Layout (und Stockwerke) ersetzen."""
    for m in data["maps"]:
        key = m.pop("template", None)
        if key:
            tpl = TEMPLATES[key]
            m.update(cols=tpl["cols"], rows=tpl["rows"], data=tpl["data"])
            m["floors"] = [
                {
                    "level": int(k.split("@")[1]),
                    "name": f"{m['name']} {k.split('@')[1]}",
                    "data": v["data"],
                }
                for k, v in TEMPLATES.items()
                if k.startswith(f"{key}@")
            ]
    return data


def example() -> dict:
    return with_templates(json.loads(EXAMPLE.read_text()))


def test_schema_file_is_current():
    """docs/abenteuer-format.schema.json neu erzeugen: uv run python -m app.adventure_format"""
    stored = json.loads((ROOT / "docs" / "abenteuer-format.schema.json").read_text())
    assert stored == json.loads(json.dumps(json_schema()))


def test_dry_run_counts_and_saves_nothing(client, campaign):
    cid = campaign["id"]
    res = client.post(
        f"/api/campaigns/{cid}/adventure-import", params={"dry_run": True}, json=example()
    )
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["adventure_id"] is None
    assert out["created"] == {
        "factions": 1,
        "locations": 6,
        "npcs": 5,
        "location_npcs": 2,
        "maps": 3,
        "scenes": 3,
        "rewards": 3,
        "quests": 1,
        "handouts": 1,
        "random_tables": 1,
        "adventures": 1,
    }
    assert client.get(f"/api/campaigns/{cid}/adventures").json() == []
    assert client.get(f"/api/campaigns/{cid}/npcs").json() == []


def test_import_example(client, campaign):
    cid = campaign["id"]
    res = client.post(f"/api/campaigns/{cid}/adventure-import", json=example())
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["warnings"] == []
    adv = client.get(f"/api/adventures/{out['adventure_id']}").json()
    assert adv["title"] == "Die stumme Glocke von Haldenbruck"
    assert len(adv["hooks"]) == 2 and adv["factions"][0]["role"] == "Auftraggeber"

    npcs = {n["name"]: n for n in client.get(f"/api/campaigns/{cid}/npcs").json()}
    ilka = npcs["Schwester Ilka"]
    assert "**Begrüßung**" in ilka["dialogue"] and "„Ihr seid nicht von hier." in ilka["dialogue"]
    assert "_(weicht aus, Motiv erkennen SG 13 durchschaut sie)_" in ilka["dialogue"]
    assert npcs["Veit Rabenfuß"]["dialogue"].startswith("Verhandelt, sobald")
    assert npcs["Skelett"]["is_generic"] and npcs["Skelett"]["damage_immunities"] == ["poison"]

    locs = {loc["name"]: loc for loc in client.get(f"/api/campaigns/{cid}/locations").json()}
    wirtin = locs["Zum Krummen Pflug"]["npcs"][0]
    assert (wirtin["npc_id"], wirtin["role"]) == (npcs["Greta"]["id"], "Wirtin")
    assert "**Zimmer gefragt**" in wirtin["dialogue"]
    assert locs["Kapelle der Stillen Glocke"]["npcs"][0]["when"] == "tagsüber"
    assert locs["Siegelkammer"]["parent_id"] == locs["Gruft unter der Kapelle"]["id"]
    assert locs["Kapelle der Stillen Glocke"]["secrets"][0]["skill_key"] == "investigation"

    # Verweise mit Schlüsseln wurden zu IDs
    assert f"[[npc:{ilka['id']}|Schwester Ilka]]" in adv["possible_outcomes"]
    scenes = client.get(f"/api/adventures/{adv['id']}/scenes").json()
    by = {s["title"]: s for s in scenes}
    assert [s["title"] for s in scenes][0] == "Ein Dorf ohne Glocke"
    tor = by["Das Gruft-Tor"]
    assert f"[[npc:{npcs['Gruftwächter']['id']}|Gruftwächter]]" in tor["tactics"]
    assert (
        by["Ein Dorf ohne Glocke"]["branches"][0]["to_scene_id"]
        == by["Schritte auf dem Friedhof"]["id"]
    )
    night = by["Schritte auf dem Friedhof"]
    assert night["participants"][0]["members"][1] == {
        "hp_percent": 50,
        "conditions": ["srd521:condition/prone"],
    }
    # Karte mit Stockwerk (Friedhof mit Gruft)
    floors = client.get(f"/api/maps/{night['map_id']}/floors").json()
    assert [f["level"] for f in floors] == [0, -1]

    quest = client.get(f"/api/campaigns/{cid}/quests").json()[0]
    assert quest["giver_npc_id"] == ilka["id"] and quest["adventure_id"] == adv["id"]
    table = client.get(f"/api/campaigns/{cid}/random-tables").json()[0]
    assert table["entries"].splitlines()[1].startswith("2x ")
    assert (
        f"[[random_table:{table['id']}|Gerüchtetabelle]]" in by["Ein Dorf ohne Glocke"]["tactics"]
    )

    # Volltextsuche kennt die neuen Texte
    hits = client.get(f"/api/campaigns/{cid}/search", params={"q": "Klöppel"}).json()
    assert any(h["title"] == "Die stumme Glocke von Haldenbruck" for h in hits)


def test_references_to_existing_entries_and_warnings(client, campaign):
    cid = campaign["id"]
    smith = client.post(f"/api/campaigns/{cid}/npcs", json={"name": "Brann der Schmied"}).json()
    data = {
        "format": "dm-assistent/abenteuer",
        "version": 1,
        "adventure": {"title": "Kleiner Auftrag", "summary": "Bei [[npc:gibtsnicht|Niemand]]."},
        "npcs": [{"key": "dieb", "name": "Dieb", "alter": 30}],
        "maps": [{"key": "k", "name": "Ohne Layout", "template": "tavern_village"}],
        "scenes": [
            {
                "key": "s",
                "title": "Schmiede",
                "participants": [
                    {"npc": "brann der schmied", "role": "quest_giver"},
                    {"npc": "dieb"},
                    {"npc": "unbekannt"},
                ],
                "map": "k",
            }
        ],
    }
    out = client.post(f"/api/campaigns/{cid}/adventure-import", json=data).json()
    warnings = "\n".join(out["warnings"])
    assert "Unbekanntes Feld „datei.npcs[0].alter“" in warnings
    assert "Vorlage „tavern_village“" in warnings
    assert "„unbekannt“ nicht gefunden" in warnings
    assert "[[npc:gibtsnicht]]" in warnings
    adv = client.get(f"/api/adventures/{out['adventure_id']}").json()
    assert adv["summary"] == "Bei Niemand."
    scene = client.get(f"/api/adventures/{adv['id']}/scenes").json()[0]
    assert {p["npc_id"] for p in scene["participants"]} >= {smith["id"]}
    assert scene["map_id"] is None


def test_invalid_files(client, campaign):
    cid = campaign["id"]
    url = f"/api/campaigns/{cid}/adventure-import"
    dup = {
        "adventure": {"title": "X"},
        "npcs": [{"key": "a", "name": "A"}, {"key": "a", "name": "B"}],
    }
    res = client.post(url, json=dup)
    assert res.status_code == 422 and "doppelt" in res.text
    assert client.get(f"/api/campaigns/{cid}/npcs").json() == []
    assert client.post(url, json={"adventure": {}}).status_code == 422
    assert (
        client.post(url, json={"format": "anders", "adventure": {"title": "X"}}).status_code == 422
    )
    bad_key = {"adventure": {"title": "X"}, "npcs": [{"key": "Mit Leerzeichen", "name": "A"}]}
    assert client.post(url, json=bad_key).status_code == 422
