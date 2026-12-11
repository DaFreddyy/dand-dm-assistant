"""Papierkorb: gelöschte Einträge der Kampagne auflisten und über ihren Pfad zurückholen."""


def test_trash_lists_deleted_entries_and_restores(client, campaign):
    cid = campaign["id"]
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    adv = client.post(f"/api/campaigns/{cid}/adventures", json={"title": "Neues Abenteuer"}).json()
    npc = client.post(f"/api/campaigns/{cid}/npcs", json={"name": "Greta"}).json()
    loc = client.post(f"/api/campaigns/{cid}/locations", json={"name": "Kapelle"}).json()
    fremd = client.post(f"/api/campaigns/{other['id']}/npcs", json={"name": "Fremd"}).json()
    session = client.post(f"/api/campaigns/{cid}/sessions", json={"title": "Auftakt"}).json()

    assert client.get(f"/api/campaigns/{cid}/trash").json() == []
    client.delete(f"/api/adventures/{adv['id']}")
    client.delete(f"/api/npcs/{npc['id']}")
    client.delete(f"/api/sessions/{session['id']}")
    client.delete(f"/api/npcs/{fremd['id']}")  # andere Kampagne: nicht hier

    items = client.get(f"/api/campaigns/{cid}/trash").json()
    got = {(i["kind_label"], i["title"]) for i in items}
    assert got == {
        ("Abenteuer", "Neues Abenteuer"),
        ("NPC", "Greta"),
        ("Sitzung", "Sitzung 1: Auftakt"),
    }
    assert items[0]["kind"] == "session"  # zuletzt gelöscht zuerst

    greta = next(i for i in items if i["title"] == "Greta")
    assert client.post(greta["restore_path"]).status_code == 200
    assert client.get(f"/api/npcs/{npc['id']}").status_code == 200
    assert {i["title"] for i in client.get(f"/api/campaigns/{cid}/trash").json()} == {
        "Neues Abenteuer",
        "Sitzung 1: Auftakt",
    }
    assert client.get(f"/api/locations/{loc['id']}").status_code == 200
    assert client.get("/api/campaigns/9999/trash").status_code == 404
