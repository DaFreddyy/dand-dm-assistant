import pytest


@pytest.fixture
def world(client, campaign):
    cid = campaign["id"]
    post = lambda path, body: client.post(f"/api/campaigns/{cid}/{path}", json=body).json()  # noqa: E731
    return {
        "cid": cid,
        "thalia": post("pcs", {"name": "Thalia"}),
        "brom": post("pcs", {"name": "Brom"}),
        "gundren": post("npcs", {"name": "Gundren Felsensucher"}),
        "haendler": post("npcs", {"name": "Barthen", "title": "Händler"}),
    }


def test_session_numbering_and_attendance(client, world):
    cid = world["cid"]
    s1 = client.post(f"/api/campaigns/{cid}/sessions", json={"title": "Auftakt"}).json()
    s2 = client.post(
        f"/api/campaigns/{cid}/sessions", json={"pc_ids": [world["thalia"]["id"]]}
    ).json()
    assert (s1["number"], s2["number"]) == (1, 2)
    assert s2["pc_ids"] == [world["thalia"]["id"]]

    dup = client.post(f"/api/campaigns/{cid}/sessions", json={"number": 1})
    assert dup.status_code == 409

    patched = client.patch(
        f"/api/sessions/{s1['id']}",
        json={"pc_ids": [world["thalia"]["id"], world["brom"]["id"]], "ingame_date": "3. Mirtul"},
    ).json()
    assert len(patched["pc_ids"]) == 2
    listed = client.get(f"/api/campaigns/{cid}/sessions").json()
    assert [s["number"] for s in listed] == [2, 1]  # neueste zuerst


def test_quick_capture_with_attitude_and_thread(client, world):
    cid = world["cid"]
    s1 = client.post(f"/api/campaigns/{cid}/sessions", json={}).json()
    resp = client.post(
        f"/api/campaigns/{cid}/interactions",
        json={
            "session_id": s1["id"],
            "place": "Phandalin, Marktplatz",
            "whole_party": True,
            "summary": "Gruppe hat dem Händler geholfen, Rabatt erhalten",
            "npc_ids": [world["haendler"]["id"]],
            "attitude_changes": [
                {"npc_id": world["haendler"]["id"], "attitude": "friendly", "reason": "Hilfe"}
            ],
            "new_threads": [
                {
                    "kind": "promise",
                    "description": "Gruppe bringt Barthen Vorräte aus Neverwinter",
                    "npc_id": world["haendler"]["id"],
                }
            ],
        },
    )
    assert resp.status_code == 201
    interaction = resp.json()
    assert interaction["npc_ids"] == [world["haendler"]["id"]]

    current = client.get(f"/api/campaigns/{cid}/attitudes").json()
    assert [(a["npc_id"], a["pc_id"], a["attitude"]) for a in current] == [
        (world["haendler"]["id"], None, "friendly")
    ]
    assert current[0]["interaction_id"] == interaction["id"]

    threads = client.get(f"/api/campaigns/{cid}/threads?thread_status=open").json()
    assert threads[0]["origin_interaction_id"] == interaction["id"]


def test_quick_capture_is_atomic(client, world):
    cid = world["cid"]
    resp = client.post(
        f"/api/campaigns/{cid}/interactions",
        json={
            "summary": "kaputt",
            "attitude_changes": [{"npc_id": 99999, "attitude": "hostile"}],
        },
    )
    assert resp.status_code == 422
    assert client.get(f"/api/campaigns/{cid}/interactions").json() == []


def test_interaction_filters_and_order(client, world):
    cid = world["cid"]
    s1 = client.post(f"/api/campaigns/{cid}/sessions", json={}).json()
    s2 = client.post(f"/api/campaigns/{cid}/sessions", json={}).json()
    g, t, b = world["gundren"]["id"], world["thalia"]["id"], world["brom"]["id"]
    create = lambda **kw: client.post(f"/api/campaigns/{cid}/interactions", json=kw).json()  # noqa: E731
    create(session_id=s2["id"], summary="Später", npc_ids=[g], pc_ids=[t])
    create(session_id=s1["id"], summary="Erste Begegnung", npc_ids=[g], whole_party=True)
    create(session_id=s1["id"], summary="Nur Brom", pc_ids=[b])

    all_ = client.get(f"/api/campaigns/{cid}/interactions").json()
    assert [i["summary"] for i in all_] == ["Erste Begegnung", "Nur Brom", "Später"]

    with_gundren = client.get(f"/api/campaigns/{cid}/interactions?npc_id={g}").json()
    assert [i["summary"] for i in with_gundren] == ["Erste Begegnung", "Später"]

    # Thalia: eigene + Gruppenbegegnungen
    thalia = client.get(f"/api/campaigns/{cid}/interactions?pc_id={t}").json()
    assert [i["summary"] for i in thalia] == ["Erste Begegnung", "Später"]


def test_attitude_history_and_current_per_pc(client, world):
    cid, g, t = world["cid"], world["gundren"]["id"], world["thalia"]["id"]
    for att in ("neutral", "friendly", "allied"):
        client.post(f"/api/npcs/{g}/attitudes", json={"attitude": att})
    client.post(f"/api/npcs/{g}/attitudes", json={"attitude": "suspicious", "pc_id": t})

    history = client.get(f"/api/npcs/{g}/attitudes").json()
    assert [h["attitude"] for h in history] == ["suspicious", "allied", "friendly", "neutral"]

    current = client.get(f"/api/campaigns/{cid}/attitudes?npc_id={g}").json()
    assert {(a["pc_id"], a["attitude"]) for a in current} == {(None, "allied"), (t, "suspicious")}

    bad = client.post(f"/api/npcs/{g}/attitudes", json={"attitude": "verliebt"})
    assert bad.status_code == 422


