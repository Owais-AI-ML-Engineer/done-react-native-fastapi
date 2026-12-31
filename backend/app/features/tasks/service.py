"""Tasks. Other features use only this file, never the tables."""

import uuid
from collections.abc import Iterable

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.features.reminders import service as reminders
from app.features.users import service as users

from . import repository
from .models import TaskRow
from .schemas import SyncReply, Task

MAX_TASKS = 50_000
PAGE = 1_000


def sync(db: Session, user_id: uuid.UUID, cursor: int, tasks: list[Task]) -> SyncReply:
    """Saves what is newer on the phone, and returns what is new to the phone."""
    users.check(db, user_id)
    state = repository.lock_state(db, user_id)
    if cursor > state.revision:
        # The phone knows more than this server, for example after a backup was restored.
        return SyncReply(cursor=0, tasks=[], reset=True)

    newest: dict[int, Task] = {}
    for task in tasks:
        if task.id not in newest or task.updated_at > newest[task.id].updated_at:
            newest[task.id] = task
    rows = [_row(user_id, task, state.revision + n) for n, task in enumerate(newest.values(), 1)]
    saved = repository.save(db, rows)
    state.revision += len(rows)
    if saved and repository.count(db, user_id) > MAX_TASKS:
        raise AppError(400, "too_many", "You have too many tasks. Delete some first.")
    reminders.save(db, user_id, {id: newest[id].remind for id in saved})

    # One more than a page tells whether there is another one.
    found = repository.changed_since(db, user_id, cursor, PAGE + 1)
    page, more = found[:PAGE], len(found) > PAGE
    times = reminders.of_user(db, user_id, [row.id for row in page])
    return SyncReply(
        cursor=page[-1].revision if more else state.revision, more=more,
        tasks=[_task(row, times.get(row.id, "")) for row in page],
    )


def open_tasks(db: Session, user_id: uuid.UUID, ids: Iterable[int]) -> list[Task]:
    return [_task(row, "") for row in repository.open_with_ids(db, user_id, ids)]


def _row(user_id: uuid.UUID, task: Task, revision: int) -> dict:
    values = task.model_dump(mode="json", exclude={"remind", "group"})
    return {**values, "group_name": task.group, "user_id": user_id, "revision": revision}


def _task(row: TaskRow, remind: str) -> Task:
    return Task(
        id=row.id, title=row.title, description=row.description, category=row.category, group=row.group_name,
        repeat=row.repeat, due_on=row.due_on, remind=remind, completed_at=row.completed_at,
        updated_at=row.updated_at, deleted=row.deleted,
    )
