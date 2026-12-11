"""NSC an Orten: wer dort anzutreffen ist (Rolle, Anzahl, Zeit, Spielerbeschreibung, Dialoge)."""

import json


def test_location_npcs_crud_search_and_export(client, campaign):
    cid = campaign["id"]
    wache = client.post(
        f"/api/campaigns/{cid}/npcs", json={"name": "Stadtwache", "is_generic": True}
    ).json()
    hilde = client.post(f"/api/campaigns/{cid}/npcs", json={"name": "Hilde"}).json()
    tor = client.post(
        f"/api/campaigns/{cid}/locations",
        json={
            "name": "Nordtor",
            "type": "building",
            "npcs": [
                {
                    "npc_id": wache["id"],
                    "role": "Torwache",
                    "count": 2,
                    "when": "tagsüber",
                    "player_description": "Zwei Wachen mit Hellebarden mustern jeden Wagen.",
                    "dialogue": "**Zoll** – „Zwei Kupfer pro Rad, Freundchen.“",
                }
            ],
        },
    ).json()
    assert tor["npcs"][0]["count"] == 2 and tor["npcs"][0]["role"] == "Torwache"

    # ein Gegnertyp an mehreren Orten
    laden = client.post(
        f"/api/campaigns/{cid}/locations",
        json={
            "name": "Hildes Laden",
            "npcs": [
                {"npc_id": hilde["id"], "role": "Ladenbesitzerin"},
                {"npc_id": wache["id"], "role": "Leibwache", "when": "nachts"},
            ],
        },
    ).json()
    assert [n["role"] for n in laden["npcs"]] == ["Ladenbesitzerin", "Leibwache"]

    # ändern ersetzt die Liste; null lässt sie stehen
    res = client.patch(f"/api/locations/{tor['id']}", json={"name": "Nordtor", "npcs": None})
    assert len(res.json()["npcs"]) == 1
    res = client.patch(f"/api/locations/{laden['id']}", json={"npcs": [{"npc_id": hilde["id"]}]})
    assert res.json()["npcs"] == [
        {
            "npc_id": hilde["id"],
            "role": None,
            "count": 1,
            "when": None,
            "player_description": None,
            "dialogue": None,
        }
    ]

    # Volltextsuche findet Ortstexte der NSC
    hits = client.get(f"/api/campaigns/{cid}/search", params={"q": "Hellebarden"}).json()
    assert [h["title"] for h in hits] == ["Nordtor"]

    # NSC aus einer anderen Kampagne geht nicht
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    fremd = client.post(f"/api/campaigns/{other['id']}/npcs", json={"name": "Fremd"}).json()
    bad = client.patch(f"/api/locations/{tor['id']}", json={"npcs": [{"npc_id": fremd["id"]}]})
    assert bad.status_code in (404, 422)

    # Export/Import nimmt die Zuordnung mit
    data = client.get(f"/api/campaigns/{cid}/export", params={"format": "json"}).json()
    res = client.post(
        "/api/campaign-import",
        files={"file": ("k.json", json.dumps(data).encode(), "application/json")},
    )
    assert res.status_code == 201, res.text
    nid = res.json()["id"]
    locs = {loc["name"]: loc for loc in client.get(f"/api/campaigns/{nid}/locations").json()}
    npcs = {n["name"]: n for n in client.get(f"/api/campaigns/{nid}/npcs").json()}
    assert locs["Nordtor"]["npcs"][0]["npc_id"] == npcs["Stadtwache"]["id"]


def test_portrait_with_location_description(client, campaign):
    cid = campaign["id"]
    npc = client.post(
        f"/api/campaigns/{cid}/npcs",
        json={"name": "Hilde", "public_description": "Eine Händlerin", "secrets": "GEHEIM"},
    ).json()
    client.post(
        "/api/presentation",
        json={
            "mode": "portrait",
            "npc_id": npc["id"],
            "text": "Hinter der Theke zählt sie **Münzen**.",
        },
    )
    state = client.get("/api/player/state").json()
    assert state["portrait"]["description"] == "Hinter der Theke zählt sie Münzen."
    assert "GEHEIM" not in json.dumps(state)


def test_home_location_becomes_presence_entry(client, campaign):
    """Wohnort setzen (API, ältere Dateien) → Eintrag „wohnt hier“, ohne Doppelte."""
    cid = campaign["id"]
    tav = client.post(f"/api/campaigns/{cid}/locations", json={"name": "Taverne"}).json()
    markt = client.post(f"/api/campaigns/{cid}/locations", json={"name": "Markt"}).json()
    greta = client.post(
        f"/api/campaigns/{cid}/npcs", json={"name": "Greta", "home_location_id": tav["id"]}
    ).json()

    def entries(loc):
        return [
            (e["npc_id"], e["role"])
            for e in client.get(f"/api/locations/{loc['id']}").json()["npcs"]
        ]

    assert entries(tav) == [(greta["id"], "wohnt hier")]
    client.patch(f"/api/npcs/{greta['id']}", json={"home_location_id": tav["id"], "voice": "rau"})
    assert entries(tav) == [(greta["id"], "wohnt hier")]  # kein zweiter Eintrag
    # schon als Händlerin am Markt eingetragen → bleibt so
    client.patch(
        f"/api/locations/{markt['id']}",
        json={"npcs": [{"npc_id": greta["id"], "role": "Händlerin"}]},
    )
    client.patch(f"/api/npcs/{greta['id']}", json={"home_location_id": markt["id"]})
    assert entries(markt) == [(greta["id"], "Händlerin")]