def test_thread_lifecycle(client, world):
    cid = world["cid"]
    thread = client.post(
        f"/api/campaigns/{cid}/threads",
        json={
            "kind": "debt",
            "description": "Brom schuldet Gundren 50 GM",
            "pc_id": world["brom"]["id"],
        },
    ).json()
    client.patch(f"/api/threads/{thread['id']}", json={"status": "resolved"})
    assert client.get(f"/api/campaigns/{cid}/threads?thread_status=open").json() == []
    assert len(client.get(f"/api/campaigns/{cid}/threads").json()) == 1


def test_mentions_backlinks_and_search(client, world):
    cid, g = world["cid"], world["gundren"]["id"]
    text = f"Sucht seinen Bruder. Vertraut [[npc:{g}|Gundren]] blind."
    client.patch(f"/api/pcs/{world['thalia']['id']}", json={"backstory": text})
    client.post(
        f"/api/campaigns/{cid}/interactions",
        json={"summary": f"[[npc:{g}|Gundren]] engagiert die Gruppe als Eskorte"},
    )

    links = client.get(f"/api/campaigns/{cid}/backlinks?type=npc&id={g}").json()
    assert {(b["type"], b["title"]) for b in links} == {
        ("pc", "Thalia"),
        ("interaction", "Gundren engagiert die Gruppe als Eskorte"),
    }

    # Verweistypen mit Unterstrich zählen auch (Zufallstabelle)
    table = client.post(f"/api/campaigns/{cid}/random-tables", json={"name": "Gerüchte"}).json()
    client.patch(
        f"/api/pcs/{world['thalia']['id']}",
        json={"backstory": f"{text} Kennt [[random_table:{table['id']}|die Gerüchte]]."},
    )
    rt = client.get(f"/api/campaigns/{cid}/backlinks?type=random_table&id={table['id']}").json()
    assert [b["title"] for b in rt] == ["Thalia"]

    # Präfix- und umlautunabhängige Suche, Titeltreffer zuerst
    hits = client.get(f"/api/campaigns/{cid}/search?q=gund").json()
    assert hits[0]["title"] == "Gundren Felsensucher"
    assert client.get(f"/api/campaigns/{cid}/search?q=handler").json()[0]["title"] == "Barthen"
    only_npcs = client.get(f"/api/campaigns/{cid}/search?q=gund&types=npc").json()
    assert {h["type"] for h in only_npcs} == {"npc"}

    # Link entfernen → Backlink weg; Löschen → aus Suche weg
    client.patch(f"/api/pcs/{world['thalia']['id']}", json={"backstory": "nichts"})
    links = client.get(f"/api/campaigns/{cid}/backlinks?type=npc&id={g}").json()
    assert [b["type"] for b in links] == ["interaction"]
    client.delete(f"/api/npcs/{world['haendler']['id']}")
    assert client.get(f"/api/campaigns/{cid}/search?q=barthen").json() == []
    client.post(f"/api/npcs/{world['haendler']['id']}/restore")
    assert len(client.get(f"/api/campaigns/{cid}/search?q=barthen").json()) == 1


def test_search_survives_weird_input(client, world):
    cid = world["cid"]
    for q in ['"', "AND OR NOT", "*", "(", "-x", "äöü"]:
        assert client.get(f"/api/campaigns/{cid}/search", params={"q": q}).status_code == 200


def test_index_rebuilt_on_startup(settings):
    from fastapi.testclient import TestClient

    from app.main import create_app

    with TestClient(create_app(settings)) as c:
        cid = c.post("/api/campaigns", json={"name": "K"}).json()["id"]
        c.post(f"/api/campaigns/{cid}/npcs", json={"name": "Nezznar"})
    with TestClient(create_app(settings)) as c:
        assert c.get(f"/api/campaigns/{cid}/search?q=nezz").json()[0]["title"] == "Nezznar"


def test_rule_refs(client, world):
    cid, g = world["cid"], world["gundren"]["id"]
    text = (
        "Fällt bei Treffern [[regel:srd521:condition/prone|Liegend]] um. "
        "Siehe [[regel:zustand/vergiftet|Vergiftet]] und [[npc:"
        f"{g}|Gundren]]; nochmal [[regel:srd521:condition/prone|liegend]]."
    )
    client.patch(
        f"/api/npcs/{g}",
        json={"dm_notes": text, "secrets": "[[regel:srd521:spell/fireball|Feuerball]]"},
    )
    refs = client.get(f"/api/campaigns/{cid}/rule-refs?type=npc&id={g}").json()
    assert [(r["ref"], r["label"]) for r in refs] == [
        ("srd521:spell/fireball", "Feuerball"),
        ("srd521:condition/prone", "Liegend"),
        ("zustand/vergiftet", "Vergiftet"),
    ]
    assert refs[0]["field"] == "secrets"
    # Regelverweise sind keine Backlinks, der Anzeigename ist aber durchsuchbar
    assert client.get(f"/api/campaigns/{cid}/search?q=feuerball").json()[0]["id"] == g
    assert client.get(f"/api/campaigns/{cid}/rule-refs?type=npc&id=9999").status_code == 404
    client.delete(f"/api/npcs/{g}")
    assert client.get(f"/api/campaigns/{cid}/rule-refs?type=npc&id={g}").status_code == 404
