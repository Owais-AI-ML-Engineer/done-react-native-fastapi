from concurrent.futures import ThreadPoolExecutor

import pytest

from app.features.tasks import service


def task(id, updated_at=1, title="t", **more):
    return {"id": id, "title": title, "description": "", "category": "IMPORTANT_URGENT", "group": "", "repeat": "NEVER",
            "due_on": 0, "remind": "", "completed_at": None, "updated_at": updated_at, "deleted": False, **more}


@pytest.fixture
def sync(api):
    def send(header, cursor=0, *tasks):
        reply = api.post("/tasks/sync", json={"cursor": cursor, "tasks": tasks}, headers=header)
        assert reply.status_code == 200, reply.text
        return reply.json()

    return send


def test_everything_about_a_task_comes_back(user, sync):
    mine = user()
    sent = [
        task(1, title="Service Bike", description="- Oil", group="Bike", remind="2027-01-03T15:00"),
        task(2, repeat="DAILY", due_on=20_800, remind="09:00"),
        task(3, completed_at=77, category="NOT_IMPORTANT_NOT_URGENT"),
    ]
    sync(mine, 0, *sent)
    assert sync(mine)["tasks"] == sent


def test_only_changes_are_sent(user, sync):
    mine = user()
    first = sync(mine, 0, task(1), task(2))
    assert sync(mine, first["cursor"]) == {"cursor": first["cursor"], "tasks": [], "more": False, "reset": False}
    sync(mine, first["cursor"], task(2, 5, "new"))
    assert [t["title"] for t in sync(mine, first["cursor"])["tasks"]] == ["new"]


def test_the_newest_change_wins(user, sync):
    mine = user()
    sync(mine, 0, task(1, 9, "new", remind="2027-01-03T15:00"))
    reply = sync(mine, 0, task(1, 5, "old"))
    assert [(t["title"], t["remind"]) for t in reply["tasks"]] == [("new", "2027-01-03T15:00")]
    reply = sync(mine, 0, task(1, 10, "", deleted=True))
    assert [(t["deleted"], t["remind"]) for t in reply["tasks"]] == [(True, "")]


def test_accounts_never_mix(user, sync):
    mine, other = user(), user("b@test.com")
    sync(mine, 0, task(1, title="mine"))
    assert sync(other)["tasks"] == []
    sync(other, 0, task(1, 99, "other"))
    assert [t["title"] for t in sync(mine)["tasks"]] == ["mine"]


def test_many_tasks_come_in_pages(user, sync, monkeypatch):
    monkeypatch.setattr(service, "PAGE", 3)
    mine = user()
    sync(mine, 0, *[task(i) for i in range(1, 8)])
    cursor, seen, more = 0, [], True
    while more:
        reply = sync(mine, cursor)
        cursor, more = reply["cursor"], reply["more"]
        seen += [t["id"] for t in reply["tasks"]]
    assert seen == list(range(1, 8))


def test_a_server_that_lost_data_asks_for_everything(user, sync):
    assert sync(user(), 50, task(1)) == {"cursor": 0, "tasks": [], "more": False, "reset": True}


def test_too_many_tasks(api, user, sync, monkeypatch):
    monkeypatch.setattr(service, "MAX_TASKS", 2)
    mine = user()
    body = {"cursor": 0, "tasks": [task(i) for i in range(1, 4)]}
    assert api.post("/tasks/sync", json=body, headers=mine).json()["code"] == "too_many"
    assert sync(mine)["tasks"] == []


@pytest.mark.parametrize("bad", [
    {"category": "x"}, {"title": "x" * 1001}, {"title": "a\x00"}, {"repeat": "HOURLY"}, {"id": 0}, {"due_on": -1},
])
def test_bad_tasks_are_refused(api, user, bad):
    body = {"cursor": 0, "tasks": [{**task(1), **bad}]}
    assert api.post("/tasks/sync", json=body, headers=user()).status_code == 422


def test_an_unreadable_reminder_is_left_out(user, sync):
    reply = sync(user(), 0, task(1, remind="soon"), task(2, remind="21:00"), task(3, repeat="DAILY", remind="25:00"))
    assert [t["remind"] for t in reply["tasks"]] == ["", "", ""]


def test_phones_that_sync_at_once_lose_nothing(user, sync):
    mine = user()
    with ThreadPoolExecutor(8) as phones:
        list(phones.map(lambda i: sync(mine, 0, task(i)), range(1, 25)))
    reply = sync(mine)
    assert sorted(t["id"] for t in reply["tasks"]) == list(range(1, 25)) and reply["cursor"] == 24
