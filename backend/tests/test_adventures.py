import pytest


@pytest.fixture
def setup(client, campaign):
    cid = campaign["id"]
    post = lambda path, body: client.post(f"/api/campaigns/{cid}/{path}", json=body).json()  # noqa: E731
    return {
        "cid": cid,
        "pc": post("pcs", {"name": "Thalia", "level": 3}),
        "goblin": post("npcs", {"name": "Goblin", "challenge": "1/4", "is_generic": True}),
        "boss": post("npcs", {"name": "Klarg", "challenge": "1"}),
        "faction": post("factions", {"name": "Cragmaw-Stamm"}),
        "loc": post("locations", {"name": "Cragmaw-Versteck", "type": "dungeon"}),
    }


def test_adventure_with_hooks_and_factions(client, setup):
    cid = setup["cid"]
    adv = client.post(
        f"/api/campaigns/{cid}/adventures",
        json={
            "title": "Goblin-Pfeile",
            "main_goal": "Gundren finden",
            "hooks": [{"text": "Gundren bezahlt die Eskorte", "pc_id": setup["pc"]["id"]}],
            "factions": [{"faction_id": setup["faction"]["id"], "role": "Gegenspieler"}],
        },
    ).json()
    assert adv["hooks"][0]["pc_id"] == setup["pc"]["id"]
    assert adv["factions"][0]["role"] == "Gegenspieler"
    patched = client.patch(
        f"/api/adventures/{adv['id']}",
        json={"status": "running", "hooks": [{**adv["hooks"][0], "used": True}]},
    ).json()
    assert (patched["status"], patched["hooks"][0]["used"]) == ("running", True)
    bad = client.patch(f"/api/adventures/{adv['id']}", json={"factions": [{"faction_id": 999}]})
    assert bad.status_code == 422


def test_scenes_participants_and_branches(client, setup):
    cid = setup["cid"]
    adv = client.post(f"/api/campaigns/{cid}/adventures", json={"title": "A"}).json()
    s1 = client.post(
        f"/api/adventures/{adv['id']}/scenes",
        json={
            "title": "Hinterhalt",
            "location_id": setup["loc"]["id"],
            "participants": [{"npc_id": setup["goblin"]["id"], "count": 4}],
        },
    ).json()
    s2 = client.post(
        f"/api/adventures/{adv['id']}/scenes", json={"title": "Verhör", "type": "social"}
    ).json()
    assert (s1["sort_order"], s2["sort_order"]) == (1, 2)
    assert s1["participants"][0]["count"] == 4

    patched = client.patch(
        f"/api/scenes/{s1['id']}",
        json={
            "branches": [
                {"condition": "Ein Goblin überlebt", "to_scene_id": s2["id"]},
                {"condition": "Gruppe flieht"},
            ]
        },
    ).json()
    assert [b["to_scene_id"] for b in patched["branches"]] == [s2["id"], None]

    other = client.post(f"/api/campaigns/{cid}/adventures", json={"title": "B"}).json()
    foreign = client.post(f"/api/adventures/{other['id']}/scenes", json={"title": "X"}).json()
    resp = client.patch(
        f"/api/scenes/{s1['id']}",
        json={"branches": [{"condition": "c", "to_scene_id": foreign["id"]}]},
    )
    assert resp.status_code == 422

    planned = client.get(f"/api/campaigns/{cid}/scenes?scene_status=planned").json()
    assert {s["title"] for s in planned} == {"Hinterhalt", "Verhör", "X"}


def test_quests_with_updates_and_order(client, setup):
    cid = setup["cid"]
    side = client.post(f"/api/campaigns/{cid}/quests", json={"title": "Orkplage"}).json()
    main = client.post(
        f"/api/campaigns/{cid}/quests",
        json={"title": "Wellenecho", "type": "main", "giver_npc_id": setup["boss"]["id"]},
    ).json()
    client.post(f"/api/campaigns/{cid}/quests", json={"title": "Erledigt", "status": "completed"})
    titles = [q["title"] for q in client.get(f"/api/campaigns/{cid}/quests").json()]
    assert titles == ["Wellenecho", "Orkplage", "Erledigt"]

    s = client.post(f"/api/campaigns/{cid}/sessions", json={}).json()
    q = client.post(
        f"/api/quests/{side['id']}/updates",
        json={"text": "Spur zum Wyvernspitz", "session_id": s["id"]},
    ).json()
    assert q["updates"][0]["text"] == "Spur zum Wyvernspitz"
    assert (
        client.patch(f"/api/quests/{main['id']}", json={"status": "failed"}).json()["status"]
        == "failed"
    )


def test_rewards(client, setup):
    cid = setup["cid"]
    adv = client.post(f"/api/campaigns/{cid}/adventures", json={"title": "A"}).json()
    scene = client.post(f"/api/adventures/{adv['id']}/scenes", json={"title": "Truhe"}).json()
    r = client.post(
        f"/api/campaigns/{cid}/rewards",
        json={"name": "Heiltrank", "value_gp": 50, "scene_id": scene["id"]},
    ).json()
    client.patch(f"/api/rewards/{r['id']}", json={"given_to_pc_id": setup["pc"]["id"]})
    mine = client.get(f"/api/campaigns/{cid}/rewards?pc_id={setup['pc']['id']}").json()
    assert [x["name"] for x in mine] == ["Heiltrank"]


def test_close_session_marks_scenes_and_backs_up(client, setup, settings):
    cid = setup["cid"]
    adv = client.post(f"/api/campaigns/{cid}/adventures", json={"title": "A"}).json()
    scene = client.post(f"/api/adventures/{adv['id']}/scenes", json={"title": "Kampf"}).json()
    s = client.post(f"/api/campaigns/{cid}/sessions", json={}).json()
    resp = client.post(
        f"/api/sessions/{s['id']}/close",
        json={"summary": "Goblins besiegt.", "played_scene_ids": [scene["id"]]},
    ).json()
    assert resp["session"]["summary"] == "Goblins besiegt."
    assert resp["backup_file"].endswith("sitzung1.sqlite")
    assert (settings.backup_dir / resp["backup_file"]).exists()
    played = client.get(f"/api/scenes/{scene['id']}").json()
    assert (played["status"], played["played_session_id"]) == ("played", s["id"])


def test_adventure_entities_searchable(client, setup):
    cid = setup["cid"]
    adv = client.post(
        f"/api/campaigns/{cid}/adventures", json={"title": "Die Spinnenkönigin"}
    ).json()
    client.post(f"/api/adventures/{adv['id']}/scenes", json={"title": "Netz im Wald"})
    client.post(f"/api/campaigns/{cid}/quests", json={"title": "Spinnengift besorgen"})
    types = {h["type"] for h in client.get(f"/api/campaigns/{cid}/search?q=spinn").json()}
    assert types == {"adventure", "quest"}
    assert client.get(f"/api/campaigns/{cid}/search?q=netz").json()[0]["type"] == "scene"
