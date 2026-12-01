import io
import zipfile

from tests.conftest import make_png


def test_pc_crud_with_skills(client, campaign):
    cid = campaign["id"]
    resp = client.post(
        f"/api/campaigns/{cid}/pcs",
        json={
            "name": "Thalia",
            "player_name": "Anna",
            "character_class": "Schurke",
            "level": 3,
            "ac": 15,
            "hp_max": 21,
            "hp_current": 21,
            "skills": [
                {"skill_key": "stealth", "bonus": 7, "proficiency": "expertise"},
                {"skill_key": "perception", "bonus": 4},
            ],
        },
    )
    assert resp.status_code == 201
    pc = resp.json()
    assert pc["character_class"] == "Schurke"
    assert {s["skill_key"] for s in pc["skills"]} == {"stealth", "perception"}

    # Autosave-Patch: nur ein Feld, Skills bleiben unangetastet
    patched = client.patch(f"/api/pcs/{pc['id']}", json={"hp_current": 9}).json()
    assert patched["hp_current"] == 9
    assert len(patched["skills"]) == 2

    # Skills ersetzen
    patched = client.patch(
        f"/api/pcs/{pc['id']}", json={"skills": [{"skill_key": "athletics", "bonus": 2}]}
    ).json()
    assert [s["skill_key"] for s in patched["skills"]] == ["athletics"]

    # null bei Pflichtfeldern wird ignoriert
    assert client.patch(f"/api/pcs/{pc['id']}", json={"name": None}).json()["name"] == "Thalia"


def test_pc_level_validated(client, campaign):
    resp = client.post(f"/api/campaigns/{campaign['id']}/pcs", json={"name": "X", "level": 21})
    assert resp.status_code == 422


def test_pc_search_and_active_filter(client, campaign):
    cid = campaign["id"]
    client.post(f"/api/campaigns/{cid}/pcs", json={"name": "Brom", "player_name": "Jonas"})
    client.post(f"/api/campaigns/{cid}/pcs", json={"name": "Elara", "is_active": False})
    assert [p["name"] for p in client.get(f"/api/campaigns/{cid}/pcs?q=jon").json()] == ["Brom"]
    active = client.get(f"/api/campaigns/{cid}/pcs?active=true").json()
    assert [p["name"] for p in active] == ["Brom"]


def test_npc_with_actions_faction_and_filters(client, campaign):
    cid = campaign["id"]
    faction = client.post(f"/api/campaigns/{cid}/factions", json={"name": "Zhentarim"}).json()
    npc = client.post(
        f"/api/campaigns/{cid}/npcs",
        json={
            "name": "Halia Thornton",
            "title": "Gildenmeisterin",
            "faction_id": faction["id"],
            "str_score": 10,
            "actions": [
                {"name": "Dolch", "to_hit": 4, "damage": "1W4+2 Stich"},
                {"name": "Parade", "kind": "reaction"},
            ],
        },
    ).json()
    assert [a["name"] for a in npc["actions"]] == ["Dolch", "Parade"]
    assert npc["status"] == "alive"

    client.post(f"/api/campaigns/{cid}/npcs", json={"name": "Glasstab", "status": "dead"})

    by_faction = client.get(f"/api/campaigns/{cid}/npcs?faction_id={faction['id']}").json()
    assert [n["name"] for n in by_faction] == ["Halia Thornton"]
    dead = client.get(f"/api/campaigns/{cid}/npcs?npc_status=dead").json()
    assert [n["name"] for n in dead] == ["Glasstab"]
    assert len(client.get(f"/api/campaigns/{cid}/npcs?q=gilden").json()) == 1

    # Aktionen umsortieren
    patched = client.patch(
        f"/api/npcs/{npc['id']}", json={"actions": list(reversed(npc["actions"]))}
    ).json()
    assert [a["name"] for a in patched["actions"]] == ["Parade", "Dolch"]


def test_npc_rejects_foreign_faction_and_media(client, campaign):
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    foreign_faction = client.post(
        f"/api/campaigns/{other['id']}/factions", json={"name": "Fremd"}
    ).json()
    foreign_media = client.post(
        f"/api/campaigns/{other['id']}/media",
        files={"file": ("x.png", make_png(64, 64), "image/png")},
        data={"kind": "portrait"},
    ).json()
    cid = campaign["id"]
    r1 = client.post(
        f"/api/campaigns/{cid}/npcs", json={"name": "A", "faction_id": foreign_faction["id"]}
    )
    r2 = client.post(
        f"/api/campaigns/{cid}/npcs", json={"name": "A", "portrait_media_id": foreign_media["id"]}
    )
    assert r1.status_code == r2.status_code == 422


def test_portrait_assignment(client, campaign):
    cid = campaign["id"]
    media = client.post(
        f"/api/campaigns/{cid}/media",
        files={"file": ("p.png", make_png(300, 400), "image/png")},
        data={"kind": "portrait"},
    ).json()
    npc = client.post(f"/api/campaigns/{cid}/npcs", json={"name": "Sildar"}).json()
    patched = client.patch(f"/api/npcs/{npc['id']}", json={"portrait_media_id": media["id"]})
    assert patched.json()["portrait_media_id"] == media["id"]
    cleared = client.patch(f"/api/npcs/{npc['id']}", json={"portrait_media_id": None})
    assert cleared.json()["portrait_media_id"] is None


def test_soft_delete_and_restore(client, campaign):
    cid = campaign["id"]
    for plural in ("pcs", "npcs", "factions"):
        obj = client.post(f"/api/campaigns/{cid}/{plural}", json={"name": "Weg"}).json()
        assert client.delete(f"/api/{plural}/{obj['id']}").status_code == 204
        assert client.get(f"/api/{plural}/{obj['id']}").status_code == 404
        assert client.get(f"/api/campaigns/{cid}/{plural}").json() == []
        assert client.post(f"/api/{plural}/{obj['id']}/restore").status_code == 200
        assert len(client.get(f"/api/campaigns/{cid}/{plural}").json()) == 1


def test_faction_delete_keeps_npc(client, campaign):
    cid = campaign["id"]
    faction = client.post(f"/api/campaigns/{cid}/factions", json={"name": "Kult"}).json()
    npc = client.post(
        f"/api/campaigns/{cid}/npcs", json={"name": "Priester", "faction_id": faction["id"]}
    ).json()
    client.delete(f"/api/factions/{faction['id']}")
    assert client.get(f"/api/npcs/{npc['id']}").status_code == 200


def test_export_zip(client, campaign):
    cid = campaign["id"]
    client.post(
        f"/api/campaigns/{cid}/media",
        files={"file": ("p.png", make_png(50, 50), "image/png")},
        data={"kind": "portrait"},
    )
    resp = client.get("/api/export")
    assert resp.status_code == 200
    names = zipfile.ZipFile(io.BytesIO(resp.content)).namelist()
    assert "dm.sqlite" in names
    assert any(n.startswith("media/") and n.endswith(".png") for n in names)
