def _npc(client, cid, name="Gundren"):
    return client.post(f"/api/campaigns/{cid}/npcs", json={"name": name}).json()


def test_tags_crud_assign_and_search(client, campaign):
    cid = campaign["id"]
    npc = _npc(client, cid)
    loc = client.post(f"/api/campaigns/{cid}/locations", json={"name": "Phandalin"}).json()

    created = client.post(
        f"/api/campaigns/{cid}/tags", json={"name": " Rotmarken ", "color": "red"}
    )
    assert created.status_code == 201
    tag = created.json()
    assert tag["name"] == "Rotmarken" and tag["count"] == 0
    assert client.post(f"/api/campaigns/{cid}/tags", json={"name": "rotmarken"}).status_code == 409
    assert (
        client.post(f"/api/campaigns/{cid}/tags", json={"name": "x", "color": "lila"}).status_code
        == 422
    )
    other = client.post(f"/api/campaigns/{cid}/tags", json={"name": "Akt 1"}).json()

    url = f"/api/campaigns/{cid}/entity-tags"
    res = client.put(
        url, params={"type": "npc", "id": npc["id"]}, json={"tag_ids": [tag["id"], other["id"]]}
    )
    assert [t["name"] for t in res.json()] == ["Akt 1", "Rotmarken"]
    client.put(url, params={"type": "location", "id": loc["id"]}, json={"tag_ids": [tag["id"]]})
    assert [t["name"] for t in client.get(url, params={"type": "npc", "id": npc["id"]}).json()] == [
        "Akt 1",
        "Rotmarken",
    ]

    listed = {t["name"]: t["count"] for t in client.get(f"/api/campaigns/{cid}/tags").json()}
    assert listed == {"Akt 1": 1, "Rotmarken": 2}
    entities = client.get(f"/api/campaigns/{cid}/tags/{tag['id']}/entities").json()
    assert [(e["type"], e["title"]) for e in entities] == [
        ("location", "Phandalin"),
        ("npc", "Gundren"),
    ]

    # Tag-Namen sind durchsuchbar, Umbenennen zieht die Suche nach
    hits = client.get(f"/api/campaigns/{cid}/search", params={"q": "rotmarken"}).json()
    assert {h["type"] for h in hits} == {"npc", "location"}
    client.patch(f"/api/tags/{tag['id']}", json={"name": "Zhentarim"})
    assert client.get(f"/api/campaigns/{cid}/search", params={"q": "rotmarken"}).json() == []
    assert len(client.get(f"/api/campaigns/{cid}/search", params={"q": "zhentarim"}).json()) == 2

    # Eintrag im Papierkorb zählt nicht mit
    client.delete(f"/api/npcs/{npc['id']}")
    assert {t["name"]: t["count"] for t in client.get(f"/api/campaigns/{cid}/tags").json()}[
        "Zhentarim"
    ] == 1
    client.post(f"/api/npcs/{npc['id']}/restore")

    # Entfernen per PUT
    res = client.put(url, params={"type": "npc", "id": npc["id"]}, json={"tag_ids": [other["id"]]})
    assert [t["name"] for t in res.json()] == ["Akt 1"]


def test_tag_soft_delete_and_restore(client, campaign):
    cid = campaign["id"]
    npc = _npc(client, cid)
    tag = client.post(f"/api/campaigns/{cid}/tags", json={"name": "Verräter"}).json()
    url = f"/api/campaigns/{cid}/entity-tags"
    client.put(url, params={"type": "npc", "id": npc["id"]}, json={"tag_ids": [tag["id"]]})

    assert client.delete(f"/api/tags/{tag['id']}").status_code == 204
    assert client.get(f"/api/campaigns/{cid}/tags").json() == []
    assert client.get(url, params={"type": "npc", "id": npc["id"]}).json() == []
    assert client.get(f"/api/campaigns/{cid}/search", params={"q": "verräter"}).json() == []
    # Setzen der übrigen Tags lässt die Zuordnung des gelöschten Tags stehen
    client.put(url, params={"type": "npc", "id": npc["id"]}, json={"tag_ids": []})

    restored = client.post(f"/api/tags/{tag['id']}/restore").json()
    assert restored["count"] == 1
    assert [t["name"] for t in client.get(url, params={"type": "npc", "id": npc["id"]}).json()] == [
        "Verräter"
    ]

    # Gelöschter Tag blockiert den Namen nicht
    client.delete(f"/api/tags/{tag['id']}")
    assert client.post(f"/api/campaigns/{cid}/tags", json={"name": "Verräter"}).status_code == 201


def test_entity_tags_are_scoped_to_campaign(client, campaign):
    cid = campaign["id"]
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    foreign_tag = client.post(f"/api/campaigns/{other['id']}/tags", json={"name": "Fremd"}).json()
    npc = _npc(client, cid)
    url = f"/api/campaigns/{cid}/entity-tags"
    res = client.put(
        url, params={"type": "npc", "id": npc["id"]}, json={"tag_ids": [foreign_tag["id"]]}
    )
    assert res.status_code == 422
    res = client.put(
        f"/api/campaigns/{other['id']}/entity-tags",
        params={"type": "npc", "id": npc["id"]},
        json={"tag_ids": []},
    )
    assert res.status_code == 404
    assert client.get(f"/api/campaigns/{cid}/tags/{foreign_tag['id']}/entities").status_code == 404
