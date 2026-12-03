"""Charakterbogen: speichern, validieren, Rast füllt Zauberplätze und Ressourcen auf."""


def make_pc(client, cid: int) -> dict:
    return client.post(f"/api/campaigns/{cid}/pcs", json={"name": "Thalia", "hp_max": 20}).json()


SHEET = {
    "abilities": {"str": 8, "dex": 16, "con": 14, "int": 12, "wis": 13, "cha": 18},
    "save_proficiencies": ["wis", "cha"],
    "skills": {"perception": "proficient", "persuasion": "expertise"},
    "armor": {"name": "Beschlagenes Leder", "kind": "light", "base": 12},
    "spell_ability": "cha",
    "slots": [{"max": 4, "used": 3}, {"max": 2, "used": 2}],
    "pact": {"level": 2, "max": 2, "used": 1},
    "weapons": [
        {
            "id": "w1",
            "name": "Rapier",
            "ability": "finesse",
            "damage": "1W8",
            "damage_type": "piercing",
        }
    ],
    "spells": [
        {
            "id": "s1",
            "name": "Feuerball",
            "level": 3,
            "kind": "save",
            "save_ability": "dex",
            "damage": "8W6",
            "damage_type": "fire",
            "half_on_save": True,
            "area": {"shape": "sphere", "size_m": 6},
        }
    ],
    "resources": [
        {"id": "r1", "name": "Inspiration", "max": 4, "used": 2, "recharge": "short"},
        {"id": "r2", "name": "Göttliche Gunst", "max": 1, "used": 1, "recharge": "long"},
        {"id": "r3", "name": "Trank", "max": 3, "used": 1, "recharge": "none"},
    ],
    "hit_die": "W8",
    "hit_dice_used": 3,
    "exhaustion": 2,
    "resistances": ["fire"],
}


def test_save_and_read_sheet(client, campaign):
    pc = make_pc(client, campaign["id"])
    assert pc["sheet"] is None
    r = client.patch(f"/api/pcs/{pc['id']}", json={"sheet": SHEET, "ac": 15})
    assert r.status_code == 200, r.text
    sheet = r.json()["sheet"]
    assert sheet["abilities"]["cha"] == 18
    assert sheet["weapons"][0]["ability"] == "finesse"
    assert sheet["weapons"][0]["proficient"] is True  # Standardwert ergänzt
    assert sheet["spells"][0]["area"] == {"shape": "sphere", "size_m": 6.0}
    assert r.json()["ac"] == 15
    # andere Felder bleiben, Bogen bleibt bei Patch ohne sheet
    r = client.patch(f"/api/pcs/{pc['id']}", json={"hp_current": 5})
    assert r.json()["sheet"]["abilities"]["dex"] == 16


def test_sheet_validation(client, campaign):
    pc = make_pc(client, campaign["id"])

    def bad(sheet: dict):
        r = client.patch(f"/api/pcs/{pc['id']}", json={"sheet": sheet})
        assert r.status_code == 422, r.text

    bad({"abilities": {"str": 31}})
    bad({"save_proficiencies": ["luck"]})
    bad({"weapons": [{"id": "x", "name": "Axt", "damage_type": "laser"}]})
    bad({"spells": [{"id": "x", "name": "Z", "level": 10}]})
    bad({"skills": {"stealth": "master"}})
    bad({"exhaustion": 7})


def _session(client, cid: int, pc_id: int) -> int:
    return client.post(f"/api/campaigns/{cid}/sessions", json={"pc_ids": [pc_id]}).json()["id"]


def test_long_rest_restores_sheet(client, campaign):
    pc = make_pc(client, campaign["id"])
    client.patch(f"/api/pcs/{pc['id']}", json={"sheet": SHEET, "hp_current": 3})
    sid = _session(client, campaign["id"], pc["id"])
    r = client.post(f"/api/sessions/{sid}/long-rest")
    assert r.status_code == 200
    sheet = client.get(f"/api/pcs/{pc['id']}").json()["sheet"]
    assert [s["used"] for s in sheet["slots"]] == [0, 0]
    assert sheet["pact"]["used"] == 0
    assert [r["used"] for r in sheet["resources"]] == [0, 0, 1]  # „keine Erholung“ bleibt
    assert sheet["hit_dice_used"] == 0
    assert sheet["exhaustion"] == 1


def test_short_rest_restores_pact_and_short_resources(client, campaign):
    pc = make_pc(client, campaign["id"])
    client.patch(f"/api/pcs/{pc['id']}", json={"sheet": SHEET})
    sid = _session(client, campaign["id"], pc["id"])
    r = client.post(f"/api/sessions/{sid}/short-rest")
    assert r.status_code == 200
    sheet = client.get(f"/api/pcs/{pc['id']}").json()["sheet"]
    assert [s["used"] for s in sheet["slots"]] == [3, 2]  # normale Plätze nicht
    assert sheet["pact"]["used"] == 0
    assert [r["used"] for r in sheet["resources"]] == [0, 1, 1]
    assert sheet["hit_dice_used"] == 3


def test_rest_without_sheet_still_works(client, campaign):
    pc = make_pc(client, campaign["id"])
    sid = _session(client, campaign["id"], pc["id"])
    assert client.post(f"/api/sessions/{sid}/short-rest").status_code == 200
    assert client.post(f"/api/sessions/{sid}/long-rest").status_code == 200
    assert client.get(f"/api/pcs/{pc['id']}").json()["sheet"] is None
