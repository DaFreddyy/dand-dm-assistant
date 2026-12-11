"""Updates: GitHub-Abfrage (gemockt), Versionsvergleich, Installation, Einstellungen."""

import hashlib
import io
import json
import socket
import ssl
import urllib.error
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import APP_VERSION, Settings
from app.services import updates

EXE_BYTES = b"MZ neue exe " * 1000
ASSET_URL = "https://example.invalid/DM-Assistent.exe"
SHA_URL = "https://example.invalid/DM-Assistent.exe.sha256"


class FakeResponse(io.BytesIO):
    def __init__(self, data: bytes) -> None:
        super().__init__(data)
        self.headers = {"Content-Length": str(len(data))}

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


def release_json(version: str, *, with_assets: bool = True) -> bytes:
    assets = (
        [
            {"name": "DM-Assistent.exe", "browser_download_url": ASSET_URL},
            {"name": "DM-Assistent.exe.sha256", "browser_download_url": SHA_URL},
        ]
        if with_assets
        else []
    )
    return json.dumps(
        {
            "tag_name": f"v{version}",
            "body": "## Neu\n- Updates per Knopf",
            "published_at": "2026-12-02T10:00:00Z",
            "html_url": f"https://github.com/DaFreddyy/dand-dm-assistant/releases/tag/v{version}",
            "assets": assets,
        }
    ).encode()


def bump(version: str, delta: int) -> str:
    major, minor, *_ = (list(updates.parse_version(version)) + [0, 0])[:3]
    return f"{major}.{minor + delta}.0"


@pytest.fixture(autouse=True)
def _reset():
    updates.reset_state()
    yield
    updates.wait_for_worker()
    updates.reset_state()
    updates.set_exit_handler(None)


def mock_urlopen(monkeypatch, routes: dict[str, bytes | Exception]) -> list[str]:
    calls: list[str] = []

    def fake(req, timeout=None, context=None):
        url = req.full_url if hasattr(req, "full_url") else req
        calls.append(url)
        assert timeout is not None, "ohne Timeout würde die App hängen"
        result = routes[url]
        if isinstance(result, Exception):
            raise result
        return FakeResponse(result)

    monkeypatch.setattr(updates.urllib.request, "urlopen", fake)
    return calls


def test_parse_and_compare_versions():
    assert updates.parse_version("v0.8.0") == (0, 8)
    assert updates.parse_version("0.8") == updates.parse_version("0.8.0")
    assert updates.is_newer("0.10.0", "0.9.3")
    assert not updates.is_newer("0.8.0", "0.8.0")
    assert not updates.is_newer("v0.7.9", "0.8.0")
    assert updates.is_newer("1.0.0-beta", "0.9")


def test_newer_version_found(client: TestClient, monkeypatch):
    newer = bump(APP_VERSION, 1)
    calls = mock_urlopen(monkeypatch, {updates.LATEST_API_URL: release_json(newer)})
    info = client.get("/api/system/update").json()
    assert calls == [updates.LATEST_API_URL]
    assert info["current"] == APP_VERSION
    assert info["latest"] == newer
    assert info["newer"] is True
    assert info["notes"].startswith("## Neu")
    assert info["asset_url"] == ASSET_URL and info["sha256_url"] == SHA_URL
    assert info["error"] is None
    # im Test läuft keine exe → kein Knopf-Update, aber verständlicher Hinweis
    assert info["can_install"] is False
    assert "exe" in info["install_hint"]


@pytest.mark.parametrize("delta", [0, -1])
def test_same_or_older_version(client: TestClient, monkeypatch, delta: int):
    latest = APP_VERSION if delta == 0 else bump(APP_VERSION, -1)
    mock_urlopen(monkeypatch, {updates.LATEST_API_URL: release_json(latest)})
    info = client.get("/api/system/update").json()
    assert info["newer"] is False
    assert info["can_install"] is False


def test_certificate_fallback_and_retry(client: TestClient, monkeypatch):
    """Frisches Windows: Python kennt die Stammzertifikate noch nicht → zweiter Versuch mit
    certifi. Eine Zeitüberschreitung wird einmal wiederholt."""
    import ssl

    contexts = []
    answers = [
        urllib.error.URLError(ssl.SSLCertVerificationError("CERTIFICATE_VERIFY_FAILED")),
        FakeResponse(release_json(APP_VERSION)),
    ]

    def fake(req, timeout=None, context=None):
        contexts.append(context)
        result = answers.pop(0)
        if isinstance(result, Exception):
            raise result
        return result

    monkeypatch.setattr(updates.urllib.request, "urlopen", fake)
    assert client.get("/api/system/update").json()["error"] is None
    assert contexts[0] is None and contexts[1] is not None  # zweiter mit certifi

    answers[:] = [TimeoutError(), FakeResponse(release_json(APP_VERSION))]
    contexts.clear()
    assert client.get("/api/system/update").json()["error"] is None
    assert contexts == [None, None]


