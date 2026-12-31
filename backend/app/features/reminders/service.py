"""Reminders. Other features use only this file, never the table."""

import re
import uuid
from collections.abc import Iterable
from datetime import date, datetime, time, timedelta

from sqlalchemy.orm import Session

from . import repository

_WHEN = re.compile(r"(?:(\d{4}-\d{2}-\d{2})[T ])?(\d{2}:\d{2})")
EPOCH = date(1970, 1, 1)


def remind_for(text: str, repeats: bool, now: datetime) -> str:
    """What is saved: "21:00" for a repeating task, "2027-01-03T15:00" for one that is done once,
    and nothing if the text has no usable time or it is already over."""
    match = _WHEN.search(text)
    if not match:
        return ""
    try:
        at = time.fromisoformat(match[2])
        if repeats:
            return match[2]
        day = date.fromisoformat(match[1]) if match[1] else now.date()
        when = datetime.combine(day, at)
        if not match[1] and when <= now:
            when += timedelta(days=1)
    except (ValueError, OverflowError):
        return ""
    return when.isoformat(timespec="minutes") if when > now else ""


def is_time(text: str, repeats: bool) -> bool:
    """Whether a phone can read it."""
    try:
        if repeats:
            time.fromisoformat(text.rpartition("T")[2])
        else:
            datetime.fromisoformat(text)
        return bool(_WHEN.fullmatch(text)) and (repeats or "T" in text)
    except ValueError:
        return False


def next_time(at: str, daily: bool | None, due_on: int, after: datetime) -> datetime | None:
    """The first reminder later than [after]. [daily] is None for a task that is done once."""
    if daily is None:
        when = datetime.fromisoformat(at)
        return when if when > after else None
    step = timedelta(days=1 if daily else 7)
    when = datetime.combine(EPOCH + timedelta(days=due_on), time.fromisoformat(at.rpartition("T")[2]))
    if when <= after:
        when += step * ((after - when) // step + 1)
    return when


def of_user(db: Session, user_id: uuid.UUID, task_ids: Iterable[int] | None = None) -> dict[int, str]:
    return repository.of_user(db, user_id, task_ids)


def save(db: Session, user_id: uuid.UUID, times: dict[int, str]) -> None:
    """The times of these tasks; an empty one removes the reminder."""
    if times:
        repository.replace(db, user_id, times)
