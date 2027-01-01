import re
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import Settings
from app.main import create_app


def test_health(api):
    assert api.get("/health").json() == {"status": "ok"}


def test_every_feature_needs_a_login(api):
    calls = [("POST", "/tasks/sync"), ("GET", "/reminders?now=2027-01-01T00:00"), ("DELETE", "/users/me"),
             ("GET", "/users/me/api-keys"), ("PUT", "/users/me/api-keys")]
    for method, path in calls:
        for headers in ({}, {"Authorization": "Bearer nonsense"}):
            assert api.request(method, path, json={}, headers=headers).status_code == 401, path


def test_invalid_input_is_not_repeated(api):
    reply = api.post("/auth/login", json={"password": "topsecret"})
    assert reply.status_code == 422 and "topsecret" not in reply.text


def test_a_huge_request_is_refused(api):
    assert api.post("/ai/tasks", content=b"x", headers={"Content-Length": "99999999"}).status_code == 413


def test_without_database_the_app_gets_a_readable_answer(settings):
    settings.database_url = "postgresql+psycopg://done@127.0.0.1:1/none_test"
    with TestClient(create_app(settings, httpx.MockTransport(lambda r: None))) as client:
        reply = client.get("/health")
    assert (reply.status_code, reply.json()["code"]) == (503, "unavailable")


@pytest.mark.parametrize("given", ["postgres", "postgresql", "postgresql+psycopg"])
def test_addresses_of_hosting_services_work(given):
    settings = Settings(_env_file=None, database_url=f"{given}://a:b@host/done?sslmode=require",
                        jwt_secret="j" * 40, keys_secret="k" * 40)
    assert settings.database_url == "postgresql+psycopg://a:b@host/done?sslmode=require"
    assert settings.database_url_unpooled == ""


def test_every_table_is_closed_to_other_ways_in(api, database):
    with database.begin() as db:
        open_tables = "select tablename from pg_tables where schemaname = 'public' and not rowsecurity"
        assert db.scalars(text(open_tables)).all() == []


def test_features_never_use_the_tables_of_each_other():
    features = Path(__file__).parents[1] / "app" / "features"
    for file in features.rglob("*.py"):
        own = file.relative_to(features).parts[0]
        for other, rest in re.findall(r"from app\.features\.(\w+)(.*)", file.read_text(encoding="utf-8")):
            assert other == own or re.match(r"\.(service|schemas) import | import service", rest), f"{file}: {other}{rest}"


def test_core_knows_no_feature():
    core = Path(__file__).parents[1] / "app" / "core"
    assert not [file for file in core.glob("*.py") if "features" in file.read_text(encoding="utf-8")]
