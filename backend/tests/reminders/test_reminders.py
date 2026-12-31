from datetime import date, datetime

import pytest

from app.features.reminders.service import EPOCH, next_time, remind_for

NOW = datetime(2026, 12, 29, 16, 0)


@pytest.mark.parametrize("text, repeats, saved", [
    ("2027-01-03 15:00", False, "2027-01-03T15:00"),
    ("2027-01-03 15:00", True, "15:00"),
    ("17:00", False, "2026-12-29T17:00"),
    ("09:00", False, "2026-12-30T09:00"),
    ("2026-12-29 15:00", False, ""),
    ("2026-13-40 15:00", False, ""),
    ("25:00", True, ""),
    ("soon", False, ""),
    ("", False, ""),
])
def test_what_is_saved(text, repeats, saved):
    assert remind_for(text, repeats, NOW) == saved


def test_next_time():
    today = (date(2026, 12, 29) - EPOCH).days
    assert next_time("2027-01-03T15:00", None, 0, NOW) == datetime(2027, 1, 3, 15)
    assert next_time("2026-12-29T16:00", None, 0, NOW) is None
    assert next_time("17:00", True, today, NOW) == datetime(2026, 12, 29, 17)
    assert next_time("09:00", True, today - 400, NOW) == datetime(2026, 12, 30, 9)
    assert next_time("16:00", False, today, NOW) == datetime(2027, 1, 5, 16)


def test_upcoming_reminders(api, user):
    base = {"description": "", "category": "IMPORTANT_URGENT", "updated_at": 1}
    tasks = [
        {**base, "id": 1, "title": "Later", "remind": "2027-01-03T15:00"},
        {**base, "id": 2, "title": "Vitamins", "repeat": "DAILY", "remind": "09:00"},
        {**base, "id": 3, "title": "Done", "remind": "2027-01-03T15:00", "completed_at": 5},
        {**base, "id": 4, "title": "Over", "remind": "2026-01-03T15:00"},
        {**base, "id": 5, "title": "None"},
    ]
    mine = user()
    api.post("/tasks/sync", json={"cursor": 0, "tasks": tasks}, headers=mine)
    reply = api.get("/reminders", params={"now": "2026-12-29T16:00"}, headers=mine)
    assert [(r["title"], r["at"]) for r in reply.json()["reminders"]] == [
        ("Vitamins", "2026-12-30T09:00:00"), ("Later", "2027-01-03T15:00:00")]