@pytest.mark.parametrize(
    ("error", "reason"),
    [
        (urllib.error.URLError(TimeoutError("timed out")), "Zeitüberschreitung"),
        (urllib.error.URLError(socket.gaierror(11001, "getaddrinfo failed")), "DNS"),
        (urllib.error.URLError(ConnectionResetError(10054, "reset")), "Firewall"),
        (
            urllib.error.URLError(ssl.SSLCertVerificationError("CERTIFICATE_VERIFY_FAILED")),
            "Zertifikat",
        ),
    ],
)
def test_offline_message_names_reason(client: TestClient, monkeypatch, error, reason):
    mock_urlopen(monkeypatch, {updates.LATEST_API_URL: error})
    info = client.get("/api/system/update").json()
    assert "offline" in info["error"] and reason in info["error"]


@pytest.mark.parametrize(
    ("error", "text"),
    [
        (urllib.error.URLError("no route"), "offline"),
        (TimeoutError(), "offline"),
        (urllib.error.HTTPError(updates.LATEST_API_URL, 403, "rate", {}, None), "später"),
        (urllib.error.HTTPError(updates.LATEST_API_URL, 404, "none", {}, None), "noch keine"),
    ],
)
def test_offline_or_github_error_is_friendly(client: TestClient, monkeypatch, error, text):
    mock_urlopen(monkeypatch, {updates.LATEST_API_URL: error})
    r = client.get("/api/system/update")
    assert r.status_code == 200
    info = r.json()
    assert text in info["error"]
    assert info["latest"] is None and info["newer"] is False
    assert info["release_url"] == updates.RELEASES_PAGE_URL


def test_install_requires_frozen_exe(client: TestClient, monkeypatch):
    calls = mock_urlopen(monkeypatch, {})
    r = client.post("/api/system/update/install")
    assert r.status_code == 409
    assert "exe" in r.json()["detail"]
    assert calls == []  # kein Netzzugriff, wenn ohnehin nicht installierbar


@pytest.fixture
def frozen_exe(tmp_path: Path, monkeypatch) -> Path:
    exe = tmp_path / "app" / "DM-Assistent.exe"
    exe.parent.mkdir()
    exe.write_bytes(b"MZ alte exe")
    monkeypatch.setattr(updates, "exe_path", lambda: exe)
    monkeypatch.setattr(updates, "IS_WINDOWS", True)
    return exe


def test_install_downloads_verifies_and_restarts(
    client: TestClient, settings: Settings, monkeypatch, frozen_exe: Path, tmp_path: Path
):
    newer = bump(APP_VERSION, 1)
    digest = hashlib.sha256(EXE_BYTES).hexdigest()
    mock_urlopen(
        monkeypatch,
        {
            updates.LATEST_API_URL: release_json(newer),
            SHA_URL: f"{digest.upper()}  DM-Assistent.exe\n".encode(),
            ASSET_URL: EXE_BYTES,
        },
    )
    launched: list[Path] = []
    monkeypatch.setattr(updates, "_launch_helper", launched.append)
    monkeypatch.setattr(updates.tempfile, "gettempdir", lambda: str(tmp_path))
    exits: list[bool] = []
    updates.set_exit_handler(lambda: exits.append(True))
    monkeypatch.setattr(updates.threading, "Timer", lambda _s, fn: type("T", (), {"start": fn}))

    info = client.get("/api/system/update").json()
    assert info["can_install"] is True and info["install_hint"] is None

    r = client.post("/api/system/update/install")
    assert r.status_code == 202
    assert r.json()["version"] == newer
    updates.wait_for_worker()

    progress = client.get("/api/system/update/progress").json()
    assert progress["phase"] == "restarting", progress
    assert progress["received"] == len(EXE_BYTES) == progress["total"]
    new = frozen_exe.with_name("DM-Assistent.new.exe")
    assert new.read_bytes() == EXE_BYTES
    assert frozen_exe.read_bytes() == b"MZ alte exe"  # laufende exe nie direkt überschreiben
    assert list(settings.backup_dir.glob("dm-*-update.sqlite"))
    assert len(launched) == 1
    script = launched[0].read_text(encoding="utf-8")
    assert str(frozen_exe) in script and str(new) in script
    assert "DM-Assistent.old.exe" in script and "tasklist" in script
    assert exits == [True]


def test_install_rejects_wrong_checksum(
    client: TestClient, settings: Settings, monkeypatch, frozen_exe: Path
):
    mock_urlopen(
        monkeypatch,
        {
            updates.LATEST_API_URL: release_json(bump(APP_VERSION, 1)),
            SHA_URL: ("0" * 64).encode(),
            ASSET_URL: EXE_BYTES,
        },
    )
    launched: list[Path] = []
    monkeypatch.setattr(updates, "_launch_helper", launched.append)
    updates.set_exit_handler(lambda: pytest.fail("App darf sich nicht beenden"))

    assert client.post("/api/system/update/install").status_code == 202
    updates.wait_for_worker()
    progress = client.get("/api/system/update/progress").json()
    assert progress["phase"] == "error"
    assert "Prüfsumme" in progress["message"]
    assert launched == []
    assert sorted(p.name for p in frozen_exe.parent.iterdir()) == ["DM-Assistent.exe"]
    assert not list(settings.backup_dir.glob("dm-*-update.sqlite"))


