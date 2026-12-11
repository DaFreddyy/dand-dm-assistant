"""Komplett-Export und Wiederherstellen auf einem anderen Gerät (z. B. Laptop)."""

import io
import json
import sqlite3
import zipfile
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.services.app_settings import read_app_settings, write_app_settings
from tests.conftest import make_png


def device(tmp_path: Path, name: str) -> Settings:
    return Settings(data_dir=tmp_path / name, frontend_dist=tmp_path / "no-frontend")


def export_from_old_device(tmp_path: Path, **params) -> bytes:
    settings = device(tmp_path, "pc")
    with TestClient(create_app(settings)) as c:
        cid = c.post("/api/campaigns", json={"name": "Helden der Grenzlande"}).json()["id"]
        media = c.post(
            f"/api/campaigns/{cid}/media",
            files={"file": ("p.png", make_png(40, 40), "image/png")},
            data={"kind": "portrait"},
        ).json()
        c.post(
            f"/api/campaigns/{cid}/npcs", json={"name": "Brann", "portrait_media_id": media["id"]}
        )
        (settings.data_dir / "musik" / "Kampf").mkdir(parents=True, exist_ok=True)
        (settings.data_dir / "musik" / "Kampf" / "trommeln.mp3").write_bytes(b"ID3 musik")
        (settings.data_dir / "monster").mkdir(exist_ok=True)
        (settings.data_dir / "monster" / "drachen.json").write_text('{"monsters": []}')
        (settings.data_dir / "grafiken" / "Möbel").mkdir(parents=True, exist_ok=True)
        (settings.data_dir / "grafiken" / "Möbel" / "tisch_2x1.png").write_bytes(make_png(40, 20))
        write_app_settings(
            settings, {"check_updates_on_start": True, "backup_folder": "C:/PC/OneDrive"}
        )
        info = c.get("/api/system/export-info").json()
        assert info["campaigns"] == 1 and info["media"]["files"] >= 1
        assert info["music"]["files"] == 1 and info["monsters"]["files"] >= 1
        assert info["assets"]["files"] == 1
        res = c.get("/api/export", params=params)
        assert res.status_code == 200
        assert "DM-Assistent-Komplett_" in res.headers["content-disposition"]
        return res.content


def test_export_contents(tmp_path):
    data = export_from_old_device(tmp_path)
    zf = zipfile.ZipFile(io.BytesIO(data))
    names = zf.namelist()
    manifest = json.loads(zf.read("manifest.json"))
    assert manifest["format"] == "dm-assistent/komplett" and manifest["campaigns"] == 1
    assert manifest["schema_revision"]
    assert "dm.sqlite" in names and "musik/Kampf/trommeln.mp3" in names
    assert "monster/drachen.json" in names
    assert "grafiken/Möbel/tisch_2x1.png" in names
    assert any(n.startswith("media/") for n in names)
    # gerätebezogene Pfade bleiben zu Hause
    assert json.loads(zf.read("einstellungen.json")) == {"check_updates_on_start": True}

    without = zipfile.ZipFile(
        io.BytesIO(
            export_from_old_device(tmp_path / "b", music=False, monsters=False, assets=False)
        )
    )
    assert not any(n.startswith(("musik/", "monster/", "grafiken/")) for n in without.namelist())


def test_restore_on_laptop(tmp_path):
    data = export_from_old_device(tmp_path)
    laptop = device(tmp_path, "laptop")
    with TestClient(create_app(laptop)) as c:
        c.post("/api/campaigns", json={"name": "Testrunde auf dem Laptop"})
        write_app_settings(laptop, {"backup_folder": "D:/Laptop/Backup"})
        check = c.post(
            "/api/system/restore/check",
            files={"file": ("sicherung.zip", data, "application/zip")},
        )
        assert check.status_code == 200, check.text
        out = check.json()
        assert out["campaigns"] == 1 and out["files"]["music"] == 1
        assert out["older_schema"] is False
        # noch nichts geändert
        assert [x["name"] for x in c.get("/api/campaigns").json()] == ["Testrunde auf dem Laptop"]

        done = c.post(f"/api/system/restore/{out['token']}")
        assert done.status_code == 200, done.text
        assert done.json()["files"]["music"] == 1

        campaigns = c.get("/api/campaigns").json()
        assert [x["name"] for x in campaigns] == ["Helden der Grenzlande"]
        npc = c.get(f"/api/campaigns/{campaigns[0]['id']}/npcs").json()[0]
        assert c.get(f"/api/media/{npc['portrait_media_id']}/original").status_code == 200
        assert (laptop.data_dir / "musik" / "Kampf" / "trommeln.mp3").read_bytes() == b"ID3 musik"
        assert (laptop.data_dir / "monster" / "drachen.json").exists()
        assert (laptop.data_dir / "grafiken" / "Möbel" / "tisch_2x1.png").exists()
        assert read_app_settings(laptop) == {
            "backup_folder": "D:/Laptop/Backup",
            "check_updates_on_start": True,
        }
        # vorher automatisch gesichert, Upload aufgeräumt
        assert list((laptop.data_dir / "backups").glob("dm-*-vor-wiederherstellen.sqlite"))
        assert not list((laptop.data_dir / "wiederherstellen").iterdir())
        # zweimal einspielen geht nicht
        assert c.post(f"/api/system/restore/{out['token']}").status_code == 422
        # Schreiben nach dem Tausch funktioniert
        assert c.post("/api/campaigns", json={"name": "Neu"}).status_code == 201


def zip_with(files: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for name, content in files.items():
            zf.writestr(name, content)
    return buf.getvalue()


def test_restore_rejects_bad_files(tmp_path, client):
    def check(content: bytes) -> str:
        res = client.post(
            "/api/system/restore/check", files={"file": ("x.zip", content, "application/zip")}
        )
        assert res.status_code == 422
        return res.json()["detail"]

    assert "kein ZIP" in check(b"kein zip")
    assert "fehlt die Datenbank" in check(zip_with({"media/a.png": b"x"}))
    assert "Unzulässiger Pfad" in check(zip_with({"dm.sqlite": b"x", "../boese.txt": b"x"}))
    assert "Unzulässiger Pfad" in check(zip_with({"dm.sqlite": b"x", "media\\..\\x.txt": b"x"}))
    assert "beschädigt" in check(zip_with({"dm.sqlite": b"keine datenbank"}))
    manifest = json.dumps({"format": "anders"}).encode()
    assert "keine Komplett-Sicherung" in check(
        zip_with({"dm.sqlite": b"x", "manifest.json": manifest})
    )

    # Sicherung aus einer neueren App-Version
    data = export_from_old_device(tmp_path)
    zf = zipfile.ZipFile(io.BytesIO(data))
    db_file = tmp_path / "neu.sqlite"
    db_file.write_bytes(zf.read("dm.sqlite"))
    con = sqlite3.connect(db_file)
    con.execute("UPDATE alembic_version SET version_num = 'zukunft123'")
    con.commit()
    con.close()
    newer = zip_with({"dm.sqlite": db_file.read_bytes()})
    assert "neueren Version" in check(newer)
    assert client.post("/api/system/restore/abc").status_code == 422
