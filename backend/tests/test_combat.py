import random

import pytest

from app.routers.player import reset_presentation


@pytest.fixture
def table(client, campaign):
    reset_presentation()
    cid = campaign["id"]
    post = lambda path, body: client.post(f"/api/campaigns/{cid}/{path}", json=body).json()  # noqa: E731
    thalia = post("pcs", {"name": "Thalia", "hp_max": 20, "ac": 15, "initiative_bonus": 3})
    brom = post("pcs", {"name": "Brom", "hp_max": 30, "ac": 18})
    goblin = post(
        "npcs", {"name": "Goblin", "is_generic": True, "hp_max": 7, "ac": 15, "dex_score": 14}
    )
    boss = post("npcs", {"name": "Glasstab", "hp_max": 40, "ac": 12})
    session = post("sessions", {"pc_ids": [thalia["id"], brom["id"]]})
    adv = post("adventures", {"title": "Höhle"})
    scene = client.post(
        f"/api/adventures/{adv['id']}/scenes",
        json={
            "title": "Hinterhalt",
            "participants": [
                {"npc_id": goblin["id"], "count": 3},
                {"npc_id": boss["id"], "count": 1, "role": "enemy"},
            ],
        },
    ).json()
    return {
        "cid": cid,
        "thalia": thalia,
        "brom": brom,
        "goblin": goblin,
        "boss": boss,
        "session": session,
        "scene": scene,
    }


def start(client, t):
    return client.post(
        f"/api/campaigns/{t['cid']}/combat",
        json={"session_id": t["session"]["id"], "scene_id": t["scene"]["id"]},
    ).json()


def test_start_from_scene_and_session(client, table):
    combat = start(client, table)
    names = [c["name"] for c in combat["combatants"]]
    assert sorted(names) == sorted(
        ["Thalia", "Brom", "Goblin 1", "Goblin 2", "Goblin 3", "Glasstab"]
    )
    goblin = next(c for c in combat["combatants"] if c["name"] == "Goblin 1")
    assert (goblin["hp_current"], goblin["hp_max"], goblin["ac"], goblin["initiative_bonus"]) == (
        7,
        7,
        15,
        2,
    )
    thalia = next(c for c in combat["combatants"] if c["name"] == "Thalia")
    assert (thalia["hp_current"], thalia["ac"], thalia["initiative_bonus"]) == (20, 15, 3)
    assert combat["current_id"] is None and combat["round"] == 1
    assert client.get(f"/api/campaigns/{table['cid']}/combat").json()["id"] == combat["id"]

    # neuer Kampf beendet den alten
    second = start(client, table)
    assert second["id"] != combat["id"]
    assert client.get(f"/api/campaigns/{table['cid']}/combat").json()["id"] == second["id"]


def test_order_turns_and_rounds(client, table):
    combat = start(client, table)
    by_name = {c["name"]: c["id"] for c in combat["combatants"]}
    for name, ini in {
        "Thalia": 18,
        "Brom": 18,
        "Goblin 1": 12,
        "Goblin 2": 5,
        "Goblin 3": 20,
        "Glasstab": 1,
    }.items():
        client.patch(f"/api/combatants/{by_name[name]}", json={"initiative": ini})
    combat = client.get(f"/api/campaigns/{table['cid']}/combat").json()
    # Gleichstand 18: Thalia hat den höheren Bonus
    assert [c["name"] for c in combat["combatants"]] == [
        "Goblin 3",
        "Thalia",
        "Brom",
        "Goblin 1",
        "Goblin 2",
        "Glasstab",
    ]

    cid = combat["id"]
    turns = [client.post(f"/api/combats/{cid}/next").json() for _ in range(7)]
    current = lambda c: next(x["name"] for x in c["combatants"] if x["id"] == c["current_id"])  # noqa: E731
    assert [current(t) for t in turns] == [
        "Goblin 3",
        "Thalia",
        "Brom",
        "Goblin 1",
        "Goblin 2",
        "Glasstab",
        "Goblin 3",
    ]
    assert turns[-1]["round"] == 2
    back = client.post(f"/api/combats/{cid}/prev").json()
    assert (current(back), back["round"]) == ("Glasstab", 1)

    # wer am Zug ist und entfernt wird → der Nächste ist dran; Rückgängig möglich
    removed = client.delete(f"/api/combatants/{by_name['Glasstab']}").json()
    assert current(removed) == "Goblin 3" and removed["round"] == 2
    restored = client.post(f"/api/combatants/{by_name['Glasstab']}/restore").json()
    assert len(restored["combatants"]) == 6


