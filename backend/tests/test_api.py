import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.gemini import MODELS
from app.main import create_app
from app.models import Task
from app.supabase import merge

SESSION = {"access_token": "access", "refresh_token": "refresh", "expires_in": 3600, "user": {}}
ASK = {"keys": ["a", "b"], "text": "call bank"}


class Server:
    """Stands in for Supabase and Gemini and remembers every request."""

    def __init__(self):
        self.requests: list[httpx.Request] = []
        self.answer = lambda request: httpx.Response(200, json=SESSION)

    def __call__(self, request):
        self.requests.append(request)
        return self.answer(request)

    def calls(self):
        return [(r.headers["x-goog-api-key"], json.loads(r.content)["model"]) for r in self.requests]


@pytest.fixture
def server():
    return Server()


@pytest.fixture
def api(server):
    settings = Settings(supabase_url="https://db.test", supabase_key="public")
    with TestClient(create_app(settings, httpx.MockTransport(server))) as client:
        yield client


def task(id, updated_at, title="t", **more):
    return {"id": id, "title": title, "description": "", "category": "IMPORTANT_URGENT",
            "completed_at": None, "updated_at": updated_at, "deleted": False, **more}


def gemini_reply(title="Call bank", description="", category="IMPORTANT_URGENT"):
    text = json.dumps({"title": title, "description": description, "category": category})
    return httpx.Response(200, json={"steps": [
        {"type": "thought"}, {"type": "model_output", "content": [{"type": "text", "text": text}]}]})


# Accounts

def test_login_returns_only_the_session(api):
    reply = api.post("/auth/login", json={"email": "a@test.com", "password": "secret123"})
    assert reply.json() == {"access_token": "access", "refresh_token": "refresh", "expires_in": 3600}


@pytest.mark.parametrize("code, message", [
    ("invalid_credentials", "Wrong email or password."),
    ("email_not_confirmed", "Confirm your email first."),
])
def test_login_errors_are_readable(api, server, code, message):
    server.answer = lambda r: httpx.Response(400, json={"error_code": code})
    reply = api.post("/auth/login", json={"email": "a", "password": "b"})
    assert (reply.status_code, reply.json()) == (400, {"code": code, "message": message})


def test_sign_up_needs_a_code(api, server):
    server.answer = lambda r: httpx.Response(200, json={"id": "user"})
    assert api.post("/auth/signup", json={"email": "a", "password": "b"}).json() == {"session": None}


def test_refused_refresh_token_means_log_in_again(api, server):
    server.answer = lambda r: httpx.Response(400, json={})
    reply = api.post("/auth/refresh", json={"refresh_token": "old"})
    assert (reply.status_code, reply.json()["code"]) == (401, "session_expired")


def test_supabase_offline(api, server):
    def fail(request):
        raise httpx.ConnectError("no")
    server.answer = fail
    assert api.post("/auth/refresh", json={"refresh_token": "x"}).json()["code"] == "unavailable"


@pytest.mark.parametrize("method, path", [("POST", "/tasks/sync"), ("DELETE", "/account"), ("PUT", "/auth/password")])
def test_needs_login(api, server, method, path):
    reply = api.request(method, path, json={"tasks": [], "password": "x"})
    assert reply.status_code == 401
    assert server.requests == []


def test_invalid_input_is_not_repeated(api):
    reply = api.post("/auth/login", json={"password": "topsecret"})
    assert reply.status_code == 422 and "topsecret" not in reply.text


# Tasks

def test_merge_keeps_the_newest_change():
    local = [Task(**task(1, 5, "local")), Task(**task(2, 1, "old"))]
    remote = [Task(**task(2, 9, "new")), Task(**task(3, 1))]
    assert [(t.id, t.title) for t in merge(local, remote)] == [(1, "local"), (2, "new"), (3, "t")]


def test_sync_saves_only_what_is_missing_with_the_users_own_token(api, server):
    same, older = task(1, 5), task(2, 1, "old")
    server.answer = lambda r: httpx.Response(200, json=[{**same, "user_id": "u"}, older] if r.method == "GET" else [])
    newer = task(2, 9, "new", deleted=True)
    reply = api.post("/tasks/sync", json={"tasks": [same, newer]}, headers={"Authorization": "Bearer mine"})
    assert reply.json() == {"tasks": [same, newer]}
    assert [r.method for r in server.requests] == ["GET", "POST"]
    assert json.loads(server.requests[1].content) == [newer]
    assert {r.headers["authorization"] for r in server.requests} == {"Bearer mine"}


