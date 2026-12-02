"""Lange Rast im Sitzungsmodus und einheitliche Spielernamen von NPCs (4.4)."""

from tests.test_battlemap import _battle_setup, _present_battle, by_name
from tests.test_combat import start, table  # noqa: F401 (Fixture)


def test_long_rest_heals_present_pcs(client, campaign):
    cid = campaign["id"]
    a = client.post(
        f"/api/campaigns/{cid}/pcs", json={"name": "Thalia", "hp_max": 24, "hp_current": 5}
    ).json()
    b = client.post(f"/api/campaigns/{cid}/pcs", json={"name": "Brom", "hp_max": 30}).json()
    client.patch(f"/api/pcs/{b['id']}", json={"hp_current": 0, "hp_temp": 4})
    absent = client.post(
        f"/api/campaigns/{cid}/pcs", json={"name": "Elua", "hp_max": 18, "hp_current": 3}
    ).json()
    s = client.post(f"/api/campaigns/{cid}/sessions", json={"pc_ids": [a["id"], b["id"]]}).json()

    r = client.post(f"/api/sessions/{s['id']}/long-rest")
    assert r.status_code == 200
    assert r.json()["pcs"] == [
        {"id": b["id"], "name": "Brom", "hp_before": 0, "hp_current": 30, "hp_max": 30},
        {"id": a["id"], "name": "Thalia", "hp_before": 5, "hp_current": 24, "hp_max": 24},
    ]
    assert client.get(f"/api/pcs/{b['id']}").json()["hp_temp"] == 0
    assert client.get(f"/api/pcs/{absent['id']}").json()["hp_current"] == 3
    assert client.post("/api/sessions/9999/long-rest").status_code == 404


def test_public_name_applies_everywhere(client, table):  # noqa: F811
    combat, game_map = _battle_setup(client, table)
    client.patch(f"/api/maps/{game_map['id']}", json={"fog_enabled": False})
    stranger = by_name(combat, "Glasstab")
    npc_id = stranger["npc_id"]

    # ohne öffentlichen Namen: unbekannt
    client.patch(f"/api/combats/{combat['id']}", json={"shown_to_players": True})
    names = [c["name"] for c in client.get("/api/player/initiative").json()["combatants"]]
    assert "Unbekannte Gestalt" in names and "Glasstab" not in names

    # öffentlicher Name gilt in Initiative, Kampfkarte und Porträt gleich
    client.patch(f"/api/npcs/{npc_id}", json={"public_name": "Der Mann mit der Laterne"})
    names = [c["name"] for c in client.get("/api/player/initiative").json()["combatants"]]
    assert "Der Mann mit der Laterne" in names
    tokens = _present_battle(client, table).json()["battle"]["tokens"]
    assert "Der Mann mit der Laterne" in [t["name"] for t in tokens]
    portrait = client.post("/api/presentation", json={"mode": "portrait", "npc_id": npc_id}).json()
    assert portrait["portrait"]["name"] == "Der Mann mit der Laterne"
    # der echte Name taucht nirgends auf
    for url in ("/api/player/initiative", "/api/player/state"):
        assert "Glasstab" not in client.get(url).text