def test_roll_only_for_npcs(client, table, monkeypatch):
    combat = start(client, table)
    monkeypatch.setattr(random.Random, "randint", lambda self, a, b: 10)
    rolled = client.post(f"/api/combats/{combat['id']}/roll").json()
    for c in rolled["combatants"]:
        if c["kind"] == "pc":
            assert c["initiative"] is None  # Spieler würfeln selbst
        else:
            assert c["initiative"] == 10 + c["initiative_bonus"]


def test_hp_conditions_and_pc_hp_live_at_character(client, table):
    combat = start(client, table)
    by_name = {c["name"]: c for c in combat["combatants"]}
    g = by_name["Goblin 1"]
    out = client.patch(
        f"/api/combatants/{g['id']}",
        json={"hp_current": 99, "conditions": ["srd521:condition/prone"]},
    ).json()
    g = next(c for c in out["combatants"] if c["id"] == g["id"])
    assert g["hp_current"] == 7  # nicht über das Maximum
    assert g["conditions"] == ["srd521:condition/prone"]

    t = by_name["Thalia"]
    client.patch(f"/api/combatants/{t['id']}", json={"hp_current": 4, "hp_temp": 2})
    pc = client.get(f"/api/pcs/{table['thalia']['id']}").json()
    assert (pc["hp_current"], pc["hp_temp"]) == (4, 2)
    # Schaden am Charakterbogen erscheint auch im Kampf
    client.patch(f"/api/pcs/{table['thalia']['id']}", json={"hp_current": 1})
    combat = client.get(f"/api/campaigns/{table['cid']}/combat").json()
    assert next(c for c in combat["combatants"] if c["id"] == t["id"])["hp_current"] == 1


def test_add_combatants(client, table):
    combat = start(client, table)
    cid = combat["id"]
    out = client.post(
        f"/api/combats/{cid}/combatants",
        json={"kind": "other", "name": "Wolf", "count": 2, "initiative": 9},
    ).json()
    assert {"Wolf 1", "Wolf 2"} <= {c["name"] for c in out["combatants"]}
    assert client.post(f"/api/combats/{cid}/combatants", json={"kind": "other"}).status_code == 422
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    stranger = client.post(f"/api/campaigns/{other['id']}/npcs", json={"name": "Fremder"}).json()
    bad = client.post(
        f"/api/combats/{cid}/combatants", json={"kind": "npc", "npc_id": stranger["id"]}
    )
    assert bad.status_code == 422


def test_player_view_without_hp_and_hidden(client, table):
    combat = start(client, table)
    cid = combat["id"]
    by_name = {c["name"]: c["id"] for c in combat["combatants"]}
    assert client.get("/api/player/initiative").json() is None  # nicht freigegeben
    client.patch(f"/api/combatants/{by_name['Goblin 3']}", json={"hidden": True})
    client.patch(f"/api/combatants/{by_name['Goblin 1']}", json={"hp_current": 0})
    client.patch(f"/api/combats/{cid}", json={"shown_to_players": True})

    raw = client.get("/api/player/initiative")
    data = raw.json()
    names = {c["name"] for c in data["combatants"]}
    assert "Goblin 3" not in names  # verdeckt
    assert "Glasstab" not in names and "Unbekannte Gestalt" in names  # Name nicht bekannt
    assert next(c for c in data["combatants"] if c["name"] == "Goblin 1")["defeated"] is True
    # nur diese Felder – keine TP, RK, Notizen oder Initiativewerte
    assert set(data["combatants"][0]) == {
        "id",
        "name",
        "is_pc",
        "current",
        "defeated",
        "conditions",
        "portrait_media_id",
    }

    client.post(f"/api/combats/{cid}/end")
    assert client.get("/api/player/initiative").json() is None
    assert client.get(f"/api/campaigns/{table['cid']}/combat").json() is None
    assert client.post(f"/api/combats/{cid}/next").status_code == 409


