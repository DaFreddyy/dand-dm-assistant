"""Stimmungsmusik: Ordner einlesen, Tracks ausliefern, eigener Ordner, Stimmung an Szenen."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.services import music


def _touch(path: Path, data: bytes = b"ID3fake") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def test_default_folder_created_with_moods(client: TestClient, settings: Settings):
    lib = client.get("/api/music").json()
    assert lib["is_default"] is True
    assert lib["exists"] is True
    assert Path(lib["folder"]) == settings.music_dir
    names = [m["name"] for m in lib["moods"]]
    assert names[:4] == ["Kampf", "Bosskampf", "Taverne", "Stadt"]
    assert all(m["tracks"] == [] for m in lib["moods"])
    assert (settings.music_dir / music.README_NAME).is_file()


def test_scan_orders_moods_and_filters_files(client: TestClient, settings: Settings):
    client.get("/api/music")  # legt Standardordner an
    root = settings.music_dir
    _touch(root / "Kampf" / "02_Schwerter.mp3")
    _touch(root / "Kampf" / "01_Trommeln.OGG")
    _touch(root / "Kampf" / "Boss" / "Drache.opus")
    _touch(root / "Kampf" / "cover.jpg")
    _touch(root / "Kampf" / ".versteckt.mp3")
    _touch(root / "Meer" / "Wellen.flac")
    _touch(root / "lose.mp3")  # Dateien direkt im Musikordner gehören zu keiner Stimmung
    (root / ".git").mkdir()

    lib = client.get("/api/music").json()
    names = [m["name"] for m in lib["moods"]]
    assert names[0] == "Kampf" and names[-1] == "Meer" and ".git" not in names
    kampf = lib["moods"][0]["tracks"]
    assert [t["path"] for t in kampf] == [
        "Kampf/01_Trommeln.OGG",
        "Kampf/02_Schwerter.mp3",
        "Kampf/Boss/Drache.opus",
    ]
    assert kampf[0]["title"] == "01 Trommeln"


def test_track_served_with_range_and_traversal_blocked(
    client: TestClient, settings: Settings, tmp_path: Path
):
    client.get("/api/music")
    _touch(settings.music_dir / "Taverne" / "Laute & Bier.mp3", b"0123456789")
    _touch(tmp_path / "geheim.mp3", b"nope")
    _touch(settings.data_dir / "dm.txt.mp3", b"nope")

    r = client.get("/api/music/file/Taverne/Laute%20%26%20Bier.mp3")
    assert r.status_code == 200
    assert r.headers["content-type"] == "audio/mpeg"
    assert r.content == b"0123456789"

    r = client.get("/api/music/file/Taverne/Laute%20%26%20Bier.mp3", headers={"Range": "bytes=2-4"})
    assert r.status_code == 206
    assert r.content == b"234"

    for bad in ("../dm.txt.mp3", "..%2Fdm.txt.mp3", "Taverne/nicht-da.mp3", "LIESMICH.txt"):
        assert client.get(f"/api/music/file/{bad}").status_code == 404, bad
    assert music.resolve_track(settings.music_dir, str(tmp_path / "geheim.mp3")) is None


def test_custom_folder(client: TestClient, settings: Settings, tmp_path: Path):
    own = tmp_path / "Meine Musik"
    _touch(own / "Dungeon" / "Tropfen.wav")

    r = client.put("/api/music/settings", json={"folder": str(tmp_path / "gibt-es-nicht")})
    assert r.status_code == 422

    lib = client.put("/api/music/settings", json={"folder": f'"{own}"'}).json()
    assert lib["is_default"] is False
    assert lib["folder"] == str(own)
    assert [m["name"] for m in lib["moods"]] == ["Dungeon"]
    assert client.get("/api/music/file/Dungeon/Tropfen.wav").status_code == 200

    # bleibt nach Neustart erhalten (liegt im Datenordner)
    assert music.custom_folder(settings) == own

    lib = client.put("/api/music/settings", json={"folder": ""}).json()
    assert lib["is_default"] is True


def test_open_folder(client: TestClient, settings: Settings, monkeypatch):
    opened: list[Path] = []
    monkeypatch.setattr(music, "open_in_file_manager", opened.append)
    assert client.post("/api/music/open-folder").status_code == 204
    assert opened == [settings.music_dir]


def test_scene_music_mood(client: TestClient, campaign: dict):
    adv = client.post(f"/api/campaigns/{campaign['id']}/adventures", json={"title": "A"}).json()
    scene = client.post(
        f"/api/adventures/{adv['id']}/scenes", json={"title": "Schenke", "type": "social"}
    ).json()
    assert scene["music_mood"] is None

    scene = client.patch(f"/api/scenes/{scene['id']}", json={"music_mood": "Taverne"}).json()
    assert scene["music_mood"] == "Taverne"
    scene = client.patch(f"/api/scenes/{scene['id']}", json={"title": "Schenke 2"}).json()
    assert scene["music_mood"] == "Taverne"
    scene = client.patch(f"/api/scenes/{scene['id']}", json={"music_mood": None}).json()
    assert scene["music_mood"] is None
