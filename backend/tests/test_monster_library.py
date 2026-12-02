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
    for name in ("Kampagne A", "Kampagne B"):
        cid = client.post("/api/campaigns", json={"name": name}).json()["id"]
        r = client.post(f"/api/campaigns/{cid}/stat-templates", json=body)
        assert r.status_code == 201
        t = r.json()
        assert t["source_rule_id"] == monster["id"]
        assert len(t["actions"]) == 3
        listed = client.get(f"/api/campaigns/{cid}/stat-templates").json()
        assert [x["name"] for x in listed] == [monster["name"]]
