import json
import os

import httpx
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import Settings
from app.core.database import make_sessions
from app.features.users import router as users_router
from app.main import create_app

# A database only for tests: every test empties it.
URL = os.environ.get("TEST_DATABASE_URL", "postgresql+psycopg://done:done@localhost:5432/done_test")
assert URL.rpartition("/")[2].endswith("_test"), "The tests empty the database, so its name must end with _test"


class FakeGemini:
    """Stands in for Gemini and remembers every request."""

    def __init__(self):
        self.requests: list[httpx.Request] = []
        self.answer = lambda request: httpx.Response(500)

    def __call__(self, request):
        self.requests.append(request)
        return self.answer(request)

    def calls(self):
        return [(r.headers["x-goog-api-key"], json.loads(r.content)["model"]) for r in self.requests]


@pytest.fixture(scope="session")
def database():
    config = Config("alembic.ini")
    config.attributes["url"] = URL
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    sessions = make_sessions(URL)
    yield sessions
    sessions.kw["bind"].dispose()


@pytest.fixture
def settings():
    return Settings(_env_file=None, database_url=URL, jwt_secret="j" * 40, keys_secret="k" * 40)


@pytest.fixture
def gemini():
    return FakeGemini()


@pytest.fixture
def emails(monkeypatch):
    sent = []
    monkeypatch.setattr(users_router, "send_email", lambda settings, to, subject, body: sent.append((to, body)))
    return sent


@pytest.fixture
def api(database, settings, gemini, emails):
    with database.begin() as db:
        db.execute(text("truncate users, sign_ups cascade"))
    with TestClient(create_app(settings, httpx.MockTransport(gemini))) as client:
        yield client


@pytest.fixture
def user(api):
    """Makes an account and returns the header of its login."""

    def make(email="a@test.com"):
        reply = api.post("/auth/signup", json={"email": email, "password": "secret123"})
        return {"Authorization": f"Bearer {reply.json()['session']['access_token']}"}

    return make
