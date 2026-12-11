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


# ---------------------------------------------------------------- Spieleransicht (4.2b)


def _battle_setup(client, table, *, grid: int | None = 50) -> tuple[dict, dict]:
    game_map = upload_map(client, table["cid"], grid=grid)  # 400×200 px → 8×4 Felder
    combat = start(client, table)
    client.patch(f"/api/combats/{combat['id']}", json={"map_id": game_map["id"]})
    place = {"Thalia": (0, 0), "Goblin 1": (1, 0), "Goblin 2": (2, 0), "Glasstab": (6, 2)}
    for c in combat["combatants"]:
        if c["name"] in place:
            col, row = place[c["name"]]
            client.patch(f"/api/combatants/{c['id']}", json={"col": col, "row": row})
    combat = client.get(f"/api/campaigns/{table['cid']}/combat").json()
    return combat, game_map


def _present_battle(client, table):
    return client.post("/api/presentation", json={"mode": "battle", "campaign_id": table["cid"]})


def test_present_battle_needs_running_combat(client, table):
    r = _present_battle(client, table)
    assert r.status_code == 422 and "Kein laufender Kampf" in r.json()["detail"]
    r = client.post("/api/presentation", json={"mode": "battle"})
    assert r.status_code == 422


def test_player_battle_shows_only_visible_tokens_without_hp(client, table):
    combat, game_map = _battle_setup(client, table)
    goblin2 = by_name(combat, "Goblin 2")
    client.patch(f"/api/combatants/{goblin2['id']}", json={"hidden": True})

    state = _present_battle(client, table).json()
    assert state["mode"] == "battle"
    battle = state["battle"]
    assert battle["map"]["id"] == game_map["id"] and battle["map"]["show_grid"] is True
    # Nebel ohne aufgedeckte Bereiche: nur Spielercharaktere sind zu sehen
    assert [t["name"] for t in battle["tokens"]] == ["Thalia"]

    # linke Hälfte aufdecken → Goblin 1 (Feld 1/0) sichtbar, Glasstab (6/2) weiter im Nebel
    client.post(f"/api/maps/{game_map['id']}/reveals", json={"x1": 0, "y1": 0, "x2": 0.5, "y2": 1})
    tokens = client.get("/api/player/state").json()["battle"]["tokens"]
    assert sorted(t["name"] for t in tokens) == ["Goblin 1", "Thalia"]
    goblin = next(t for t in tokens if t["name"] == "Goblin 1")
    assert (goblin["col"], goblin["row"], goblin["size"]) == (1, 0, "medium")
    assert set(goblin) == {
        "id",
        "name",
        "is_pc",
        "col",
        "row",
        "size",
        "current",
        "defeated",
        "badly_hurt",
        "conditions",
        "has_portrait",
        "level_label",
    }

    # Nebel aus → alle platzierten, nicht verborgenen Figuren; Unbekannte bleiben unbekannt
    client.patch(f"/api/maps/{game_map['id']}", json={"fog_enabled": False})
    tokens = client.get("/api/player/state").json()["battle"]["tokens"]
    names = sorted(t["name"] for t in tokens)
    assert names == ["Goblin 1", "Thalia", "Unbekannte Gestalt"]  # Goblin 2 verborgen, 3 fehlt
    stranger = next(t for t in tokens if t["name"] == "Unbekannte Gestalt")
    assert stranger["has_portrait"] is False
    text = client.get("/api/player/state").text
    assert "Glasstab" not in text and "hp" not in text


def test_player_battle_hurt_and_defeated(client, table):
    combat, game_map = _battle_setup(client, table)
    client.patch(f"/api/maps/{game_map['id']}", json={"fog_enabled": False})
    goblin1, goblin2 = by_name(combat, "Goblin 1"), by_name(combat, "Goblin 2")
    thalia = by_name(combat, "Thalia")
    client.patch(f"/api/combatants/{goblin1['id']}", json={"hp_current": 3})  # 3/7 ≤ ½
    client.patch(f"/api/combatants/{goblin2['id']}", json={"hp_current": 0})
    client.patch(f"/api/combatants/{thalia['id']}", json={"hp_current": 5})  # SC: kein Hinweis
    _present_battle(client, table)
    tokens = {t["name"]: t for t in client.get("/api/player/state").json()["battle"]["tokens"]}
    assert (tokens["Goblin 1"]["badly_hurt"], tokens["Goblin 1"]["defeated"]) == (True, False)
    assert (tokens["Goblin 2"]["badly_hurt"], tokens["Goblin 2"]["defeated"]) == (False, True)
    assert tokens["Thalia"]["badly_hurt"] is False

    client.patch(f"/api/combatants/{goblin1['id']}", json={"hp_current": 4})  # 4/7 > ½
    tokens = {t["name"]: t for t in client.get("/api/player/state").json()["battle"]["tokens"]}
    assert tokens["Goblin 1"]["badly_hurt"] is False


def test_player_battle_images_and_end(client, table):
    combat, game_map = _battle_setup(client, table)
    _present_battle(client, table)
    assert client.get("/api/player/map-image").status_code == 200
    # Figur ohne Porträt bzw. verdeckte Figur → kein Bild
    goblin2 = by_name(combat, "Goblin 2")
    assert client.get(f"/api/player/token-image/{goblin2['id']}").status_code == 404

    client.post(f"/api/combats/{combat['id']}/end")
    assert client.get("/api/player/state").json()["mode"] == "blank"
    assert client.get("/api/player/map-image").status_code == 404


