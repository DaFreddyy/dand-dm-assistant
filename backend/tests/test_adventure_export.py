"""Abenteuer-Export: Datei im Import-Format, Rundreise in eine andere Kampagne ohne Verluste."""

import json
import re
from pathlib import Path

EXAMPLE = Path(__file__).resolve().parents[2] / "docs" / "beispiel-abenteuer.json"


def _import(client, cid: int, data: dict) -> dict:
    r = client.post(f"/api/campaigns/{cid}/adventure-import", json=data)
    assert r.status_code == 200, r.text
    return r.json()


def test_export_roundtrip(client, campaign):
    cid = campaign["id"]
    data = json.loads(EXAMPLE.read_text(encoding="utf-8"))
    first = _import(client, cid, data)
    adv_id = first["adventure_id"]

    # gebaute Karte am Szenenort, ein Verweis auf eine Zufallstabelle und eine Vorlage-NPC-Werte
    scenes = client.get(f"/api/adventures/{adv_id}/scenes").json()
    m = client.post(
        f"/api/campaigns/{cid}/maps/built",
        json={"name": "Gruftkarte", "cols": 6, "rows": 4, "fill": "stone_floor"},
    ).json()
    client.post(f"/api/maps/{m['id']}/floors", json={"direction": "down", "name": "Keller"})
    client.patch(f"/api/scenes/{scenes[0]['id']}", json={"map_id": m["id"]})

    info = client.get(f"/api/adventures/{adv_id}/export-info").json()
    unlinked = [h["id"] for h in info["picks"]["handout"] if not h["linked"]]
    assert unlinked  # das Handout des Beispiels steht in keinem Text
    assert info["counts"]["scene"] == len(scenes) and info["image_maps"] == []
    res = client.get(
        f"/api/adventures/{adv_id}/export", params={"handouts": ",".join(map(str, unlinked))}
    )
    assert res.status_code == 200
    assert res.headers["content-disposition"].endswith('.json"')
    out = res.json()
    assert out["format"] == "dm-assistent/abenteuer" and out["version"] == 1
    assert out["adventure"]["title"] == data["adventure"]["title"]
    # keine IDs mehr in Verweisen
    text = json.dumps(out, ensure_ascii=False)
    assert not re.search(
        r"\[\[(npc|location|faction|scene|quest|handout|map|random_table):\d", text
    )
    gruft = next(x for x in out["maps"] if x["name"] == "Gruftkarte")
    assert gruft["cols"] == 6 and [f["name"] for f in gruft["floors"]] == ["Keller"]
    assert out["scenes"][0]["map"] == gruft["key"]

    # Rundreise: in eine neue Kampagne importieren – gleich viel, keine Warnungen
    other = client.post("/api/campaigns", json={"name": "Laptop"}).json()
    second = _import(client, other["id"], out)
    assert second["warnings"] == []
    for kind in ("factions", "locations", "npcs", "scenes", "quests", "handouts", "random_tables"):
        assert second["created"].get(kind) == first["created"].get(kind), kind
    assert second["created"]["maps"] == 2  # Karte + Keller
    a1 = client.get(f"/api/adventures/{adv_id}").json()
    a2 = client.get(f"/api/adventures/{second['adventure_id']}").json()
    for f in ("summary", "main_goal", "possible_outcomes"):
        assert (a1[f] is None) == (a2[f] is None), f
    s2 = client.get(f"/api/adventures/{second['adventure_id']}/scenes").json()
    assert [s["title"] for s in s2] == [s["title"] for s in scenes]
    assert sum(len(s["branches"]) for s in s2) == sum(len(s["branches"]) for s in scenes)
    assert sum(len(s["participants"]) for s in s2) == sum(len(s["participants"]) for s in scenes)


def test_export_404_for_deleted(client, campaign):
    adv = client.post(f"/api/campaigns/{campaign['id']}/adventures", json={"title": "Leer"}).json()
    out = client.get(f"/api/adventures/{adv['id']}/export").json()
    assert out["adventure"] == {"title": "Leer", "status": "planned"}
    assert "npcs" not in out
    client.delete(f"/api/adventures/{adv['id']}")
    assert client.get(f"/api/adventures/{adv['id']}/export").status_code == 404
