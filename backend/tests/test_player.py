"""Spieleransicht v2: Porträts, Vorlesetexte, Handouts, Quests – nie DM-Daten."""

import pytest

from app.routers.player import reset_presentation
from tests.conftest import make_png


@pytest.fixture(autouse=True)
def _blank_presentation():
    reset_presentation()
    yield
    reset_presentation()


def _upload(client, cid: int, kind: str = "portrait", color: str = "red") -> dict:
    return client.post(
        f"/api/campaigns/{cid}/media",
        files={"file": ("bild.png", make_png(200, 300, color), "image/png")},
        data={"kind": kind},
    ).json()


def _state(client) -> dict:
    return client.get("/api/player/state").json()


def _assert_no_secret(client) -> None:
    raw = client.get("/api/player/state").text
    assert "GEHEIM" not in raw


def test_npc_portrait_without_dm_data(client, campaign):
    cid = campaign["id"]
    media = _upload(client, cid)
    npc = client.post(
        f"/api/campaigns/{cid}/npcs",
        json={
            "name": "Glasstab",
            "portrait_media_id": media["id"],
            "secrets": "GEHEIM: Er ist der Drahtzieher",
            "dm_notes": "GEHEIM",
            "public_description": "Ein Magier in schwarzer Robe ([[npc:1|siehe Notizen]])",
        },
    ).json()

    client.post("/api/presentation", json={"mode": "portrait", "npc_id": npc["id"]})
    state = _state(client)
    assert state["mode"] == "portrait"
    # unbekannt, nicht generisch, ohne öffentlichen Namen → kein echter Name
    assert state["portrait"]["name"] == "Unbekannte Gestalt"
    assert "Glasstab" not in client.get("/api/player/state").text
    assert state["portrait"]["description"] == "Ein Magier in schwarzer Robe (siehe Notizen)"
    assert state["portrait"]["has_image"] is True
    _assert_no_secret(client)

    img = client.get("/api/player/image")
    assert img.status_code == 200
    assert img.headers["content-type"] == "image/png"

    client.patch(f"/api/npcs/{npc['id']}", json={"public_name": "Der Mann in Schwarz"})
    assert _state(client)["portrait"]["name"] == "Der Mann in Schwarz"
    client.patch(f"/api/npcs/{npc['id']}", json={"public_name": None, "known_to_players": True})
    assert _state(client)["portrait"]["name"] == "Glasstab"

    # NPC gelöscht → Schwarzbild, Bild nicht mehr abrufbar
    client.delete(f"/api/npcs/{npc['id']}")
    assert _state(client)["mode"] == "blank"
    assert client.get("/api/player/image").status_code == 404


def test_pc_portrait_and_missing_image(client, campaign):
    cid = campaign["id"]
    pc = client.post(
        f"/api/campaigns/{cid}/pcs", json={"name": "Thalia", "secrets": "GEHEIM"}
    ).json()
    client.post("/api/presentation", json={"mode": "portrait", "pc_id": pc["id"]})
    state = _state(client)
    assert state["portrait"] == {"name": "Thalia", "description": None, "has_image": False}
    assert client.get("/api/player/image").status_code == 404
    _assert_no_secret(client)


def test_read_aloud_from_location_and_free_text(client, campaign):
    cid = campaign["id"]
    loc = client.post(
        f"/api/campaigns/{cid}/locations",
        json={
            "name": "Taverne",
            "read_aloud": "Rauch hängt unter der Decke. [[regel:srd521:condition/prone|Liegend]]",
            "dm_notes": "GEHEIM",
        },
    ).json()
    client.post("/api/presentation", json={"mode": "read_aloud", "location_id": loc["id"]})
    state = _state(client)
    assert state["read_aloud"] == {
        "title": "Taverne",
        "text": "Rauch hängt unter der Decke. Liegend",
    }
    _assert_no_secret(client)

    client.post(
        "/api/presentation", json={"mode": "read_aloud", "text": "Ein Donnern.", "title": "Sturm"}
    )
    assert _state(client)["read_aloud"] == {"title": "Sturm", "text": "Ein Donnern."}

    empty = client.post(f"/api/campaigns/{cid}/locations", json={"name": "Leer"}).json()
    r = client.post("/api/presentation", json={"mode": "read_aloud", "location_id": empty["id"]})
    assert r.status_code == 422
    assert client.post("/api/presentation", json={"mode": "read_aloud"}).status_code == 422


