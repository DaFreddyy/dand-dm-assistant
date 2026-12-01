import sqlite3

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_campaign_crud_and_soft_delete(client):
    created = client.post("/api/campaigns", json={"name": "Phandelver"}).json()
    cid = created["id"]

    resp = client.patch(f"/api/campaigns/{cid}", json={"description": "Minen von Phandelver"})
    assert resp.json()["description"] == "Minen von Phandelver"

    assert [c["name"] for c in client.get("/api/campaigns").json()] == ["Phandelver"]

    assert client.delete(f"/api/campaigns/{cid}").status_code == 204
    assert client.get("/api/campaigns").json() == []
    assert client.get(f"/api/campaigns/{cid}").status_code == 404


def test_campaign_name_required(client):
    assert client.post("/api/campaigns", json={"name": ""}).status_code == 422


def test_sqlite_pragmas_and_backup_on_restart(settings: Settings):
    with TestClient(create_app(settings)) as c:
        c.post("/api/campaigns", json={"name": "A"})

    con = sqlite3.connect(settings.db_path)
    assert con.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
    con.close()

    # zweiter Start legt ein Backup an
    with TestClient(create_app(settings)) as c:
        assert c.get("/api/campaigns").json()[0]["name"] == "A"
    assert len(list(settings.backup_dir.glob("dm-*.sqlite"))) == 1
