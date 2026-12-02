"""Zufallstabellen (4.4b) und Schnellnotiz an die Sitzung."""

from tests.test_campaign_io import _import

ENTRIES = "3× Goblin-Patrouille\n1x Wanderhändler mit [[npc:1|Gundren]]\n\n# Kommentar\nNichts"


def test_crud_search_and_trash(client, campaign):
    cid = campaign["id"]
    r = client.post(
        f"/api/campaigns/{cid}/random-tables",
        json={"name": "Begegnungen im Wald", "category": "encounters", "entries": ENTRIES},
    )
    assert r.status_code == 201
    table = r.json()
    assert table["category"] == "encounters"
    client.post(
        f"/api/campaigns/{cid}/random-tables", json={"name": "Wetter", "category": "weather"}
    )

    names = [t["name"] for t in client.get(f"/api/campaigns/{cid}/random-tables").json()]
    assert names == ["Begegnungen im Wald", "Wetter"]  # nach Kategorie, dann Name

    r = client.patch(f"/api/random-tables/{table['id']}", json={"entries": "Regen", "name": None})
    assert (r.json()["entries"], r.json()["name"]) == ("Regen", "Begegnungen im Wald")
    bad = {"name": "X", "category": "monster"}
    assert client.post(f"/api/campaigns/{cid}/random-tables", json=bad).status_code == 422

    client.patch(f"/api/random-tables/{table['id']}", json={"entries": ENTRIES})
    hits = client.get(f"/api/campaigns/{cid}/search", params={"q": "wanderhändler"}).json()
    assert [(h["type"], h["title"]) for h in hits] == [("random_table", "Begegnungen im Wald")]

    assert client.delete(f"/api/random-tables/{table['id']}").status_code == 204
    assert len(client.get(f"/api/campaigns/{cid}/random-tables").json()) == 1
    assert client.post(f"/api/random-tables/{table['id']}/restore").status_code == 200


def test_tables_travel_with_campaign_export(client, campaign):
    cid = campaign["id"]
    client.post(
        f"/api/campaigns/{cid}/random-tables",
        json={"name": "Gerüchte", "category": "rumors", "entries": "Der Drache schläft"},
    )
    exported = client.get(f"/api/campaigns/{cid}/export").content
    nid = _import(client, exported).json()["id"]
    tables = client.get(f"/api/campaigns/{nid}/random-tables").json()
    assert [(t["name"], t["entries"]) for t in tables] == [("Gerüchte", "Der Drache schläft")]


def test_quick_note_appends_with_time(client, campaign):
    s = client.post(f"/api/campaigns/{campaign['id']}/sessions", json={}).json()
    client.post(f"/api/sessions/{s['id']}/quick-note", json={"text": "Wetter: Nebel"})
    r = client.post(f"/api/sessions/{s['id']}/quick-note", json={"text": "  Händler taucht auf "})
    lines = r.json()["notes"].split("\n")
    assert [line[8:] for line in lines] == ["Wetter: Nebel", "Händler taucht auf"]
    assert lines[0].startswith("[") and lines[0][6] == "]"
    assert client.post(f"/api/sessions/{s['id']}/quick-note", json={"text": ""}).status_code == 422