def test_handout_crud_and_presentation(client, campaign):
    cid = campaign["id"]
    media = _upload(client, cid, kind="handout", color="blue")
    created = client.post(
        f"/api/campaigns/{cid}/handouts",
        json={"title": "Brief", "text": "Treffpunkt um Mitternacht", "dm_notes": "GEHEIM"},
    )
    assert created.status_code == 201
    hid = created.json()["id"]
    assert client.patch(f"/api/handouts/{hid}", json={"media_id": media["id"]}).status_code == 200
    assert [h["title"] for h in client.get(f"/api/campaigns/{cid}/handouts").json()] == ["Brief"]
    # Volltextsuche kennt Handouts
    hits = client.get(f"/api/campaigns/{cid}/search", params={"q": "Mitternacht"}).json()
    assert any(h["type"] == "handout" for h in hits)

    client.post("/api/presentation", json={"mode": "handout", "handout_id": hid})
    state = _state(client)
    assert state["handout"] == {
        "title": "Brief",
        "text": "Treffpunkt um Mitternacht",
        "has_image": True,
    }
    _assert_no_secret(client)
    assert client.get("/api/player/image").status_code == 200

    client.delete(f"/api/handouts/{hid}")
    assert client.get(f"/api/campaigns/{cid}/handouts").json() == []
    assert _state(client)["mode"] == "blank"
    client.post(f"/api/handouts/{hid}/restore")
    assert _state(client)["mode"] == "handout"


def test_handout_rejects_foreign_media(client, campaign):
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()
    media = _upload(client, other["id"])
    r = client.post(
        f"/api/campaigns/{campaign['id']}/handouts",
        json={"title": "X", "media_id": media["id"]},
    )
    assert r.status_code == 422


def test_quests_only_active_and_player_text(client, campaign):
    cid = campaign["id"]
    post = lambda body: client.post(f"/api/campaigns/{cid}/quests", json=body).json()  # noqa: E731
    post({"title": "Nebenbei", "type": "side", "status": "active"})
    post(
        {
            "title": "Rettet Gundren",
            "type": "main",
            "status": "active",
            "description": "GEHEIM: Er ist schon tot",
            "dm_notes": "GEHEIM",
            "player_description": "Findet den Zwerg",
        }
    )
    planned = post({"title": "Später", "status": "open"})
    post({"title": "Erledigt", "status": "completed"})

    client.post("/api/presentation", json={"mode": "quests", "campaign_id": cid})
    quests = _state(client)["quests"]
    assert [q["title"] for q in quests] == ["Rettet Gundren", "Nebenbei"]
    assert quests[0]["text"] == "Findet den Zwerg"
    assert quests[1]["text"] is None
    _assert_no_secret(client)

    # einzelne Quest gezielt senden (auch wenn noch nicht aktiv)
    client.post("/api/presentation", json={"mode": "quests", "quest_id": planned["id"]})
    assert [q["title"] for q in _state(client)["quests"]] == ["Später"]
    assert client.post("/api/presentation", json={"mode": "quests"}).status_code == 422


def test_presentation_target_for_dm(client, campaign):
    assert client.get("/api/presentation").json()["mode"] == "blank"
    client.post("/api/presentation", json={"mode": "quests", "campaign_id": campaign["id"]})
    target = client.get("/api/presentation").json()
    assert target["mode"] == "quests"
    assert target["campaign_id"] == campaign["id"]
    client.post("/api/presentation", json={"mode": "blank"})
    target = client.get("/api/presentation").json()
    assert target["mode"] == "blank" and target["campaign_id"] is None
    assert target["version"] == 2


def test_missing_targets(client, campaign):
    assert client.post("/api/presentation", json={"mode": "portrait"}).status_code == 422
    assert client.post("/api/presentation", json={"mode": "handout"}).status_code == 422
    r = client.post("/api/presentation", json={"mode": "portrait", "npc_id": 999})
    assert r.status_code == 404
    assert _state(client)["mode"] == "blank"
