"""Backup zusätzlich in einen eigenen Ordner (OneDrive, USB …) – 4.4c."""

from pathlib import Path

from app.config import Settings
from app.services.backup import run_backup


def test_set_and_clear_backup_folder(client, tmp_path: Path):
    folder = tmp_path / "OneDrive"
    folder.mkdir()
    r = client.put("/api/system/settings", json={"backup_folder": f'  "{folder}" '})
    assert r.status_code == 200
    assert r.json()["backup_folder"] == str(folder)
    assert r.json()["backup_folder_reachable"] is True
    # Startprüfung bleibt unberührt
    assert r.json()["check_updates_on_start"] is False

    r = client.put("/api/system/settings", json={"backup_folder": ""})
    assert (r.json()["backup_folder"], r.json()["backup_folder_reachable"]) == (None, None)


def test_rejects_bad_folders(client, tmp_path: Path):
    for value, text in [
        ("relativ/ordner", "vollständigen Pfad"),
        (str(tmp_path / "gibtsnicht"), "nicht gefunden"),
    ]:
        r = client.put("/api/system/settings", json={"backup_folder": value})
        assert r.status_code == 422 and text in r.json()["detail"]


def test_backup_copies_and_rotates(client, settings: Settings, campaign, tmp_path: Path):
    folder = tmp_path / "usb"
    folder.mkdir()
    client.put("/api/system/settings", json={"backup_folder": str(folder)})
    for i in range(settings.backups_to_keep + 2):
        (folder / f"dm-20200101-00000{i}-alt.sqlite").write_bytes(b"x")
    (folder / "anderes.txt").write_text("bleibt")

    r = client.post("/api/system/backup").json()
    assert r["file"].endswith("-manuell.sqlite") and r["external_error"] is None
    copy = Path(r["external"])
    assert copy.parent == folder and copy.read_bytes()[:15] == b"SQLite format 3"
    backups = sorted(folder.glob("dm-*.sqlite"))
    assert len(backups) == settings.backups_to_keep and backups[-1] == copy
    assert (folder / "anderes.txt").exists()


def test_session_close_also_copies(client, settings: Settings, campaign, tmp_path: Path):
    folder = tmp_path / "nas"
    folder.mkdir()
    client.put("/api/system/settings", json={"backup_folder": str(folder)})
    s = client.post(f"/api/campaigns/{campaign['id']}/sessions", json={}).json()
    r = client.post(f"/api/sessions/{s['id']}/close", json={"played_scene_ids": []})
    assert r.status_code == 200
    assert [p.name for p in folder.glob("dm-*.sqlite")] == [r.json()["backup_file"]]


def test_missing_folder_never_breaks_backup(client, settings: Settings, campaign, tmp_path: Path):
    stick = tmp_path / "stick"
    stick.mkdir()
    client.put("/api/system/settings", json={"backup_folder": str(stick)})
    stick.rmdir()  # Stick abgezogen
    assert client.get("/api/system/settings").json()["backup_folder_reachable"] is False
    result = run_backup(settings, "start")
    assert result.file is not None and result.file.exists()
    assert result.external is None and "nicht erreichbar" in result.external_error
