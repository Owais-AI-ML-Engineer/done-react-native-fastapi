"""Creates the FastAPI app: one server, with every feature in its own folder."""

from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from sqlalchemy import text

from .core.config import Settings
from .core.database import Db, make_sessions
from .core.middleware import add_middleware
from .core.security import Vault
from .features.ai.gemini import Gemini
from .features.ai.router import router as ai
from .features.reminders.router import router as reminders
from .features.tasks.router import router as tasks
from .features.users.router import router as users


def create_app(settings: Settings | None = None, transport: httpx.AsyncBaseTransport | None = None) -> FastAPI:
    """Tests give their own settings, and a transport that stands in for Gemini."""
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(transport=transport) as client:
            app.state.settings = settings
            app.state.sessions = make_sessions(settings.database_url)
            app.state.vault = Vault(settings.keys_secret)
            app.state.gemini = Gemini(client)
            yield
            app.state.sessions.kw["bind"].dispose()

    app = FastAPI(title="Done", version="2.10.2", lifespan=lifespan)
    add_middleware(app)
    for router in (users, tasks, reminders, ai):
        app.include_router(router)

    @app.get("/health", tags=["health"])
    def health(db: Db):
        db.execute(text("select 1"))
        return {"status": "ok"}

    return app
