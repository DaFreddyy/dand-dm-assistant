import io
import json
import zipfile

from tests.conftest import make_png


def _build(client, cid):
    """Kampagne mit möglichst vielen Beziehungen (Baum, Bilder, Zuordnungen, Verweise)."""

    def post(path, body, prefix=f"/api/campaigns/{cid}/"):
        res = client.post(prefix + path, json=body)
        assert res.status_code == 201, (path, res.text)
        return res.json()

    portrait = client.post(
        f"/api/campaigns/{cid}/media",
        files={"file": ("p.png", make_png(64, 64, "blue"), "image/png")},
        data={"kind": "portrait"},
    ).json()
    map_media = client.post(
        f"/api/campaigns/{cid}/media",
        files={"file": ("k.png", make_png(300, 200, "green"), "image/png")},
        data={"kind": "map"},
    ).json()
    house = post("house-rules", {"title": "Krits", "summary": "Maximaler Schaden"})
    world = post("locations", {"name": "Schwertküste", "type": "region"})
    town = post("locations", {"name": "Phandalin", "type": "city", "parent_id": world["id"]})
    faction = post("factions", {"name": "Rotmarken"})
    pc = post("pcs", {"name": "Thalia", "portrait_media_id": portrait["id"]})
    npc = post(
        "npcs",
        {
            "name": "Gundren",
            "faction_id": faction["id"],
            "home_location_id": town["id"],
            "portrait_media_id": portrait["id"],
            "backstory": f"Bruder von [[npc:999|Nundro]], kennt [[pc:{pc['id']}|Thalia]]",
            "dm_notes": f"Regel: [[regel:custom:house/{house['id']}|Krits]] und "
            "[[regel:srd521:condition/prone|Liegend]]",
            "actions": [{"kind": "attack", "name": "Hacke"}],
        },
    )
    game_map = post(
        "maps", {"name": "Karte", "media_id": map_media["id"], "location_id": town["id"]}
    )
    post(
        "pins",
        {"x": 0.5, "y": 0.5, "target_npc_id": npc["id"]},
        prefix=f"/api/maps/{game_map['id']}/",
    )
    session = post("sessions", {"pc_ids": [pc["id"]], "ingame_date": "1. Mirtul 1492"})
    post(
        "interactions",
        {
            "summary": f"Treffen mit [[npc:{npc['id']}|Gundren]]",
            "session_id": session["id"],
            "location_id": town["id"],
            "npc_ids": [npc["id"]],
            "pc_ids": [pc["id"]],
            "attitude_changes": [{"npc_id": npc["id"], "attitude": "friendly"}],
            "new_threads": [{"kind": "promise", "description": "Eskorte", "npc_id": npc["id"]}],
        },
    )
    adv = post("adventures", {"title": "Goblinpfeile", "factions": [{"faction_id": faction["id"]}]})
    s1 = post(
        "scenes",
        {"title": "Hinterhalt", "participants": [{"npc_id": npc["id"]}]},
        prefix=f"/api/adventures/{adv['id']}/",
    )
    s2 = post("scenes", {"title": "Höhle"}, prefix=f"/api/adventures/{adv['id']}/")
    client.patch(
        f"/api/scenes/{s1['id']}",
        json={"branches": [{"condition": "Sieg", "to_scene_id": s2["id"]}]},
    )
    post("quests", {"title": "Mine finden", "giver_npc_id": npc["id"], "adventure_id": adv["id"]})
    post("timeline-events", {"title": "Gründung", "ingame_date": "Jahr 1000"})
    tag = post("tags", {"name": "Akt 1", "color": "amber"})
    client.put(
        f"/api/campaigns/{cid}/entity-tags",
        params={"type": "npc", "id": npc["id"]},
        json={"tag_ids": [tag["id"]]},
    )
    deleted = post("npcs", {"name": "Im Papierkorb"})
    client.delete(f"/api/npcs/{deleted['id']}")
    return {"npc": npc, "pc": pc, "town": town, "world": world, "house": house, "map": game_map}


def _import(client, content: bytes, name="kampagne.zip"):
    return client.post("/api/campaign-import", files={"file": (name, content, "application/zip")})


