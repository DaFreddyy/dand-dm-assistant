import json

import pytest


@pytest.fixture
def tpl(client, campaign):
    cid = campaign["id"]
    return client.post(
        f"/api/campaigns/{cid}/stat-templates",
        json={
            "name": "Bandit",
            "creature_type": "Mittelgroßer Humanoide",
            "ac": 12,
            "hp_max": 11,
            "dex_score": 12,
            "challenge": "1/8",
            "notes": "Lauert an Handelswegen",
            "actions": [{"kind": "attack", "name": "Krummsäbel", "to_hit": 3, "damage": "1W6+1"}],
        },
    ).json()


def npc_get(client, npc_id):
    return client.get(f"/api/npcs/{npc_id}").json()


def test_crud_and_search(client, campaign, tpl):
    cid = campaign["id"]
    assert tpl["npc_count"] == 0 and tpl["actions"][0]["name"] == "Krummsäbel"
    res = client.patch(f"/api/stat-templates/{tpl['id']}", json={"hp_max": 13})
    assert res.json()["hp_max"] == 13
    assert [t["name"] for t in client.get(f"/api/campaigns/{cid}/stat-templates").json()] == [
        "Bandit"
    ]
    hits = client.get(f"/api/campaigns/{cid}/search", params={"q": "handelswegen"}).json()
    assert hits[0]["type"] == "stat_template"

    assert client.delete(f"/api/stat-templates/{tpl['id']}").status_code == 204
    assert client.get(f"/api/campaigns/{cid}/stat-templates").json() == []
    client.post(f"/api/stat-templates/{tpl['id']}/restore")
    assert len(client.get(f"/api/campaigns/{cid}/stat-templates").json()) == 1


def test_npc_inherits_and_overrides(client, campaign, tpl):
    cid = campaign["id"]
    npc = client.post(
        f"/api/campaigns/{cid}/npcs", json={"name": "Rotbart", "template_id": tpl["id"]}
    ).json()
    assert (npc["ac"], npc["hp_max"], npc["challenge"]) == (12, 11, "1/8")
    assert npc["template_name"] == "Bandit"
    assert {"ac", "hp_max", "dex_score", "challenge", "actions"} <= set(npc["inherited"])
    assert npc["actions"][0]["name"] == "Krummsäbel"

    # Abweichung am NPC
    npc = client.patch(f"/api/npcs/{npc['id']}", json={"hp_max": 30}).json()
    assert npc["hp_max"] == 30 and "hp_max" not in npc["inherited"]
    # Vorlage ändern → geerbte Felder ziehen mit, Abweichungen bleiben
    client.patch(f"/api/stat-templates/{tpl['id']}", json={"ac": 14, "hp_max": 15})
    npc = npc_get(client, npc["id"])
    assert (npc["ac"], npc["hp_max"]) == (14, 30)
    # Abweichung zurücksetzen (null) → wieder geerbt
    npc = client.patch(f"/api/npcs/{npc['id']}", json={"hp_max": None}).json()
    assert npc["hp_max"] == 15 and "hp_max" in npc["inherited"]
    # eigene Aktionen ersetzen die der Vorlage; null → wieder geerbt
    npc = client.patch(
        f"/api/npcs/{npc['id']}", json={"actions": [{"kind": "attack", "name": "Axt"}]}
    ).json()
    assert [a["name"] for a in npc["actions"]] == ["Axt"] and "actions" not in npc["inherited"]
    npc = client.patch(f"/api/npcs/{npc['id']}", json={"actions": None}).json()
    assert [a["name"] for a in npc["actions"]] == ["Krummsäbel"]
    assert client.get(f"/api/stat-templates/{tpl['id']}").json()["npc_count"] == 1

    # Vorlage im Papierkorb: NPC behält seine Werte
    client.delete(f"/api/stat-templates/{tpl['id']}")
    assert npc_get(client, npc["id"])["ac"] == 14

    # Von der Vorlage lösen → Werte fest übernommen
    npc = client.post(f"/api/npcs/{npc['id']}/detach-template").json()
    assert npc["template_id"] is None and npc["inherited"] == []
    assert (npc["ac"], npc["hp_max"], npc["actions"][0]["name"]) == (14, 15, "Krummsäbel")


def test_template_from_other_campaign_rejected(client, campaign, tpl):
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    res = client.post(
        f"/api/campaigns/{other['id']}/npcs", json={"name": "X", "template_id": tpl["id"]}
    )
    assert res.status_code == 422
    npc = client.post(f"/api/campaigns/{other['id']}/npcs", json={"name": "Y"}).json()
    assert (
        client.patch(f"/api/npcs/{npc['id']}", json={"template_id": tpl["id"]}).status_code == 422
    )