def test_dm_view_shows_player_name(client, table):
    combat = start(client, table)
    by_name = {c["name"]: c for c in combat["combatants"]}
    boss, goblin, thalia = by_name["Glasstab"], by_name["Goblin 1"], by_name["Thalia"]
    assert (boss["player_name"], boss["name_visible_to_players"]) == ("Unbekannte Gestalt", False)
    assert (goblin["player_name"], goblin["name_visible_to_players"]) == ("Goblin 1", True)
    assert (thalia["player_name"], thalia["name_visible_to_players"]) == ("Thalia", True)

    # Im Tracker als bekannt markieren → Spieler sehen den öffentlichen Namen
    client.patch(
        f"/api/npcs/{table['boss']['id']}",
        json={"known_to_players": True, "public_name": "Der Glasstab"},
    )
    combat = client.get(f"/api/campaigns/{table['cid']}/combat").json()
    boss = next(c for c in combat["combatants"] if c["id"] == boss["id"])
    assert (boss["player_name"], boss["name_visible_to_players"]) == ("Der Glasstab", True)
    client.patch(f"/api/combats/{combat['id']}", json={"shown_to_players": True})
    names = {c["name"] for c in client.get("/api/player/initiative").json()["combatants"]}
    assert "Der Glasstab" in names and "Unbekannte Gestalt" not in names


def test_resources_used_per_combatant_and_not_for_players(client, table):
    combat = start(client, table)
    gob = next(c for c in combat["combatants"] if c["name"] == "Goblin 1")
    assert gob["resources_used"] == {}
    out = client.patch(
        f"/api/combatants/{gob['id']}", json={"resources_used": {"Feuerodem (Aufladung 5–6)": 1}}
    ).json()
    gob = next(c for c in out["combatants"] if c["id"] == gob["id"])
    assert gob["resources_used"] == {"Feuerodem (Aufladung 5–6)": 1}
    # null lässt den Wert stehen, negative Werte sind ungültig
    client.patch(f"/api/combatants/{gob['id']}", json={"resources_used": None})
    again = client.get(f"/api/campaigns/{table['cid']}/combat").json()
    assert next(c for c in again["combatants"] if c["id"] == gob["id"])["resources_used"]
    bad = client.patch(f"/api/combatants/{gob['id']}", json={"resources_used": {"x": -1}})
    assert bad.status_code == 422
    client.patch(f"/api/combats/{combat['id']}", json={"shown_to_players": True})
    player = client.get("/api/player/initiative").json()
    assert "resources_used" not in str(player)