def test_export_import_roundtrip(client, campaign):
    cid = campaign["id"]
    old = _build(client, cid)

    res = client.get(f"/api/campaigns/{cid}/export")
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/zip"
    assert "attachment" in res.headers["content-disposition"]
    with zipfile.ZipFile(io.BytesIO(res.content)) as zf:
        names = zf.namelist()
        data = json.loads(zf.read("kampagne.json"))
    assert len([n for n in names if n.startswith("media/")]) == 2
    assert data["format"] == "dm-assistent-kampagne"
    assert "entity_links" not in data["tables"]

    imported = _import(client, res.content)
    assert imported.status_code == 201, imported.text
    new = imported.json()
    assert new["name"] == "Testkampagne (Import)"
    nid = new["id"]

    npcs = client.get(f"/api/campaigns/{nid}/npcs").json()
    assert [n["name"] for n in npcs] == ["Gundren"]  # Papierkorb bleibt im Papierkorb
    npc = client.get(f"/api/npcs/{npcs[0]['id']}").json()
    assert npc["id"] != old["npc"]["id"]
    assert npc["actions"][0]["name"] == "Hacke"
    pcs = client.get(f"/api/campaigns/{nid}/pcs").json()
    assert npc["backstory"] == f"Bruder von Nundro, kennt [[pc:{pcs[0]['id']}|Thalia]]"
    house = client.get(f"/api/campaigns/{nid}/house-rules").json()[0]
    assert f"[[regel:custom:house/{house['id']}|Krits]]" in npc["dm_notes"]
    assert "[[regel:srd521:condition/prone|Liegend]]" in npc["dm_notes"]

    # Fremdschlüssel inkl. Ortsbaum zeigen auf die neuen Einträge
    locations = {loc["name"]: loc for loc in client.get(f"/api/campaigns/{nid}/locations").json()}
    assert locations["Phandalin"]["parent_id"] == locations["Schwertküste"]["id"]
    assert npc["home_location_id"] == locations["Phandalin"]["id"]
    assert npc["faction_id"] == client.get(f"/api/campaigns/{nid}/factions").json()[0]["id"]
    assert (
        npc["portrait_media_id"] is not None
        and npc["portrait_media_id"] == pcs[0]["portrait_media_id"]
    )
    game_map = client.get(f"/api/campaigns/{nid}/maps").json()[0]
    assert game_map["pins"][0]["target_npc_id"] == npc["id"]
    assert client.get(f"/api/media/{game_map['media_id']}/original").status_code == 200

    interactions = client.get(f"/api/campaigns/{nid}/interactions").json()
    assert interactions[0]["npc_ids"] == [npc["id"]]
    assert interactions[0]["summary"] == f"Treffen mit [[npc:{npc['id']}|Gundren]]"
    assert client.get(f"/api/campaigns/{nid}/threads").json()[0]["npc_id"] == npc["id"]
    assert client.get(f"/api/campaigns/{nid}/attitudes").json()[0]["npc_id"] == npc["id"]
    tags = client.get(
        f"/api/campaigns/{nid}/entity-tags", params={"type": "npc", "id": npc["id"]}
    ).json()
    assert [t["name"] for t in tags] == ["Akt 1"]
    assert client.get(f"/api/campaigns/{nid}/timeline").json()[0]["title"] == "Gründung"
    scenes = {sc["title"]: sc for sc in client.get(f"/api/campaigns/{nid}/scenes").json()}
    assert scenes["Hinterhalt"]["participants"][0]["npc_id"] == npc["id"]
    assert scenes["Hinterhalt"]["branches"][0]["to_scene_id"] == scenes["Höhle"]["id"]
    adventure = client.get(f"/api/adventures/{scenes['Höhle']['adventure_id']}").json()
    assert adventure["campaign_id"] == nid and len(adventure["factions"]) == 1
    quest = client.get(f"/api/campaigns/{nid}/quests").json()[0]
    assert quest["giver_npc_id"] == npc["id"]

    # Suche und Backlinks sind für die neue Kampagne aufgebaut
    hits = client.get(f"/api/campaigns/{nid}/search", params={"q": "gundren"}).json()
    assert ("npc", npc["id"]) in {(h["type"], h["id"]) for h in hits}
    backlinks = client.get(
        f"/api/campaigns/{nid}/backlinks", params={"type": "npc", "id": npc["id"]}
    ).json()
    assert {b["type"] for b in backlinks} == {"interaction"}

    # Original unverändert
    assert client.get(f"/api/npcs/{old['npc']['id']}").json()["backstory"].startswith("Bruder")
    assert _import(client, res.content).json()["name"] == "Testkampagne (Import 2)"


def test_json_import_without_images_drops_dependent_rows(client, campaign):
    cid = campaign["id"]
    _build(client, cid)
    data = client.get(f"/api/campaigns/{cid}/export", params={"format": "json"}).json()
    for media in data["tables"]["media"]:
        media["sha256"] = "f" * 64  # Bild gibt es nirgends
    data["tables"]["npcs"][0]["unbekannte_spalte"] = "aus neuerer Version"
    data["tables"]["neue_tabelle"] = [{"id": 1}]

    res = _import(client, json.dumps(data).encode(), "kampagne.json")
    assert res.status_code == 201, res.text
    nid = res.json()["id"]
    assert client.get(f"/api/campaigns/{nid}/maps").json() == []  # Karte braucht ein Bild
    npc = client.get(f"/api/campaigns/{nid}/npcs").json()[0]
    assert npc["portrait_media_id"] is None
    assert npc["name"] == "Gundren"


def test_import_rejects_foreign_files(client):
    assert _import(client, b"kein json", "x.json").status_code == 422
    assert _import(client, json.dumps({"format": "anders"}).encode()).status_code == 422
    newer = {"format": "dm-assistent-kampagne", "version": 99, "tables": {}}
    res = _import(client, json.dumps(newer).encode())
    assert res.status_code == 422 and "neueren Version" in res.json()["detail"]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("andere.txt", "x")
    assert _import(client, buf.getvalue()).status_code == 422
    assert client.get("/api/campaigns").json() == []


def test_markdown_export(client, campaign):
    cid = campaign["id"]
    _build(client, cid)
    res = client.get(f"/api/campaigns/{cid}/export", params={"format": "markdown"})
    assert res.status_code == 200
    with zipfile.ZipFile(io.BytesIO(res.content)) as zf:
        names = set(zf.namelist())
        gundren = zf.read("NPCs/Gundren.md").decode()
        index = zf.read("Testkampagne.md").decode()
        interactions = zf.read("Begegnungen.md").decode()
    assert {"Spielercharaktere/Thalia.md", "Orte/Phandalin.md", "Offene Fäden.md"} <= names
    assert not any("Papierkorb" in n for n in names)
    assert gundren.startswith("# Gundren\n")
    assert "Tags: Akt 1" in gundren
    assert "## Hintergrundgeschichte" in gundren
    assert "[[Spielercharaktere/Thalia|Thalia]]" in gundren
    assert "Bruder von Nundro" in gundren  # Verweis ins Leere → Text
    assert "Liegend" in gundren and "[[regel" not in gundren
    assert "- [[NPCs/Gundren|Gundren]]" in index
    assert "\n\n## Sitzung 1" in interactions and "[[NPCs/Gundren|Gundren]]" in interactions
