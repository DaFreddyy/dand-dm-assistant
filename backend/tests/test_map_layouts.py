"""Kartenbau: gebaute Karten anlegen, speichern, kopieren und gefiltert an Spieler geben."""

import io
import json
from pathlib import Path

import pytest
from PIL import Image

from tests.test_combat import start, table  # noqa: F401 (Fixture)


def build(client, cid: int, **kw) -> dict:
    body = {"name": "Taverne", "cols": 6, "rows": 4, **kw}
    r = client.post(f"/api/campaigns/{cid}/maps/built", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def layout(client, map_id: int) -> dict:
    return client.get(f"/api/maps/{map_id}/layout").json()


def save(client, map_id: int, body: dict):
    return client.put(f"/api/maps/{map_id}/layout", json=body)


def test_create_built_map_has_grid_and_size(client, campaign):
    m = build(client, campaign["id"], fill="stone_floor")
    assert m["media_id"] is None
    assert m["has_layout"] is True
    assert (m["kind"], m["grid_size_px"], m["show_grid"]) == ("battlemap", 70, True)
    assert (m["width"], m["height"]) == (6 * 70, 4 * 70)
    assert m["fog_enabled"] is False
    lay = layout(client, m["id"])
    assert (lay["cols"], lay["rows"], lay["revision"]) == (6, 4, 1)
    assert lay["data"]["palette"] == ["stone_floor"]
    assert lay["data"]["terrain"] == [0] * 24
    # erscheint in der Kartenliste
    names = [x["name"] for x in client.get(f"/api/campaigns/{campaign['id']}/maps").json()]
    assert "Taverne" in names


def test_save_layout_increments_revision_and_detects_conflicts(client, campaign):
    m = build(client, campaign["id"])
    data = {
        "palette": ["grass", "water_shallow"],
        "terrain": [0] * 20 + [1] * 4,
        "walls": [{"id": "w1", "x1": 0, "y1": 0, "x2": 6, "y2": 0, "kind": "wall"}],
        "objects": [{"id": "o1", "type": "tree_oak", "col": 2, "row": 1, "w": 2, "h": 2}],
        "labels": [{"id": "l1", "col": 1, "row": 1, "text": "Brunnen", "dm_only": False}],
    }
    r = save(client, m["id"], {"cols": 6, "rows": 4, "data": data, "revision": 1})
    assert r.status_code == 200, r.text
    assert r.json()["revision"] == 2
    assert layout(client, m["id"])["data"]["objects"][0]["type"] == "tree_oak"

    # zweites Fenster mit altem Stand → Konflikt, nichts überschrieben
    r = save(client, m["id"], {"cols": 6, "rows": 4, "data": {}, "revision": 1})
    assert r.status_code == 409
    assert layout(client, m["id"])["revision"] == 2

    # Größe ändern
    r = save(client, m["id"], {"cols": 8, "rows": 5, "data": {}, "revision": 2})
    assert r.status_code == 200
    assert client.get(f"/api/maps/{m['id']}").json()["width"] == 8 * 70


def test_layout_validation(client, campaign):
    m = build(client, campaign["id"])

    def bad(data: dict, cols: int = 6, rows: int = 4):
        r = save(client, m["id"], {"cols": cols, "rows": rows, "data": data, "revision": 1})
        assert r.status_code == 422, r.text

    bad({"palette": ["grass"], "terrain": [0] * 5})  # falsche Länge
    bad({"palette": ["grass"], "terrain": [1] * 24})  # unbekannter Index
    bad({"palette": ["Gras!"], "terrain": []})  # ungültiger Name
    bad({"walls": [{"id": "w", "x1": 0, "y1": 0, "x2": 3, "y2": 1}]})  # schief
    bad({"walls": [{"id": "w", "x1": 0, "y1": 0, "x2": 9, "y2": 0}]})  # außerhalb
    bad({"walls": [{"id": "w", "x1": 0, "y1": 0, "x2": 1, "y2": 0, "kind": "laser"}]})
    bad({}, cols=151)
    r = client.post(
        f"/api/campaigns/{campaign['id']}/maps/built", json={"name": "X", "cols": 0, "rows": 3}
    )
    assert r.status_code == 422
    # Bildkarten haben kein Layout
    assert client.get("/api/maps/9999/layout").status_code == 404


def test_grid_of_built_map_cannot_be_changed(client, campaign):
    m = build(client, campaign["id"])
    r = client.patch(
        f"/api/maps/{m['id']}", json={"grid_size_px": 30, "grid_offset_x": 5, "name": "Neu"}
    )
    assert r.json()["grid_size_px"] == 70
    assert r.json()["grid_offset_x"] == 0
    assert r.json()["name"] == "Neu"


def test_duplicate_built_map(client, campaign):
    m = build(client, campaign["id"], fill="grass")
    client.post(f"/api/maps/{m['id']}/reveals", json={"x1": 0, "y1": 0, "x2": 1, "y2": 1})
    copy = client.post(f"/api/maps/{m['id']}/duplicate").json()
    assert copy["id"] != m["id"]
    assert copy["name"] == "Taverne (Kopie)"
    assert copy["reveals"] == []
    assert layout(client, copy["id"])["data"]["palette"] == ["grass"]
    # Kopie ist unabhängig
    save(client, copy["id"], {"cols": 6, "rows": 4, "data": {}, "revision": 1})
    assert layout(client, m["id"])["data"]["palette"] == ["grass"]


def test_delete_and_restore_built_map(client, campaign):
    m = build(client, campaign["id"])
    assert client.delete(f"/api/maps/{m['id']}").status_code == 204
    assert client.get(f"/api/maps/{m['id']}").status_code == 404
    assert client.post(f"/api/maps/{m['id']}/restore").status_code == 200
    assert layout(client, m["id"])["cols"] == 6


def _secret_layout() -> dict:
    return {
        "palette": ["stone_floor"],
        "terrain": [0] * 24,
        "walls": [
            {"id": "w1", "x1": 0, "y1": 2, "x2": 6, "y2": 2, "kind": "wall"},
            {"id": "g1", "x1": 3, "y1": 0, "x2": 3, "y2": 1, "kind": "secret_door"},
            {"id": "d1", "x1": 1, "y1": 0, "x2": 1, "y2": 1, "kind": "door_locked"},
        ],
        "objects": [
            {"id": "o1", "type": "chest", "col": 0, "row": 0, "label": "Gold 300"},
            {"id": "o2", "type": "trap", "col": 1, "row": 0, "hidden": True},
            {"id": "o3", "type": "barrel", "col": 5, "row": 3},
        ],
        "labels": [
            {"id": "l1", "col": 0, "row": 0, "text": "Geheimgang", "dm_only": True},
            {"id": "l2", "col": 0, "row": 1, "text": "Schankraum", "dm_only": False},
        ],
    }


def test_player_layout_hides_dm_details(client, table):
    m = build(client, table["cid"])
    save(client, m["id"], {"cols": 6, "rows": 4, "data": _secret_layout(), "revision": 1})
    combat = start(client, table)
    client.patch(f"/api/combats/{combat['id']}", json={"map_id": m["id"]})
    client.post("/api/presentation", json={"mode": "battle", "campaign_id": table["cid"]})

    state = client.get("/api/player/state")
    battle_map = state.json()["battle"]["map"]
    lay = battle_map["layout"]["data"]
    assert {w["kind"] for w in lay["walls"]} == {"wall", "door"}  # Geheimtür = Wand
    assert [o["type"] for o in lay["objects"]] == ["chest", "barrel"]
    assert all(o["label"] is None for o in lay["objects"])
    assert [lb["text"] for lb in lay["labels"]] == ["Schankraum"]
    for secret in ("secret_door", "door_locked", "Geheimgang", "trap", "Gold 300"):
        assert secret not in state.text

    # Kartenbild für Spieler: schwarzer Hintergrund in Kartengröße
    img = client.get("/api/player/map-image")
    assert img.status_code == 200
    with Image.open(io.BytesIO(img.content)) as im:
        assert im.size == (6 * 70, 4 * 70)
        assert im.getpixel((10, 10)) == (0, 0, 0)


def test_player_layout_respects_fog(client, table):
    m = build(client, table["cid"])
    save(client, m["id"], {"cols": 6, "rows": 4, "data": _secret_layout(), "revision": 1})
    client.patch(f"/api/maps/{m['id']}", json={"fog_enabled": True})
    # linke Hälfte, obere zwei Zeilen aufdecken (Felder 0–2 × 0–1)
    client.post(f"/api/maps/{m['id']}/reveals", json={"x1": 0, "y1": 0, "x2": 0.5, "y2": 0.5})
    combat = start(client, table)
    client.patch(f"/api/combats/{combat['id']}", json={"map_id": m["id"]})
    client.post("/api/presentation", json={"mode": "battle", "campaign_id": table["cid"]})

    lay = client.get("/api/player/state").json()["battle"]["map"]["layout"]["data"]
    terrain = lay["terrain"]
    visible = {i for i, t in enumerate(terrain) if t != -1}
    assert visible == {0, 1, 2, 6, 7, 8}
    # Barrel unten rechts ist verdeckt, Truhe oben links sichtbar
    assert [o["type"] for o in lay["objects"]] == ["chest"]
    # Wand y=2 grenzt an aufgedeckte Felder nur für x 0..3; Geheimtür bei x=3 ist sichtbar
    bottom = sorted((w["x1"], w["x2"]) for w in lay["walls"] if w["y1"] == w["y2"] == 2)
    assert bottom == [(0, 1), (1, 2), (2, 3)]
    assert any(w["x1"] == w["x2"] == 3 and w["kind"] == "wall" for w in lay["walls"])

    # neue Aufdeckung → neue Bildversion
    v1 = client.get("/api/player/state").json()["battle"]["map"]["image_version"]
    client.post(f"/api/maps/{m['id']}/reveals", json={"x1": 0.5, "y1": 0.5, "x2": 1, "y2": 1})
    v2 = client.get("/api/player/state").json()["battle"]["map"]["image_version"]
    assert v1 != v2


def test_built_map_tokens_visible_with_fog(client, table):
    """Figurensichtbarkeit rechnet bei gebauten Karten mit der Layoutgröße."""
    m = build(client, table["cid"])
    client.patch(f"/api/maps/{m['id']}", json={"fog_enabled": True})
    client.post(f"/api/maps/{m['id']}/reveals", json={"x1": 0, "y1": 0, "x2": 0.5, "y2": 1})
    combat = start(client, table)
    client.patch(f"/api/combats/{combat['id']}", json={"map_id": m["id"]})
    goblins = [c for c in combat["combatants"] if c["name"].startswith("Goblin")]
    client.patch(f"/api/combatants/{goblins[0]['id']}", json={"col": 1, "row": 1})
    client.patch(f"/api/combatants/{goblins[1]['id']}", json={"col": 5, "row": 1})
    client.post("/api/presentation", json={"mode": "battle", "campaign_id": table["cid"]})
    names = [t["name"] for t in client.get("/api/player/state").json()["battle"]["tokens"]]
    assert len([n for n in names if n.startswith("Goblin")]) == 1


def test_export_import_keeps_layout(client, campaign):
    m = build(client, campaign["id"], fill="grass")
    zipped = client.get(f"/api/campaigns/{campaign['id']}/export").content
    r = client.post("/api/campaign-import", files={"file": ("k.zip", zipped, "application/zip")})
    assert r.status_code == 201, r.text
    new_cid = r.json()["id"]
    maps = client.get(f"/api/campaigns/{new_cid}/maps").json()
    assert len(maps) == 1 and maps[0]["id"] != m["id"]
    assert maps[0]["has_layout"] is True
    assert layout(client, maps[0]["id"])["data"]["palette"] == ["grass"]


# ------------------------------------------------------------------ Bausteine


def _stamp(name: str, campaign_id: int | None) -> dict:
    return {
        "name": name,
        "campaign_id": campaign_id,
        "cols": 3,
        "rows": 2,
        "data": {
            "palette": ["grass"],
            "terrain": [0, 0, 0, -1, -1, -1],
            "walls": [{"id": "w", "x1": 0, "y1": 2, "x2": 3, "y2": 2}],
            "objects": [{"id": "o", "type": "campfire", "col": 1, "row": 0}],
        },
    }


def test_stamps_global_and_per_campaign(client, campaign):
    cid = campaign["id"]
    other = client.post("/api/campaigns", json={"name": "Andere"}).json()["id"]
    g = client.post("/api/map-stamps", json=_stamp("Lagerfeuer", None))
    assert g.status_code == 201, g.text
    own = client.post("/api/map-stamps", json=_stamp("Altar", cid)).json()
    client.post("/api/map-stamps", json=_stamp("Fremd", other))
    names = [s["name"] for s in client.get("/api/map-stamps", params={"campaign_id": cid}).json()]
    assert names == ["Altar", "Lagerfeuer"]
    assert [s["name"] for s in client.get("/api/map-stamps").json()] == ["Lagerfeuer"]
    stamp = client.get("/api/map-stamps", params={"campaign_id": cid}).json()[0]
    assert stamp["data"]["objects"][0]["type"] == "campfire"

    r = client.patch(f"/api/map-stamps/{own['id']}", json={"name": "Altarraum"})
    assert r.json()["name"] == "Altarraum"
    assert client.delete(f"/api/map-stamps/{own['id']}").status_code == 204
    assert len(client.get("/api/map-stamps", params={"campaign_id": cid}).json()) == 1
    assert client.post(f"/api/map-stamps/{own['id']}/restore").status_code == 200


def test_stamp_validation(client, campaign):
    bad = _stamp("X", campaign["id"])
    bad["cols"] = 41
    assert client.post("/api/map-stamps", json=bad).status_code == 422
    bad = _stamp("X", campaign["id"])
    bad["data"]["terrain"] = [0]
    assert client.post("/api/map-stamps", json=bad).status_code == 422
    assert client.post("/api/map-stamps", json=_stamp("X", 9999)).status_code == 404


def test_reveal_cells_merges_and_skips_visible(client, campaign):
    from app.services.fog import merge_cells

    # Rechteck 3×2 + Einzelfeld → zwei Rechtecke
    cells = {(c, r) for c in range(1, 4) for r in range(0, 2)} | {(5, 3)}
    assert sorted(merge_cells(cells)) == [(1, 0, 3, 1), (5, 3, 5, 3)]
    # L-Form: unterschiedliche Läufe werden nicht vermischt, alles abgedeckt
    l_form = {(0, 0), (0, 1), (1, 1)}
    covered = {
        (c, r)
        for c0, r0, c1, r1 in merge_cells(l_form)
        for c in range(c0, c1 + 1)
        for r in range(r0, r1 + 1)
    }
    assert covered == l_form

    m = build(client, campaign["id"], fill="stone_floor")
    client.patch(f"/api/maps/{m['id']}", json={"fog_enabled": True, "vision_auto": True})
    out = client.post(
        f"/api/maps/{m['id']}/reveals/cells",
        json={
            "cols": 6,
            "rows": 4,
            "cells": [[1, 0], [2, 0], [3, 0], [1, 1], [2, 1], [3, 1], [9, 9]],
        },
    )
    assert out.status_code == 201, out.text
    assert len(out.json()) == 1
    r = out.json()[0]
    assert (r["x1"], r["y1"], r["x2"], r["y2"]) == (1 / 6, 0, 4 / 6, 0.5)
    # schon sichtbar → nichts Neues
    again = client.post(
        f"/api/maps/{m['id']}/reveals/cells", json={"cols": 6, "rows": 4, "cells": [[2, 1]]}
    )
    assert again.json() == []
    got = client.get(f"/api/maps/{m['id']}").json()
    assert got["vision_auto"] is True
    assert len(got["reveals"]) == 1


def test_layout_light_ambient_and_object_light(client, campaign):
    m = build(client, campaign["id"])
    assert layout(client, m["id"])["data"]["ambient"] == "bright"
    data = {
        "ambient": "dark",
        "objects": [{"id": "o1", "type": "campfire", "col": 2, "row": 1, "light_m": 9}],
    }
    r = save(client, m["id"], {"cols": 6, "rows": 4, "data": data, "revision": 1})
    assert r.status_code == 200, r.text
    lay = layout(client, m["id"])["data"]
    assert lay["ambient"] == "dark"
    assert lay["objects"][0]["light_m"] == 9
    bad = {"cols": 6, "rows": 4, "data": {"ambient": "twilight"}, "revision": 2}
    assert save(client, m["id"], bad).status_code == 422


def test_builtin_map_templates_are_valid_layouts(client, campaign):
    """Alle Kartenvorlagen des Frontends (Fixture: `pnpm templates:export`) sind gültig."""
    fixture = Path(__file__).parent / "fixtures" / "map_templates.json"
    templates = json.loads(fixture.read_text(encoding="utf-8"))
    assert templates
    for key, lay in templates.items():
        m = build(client, campaign["id"])
        body = {"cols": lay["cols"], "rows": lay["rows"], "data": lay["data"], "revision": 1}
        r = save(client, m["id"], body)
        assert r.status_code == 200, f"{key}: {r.text}"


def test_floors_create_list_and_player_view_per_level(client, table):
    base = build(client, table["cid"])
    assert [f["level"] for f in client.get(f"/api/maps/{base['id']}/floors").json()] == [0]
    up = client.post(f"/api/maps/{base['id']}/floors", json={"direction": "up", "name": "OG"})
    assert up.status_code == 201, up.text
    assert (up.json()["building_id"], up.json()["level"]) == (base["id"], 1)
    # vom Obergeschoss aus noch eins darunter: Keller unter dem Erdgeschoss
    down = client.post(
        f"/api/maps/{up.json()['id']}/floors", json={"direction": "down", "name": "Keller"}
    ).json()
    assert (down["building_id"], down["level"]) == (base["id"], -1)
    floors = client.get(f"/api/maps/{down['id']}/floors").json()
    assert [(f["name"], f["level"]) for f in floors] == [("OG", 1), ("Taverne", 0), ("Keller", -1)]
    lay = client.get(f"/api/maps/{down['id']}/layout").json()
    assert (lay["cols"], lay["rows"]) == (6, 4)

    # Kampf: Figuren je Stockwerk; Spieler sehen nur die Ebene der gezeigten Karte
    combat = start(client, table)
    client.patch(f"/api/combats/{combat['id']}", json={"map_id": base["id"]})
    goblins = [c for c in combat["combatants"] if c["name"].startswith("Goblin")]
    client.patch(f"/api/combatants/{goblins[0]['id']}", json={"col": 1, "row": 1})
    r = client.patch(f"/api/combatants/{goblins[1]['id']}", json={"col": 2, "row": 1, "level": 1})
    assert next(c for c in r.json()["combatants"] if c["id"] == goblins[1]["id"])["level"] == 1
    client.post("/api/presentation", json={"mode": "battle", "campaign_id": table["cid"]})

    def goblins_shown():
        tokens = client.get("/api/player/state").json()["battle"]["tokens"]
        return len([t for t in tokens if t["name"].startswith("Goblin")])

    assert goblins_shown() == 1
    client.patch(f"/api/combats/{combat['id']}", json={"map_id": up.json()["id"]})
    assert goblins_shown() == 1
    assert (
        client.patch(f"/api/combatants/{goblins[1]['id']}", json={"level": 30}).status_code == 422
    )


def test_player_view_sees_across_floors(client, table):
    """Durch eine Galerie: das DM-Frontend meldet, wen ein SC auf der Nachbarebene sieht."""
    base = build(client, table["cid"])
    up = client.post(
        f"/api/maps/{base['id']}/floors", json={"direction": "up", "name": "OG"}
    ).json()
    combat = start(client, table)
    client.patch(f"/api/combats/{combat['id']}", json={"map_id": up["id"]})
    goblins = [c for c in combat["combatants"] if c["name"].startswith("Goblin")]
    client.patch(f"/api/combatants/{goblins[0]['id']}", json={"col": 1, "row": 1, "level": 0})
    client.patch(f"/api/combatants/{goblins[1]['id']}", json={"col": 2, "row": 1, "level": 0})
    client.post("/api/presentation", json={"mode": "battle", "campaign_id": table["cid"]})

    def shown():
        tokens = client.get("/api/player/state").json()["battle"]["tokens"]
        return {t["id"]: t["level_label"] for t in tokens if t["name"].startswith("Goblin")}

    assert shown() == {}
    r = client.patch(
        f"/api/combats/{combat['id']}",
        json={"player_across": [goblins[0]["id"], goblins[0]["id"], 99999]},
    )
    assert r.json()["player_across"] == [goblins[0]["id"]]  # fremde und doppelte raus
    assert shown() == {goblins[0]["id"]: "↓ EG"}
    # verborgene bleiben verborgen, null ändert nichts
    client.patch(f"/api/combatants/{goblins[0]['id']}", json={"hidden": True})
    assert shown() == {}
    client.patch(f"/api/combatants/{goblins[0]['id']}", json={"hidden": False})
    client.patch(f"/api/combats/{combat['id']}", json={"player_across": None})
    assert shown() == {goblins[0]["id"]: "↓ EG"}
    # zwei Ebenen weg zählt nicht
    client.patch(f"/api/combatants/{goblins[0]['id']}", json={"level": -1})
    assert shown() == {}


def test_overlay_layout_on_image_map(client, campaign):
    """Layout über einer Bildkarte: leer, so groß wie das Raster; Nebel folgt dem Bildraster."""
    from tests.test_battlemap import upload_map

    cid = campaign["id"]
    built = build(client, cid)
    assert client.post(f"/api/maps/{built['id']}/layout").status_code == 409
    no_grid = upload_map(client, cid, grid=None)
    assert client.post(f"/api/maps/{no_grid['id']}/layout").status_code == 422

    m = upload_map(client, cid, grid=50)
    client.patch(f"/api/maps/{m['id']}", json={"grid_offset_x": 20})
    w, h = m["width"], m["height"]
    r = client.post(f"/api/maps/{m['id']}/layout")
    assert r.status_code == 201, r.text
    lay = r.json()
    assert (lay["cols"], lay["rows"]) == ((w - 20) // 50, h // 50)
    assert set(lay["data"]["terrain"]) == {-1}
    out = client.get(f"/api/maps/{m['id']}").json()
    assert out["has_layout"] is True and out["media_id"] == m["media_id"]
    assert (out["width"], out["height"]) == (w, h)  # Bildgröße bleibt maßgeblich
    # Raster liegt jetzt fest
    client.patch(f"/api/maps/{m['id']}", json={"grid_size_px": 60, "grid_offset_x": 0})
    out = client.get(f"/api/maps/{m['id']}").json()
    assert (out["grid_size_px"], out["grid_offset_x"]) == (50, 20)
    assert client.post(f"/api/maps/{m['id']}/layout").status_code == 409

    # Felder aufdecken: Rechteck in Bildkoordinaten (Versatz + Feldgröße)
    cols, rows = lay["cols"], lay["rows"]
    rev = client.post(
        f"/api/maps/{m['id']}/reveals/cells", json={"cols": cols, "rows": rows, "cells": [[0, 0]]}
    ).json()
    assert len(rev) == 1
    assert rev[0]["x1"] == pytest.approx(20 / w) and rev[0]["x2"] == pytest.approx(70 / w)
    assert rev[0]["y1"] == 0 and rev[0]["y2"] == pytest.approx(50 / h)