def test_effects_expire_on_turns_and_concentration(client, table):
    combat = start(client, table)
    cid = combat["id"]
    ids = {c["name"]: c["id"] for c in combat["combatants"]}
    for name, ini in [("Thalia", 20), ("Goblin 1", 15), ("Brom", 10)]:
        client.patch(f"/api/combatants/{ids[name]}", json={"initiative": ini})
    for name in ("Goblin 2", "Goblin 3", "Glasstab"):
        client.patch(f"/api/combatants/{ids[name]}", json={"initiative": 1})
    thalia, gob = ids["Thalia"], ids["Goblin 1"]
    client.post(f"/api/combats/{cid}/next")  # Runde 1: Thalia ist dran
    client.patch(f"/api/combatants/{thalia}", json={"conditions": [CONC]})
    para = "srd521:condition/paralyzed"
    poison = "srd521:condition/poisoned"
    client.patch(
        f"/api/combatants/{gob}",
        json={
            "conditions": [para, poison],
            "effects": [
                # Person festhalten: Konzentration von Thalia, RW am Zugende
                {
                    "id": "a",
                    "label": "Person festhalten",
                    "condition": para,
                    "source_id": thalia,
                    "concentration_of": thalia,
                    "save": {"ability": "wis", "dc": 15},
                },
                # Strahl der Übelkeit: bis zum Ende von Thalias nächstem Zug (Runde 2)
                {
                    "id": "b",
                    "label": "Strahl der Übelkeit",
                    "condition": poison,
                    "source_id": thalia,
                    "until": {"who": thalia, "at": "end", "round": 2},
                },
            ],
        },
    )

    def goblin():
        got = client.get(f"/api/campaigns/{table['cid']}/combat").json()
        return next(c for c in got["combatants"] if c["id"] == gob)

    # Rest von Runde 1 und Thalias Zug in Runde 2: Vergiftet bleibt
    for _ in range(6):
        client.post(f"/api/combats/{cid}/next")
    assert poison in goblin()["conditions"]
    # Thalias Zug in Runde 2 endet → Vergiftet weg, Gelähmt bleibt
    client.post(f"/api/combats/{cid}/next")
    g = goblin()
    assert g["conditions"] == [para]
    assert [e["id"] for e in g["effects"]] == ["a"]
    # Thalia verliert die Konzentration → Gelähmt endet beim Goblin
    client.patch(f"/api/combatants/{thalia}", json={"conditions": []})
    g = goblin()
    assert g["conditions"] == []
    assert g["effects"] == []
    # Spieler sehen keine Effekte
    client.patch(f"/api/combats/{cid}", json={"shown_to_players": True})
    assert "concentration_of" not in str(client.get("/api/player/initiative").json())


CONC = "srd521:rule/concentration"


def test_concentration_effect_expiring_ends_target_effects(client, table):
    combat = start(client, table)
    cid = combat["id"]
    ids = {c["name"]: c["id"] for c in combat["combatants"]}
    for i, c in enumerate(combat["combatants"]):
        client.patch(f"/api/combatants/{c['id']}", json={"initiative": 20 - i})
    order = [c["id"] for c in combat["combatants"]]
    caster, target = order[0], order[1]
    client.post(f"/api/combats/{cid}/next")  # Runde 1, caster ist dran
    client.patch(
        f"/api/combatants/{caster}",
        json={
            "conditions": [CONC],
            "effects": [
                {
                    "id": "k",
                    "label": "Konzentration: Segnen",
                    "condition": CONC,
                    "until": {"who": caster, "at": "start", "round": 2},
                }
            ],
        },
    )
    blessed = "custom:segen"
    client.patch(
        f"/api/combatants/{target}",
        json={
            "conditions": [blessed],
            "effects": [
                {"id": "s", "label": "Segnen", "condition": blessed, "concentration_of": caster}
            ],
        },
    )
    for _ in range(len(order)):  # einmal herum → Beginn von casters Zug in Runde 2
        client.post(f"/api/combats/{cid}/next")
    got = {
        c["id"]: c for c in client.get(f"/api/campaigns/{table['cid']}/combat").json()["combatants"]
    }
    assert got[caster]["conditions"] == []
    assert got[target]["conditions"] == []
    assert ids  # Namen bleiben unverändert


def test_carried_light_and_darkvision(client, table):
    combat = start(client, table)
    c = combat["combatants"][0]
    r = client.patch(f"/api/combatants/{c['id']}", json={"light_m": 6, "darkvision_m": 18})
    assert r.status_code == 200, r.text
    got = next(x for x in r.json()["combatants"] if x["id"] == c["id"])
    assert (got["light_m"], got["darkvision_m"]) == (6, 18)
    r = client.patch(f"/api/combatants/{c['id']}", json={"light_m": None})
    got = next(x for x in r.json()["combatants"] if x["id"] == c["id"])
    assert got["light_m"] is None
    assert client.patch(f"/api/combatants/{c['id']}", json={"light_m": 100}).status_code == 422
