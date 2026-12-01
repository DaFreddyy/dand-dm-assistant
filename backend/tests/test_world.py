import io

import pytest
from PIL import Image

from app.routers.player import reset_presentation


@pytest.fixture(autouse=True)
def _blank_presentation():
    reset_presentation()
    yield
    reset_presentation()


def make_map_png(w=400, h=200) -> bytes:
    """Linke Hälfte rot, rechte Hälfte blau – so lässt sich der Nebel prüfen."""
    img = Image.new("RGB", (w, h), (0, 0, 255))
    img.paste((255, 0, 0), (0, 0, w // 2, h))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


@pytest.fixture
def game_map(client, campaign):
    cid = campaign["id"]
    media = client.post(
        f"/api/campaigns/{cid}/media",
        files={"file": ("karte.png", make_map_png(), "image/png")},
        data={"kind": "map"},
    ).json()
    return client.post(
        f"/api/campaigns/{cid}/maps",
        json={"name": "Phandalin", "media_id": media["id"], "dm_notes": "Versteck unter der Burg"},
    ).json()


def test_location_tree_and_cycle_protection(client, campaign):
    cid = campaign["id"]
    post = lambda body: client.post(f"/api/campaigns/{cid}/locations", json=body).json()  # noqa: E731
    world = post({"name": "Schwertküste", "type": "region"})
    town = post({"name": "Phandalin", "type": "city", "parent_id": world["id"]})
    inn = post({"name": "Steinhügel-Gasthaus", "type": "building", "parent_id": town["id"]})

    assert len(client.get(f"/api/campaigns/{cid}/locations").json()) == 3
    # Region in eigenes Gasthaus hängen → Zyklus
    resp = client.patch(f"/api/locations/{world['id']}", json={"parent_id": inn["id"]})
    assert resp.status_code == 422
    resp = client.patch(f"/api/locations/{inn['id']}", json={"parent_id": inn["id"]})
    assert resp.status_code == 422
    # Umhängen ist erlaubt
    resp = client.patch(f"/api/locations/{inn['id']}", json={"parent_id": world["id"]})
    assert resp.json()["parent_id"] == world["id"]


def test_location_secrets_with_dc(client, campaign):
    loc = client.post(
        f"/api/campaigns/{campaign['id']}/locations",
        json={
            "name": "Tresesendar-Keller",
            "read_aloud": "Feuchte Luft schlägt euch entgegen.",
            "secrets": [
                {"description": "Geheimtür hinter dem Regal", "skill_key": "perception", "dc": 15}
            ],
        },
    ).json()
    assert loc["secrets"][0]["dc"] == 15
    patched = client.patch(
        f"/api/locations/{loc['id']}",
        json={"secrets": [{**loc["secrets"][0], "discovered": True}]},
    ).json()
    assert patched["secrets"][0]["discovered"] is True


def test_npc_and_interaction_locations(client, campaign):
    cid = campaign["id"]
    loc = client.post(f"/api/campaigns/{cid}/locations", json={"name": "Phandalin"}).json()
    npc = client.post(
        f"/api/campaigns/{cid}/npcs",
        json={"name": "Toblen", "home_location_id": loc["id"], "current_location_id": loc["id"]},
    ).json()
    assert npc["home_location_id"] == loc["id"]
    inter = client.post(
        f"/api/campaigns/{cid}/interactions",
        json={"summary": "Gespräch", "location_id": loc["id"], "npc_ids": [npc["id"]]},
    ).json()
    assert inter["location_id"] == loc["id"]
    bad = client.post(f"/api/campaigns/{cid}/npcs", json={"name": "X", "home_location_id": 999})
    assert bad.status_code == 422


def test_location_search_and_mentions(client, campaign):
    cid = campaign["id"]
    loc = client.post(
        f"/api/campaigns/{cid}/locations", json={"name": "Wellenecho-Grotte", "type": "dungeon"}
    ).json()
    client.post(
        f"/api/campaigns/{cid}/npcs",
        json={"name": "Nezznar", "backstory": f"Sucht die [[location:{loc['id']}|Grotte]]."},
    )
    hit = client.get(f"/api/campaigns/{cid}/search?q=wellen").json()[0]
    assert (hit["type"], hit["subtitle"]) == ("location", "Dungeon")
    links = client.get(f"/api/campaigns/{cid}/backlinks?type=location&id={loc['id']}").json()
    assert [b["title"] for b in links] == ["Nezznar"]


def test_map_pins_and_reveals(client, campaign, game_map):
    cid = campaign["id"]
    assert (game_map["width"], game_map["height"]) == (400, 200)
    npc = client.post(f"/api/campaigns/{cid}/npcs", json={"name": "Wache"}).json()
    pin = client.post(
        f"/api/maps/{game_map['id']}/pins",
        json={"x": 0.25, "y": 0.5, "label": "Tor", "target_npc_id": npc["id"]},
    ).json()
    assert pin["dm_only"] is True

    two_targets = client.post(
        f"/api/maps/{game_map['id']}/pins",
        json={"x": 0.1, "y": 0.1, "target_npc_id": npc["id"], "target_map_id": game_map["id"]},
    )
    assert two_targets.status_code == 422
    outside = client.post(f"/api/maps/{game_map['id']}/pins", json={"x": 1.5, "y": 0.1})
    assert outside.status_code == 422

    moved = client.put(f"/api/pins/{pin['id']}", json={**pin, "x": 0.3}).json()
    assert moved["x"] == 0.3

    rev = client.post(
        f"/api/maps/{game_map['id']}/reveals", json={"x1": 0.5, "y1": 1, "x2": 0, "y2": 0}
    ).json()
    assert (rev["x1"], rev["x2"]) == (0, 0.5)  # Ecken werden sortiert
    assert len(client.get(f"/api/maps/{game_map['id']}").json()["reveals"]) == 1
    client.delete(f"/api/maps/{game_map['id']}/reveals")
    assert client.get(f"/api/maps/{game_map['id']}").json()["reveals"] == []


def test_player_view_never_leaks_dm_data(client, campaign, game_map):
    mid = game_map["id"]
    assert client.get("/api/player/state").json()["mode"] == "blank"
    assert client.get("/api/player/map-image").status_code == 404

    client.post(f"/api/maps/{mid}/pins", json={"x": 0.25, "y": 0.5, "label": "Geheimgang"})
    client.post(
        f"/api/maps/{mid}/pins",
        json={"x": 0.25, "y": 0.4, "label": "Marktplatz", "dm_only": False, "note": "DM-Notiz"},
    )
    client.post(
        f"/api/maps/{mid}/pins", json={"x": 0.75, "y": 0.5, "label": "Burg", "dm_only": False}
    )
    client.post(f"/api/maps/{mid}/reveals", json={"x1": 0, "y1": 0, "x2": 0.5, "y2": 1})

    client.post("/api/presentation", json={"mode": "map", "map_id": mid})
    state = client.get("/api/player/state").json()
    raw = str(state)
    for secret in ("Geheimgang", "Versteck unter der Burg", "DM-Notiz", "dm_notes", "reveals"):
        assert secret not in raw
    # Nur der freigegebene Pin im aufgedeckten Bereich ist sichtbar
    assert [p["label"] for p in state["map"]["pins"]] == ["Marktplatz"]

    img = Image.open(io.BytesIO(client.get("/api/player/map-image").content)).convert("RGB")
    w, h = img.size
    left = img.getpixel((w // 4, h // 2))
    right = img.getpixel((3 * w // 4, h // 2))
    assert left[0] > 200 and left[2] < 60  # aufgedeckt: rot sichtbar
    assert max(right) < 10  # verdeckt: schwarz, das Blau kommt nie beim Spieler an

    # Nebel aus → alles sichtbar, Version ändert sich
    client.patch(f"/api/maps/{mid}", json={"fog_enabled": False})
    state2 = client.get("/api/player/state").json()
    assert state2["map"]["image_version"] != state["map"]["image_version"]
    assert {p["label"] for p in state2["map"]["pins"]} == {"Marktplatz", "Burg"}

    # Schwarzbild
    client.post("/api/presentation", json={"mode": "blank"})
    assert client.get("/api/player/state").json()["mode"] == "blank"
    assert client.get("/api/player/map-image").status_code == 404


def test_presented_map_deleted_falls_back_to_blank(client, game_map):
    client.post("/api/presentation", json={"mode": "map", "map_id": game_map["id"]})
    client.delete(f"/api/maps/{game_map['id']}")
    assert client.get("/api/player/state").json()["mode"] == "blank"
