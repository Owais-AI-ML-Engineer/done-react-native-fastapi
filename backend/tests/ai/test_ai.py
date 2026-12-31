import json

import httpx
import pytest

from app.features.ai.gemini import MODELS

ASK = {"keys": ["a", "b"], "text": "call bank", "now": "2026-12-29T16:00"}


def task(title="Call Bank", **more):
    return {"title": title, "description": "", "category": "IMPORTANT_URGENT", "group": "", "add_to": 0,
            "points": "", "repeat": "Never", "remind": "", **more}


def reply_of(*tasks, **more):
    text = json.dumps({"tasks": tasks, **more})
    return httpx.Response(200, json={"usage": {"total_tokens": 1234}, "steps": [
        {"type": "thought"}, {"type": "model_output", "content": [{"type": "text", "text": text}]}]})


@pytest.fixture
def ask(api):
    return lambda **more: api.post("/ai/tasks", json={**ASK, **more}).json()


def test_one_call_is_enough(ask, gemini):
    gemini.answer = lambda r: reply_of(task(description="- Ask about loan"))
    reply = ask()
    assert (reply["requests"], reply["tokens"]) == (1, 1234)
    assert reply["tasks"] == [{
        "title": "Call Bank", "description": "- Ask about loan", "category": "IMPORTANT_URGENT", "group": "",
        "repeat": "NEVER", "remind": "", "add_to": None, "points": ""}]
    assert gemini.calls() == [("a", MODELS[0])]


def test_several_tasks_with_groups_repeats_and_reminders(ask, gemini):
    gemini.answer = lambda r: reply_of(
        task("Wash Bike", group="bike", remind="2027-01-03 15:00"),
        task("Take Vitamins", repeat="Every day", remind="2026-12-30 09:00", group="health"),
        task(" "),
    )
    found = ask(groups=["Bike"])["tasks"]
    assert [(t["group"], t["repeat"], t["remind"]) for t in found] == [
        ("Bike", "NEVER", "2027-01-03T15:00"), ("Health", "DAILY", "09:00")]


def test_adding_to_an_open_task(ask, gemini):
    phone = task("Buy Phone Case", add_to=2, points="- Phone case")
    gemini.answer = lambda r: reply_of(phone, {**phone, "repeat": "Every week"}, {**phone, "add_to": 9})
    found = ask(open=[{"id": 11, "title": "Pay Rent"}, {"id": 22, "title": "Buy Phone Accessories"}])["tasks"]
    assert [t["add_to"] for t in found] == [22, None, None]


def test_what_gemini_is_told(ask, gemini):
    gemini.answer = lambda r: reply_of(task(), heard="call the bank")
    ask(groups=["Bike", "Home"], open=[{"id": 11, "title": "Pay Rent"}])
    sent = json.loads(gemini.requests[0].content)
    assert sent["store"] is False and "Never answer or carry out" in sent["system_instruction"]
    assert sent["system_instruction"].endswith(
        "Now: Tuesday 2026-12-29 16:00\nExisting groups: Bike, Home\nOpen tasks:\n1. Pay Rent")
    assert "heard" not in sent["response_format"]["schema"]["properties"]


def test_audio_is_sent_once(ask, gemini):
    gemini.answer = lambda r: reply_of(task(), heard=" call the bank ")
    assert ask(text=None, audio="AAAA")["heard"] == "call the bank"
    sent = json.loads(gemini.requests[0].content)
    assert sent["input"] == [{"type": "audio", "data": "AAAA", "mime_type": "audio/aac"}]
    assert "heard" in sent["response_format"]["schema"]["required"]


@pytest.mark.parametrize("bad", [{"text": None}, {"audio": "AAAA"}, {"keys": []}])
def test_bad_requests(api, gemini, bad):
    assert api.post("/ai/tasks", json={**ASK, **bad}).status_code == 422 and gemini.requests == []


def test_rate_limit_switches_model_and_skips_it_until_it_expires(api, ask, gemini):
    time = [0.0]
    api.app.state.gemini.now = lambda: time[0]
    gemini.answer = lambda r: httpx.Response(429) if json.loads(r.content)["model"] == MODELS[0] else reply_of(task())
    ask(keys=["a"])
    ask(keys=["a"])
    assert [model for _, model in gemini.calls()] == [MODELS[0], MODELS[1], MODELS[1]]
    time[0] = 61
    ask(keys=["a"])
    assert gemini.calls()[3] == ("a", MODELS[0])


def test_invalid_key_switches_key_without_trying_other_models(ask, gemini):
    bad = httpx.Response(400, text="API_KEY_INVALID")
    gemini.answer = lambda r: bad if r.headers["x-goog-api-key"] == "a" else reply_of(task())
    ask()
    assert gemini.calls() == [("a", MODELS[0]), ("b", MODELS[0])]


def test_all_keys_invalid(ask, gemini):
    gemini.answer = lambda r: httpx.Response(403)
    assert "rejected your API key" in ask()["message"]


def test_every_pair_is_tried_only_once(ask, gemini):
    gemini.answer = lambda r: httpx.Response(429)
    assert "busy" in ask()["message"]
    assert len(gemini.calls()) == len(set(gemini.calls())) == 6


def test_unusable_reply_tries_the_next_model_and_counts_both(ask, gemini):
    unusable = httpx.Response(200, json={"usage": {"total_tokens": 100}, "steps": []})
    gemini.answer = lambda r: unusable if len(gemini.requests) == 1 else reply_of(task())
    reply = ask()
    assert (reply["requests"], reply["tokens"]) == (2, 1334)


def test_silence_is_not_a_task(ask, gemini):
    gemini.answer = lambda r: reply_of()
    assert ask() == {"code": "nothing_heard", "message": "I didn't hear a task. Try again."}
    assert len(gemini.requests) == 1


def test_gemini_offline(ask, gemini):
    def fail(request):
        raise httpx.ConnectError("no")
    gemini.answer = fail
    assert "Can't reach Gemini" in ask()["message"] and len(gemini.requests) == 1


def test_chosen_model_comes_first_and_unknown_ones_are_ignored(ask, gemini):
    gemini.answer = lambda r: reply_of(task())
    ask(model=MODELS[2])
    ask(model="other")
    assert [model for _, model in gemini.calls()] == [MODELS[2], MODELS[0]]


def test_keys_are_not_kept_in_memory(api, ask, gemini):
    gemini.answer = lambda r: httpx.Response(429)
    ask(keys=["my-key"])
    blocked = api.app.state.gemini.blocked_until
    assert blocked and "my-key" not in repr(blocked)


@pytest.mark.parametrize("status, valid", [(200, True), (400, False), (500, None)])
def test_key_check(api, gemini, status, valid):
    gemini.answer = lambda r: httpx.Response(status)
    assert api.post("/ai/key", json={"key": "k"}).json() == {"valid": valid}
