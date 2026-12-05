"""Monster-Bibliothek: Ordner einlesen, Aliase, Fehler je Datei, eigener Ordner, Kopie."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.services import monster_library as lib


def _write(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = data if isinstance(data, str) else json.dumps(data, ensure_ascii=False)
    path.write_text(text, encoding="utf-8")


def test_default_folder_with_readme_and_example(client: TestClient, settings: Settings):
    data = client.get("/api/library/monsters").json()
    assert data["is_default"] is True
    assert data["exists"] is True
    assert Path(data["folder"]) == settings.monster_dir
    assert (settings.monster_dir / lib.README_NAME).is_file()
    assert [m["name"] for m in data["monsters"]] == ["Sumpfschrat (Beispiel)"]
    example = data["monsters"][0]
    assert example["str_score"] == 10
    assert example["size"] == "small"
    assert example["id"] == f"lib:{lib.EXAMPLE_NAME}#Sumpfschrat (Beispiel)"
    assert example["source_rule_id"] == example["id"]
    assert [a["kind"] for a in example["actions"]] == ["attack", "ability", "reaction"]
    assert data["errors"] == []


def test_example_not_recreated_after_delete(client: TestClient, settings: Settings):
    client.get("/api/library/monsters")
    (settings.monster_dir / lib.EXAMPLE_NAME).unlink()
    assert client.get("/api/library/monsters").json()["monsters"] == []


def test_formats_aliases_and_subfolders(client: TestClient, settings: Settings):
    client.get("/api/library/monsters")
    root = settings.monster_dir
    (root / lib.EXAMPLE_NAME).unlink()
    _write(
        root / "untote" / "zombies.json",
        {
            "monsters": [
                {
                    "Name": "Moorzombie",
                    "Typ": "Mittelgroßer Untoter",
                    "Größe": "mittelgroß",
                    "RK": 8,
                    "TP": 22,
                    "Bewegung": "6 m",
                    "STÄ": 13,
                    "GES": 6,
                    "KON": 16,
                    "INT": 3,
                    "WEI": 6,
                    "CHA": 5,
                    "HG": 0.25,
                    "Aktionen": [
                        {"Art": "Angriff", "Name": "Hieb", "Treffer": 3, "Schaden": "1W6 + 1 Wucht"}
                    ],
                },
                {"name": "Skelettwache", "hp": 13, "cr": "1/4"},
            ]
        },
    )
    _write(root / "drache.json", [{"name": "Kupferdrachling", "size": "Klein", "actions": []}])
    _write(root / ".versteckt" / "geheim.json", {"name": "Unsichtbar"})
    _write(root / "notiz.txt", "kein JSON")

    data = client.get("/api/library/monsters").json()
    assert data["errors"] == []
    by_name = {m["name"]: m for m in data["monsters"]}
    assert list(by_name) == ["Kupferdrachling", "Moorzombie", "Skelettwache"]
    z = by_name["Moorzombie"]
    assert z["file"] == "untote/zombies.json"
    assert (z["creature_type"], z["size"], z["ac"], z["hp_max"], z["speed"]) == (
        "Mittelgroßer Untoter",
        "medium",
        8,
        22,
        "6 m",
    )
    assert (z["str_score"], z["dex_score"], z["wis_score"], z["challenge"]) == (13, 6, 6, "0.25")
    assert z["actions"][0] == {
        "kind": "attack",
        "name": "Hieb",
        "to_hit": 3,
        "damage": "1W6 + 1 Wucht",
        "save_dc": None,
        "save_ability": None,
        "description": None,
    }
    assert by_name["Skelettwache"]["hp_max"] == 13
    assert by_name["Kupferdrachling"]["size"] == "small"


def test_errors_are_collected_per_file(client: TestClient, settings: Settings):
    client.get("/api/library/monsters")
    root = settings.monster_dir
    _write(root / "kaputt.json", "{ nicht json")
    _write(root / "zahl.json", "42")
    _write(
        root / "liste.json", [{"name": "Gut"}, {"ac": 12}, "Text", {"name": "Zu stark", "str": 99}]
    )
    _write(root / "doppelt.json", [{"name": "Zwilling"}, {"name": "Zwilling"}])

    data = client.get("/api/library/monsters").json()
    names = sorted(m["name"] for m in data["monsters"])
    assert names == ["Gut", "Sumpfschrat (Beispiel)", "Zwilling"]
    errors = {e["file"]: e["message"] for e in data["errors"]}
    assert errors["kaputt.json"].startswith("Kein gültiges JSON")
    assert "Erwartet" in errors["zahl.json"]
    assert errors["liste.json (Eintrag 2)"] == "name: fehlt"
    assert errors["liste.json (Eintrag 3)"] == "Eintrag ist kein Objekt"
    assert errors["liste.json (Eintrag 4)"] == "str: höchstens 30"
    assert "doppelt" in errors["doppelt.json (Eintrag 2)"]


def test_custom_folder(client: TestClient, settings: Settings, tmp_path: Path):
    own = tmp_path / "OneDrive" / "Monster"
    _write(own / "eigene.json", {"name": "Eigenes Monster", "ac": 15})

    r = client.put("/api/library/settings", json={"folder": "relativ/pfad"})
    assert r.status_code == 422
    r = client.put("/api/library/settings", json={"folder": str(tmp_path / "fehlt")})
    assert r.status_code == 422

    data = client.put("/api/library/settings", json={"folder": f'"{own}"'}).json()
    assert data["is_default"] is False
    assert data["folder"] == str(own)
    assert [m["name"] for m in data["monsters"]] == ["Eigenes Monster"]
    assert client.get("/api/library/monsters").json()["folder"] == str(own)

    # Einstellung liegt neben den anderen App-Einstellungen, andere Schlüssel bleiben erhalten
    client.put("/api/system/settings", json={"check_updates_on_start": True})
    assert client.get("/api/library/monsters").json()["folder"] == str(own)

    # Ordner verschwunden (USB-Stick) → leer, kein Fehler
    (own / "eigene.json").unlink()
    own.rmdir()
    gone = client.get("/api/library/monsters").json()
    assert gone["exists"] is False
    assert gone["monsters"] == []

    back = client.put("/api/library/settings", json={"folder": ""}).json()
    assert back["is_default"] is True
    assert Path(back["folder"]) == settings.monster_dir


def test_library_available_in_every_campaign_and_copied_as_template(client: TestClient):
    monster = client.get("/api/library/monsters").json()["monsters"][0]
    body = {k: v for k, v in monster.items() if k not in ("id", "file")}
    first = client.post("/api/campaigns", json={"name": "Kampagne A"}).json()["id"]
    r = client.post(f"/api/campaigns/{first}/stat-templates", json=body)
    assert r.status_code == 201
    t = r.json()
    assert t["source_rule_id"] == monster["id"]
    assert len(t["actions"]) == 3
    # Vorlagen sind zentral – die zweite Kampagne sieht dieselbe Vorlage
    for name in ("Kampagne A", "Kampagne B"):
        cid = client.post("/api/campaigns", json={"name": name + " 2"}).json()["id"]
        listed = client.get(f"/api/campaigns/{cid}/stat-templates").json()
        assert [x["name"] for x in listed] == [monster["name"]]


def _family_file(root: Path) -> None:
    from PIL import Image

    (root / "untote").mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (40, 30), "green").save(root / "untote" / "zombies.webp", "WEBP")
    Image.new("RGB", (20, 20), "red").save(root / "untote" / "ogerzombie.webp", "WEBP")
    _write(
        root / "untote" / "zombies.json",
        {
            "family": "Zombies",
            "family_subtitle": "Testuntertitel",
            "source": {"book": "Monsterbuch", "page": 345},
            "habitat": ["Stadt", "Unterreich"],
            "treasure": [],
            "lore": "Familientext zum Testen.",
            "tables": [
                {
                    "title": "Zombie-Ursprung",
                    "dice": "1W4",
                    "rows": [{"roll": "1", "text": "Fluch"}],
                }
            ],
            "image": "zombies.webp",
            "_review": ["nur intern"],
            "monsters": [
                {
                    "name": "Zombie",
                    "lore": "Unterart-Text zum Testen.",
                    "page": 345,
                    "creature_type": "Mittelgroßer Untoter, neutral böse",
                    "size": "medium",
                    "type": "Untoter",
                    "alignment": "neutral böse",
                    "ac": 8,
                    "initiative": -2,
                    "hp_max": 15,
                    "hp_dice": "2W8+6",
                    "speed": "6 m",
                    "str": 13,
                    "dex": 6,
                    "con": 16,
                    "int": 3,
                    "wis": 6,
                    "cha": 5,
                    "saves": {"wis": 0},
                    "immunities": "Gift; Erschöpft, Vergiftet",
                    "senses": "Dunkelsicht 18 m; Passive Wahrnehmung 8",
                    "challenge": "1/4",
                    "xp": 50,
                    "proficiency_bonus": 2,
                    "traits": [{"name": "Untote Ausdauer", "description": "Bleibt bei 1 TP."}],
                    "actions": [
                        {
                            "kind": "attack",
                            "name": "Hieb",
                            "to_hit": 3,
                            "reach": "1,5 m",
                            "damage": "5 (1W8+1) Wucht",
                            "description": "Nahkampfangriffswurf: +3, Reichweite 1,5 m.",
                        }
                    ],
                },
                {
                    "name": "Ogerzombie",
                    "size": "large",
                    "ac": 8,
                    "hp_max": 85,
                    "image": "ogerzombie.webp",
                },
            ],
        },
    )


def test_family_format_keeps_details_and_images(client: TestClient, settings: Settings):
    client.get("/api/library/monsters")
    _family_file(settings.monster_dir)
    data = client.get("/api/library/monsters").json()
    assert data["errors"] == []
    by_name = {m["name"]: m for m in data["monsters"]}
    z = by_name["Zombie"]
    assert z["family"] == "Zombies"
    assert (
        z["creature_type"] == "Mittelgroßer Untoter, neutral böse"
    )  # nicht von „type“ überschrieben
    assert (z["str_score"], z["int_score"], z["challenge"]) == (13, 3, "1/4")
    assert z["image"] == "untote/zombies.webp"
    d = z["details"]
    assert d["type"] == "Untoter"
    assert d["saves"] == {"wis": 0}
    assert d["traits"][0]["name"] == "Untote Ausdauer"
    assert d["lore"].startswith("Unterart-Text")
    assert d["family_lore"].startswith("Familientext")
    assert d["source"] == {"book": "Monsterbuch", "page": 345}
    assert d["tables"][0]["title"] == "Zombie-Ursprung"
    assert d["action_extras"] == [{"reach": "1,5 m"}]
    assert "_review" not in d and "image" not in d
    assert (
        by_name["Ogerzombie"]["image"] == "untote/ogerzombie.webp"
    )  # eigenes Bild vor Familienbild

    r = client.get("/api/library/image", params={"path": "untote/zombies.webp"})
    assert r.status_code == 200
    assert r.headers["content-type"] == "image/webp"
    for bad in ("../einstellungen.json", "untote/zombies.json", "fehlt.webp"):
        assert client.get("/api/library/image", params={"path": bad}).status_code == 404


def test_copy_to_campaign_with_details_and_portrait(client: TestClient, settings: Settings):
    client.get("/api/library/monsters")
    _family_file(settings.monster_dir)
    cid = client.post("/api/campaigns", json={"name": "K"}).json()["id"]
    mid = "lib:untote/zombies.json#Zombie"

    r = client.post(f"/api/campaigns/{cid}/library/copy", json={"id": mid})
    assert r.status_code == 201
    t = r.json()
    assert t["source_rule_id"] == mid
    assert t["details"]["traits"][0]["name"] == "Untote Ausdauer"
    assert t["portrait_media_id"] is not None
    assert t["actions"][0]["name"] == "Hieb"
    # Schadensarten zum Rechnen aus dem Text; der Text bleibt für die Anzeige
    assert t["damage_immunities"] == ["poison"]
    assert t["details"]["immunities"].startswith("Gift")

    # zweites Kopieren liefert dieselbe Vorlage
    again = client.post(f"/api/campaigns/{cid}/library/copy", json={"id": mid}).json()
    assert again["id"] == t["id"]

    # NPC aus der Vorlage übernimmt Porträt und zeigt den erweiterten Stat-Block
    npc = client.post(
        f"/api/stat-templates/{t['id']}/npcs", json={"is_generic": True, "campaign_id": cid}
    ).json()
    assert npc["portrait_media_id"] == t["portrait_media_id"]
    assert npc["template_details"]["senses"].startswith("Dunkelsicht")

    missing = client.post(f"/api/campaigns/{cid}/library/copy", json={"id": "lib:fehlt.json#X"})
    assert missing.status_code == 404
