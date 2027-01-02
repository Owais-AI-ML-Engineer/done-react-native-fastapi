import uuid
from datetime import datetime, timedelta

from sqlalchemy import delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .models import EmailCode, SavedKeys, SignUps, User, UserSession


def by_email(db: Session, email: str) -> User | None:
    """Locked, so that two logins at once can't get around the limit on wrong passwords."""
    return db.scalar(select(User).where(User.email == email).with_for_update())


def by_id(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def add_user(db: Session, email: str, password_hash: str | None, confirmed: bool) -> User | None:
    """None if somebody else has just taken the address."""
    row = insert(User).values(id=uuid.uuid4(), email=email, password_hash=password_hash, confirmed=confirmed,
                              failed_logins=0)
    return db.scalar(row.on_conflict_do_nothing().returning(User))


def count_sign_up(db: Session, network: str, hour: datetime) -> int:
    """One more for this hour. Counted by the database, so that many at once can't get around the limit."""
    db.execute(delete(SignUps).where(SignUps.hour < hour - timedelta(days=1)))
    row = insert(SignUps).values(network=network, hour=hour, count=1)
    return db.scalar(row.on_conflict_do_update(
        index_elements=[SignUps.network, SignUps.hour], set_={"count": SignUps.count + 1},
    ).returning(SignUps.count))


def delete_user(db: Session, user_id: uuid.UUID) -> None:
    """The database deletes everything that belongs to the user with it."""
    db.execute(delete(User).where(User.id == user_id))


def add_session(db: Session, session: UserSession) -> None:
    db.add(session)


def session_by_token(db: Session, token_hash: str) -> UserSession | None:
    fits = or_(UserSession.token_hash == token_hash, UserSession.previous_hash == token_hash)
    return db.scalar(select(UserSession).where(fits).with_for_update())


def delete_sessions(db: Session, user_id: uuid.UUID) -> None:
    db.execute(delete(UserSession).where(UserSession.user_id == user_id))


def get_code(db: Session, user_id: uuid.UUID, purpose: str) -> EmailCode | None:
    return db.get(EmailCode, (user_id, purpose))


def save_code(db: Session, code: EmailCode) -> None:
    db.merge(code)


def get_keys(db: Session, user_id: uuid.UUID) -> SavedKeys | None:
    return db.get(SavedKeys, user_id)


def save_keys(db: Session, user_id: uuid.UUID, encrypted: str, changed_at: int) -> None:
    """A phone with an older copy never overwrites a newer change."""
    row = insert(SavedKeys).values(user_id=user_id, encrypted=encrypted, changed_at=changed_at)
    db.execute(row.on_conflict_do_update(
        index_elements=[SavedKeys.user_id],
        set_={"encrypted": row.excluded.encrypted, "changed_at": row.excluded.changed_at},
        where=SavedKeys.changed_at < row.excluded.changed_at,
    ))
