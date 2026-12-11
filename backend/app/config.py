"""Konfiguration. Alle Werte lassen sich per Umgebungsvariable mit Präfix DM_ setzen."""

import os
import sys
from functools import lru_cache
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

APP_NAME = "DM-Assistent"

try:
    APP_VERSION = version("dm-assistant")
except PackageNotFoundError:  # pragma: no cover
    APP_VERSION = "0.0.0"

# Als PyInstaller-exe gestartet? Dann liegen Frontend und Migrationen im entpackten Bundle.
FROZEN = bool(getattr(sys, "frozen", False))
REPO_ROOT = Path(__file__).resolve().parents[2]
BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", REPO_ROOT))
BACKEND_RES_DIR = BUNDLE_DIR if FROZEN else REPO_ROOT / "backend"  # alembic.ini + alembic/


def default_data_dir() -> Path:
    if not FROZEN:
        return REPO_ROOT / "data"
    # Installierte App: Benutzerdaten getrennt von der exe → Update = exe austauschen
    if sys.platform == "win32":
        base = Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming")
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return base / APP_NAME


def default_frontend_dist() -> Path:
    return BUNDLE_DIR / "frontend_dist" if FROZEN else REPO_ROOT / "frontend" / "dist"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="DM_")

    data_dir: Path = default_data_dir()
    frontend_dist: Path = default_frontend_dist()
    host: str = "127.0.0.1"  # nur lokal erreichbar – nie ändern
    port: int = 8765
    max_upload_mb: int = 200
    backups_to_keep: int = 10

    @property
    def db_path(self) -> Path:
        return self.data_dir / "dm.sqlite"

    @property
    def media_dir(self) -> Path:
        return self.data_dir / "media"

    @property
    def music_dir(self) -> Path:
        """Standard-Musikordner (Unterordner = Stimmungen). Abweichend wählbar in der App."""
        return self.data_dir / "musik"

    @property
    def monster_dir(self) -> Path:
        """Standardordner der Monster-Bibliothek (JSON-Dateien). Abweichend wählbar in der App."""
        return self.data_dir / "monster"

    @property
    def asset_dir(self) -> Path:
        """Standardordner eigener Grafiken für den Kartenbau. Abweichend wählbar in der App."""
        return self.data_dir / "grafiken"

    @property
    def backup_dir(self) -> Path:
        return self.data_dir / "backups"

    @property
    def log_path(self) -> Path:
        return self.data_dir / "dm-assistent.log"

    @property
    def db_url(self) -> str:
        return f"sqlite:///{self.db_path}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
