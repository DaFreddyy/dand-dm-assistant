"""Battlemap: Karte am Kampf, Figuren platzieren/bewegen, Größe aus NPC bzw. Vorlage."""

from tests.test_combat import start, table  # noqa: F401 (Fixture)
from tests.test_world import make_map_png


def upload_map(client, cid: int, name: str = "Höhle", grid: int | None = 50) -> dict:
    media = client.post(
        f"/api/campaigns/{cid}/media",
        files={"file": ("karte.png", make_map_png(), "image/png")},
        data={"kind": "map"},
    ).json()
    return client.post(
        f"/api/campaigns/{cid}/maps",
        json={"name": name, "media_id": media["id"], "kind": "battlemap", "grid_size_px": grid},
    ).json()


def by_name(combat: dict, name: str) -> dict:
    return next(c for c in combat["combatants"] if c["name"] == name)


def test_combat_takes_map_from_scene(client, table):
    game_map = upload_map(client, table["cid"])
    client.patch(f"/api/scenes/{table['scene']['id']}", json={"map_id": game_map["id"]})
    combat = start(client, table)
    assert combat["map_id"] == game_map["id"]


def test_set_and_clear_map(client, table, campaign):
    combat = start(client, table)
    assert combat["map_id"] is None
    game_map = upload_map(client, table["cid"])
    r = client.patch(f"/api/combats/{combat['id']}", json={"map_id": game_map["id"]})
    assert r.json()["map_id"] == game_map["id"]
    # andere Runden-Felder bleiben unberührt
    assert r.json()["round"] == 1
    r = client.patch(f"/api/combats/{combat['id']}", json={"map_id": None})
    assert r.json()["map_id"] is None


def test_map_must_belong_to_campaign(client, table):
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    foreign = upload_map(client, other["id"])
    combat = start(client, table)
    r = client.patch(f"/api/combats/{combat['id']}", json={"map_id": foreign["id"]})
    assert r.status_code == 422
    deleted = upload_map(client, table["cid"], "Weg")
    client.delete(f"/api/maps/{deleted['id']}")
    r = client.patch(f"/api/combats/{combat['id']}", json={"map_id": deleted["id"]})
    assert r.status_code == 422


def test_place_move_and_remove_from_map(client, table):
    combat = start(client, table)
    goblin = by_name(combat, "Goblin 1")
    assert (goblin["col"], goblin["row"], goblin["size"]) == (None, None, "medium")

    r = client.patch(f"/api/combatants/{goblin['id']}", json={"col": 3, "row": 4})
    goblin = by_name(r.json(), "Goblin 1")
    assert (goblin["col"], goblin["row"]) == (3, 4)

    # andere Felder unberührt, nur eine Koordinate ändern geht auch
    r = client.patch(f"/api/combatants/{goblin['id']}", json={"col": 5})
    assert (by_name(r.json(), "Goblin 1")["col"], by_name(r.json(), "Goblin 1")["row"]) == (5, 4)

    # null = von der Karte nehmen (beide Koordinaten)
    r = client.patch(f"/api/combatants/{goblin['id']}", json={"row": None})
    assert (by_name(r.json(), "Goblin 1")["col"], by_name(r.json(), "Goblin 1")["row"]) == (
        None,
        None,
    )
    assert client.patch(f"/api/combatants/{goblin['id']}", json={"col": -1}).status_code == 422


def test_pc_position_stays_on_combatant(client, table):
    combat = start(client, table)
    thalia = by_name(combat, "Thalia")
    r = client.patch(f"/api/combatants/{thalia['id']}", json={"col": 1, "row": 2, "size": "small"})
    thalia = by_name(r.json(), "Thalia")
    assert (thalia["col"], thalia["row"], thalia["size"]) == (1, 2, "small")
    # TP weiter am Charakter
    assert thalia["hp_current"] == 20


def test_size_and_speed_from_npc_and_template(client, table):
    cid = table["cid"]
    template = client.post(
        f"/api/campaigns/{cid}/stat-templates",
        json={"name": "Oger", "size": "large", "speed": "12 m"},
    ).json()
    assert template["size"] == "large"
    ogre = client.post(f"/api/campaigns/{cid}/npcs", json={"name": "Grak"}).json()
    ogre = client.patch(f"/api/npcs/{ogre['id']}", json={"template_id": template["id"]}).json()
    assert ogre["size"] == "large" and "size" in ogre["inherited"]

    combat = start(client, table)
    r = client.post(
        f"/api/combats/{combat['id']}/combatants", json={"kind": "npc", "npc_id": ogre["id"]}
    )
    grak = by_name(r.json(), "Grak")
    assert grak["size"] == "large" and grak["speed"] == "12 m"

    # eigene Größe am NPC überschreibt die Vorlage
    client.patch(f"/api/npcs/{ogre['id']}", json={"size": "huge"})
    r = client.post(
        f"/api/combats/{combat['id']}/combatants", json={"kind": "npc", "npc_id": ogre["id"]}
    )
    sizes = [c["size"] for c in r.json()["combatants"] if c["name"] == "Grak"]
    assert sorted(sizes) == ["huge", "large"]

    assert client.patch(f"/api/combatants/{grak['id']}", json={"size": "riesig"}).status_code == 422
    # null ändert die Größe nicht
    r = client.patch(f"/api/combatants/{grak['id']}", json={"size": None})
    assert by_name(r.json(), "Grak")["size"] == "large"


def test_player_initiative_has_no_positions_leak(client, table):
    """Positionen gehören erst mit der Spieler-Battlemap (4.2b) in die Spieleransicht."""
    combat = start(client, table)
    goblin = by_name(combat, "Goblin 1")
    client.patch(f"/api/combatants/{goblin['id']}", json={"col": 1, "row": 1})
    client.patch(f"/api/combats/{combat['id']}", json={"shown_to_players": True})
    player = client.get("/api/player/initiative").json()
    for c in player["combatants"]:
        assert "col" not in c and "hp_current" not in c