def test_player_battle_without_grid_has_no_map(client, table):
    _battle_setup(client, table, grid=None)
    battle = _present_battle(client, table).json()["battle"]
    assert battle["map"] is None and battle["tokens"] == []


def test_player_token_image_for_pc_portrait(client, table):
    combat, _ = _battle_setup(client, table)
    media = client.post(
        f"/api/campaigns/{table['cid']}/media",
        files={"file": ("t.png", make_map_png(64, 64), "image/png")},
        data={"kind": "portrait"},
    ).json()
    client.patch(f"/api/pcs/{table['thalia']['id']}", json={"portrait_media_id": media["id"]})
    _present_battle(client, table)
    thalia = next(
        t for t in client.get("/api/player/state").json()["battle"]["tokens"] if t["is_pc"]
    )
    assert thalia["has_portrait"] is True
    r = client.get(f"/api/player/token-image/{thalia['id']}")
    assert r.status_code == 200 and r.headers["content-type"] == "image/webp"
    # nicht gezeigt → kein Bild
    client.post("/api/presentation", json={"mode": "blank"})
    assert client.get(f"/api/player/token-image/{thalia['id']}").status_code == 404


# ---------------------------------------------------------------- Wirkungsbereiche (4.2c)


def test_areas_create_update_delete_restore(client, table):
    combat = start(client, table)
    r = client.post(
        f"/api/combats/{combat['id']}/areas",
        json={"shape": "cone", "origin_x": 2, "origin_y": 3, "direction": 45, "size_m": 4.5},
    )
    area = r.json()["areas"][0]
    assert (area["shape"], area["size_m"], area["width_m"], area["hidden"]) == (
        "cone",
        4.5,
        1.5,
        False,
    )
    r = client.patch(
        f"/api/combat-areas/{area['id']}",
        json={"direction": 90, "label": "Brennende Hände", "origin_x": None},
    )
    area = r.json()["areas"][0]
    assert (area["direction"], area["label"], area["origin_x"]) == (90, "Brennende Hände", 2)

    assert client.delete(f"/api/combat-areas/{area['id']}").json()["areas"] == []
    assert len(client.post(f"/api/combat-areas/{area['id']}/restore").json()["areas"]) == 1

    bad = {"shape": "pyramid", "origin_x": 0, "origin_y": 0, "size_m": 3}
    assert client.post(f"/api/combats/{combat['id']}/areas", json=bad).status_code == 422
    bad = {"shape": "sphere", "origin_x": 0, "origin_y": 0, "size_m": 0}
    assert client.post(f"/api/combats/{combat['id']}/areas", json=bad).status_code == 422


def test_player_sees_only_visible_areas(client, table):
    combat, _ = _battle_setup(client, table)
    post = lambda body: client.post(f"/api/combats/{combat['id']}/areas", json=body)  # noqa: E731
    post({"shape": "sphere", "origin_x": 4, "origin_y": 2, "size_m": 6, "label": "Feuerball"})
    post({"shape": "cube", "origin_x": 1, "origin_y": 1, "size_m": 3, "hidden": True})
    _present_battle(client, table)
    areas = client.get("/api/player/state").json()["battle"]["areas"]
    assert [(a["shape"], a["label"]) for a in areas] == [("sphere", "Feuerball")]
    assert "hidden" not in areas[0] and "id" not in areas[0]


# ---------------------------------------------------------------- Kampfregeln (4.3b)


def test_death_saves_reset_on_healing(client, table):
    combat = start(client, table)
    thalia = by_name(combat, "Thalia")
    path = f"/api/combatants/{thalia['id']}"
    client.patch(path, json={"hp_current": 0})
    c = by_name(
        client.patch(path, json={"death_successes": 2, "death_failures": 1}).json(), "Thalia"
    )
    assert (c["death_successes"], c["death_failures"], c["hp_current"]) == (2, 1, 0)
    assert client.patch(path, json={"death_failures": 4}).status_code == 422
    c = by_name(client.patch(path, json={"hp_current": 5}).json(), "Thalia")
    assert (c["death_successes"], c["death_failures"]) == (0, 0)


def test_legendary_and_reaction_reset_at_own_turn(client, table):
    cid = table["cid"]
    dragon = client.post(
        f"/api/campaigns/{cid}/npcs",
        json={
            "name": "Drache",
            "hp_max": 200,
            "actions": [
                {"kind": "attack", "name": "Biss", "to_hit": 11},
                {"kind": "legendary", "name": "Schwanzschlag"},
            ],
        },
    ).json()
    combat = start(client, table)
    r = client.post(
        f"/api/combats/{combat['id']}/combatants",
        json={"kind": "npc", "npc_id": dragon["id"], "initiative": 30},
    )
    drache = by_name(r.json(), "Drache")
    goblin = by_name(r.json(), "Goblin 1")
    assert drache["legendary_max"] == 3 and goblin["legendary_max"] is None
    client.patch(
        f"/api/combatants/{drache['id']}", json={"legendary_used": 2, "reaction_used": True}
    )
    client.patch(f"/api/combatants/{goblin['id']}", json={"reaction_used": True})
    # Drache ist als Erster dran (Initiative 30) → sein Zug beginnt: alles zurück
    combat = client.post(f"/api/combats/{combat['id']}/next").json()
    assert combat["current_id"] == drache["id"]
    drache, goblin = by_name(combat, "Drache"), by_name(combat, "Goblin 1")
    assert (drache["legendary_used"], drache["reaction_used"]) == (0, False)
    assert goblin["reaction_used"] is True  # nicht sein Zug
