def _post(client, url, body):
    res = client.post(url, json=body)
    assert res.status_code == 201, res.text
    return res.json()


def test_timeline_orders_by_ingame_date(client, campaign):
    cid = campaign["id"]
    s1 = _post(
        client,
        f"/api/campaigns/{cid}/sessions",
        {"title": "Auftakt", "ingame_date": "1. Mirtul 1492"},
    )
    s2 = _post(client, f"/api/campaigns/{cid}/sessions", {"ingame_date": "3. Mirtul 1492"})
    i_own = _post(
        client,
        f"/api/campaigns/{cid}/interactions",
        {"summary": "Überfall am Weg", "session_id": s1["id"], "ingame_date": "2. Mirtul 1492"},
    )
    i_inherit = _post(
        client,
        f"/api/campaigns/{cid}/interactions",
        {"summary": "Gespräch mit [[npc:1|Sildar]]", "session_id": s2["id"]},
    )
    history = _post(
        client,
        f"/api/campaigns/{cid}/timeline-events",
        {"title": "Fall der Mine", "ingame_date": "Jahr 1000", "description": "Lange her"},
    )
    vague = _post(
        client,
        f"/api/campaigns/{cid}/timeline-events",
        {"title": "Prophezeiung", "ingame_date": "irgendwann"},
    )

    tl = client.get(f"/api/campaigns/{cid}/timeline").json()
    assert [(e["kind"], e["id"]) for e in tl] == [
        ("event", history["id"]),
        ("session", s1["id"]),
        ("interaction", i_own["id"]),
        ("session", s2["id"]),
        ("interaction", i_inherit["id"]),
        ("event", vague["id"]),
    ]
    inherited = tl[4]
    assert inherited["ingame_date"] == "3. Mirtul 1492" and inherited["date_inherited"] is True
    assert inherited["title"] == "Gespräch mit Sildar"  # Verweise als Klartext
    assert inherited["session_number"] == 2
    assert tl[-1]["sort_key"] is None
    assert tl[0]["text"] == "Lange her"


def test_timeline_events_crud_search_and_tag_filter(client, campaign):
    cid = campaign["id"]
    event = _post(
        client,
        f"/api/campaigns/{cid}/timeline-events",
        {"title": "Krönung von König Arn", "ingame_date": "5.6.1490"},
    )
    patched = client.patch(
        f"/api/timeline-events/{event['id']}", json={"description": "Fest in Neverwinter"}
    ).json()
    assert patched["description"] == "Fest in Neverwinter"
    assert (
        client.patch(f"/api/timeline-events/{event['id']}", json={"title": None})
        .json()["title"]
        .startswith("Krönung")
    )

    hits = client.get(f"/api/campaigns/{cid}/search", params={"q": "krönung"}).json()
    assert [(h["type"], h["id"]) for h in hits] == [("timeline_event", event["id"])]

    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    foreign = _post(client, f"/api/campaigns/{other['id']}/sessions", {})
    res = client.patch(f"/api/timeline-events/{event['id']}", json={"session_id": foreign["id"]})
    assert res.status_code == 422

    tag = _post(client, f"/api/campaigns/{cid}/tags", {"name": "Adel"})
    _post(client, f"/api/campaigns/{cid}/timeline-events", {"title": "Ohne Tag"})
    client.put(
        f"/api/campaigns/{cid}/entity-tags",
        params={"type": "timeline_event", "id": event["id"]},
        json={"tag_ids": [tag["id"]]},
    )
    filtered = client.get(f"/api/campaigns/{cid}/timeline", params={"tag_id": tag["id"]}).json()
    assert [e["id"] for e in filtered] == [event["id"]]

    client.delete(f"/api/timeline-events/{event['id']}")
    assert all(e["id"] != event["id"] for e in client.get(f"/api/campaigns/{cid}/timeline").json())
    assert len(client.get(f"/api/campaigns/{cid}/timeline-events").json()) == 1
    client.post(f"/api/timeline-events/{event['id']}/restore")
    assert len(client.get(f"/api/campaigns/{cid}/timeline-events").json()) == 2
