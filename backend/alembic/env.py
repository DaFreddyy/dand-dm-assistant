from alembic import context
from sqlalchemy import create_engine, event

from app.config import get_settings
from app.db import _set_pragmas
from app.models import Base

config = context.config
target_metadata = Base.metadata


def _include_name(name, type_, _parent_names) -> bool:
    # FTS5-Suchindex (inkl. Schattentabellen) wird von Hand verwaltet
    return not (type_ == "table" and name and name.startswith("search_index"))


def _url() -> str:
    return config.get_main_option("sqlalchemy.url") or get_settings().db_url


def run_migrations_offline() -> None:
    context.configure(
        url=_url(),
        target_metadata=target_metadata,
        render_as_batch=True,
        include_name=_include_name,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    get_settings().data_dir.mkdir(parents=True, exist_ok=True)
    engine = create_engine(_url())
    event.listen(engine, "connect", _set_pragmas)
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=True,  # SQLite kann ALTER TABLE nur eingeschränkt
            include_name=_include_name,
        )
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
