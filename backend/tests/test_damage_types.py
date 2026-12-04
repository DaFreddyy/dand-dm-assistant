from fastapi.testclient import TestClient

from app.services.damage_types import from_key_bonuses, parse_damage_types


def test_parse_german_and_english():
    assert parse_damage_types("Blitz, Hieb, Stich, Wucht") == [
        "bludgeoning",
        "lightning",
        "piercing",
        "slashing",
    ]
    assert parse_damage_types("fire, cold") == ["cold", "fire"]
    assert parse_damage_types("Feuerschaden") == ["fire"]
    # Zustände zählen nicht („Vergiftet“, „Poisoned“ sind kein Giftschaden)
    assert parse_damage_types("Säure; Vergiftet") == ["acid"]
    assert parse_damage_types("Vergiftet") == []
    assert parse_damage_types("poison; poisoned") == ["poison"]
    assert parse_damage_types("Kälte; Hieb-, Stich- und Wuchtschaden") == [
        "bludgeoning",
        "cold",
        "piercing",
        "slashing",
    ]
    assert parse_damage_types(["Feuer", "Gift"]) == ["fire", "poison"]
    assert parse_damage_types(None) == []


def test_from_key_bonuses():
    text = "Wahrnehmung +4 · Resistenzen Feuer · Anfälligkeiten Kälte · Immunitäten Gift; Vergiftet"
    assert from_key_bonuses(text) == {
        "damage_resistances": ["fire"],
        "damage_vulnerabilities": ["cold"],
        "damage_immunities": ["poison"],
    }


def test_npc_inherits_damage_types_from_template(client: TestClient, campaign: dict):
    campaign_id = campaign["id"]
    t = client.post(
        f"/api/campaigns/{campaign_id}/stat-templates",
        json={
            "name": "Feuerwesen",
            "damage_resistances": ["fire"],
            "damage_immunities": ["poison"],
        },
    ).json()
    npc = client.post(
        f"/api/campaigns/{campaign_id}/npcs", json={"name": "Funke", "template_id": t["id"]}
    ).json()
    assert npc["damage_resistances"] == ["fire"]
    assert "damage_resistances" in npc["inherited"]
    # eigene Liste überschreibt, leere Liste = bewusst keine
    upd = client.patch(f"/api/npcs/{npc['id']}", json={"damage_resistances": []}).json()
    assert upd["damage_resistances"] == []
    assert upd["damage_immunities"] == ["poison"]
    bad = client.patch(f"/api/npcs/{npc['id']}", json={"damage_resistances": ["Feuer"]})
    assert bad.status_code == 422
