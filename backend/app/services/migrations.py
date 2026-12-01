"""Alembic-Migrationen beim Start automatisch anwenden – der DM muss nichts von Hand tun."""

from alembic import command
from alembic.config import Config

from app.config import BACKEND_RES_DIR, Settings


def alembic_config(settings: Settings) -> Config:
    cfg = Config(str(BACKEND_RES_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_RES_DIR / "alembic"))
    cfg.set_main_option("sqlalchemy.url", settings.db_url)
    return cfg


def upgrade_to_head(settings: Settings) -> None:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    command.upgrade(alembic_config(settings), "head")
