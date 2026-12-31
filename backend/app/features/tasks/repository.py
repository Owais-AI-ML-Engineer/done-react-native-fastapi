import uuid
from collections.abc import Iterable

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .models import SyncState, TaskRow

COLUMNS = [column.name for column in TaskRow.__table__.columns if column.name not in ("user_id", "id")]


def lock_state(db: Session, user_id: uuid.UUID) -> SyncState:
    """Two phones of one user sync one after the other, so that no change is missed."""
    db.execute(insert(SyncState).values(user_id=user_id, revision=0).on_conflict_do_nothing())
    return db.scalars(select(SyncState).where(SyncState.user_id == user_id).with_for_update()).one()


def count(db: Session, user_id: uuid.UUID) -> int:
    return db.scalar(select(func.count()).where(TaskRow.user_id == user_id))


def save(db: Session, rows: list[dict]) -> list[int]:
    """Writes the rows that are new or newer than the saved ones, and returns their ids."""
    if not rows:
        return []
    row = insert(TaskRow)
    statement = row.on_conflict_do_update(
        index_elements=[TaskRow.user_id, TaskRow.id],
        set_={name: row.excluded[name] for name in COLUMNS},
        where=TaskRow.updated_at < row.excluded.updated_at,
    ).returning(TaskRow.id)
    return list(db.scalars(statement, rows))


def changed_since(db: Session, user_id: uuid.UUID, revision: int, limit: int) -> list[TaskRow]:
    query = select(TaskRow).where(TaskRow.user_id == user_id, TaskRow.revision > revision)
    return list(db.scalars(query.order_by(TaskRow.revision).limit(limit)))


def open_with_ids(db: Session, user_id: uuid.UUID, ids: Iterable[int]) -> list[TaskRow]:
    return list(db.scalars(select(TaskRow).where(
        TaskRow.user_id == user_id, TaskRow.id.in_(list(ids)), TaskRow.completed_at.is_(None), ~TaskRow.deleted,
    )))
