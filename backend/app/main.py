"""FastAPI-App. Liefert die API unter /api und – falls gebaut – das Frontend unter /."""

from contextlib import asynccontextmanager
from importlib.metadata import PackageNotFoundError, version

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import Settings, get_settings
from app.db import get_session, init_engine
from app.routers import (
    adventures,
    campaign_io,
    campaigns,
    characters,
    combat,
    graph,
    handouts,
    media,
    memory,
    music,
    player,
    rules,
    search,
    stat_templates,
    system,
    tags,
    timeline,
    world,
)
from app.schemas import Health
from app.services import indexing
from app.services.backup import backup_database
from app.services.migrations import upgrade_to_head

try:
    APP_VERSION = version("dm-assistant")
except PackageNotFoundError:  # pragma: no cover
    APP_VERSION = "0.0.0"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        backup_database(settings, "start")
        upgrade_to_head(settings)
        init_engine(settings)
        for db in get_session():
            indexing.rebuild_all(db)
        yield

    app = FastAPI(title="DM-Assistent (5E-kompatibel)", version=APP_VERSION, lifespan=lifespan)
    app.dependency_overrides[get_settings] = lambda: settings

    @app.get("/api/health", response_model=Health, tags=["system"])
    def health() -> Health:
        return Health(status="ok", version=APP_VERSION)

    app.include_router(campaigns.router)
    app.include_router(campaign_io.router)
    app.include_router(media.router)
    app.include_router(characters.router)
    app.include_router(memory.router)
    app.include_router(world.router)
    app.include_router(adventures.router)
    app.include_router(player.router)
    app.include_router(combat.router)
    app.include_router(handouts.router)
    app.include_router(rules.router)
    app.include_router(search.router)
    app.include_router(stat_templates.router)
    app.include_router(tags.router)
    app.include_router(timeline.router)
    app.include_router(graph.router)
    app.include_router(music.router)
    app.include_router(system.router)

    _mount_frontend(app, settings)
    return app


def _mount_frontend(app: FastAPI, settings: Settings) -> None:
    dist = settings.frontend_dist
    index = dist / "index.html"
    if not index.exists():
        return
    if (dist / "assets").exists():
        app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path.startswith("api/"):
            raise HTTPException(404)
        candidate = (dist / path).resolve()
        if path and candidate.is_file() and candidate.is_relative_to(dist.resolve()):
            return FileResponse(candidate)
        return FileResponse(index)  # Client-Routing (z. B. /npcs/42)
