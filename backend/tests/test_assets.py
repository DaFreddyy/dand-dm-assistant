"""Eigene Grafiken für den Kartenbau: Ordner einlesen, Größe, sichere Auslieferung."""

from tests.conftest import make_png


def test_assets_folder_scan_and_files(client, settings, tmp_path):
    lib = client.get("/api/assets").json()
    root = settings.data_dir / "grafiken"
    assert lib["is_default"] and lib["exists"] and lib["assets"] == []
    assert (root / "LIESMICH.txt").exists()  # Anleitung im Standardordner
    assert lib["cell_px"] == 200

    (root / "Möbel").mkdir()
    (root / "Möbel" / "Tisch lang_2x1.png").write_bytes(make_png(50, 25))
    (root / "Teppich (3x2).webp").write_bytes(make_png(10, 10))  # Name gewinnt, Inhalt egal
    (root / "fass.png").write_bytes(make_png(400, 210))  # 2×1 Felder bei 200 px
    (root / "kaputt.png").write_bytes(b"kein Bild")
    (root / "notiz.txt").write_text("x")
    (root / ".versteckt").mkdir()
    (root / ".versteckt" / "a.png").write_bytes(make_png(10, 10))

    lib = client.get("/api/assets").json()
    got = {(a["category"], a["name"], a["w"], a["h"]) for a in lib["assets"]}
    assert got == {
        ("Eigene Grafiken", "fass", 2, 1),
        ("Eigene Grafiken", "Teppich", 3, 2),
        ("Möbel", "Tisch lang", 2, 1),
    }
    assert lib["assets"][-1]["category"] == "Möbel"  # Standardgruppe zuerst
    ids = {a["id"] for a in lib["assets"]}
    assert all(i.startswith("asset_") and len(i) == 22 for i in ids)
    # gültige Kennung für Layout-Gegenstände
    tisch = next(a for a in lib["assets"] if a["name"] == "Tisch lang")
    cid = client.post("/api/campaigns", json={"name": "K"}).json()["id"]
    m = client.post(
        f"/api/campaigns/{cid}/maps/built", json={"name": "Saal", "cols": 4, "rows": 4}
    ).json()
    lay = client.get(f"/api/maps/{m['id']}/layout").json()
    lay["data"]["objects"] = [{"id": "o1", "type": tisch["id"], "col": 1, "row": 1, "w": 2, "h": 1}]
    assert client.put(f"/api/maps/{m['id']}/layout", json=lay).status_code == 200

    # Datei ausliefern – nur Bilder im Ordner
    res = client.get(f"/api/assets/file/{tisch['path']}")
    assert res.status_code == 200 and res.headers["content-type"] == "image/png"
    assert client.get("/api/assets/file/notiz.txt").status_code == 404
    assert client.get("/api/assets/file/../dm.sqlite").status_code == 404
    assert client.get("/api/assets/file/..%2F..%2Fdm.sqlite").status_code == 404

    # Pixel je Feld und eigener Ordner
    lib = client.put("/api/assets/settings", json={"cell_px": 100}).json()
    assert lib["cell_px"] == 100
    assert next(a for a in lib["assets"] if a["name"] == "fass")["w"] == 4
    other = tmp_path / "tilesets"
    other.mkdir()
    (other / "baum.png").write_bytes(make_png(100, 100))
    lib = client.put("/api/assets/settings", json={"folder": str(other)}).json()
    assert not lib["is_default"] and [a["name"] for a in lib["assets"]] == ["baum"]
    assert lib["cell_px"] == 100  # bleibt
    assert client.put("/api/assets/settings", json={"folder": "/gibt/es/nicht"}).status_code == 422
    lib = client.put("/api/assets/settings", json={"folder": ""}).json()
    assert lib["is_default"]