def test_install_refuses_when_up_to_date_or_assets_missing(
    client: TestClient, monkeypatch, frozen_exe: Path
):
    mock_urlopen(monkeypatch, {updates.LATEST_API_URL: release_json(APP_VERSION)})
    r = client.post("/api/system/update/install")
    assert r.status_code == 409 and "neueste" in r.json()["detail"]

    mock_urlopen(
        monkeypatch,
        {updates.LATEST_API_URL: release_json(bump(APP_VERSION, 1), with_assets=False)},
    )
    info = client.get("/api/system/update").json()
    assert info["newer"] is True and info["can_install"] is False
    assert "Prüfsumme" in info["install_hint"]
    assert client.post("/api/system/update/install").status_code == 409


def test_install_offline_returns_502(client: TestClient, monkeypatch, frozen_exe: Path):
    mock_urlopen(monkeypatch, {updates.LATEST_API_URL: urllib.error.URLError("offline")})
    r = client.post("/api/system/update/install")
    assert r.status_code == 502
    assert "offline" in r.json()["detail"]


def test_install_blocked_when_folder_not_writable(
    client: TestClient, monkeypatch, frozen_exe: Path
):
    monkeypatch.setattr(updates, "folder_writable", lambda _p: False)
    mock_urlopen(monkeypatch, {updates.LATEST_API_URL: release_json(bump(APP_VERSION, 1))})
    info = client.get("/api/system/update").json()
    assert info["can_install"] is False
    assert "nicht beschreibbar" in info["install_hint"]
    assert client.post("/api/system/update/install").status_code == 409


def test_helper_script_waits_swaps_and_restarts(tmp_path: Path):
    exe = tmp_path / "DM-Assistent.exe"
    script = updates.helper_script(
        exe, exe.with_name("DM-Assistent.new.exe"), exe.with_name("DM-Assistent.old.exe"), [11, 7]
    )
    assert '"PID eq 11"' in script and '"PID eq 7"' in script
    assert script.index('move /Y "%EXE%" "%OLD%"') < script.index('move /Y "%NEW%" "%EXE%"')
    assert 'start "" "%EXE%"' in script
    assert "timeout" not in script  # bricht ohne Konsole ab
    assert script.endswith("\r\n")


def test_helper_script_starts_new_exe_with_fresh_environment(tmp_path: Path):
    """Ohne Reset sucht die neue exe die DLLs im gelöschten _MEI-Ordner der alten."""
    exe = tmp_path / "DM-Assistent.exe"
    script = updates.helper_script(
        exe, exe.with_name("DM-Assistent.new.exe"), exe.with_name("DM-Assistent.old.exe"), [11]
    )
    reset = script.index('set "PYINSTALLER_RESET_ENVIRONMENT=1"')
    assert reset < script.index('start "" "%EXE%"')
    for name in updates.PYI_ENV_VARS:
        assert f'set "{name}="' in script


def test_fresh_environment_drops_pyinstaller_vars():
    env = {"PATH": "C:\\Windows", "_MEIPASS2": "C:\\Temp\\_MEI1", "_PYI_ARCHIVE_FILE": "x"}
    clean = updates.fresh_environment(env)
    assert clean == {"PATH": "C:\\Windows", "PYINSTALLER_RESET_ENVIRONMENT": "1"}
    assert "_MEIPASS2" in env  # Original bleibt unverändert


def test_cleanup_leftovers(tmp_path: Path):
    exe = tmp_path / "DM-Assistent.exe"
    for name in ("DM-Assistent.exe", "DM-Assistent.old.exe", "DM-Assistent.new.exe.part"):
        (tmp_path / name).write_bytes(b"x")
    updates.cleanup_leftovers(exe)
    assert [p.name for p in tmp_path.iterdir()] == ["DM-Assistent.exe"]


def test_app_settings_roundtrip(client: TestClient, settings: Settings):
    assert client.get("/api/system/settings").json()["check_updates_on_start"] is False
    r = client.put("/api/system/settings", json={"check_updates_on_start": True})
    assert r.json()["check_updates_on_start"] is True
    stored = json.loads((settings.data_dir / "einstellungen.json").read_text(encoding="utf-8"))
    assert stored["check_updates_on_start"] is True
    # unbekannte Schlüssel bleiben erhalten, leeres Update ändert nichts
    updates.write_app_settings(settings, {"spaeter": 1})
    assert client.put("/api/system/settings", json={}).json()["check_updates_on_start"] is True
    assert updates.read_app_settings(settings)["spaeter"] == 1


def test_open_release_page(client: TestClient, monkeypatch):
    opened: list[str] = []
    monkeypatch.setattr(
        "app.routers.system.webbrowser.open", lambda url: opened.append(url) or True
    )
    assert client.post("/api/system/update/open-page").status_code == 204
    assert opened == [updates.RELEASES_PAGE_URL]