def test_npc_from_template_and_npc_to_template(client, campaign, tpl):
    cid = campaign["id"]
    npc = client.post(f"/api/stat-templates/{tpl['id']}/npcs", json={}).json()
    assert (npc["name"], npc["is_generic"], npc["hp_max"]) == ("Bandit", True, 11)
    assert npc["title"] == "Mittelgroßer Humanoide"

    boss = client.post(
        f"/api/campaigns/{cid}/npcs",
        json={"name": "Oger", "ac": 11, "hp_max": 68, "actions": [{"name": "Keule"}]},
    ).json()
    new = client.post(f"/api/npcs/{boss['id']}/to-template").json()
    assert (new["name"], new["hp_max"], new["npc_count"]) == ("Oger", 68, 1)
    assert new["actions"][0]["name"] == "Keule"
    boss = npc_get(client, boss["id"])
    assert boss["template_id"] == new["id"] and boss["hp_max"] == 68
    assert "hp_max" in boss["inherited"] and "actions" in boss["inherited"]


def test_combat_uses_template_and_hp_percent(client, campaign, tpl):
    cid = campaign["id"]
    bandit = client.post(f"/api/stat-templates/{tpl['id']}/npcs", json={}).json()
    elite = client.post(f"/api/stat-templates/{tpl['id']}/npcs", json={"name": "Hauptmann"}).json()
    adv = client.post(f"/api/campaigns/{cid}/adventures", json={"title": "Weg"}).json()
    scene = client.post(
        f"/api/adventures/{adv['id']}/scenes",
        json={
            "title": "Überfall",
            "participants": [
                {"npc_id": bandit["id"], "count": 2, "hp_percent": 50},
                {"npc_id": elite["id"], "count": 1, "hp_percent": 150},
            ],
        },
    ).json()
    assert {p["hp_percent"] for p in scene["participants"]} == {50, 150}
    combat = client.post(f"/api/campaigns/{cid}/combat", json={"scene_id": scene["id"]}).json()
    by = {c["name"]: c for c in combat["combatants"]}
    assert (by["Bandit 1"]["hp_current"], by["Bandit 1"]["hp_max"], by["Bandit 1"]["ac"]) == (
        6,
        11,
        12,
    )
    assert (by["Hauptmann"]["hp_current"], by["Hauptmann"]["hp_max"]) == (17, 17)  # 16,5 → 17
    assert by["Bandit 2"]["initiative_bonus"] == 1

    bad = client.patch(
        f"/api/scenes/{scene['id']}",
        json={"participants": [{"npc_id": bandit["id"], "hp_percent": 5}]},
    )
    assert bad.status_code == 422


def test_combat_members_individual_state(client, campaign, tpl):
    """Gegner einzeln: eigener TP-Zustand und Zustände je Gegner, Rest wie die Gruppe."""
    cid = campaign["id"]
    bandit = client.post(f"/api/stat-templates/{tpl['id']}/npcs", json={}).json()
    adv = client.post(f"/api/campaigns/{cid}/adventures", json={"title": "Weg"}).json()
    members = [
        {"hp_percent": 150, "conditions": []},
        {"hp_percent": 50, "conditions": ["liegend"]},
    ]
    scene = client.post(
        f"/api/adventures/{adv['id']}/scenes",
        json={
            "title": "Überfall",
            "participants": [
                {"npc_id": bandit["id"], "count": 3, "hp_percent": 75, "members": members}
            ],
        },
    ).json()
    assert scene["participants"][0]["members"] == members
    combat = client.post(f"/api/campaigns/{cid}/combat", json={"scene_id": scene["id"]}).json()
    by = {c["name"]: c for c in combat["combatants"]}
    assert (by["Bandit 1"]["hp_current"], by["Bandit 1"]["hp_max"]) == (17, 17)  # 16,5 → 17
    assert (by["Bandit 2"]["hp_current"], by["Bandit 2"]["conditions"]) == (6, ["liegend"])
    assert (by["Bandit 3"]["hp_current"], by["Bandit 3"]["conditions"]) == (8, [])  # Gruppe 75 %

    data = client.get(f"/api/campaigns/{cid}/export", params={"format": "json"}).json()
    res = client.post(
        "/api/campaign-import",
        files={"file": ("k.json", json.dumps(data).encode(), "application/json")},
    )
    assert res.status_code == 201, res.text
    nid = res.json()["id"]
    adv2 = client.get(f"/api/campaigns/{nid}/adventures").json()[0]
    scenes = client.get(f"/api/adventures/{adv2['id']}/scenes").json()
    assert scenes[0]["participants"][0]["members"] == members


def test_export_import_keeps_template_link(client, campaign, tpl):
    cid = campaign["id"]
    client.post(f"/api/stat-templates/{tpl['id']}/npcs", json={"name": "Wegelagerer"})
    data = client.get(f"/api/campaigns/{cid}/export", params={"format": "json"}).json()
    res = client.post(
        "/api/campaign-import",
        files={"file": ("k.json", json.dumps(data).encode(), "application/json")},
    )
    assert res.status_code == 201, res.text
    nid = res.json()["id"]
    npc = client.get(f"/api/campaigns/{nid}/npcs").json()[0]
    templates = client.get(f"/api/campaigns/{nid}/stat-templates").json()
    assert npc["template_id"] == templates[0]["id"] != tpl["id"]
    assert npc["hp_max"] == 11 and npc["actions"][0]["name"] == "Krummsäbel"
