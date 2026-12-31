import uuid
from collections.abc import Iterable

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .models import Reminder


def of_user(db: Session, user_id: uuid.UUID, task_ids: Iterable[int] | None = None) -> dict[int, str]:
    query = select(Reminder.task_id, Reminder.at).where(Reminder.user_id == user_id)
    if task_ids is not None:
        query = query.where(Reminder.task_id.in_(list(task_ids)))
    return {task_id: at for task_id, at in db.execute(query)}


def replace(db: Session, user_id: uuid.UUID, times: dict[int, str]) -> None:
    db.execute(delete(Reminder).where(Reminder.user_id == user_id, Reminder.task_id.in_(list(times))))
    rows = [{"user_id": user_id, "task_id": id, "at": at} for id, at in times.items() if at]
    if rows:
        db.execute(insert(Reminder), rows)