def test_nothing_is_written_when_nothing_changed(api, server):
    server.answer = lambda r: httpx.Response(200, json=[task(1, 5)])
    api.post("/tasks/sync", json={"tasks": [task(1, 5)]}, headers={"Authorization": "Bearer mine"})
    assert [r.method for r in server.requests] == ["GET"]


def test_more_than_one_page_is_read(api, server):
    rows = [task(i, 1) for i in range(1, 1501)]
    server.answer = lambda r: httpx.Response(
        200, json=[t for t in rows if t["id"] > int(r.url.params["id"][3:])][:1000])
    reply = api.post("/tasks/sync", json={"tasks": []}, headers={"Authorization": "Bearer mine"})
    assert len(reply.json()["tasks"]) == 1500 and len(server.requests) == 2


def test_expired_token(api, server):
    server.answer = lambda r: httpx.Response(401, json={})
    reply = api.post("/tasks/sync", json={"tasks": []}, headers={"Authorization": "Bearer old"})
    assert (reply.status_code, reply.json()["code"]) == (401, "token_expired")


# AI

def test_one_call_is_enough(api, server):
    server.answer = lambda r: gemini_reply(description="- Ask about loan")
    assert api.post("/ai/task", json=ASK).json() == {
        "title": "Call bank", "description": "- Ask about loan", "category": "IMPORTANT_URGENT"}
    assert server.calls() == [("a", MODELS[0])]


def test_audio_is_sent_once(api, server):
    server.answer = lambda r: gemini_reply()
    api.post("/ai/task", json={"keys": ["a"], "audio": "AAAA"})
    assert json.loads(server.requests[0].content)["input"] == [
        {"type": "audio", "data": "AAAA", "mime_type": "audio/aac"}]


def test_rate_limit_switches_model_and_skips_it_until_it_expires(api, server):
    time = [0.0]
    api.app.state.gemini.now = lambda: time[0]
    server.answer = lambda r: httpx.Response(429) if json.loads(r.content)["model"] == MODELS[0] else gemini_reply()
    ask = {"keys": ["a"], "text": "x"}
    api.post("/ai/task", json=ask)
    api.post("/ai/task", json=ask)
    assert [model for _, model in server.calls()] == [MODELS[0], MODELS[1], MODELS[1]]
    time[0] = 61
    api.post("/ai/task", json=ask)
    assert server.calls()[3] == ("a", MODELS[0])


def test_invalid_key_switches_key_without_trying_other_models(api, server):
    server.answer = lambda r: httpx.Response(400, text="API_KEY_INVALID") if r.headers["x-goog-api-key"] == "a" else gemini_reply()
    api.post("/ai/task", json=ASK)
    assert server.calls() == [("a", MODELS[0]), ("b", MODELS[0])]


def test_all_keys_invalid(api, server):
    server.answer = lambda r: httpx.Response(403)
    assert "rejected your API key" in api.post("/ai/task", json=ASK).json()["message"]


def test_every_pair_is_tried_only_once(api, server):
    server.answer = lambda r: httpx.Response(429)
    assert "busy" in api.post("/ai/task", json=ASK).json()["message"]
    assert len(server.calls()) == len(set(server.calls())) == 6


def test_unusable_reply_tries_the_next_model(api, server):
    server.answer = lambda r: httpx.Response(200, text="?") if len(server.requests) == 1 else gemini_reply()
    assert api.post("/ai/task", json=ASK).json()["title"] == "Call bank"


def test_silence_is_not_a_task(api, server):
    server.answer = lambda r: gemini_reply(title=" ")
    assert api.post("/ai/task", json=ASK).json()["message"] == "I didn't hear a task. Try again."
    assert len(server.requests) == 1


def test_chosen_model_comes_first_and_unknown_ones_are_ignored(api, server):
    server.answer = lambda r: gemini_reply()
    api.post("/ai/task", json={**ASK, "model": MODELS[2]})
    api.post("/ai/task", json={**ASK, "model": "other"})
    assert [model for _, model in server.calls()] == [MODELS[2], MODELS[0]]


def test_keys_are_not_kept_in_memory(api, server):
    server.answer = lambda r: httpx.Response(429)
    api.post("/ai/task", json={"keys": ["my-key"], "text": "x"})
    blocked = api.app.state.gemini.blocked_until
    assert blocked and "my-key" not in repr(blocked)


@pytest.mark.parametrize("status, valid", [(200, True), (400, False), (500, None)])
def test_key_check(api, server, status, valid):
    server.answer = lambda r: httpx.Response(status)
    assert api.post("/ai/key", json={"key": "k"}).json() == {"valid": valid}
