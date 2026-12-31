import uuid

from sqlalchemy import BigInteger, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class TaskRow(Base):
    """The id is the creation time in milliseconds, chosen by the phone. A deleted task is kept
    without its text, so that other phones delete it too."""

    __tablename__ = "tasks"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    title: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(30))
    group_name: Mapped[str] = mapped_column(String(200))
    repeat: Mapped[str] = mapped_column(String(10))
    due_on: Mapped[int] = mapped_column(BigInteger)
    completed_at: Mapped[int | None] = mapped_column(BigInteger)
    updated_at: Mapped[int] = mapped_column(BigInteger)
    deleted: Mapped[bool]
    revision: Mapped[int] = mapped_column(BigInteger)

    __table_args__ = (Index("ix_tasks_user_id_revision", "user_id", "revision"),)


class SyncState(Base):
    """Counts the changes of a user, so that a phone gets only what is new to it."""

    __tablename__ = "sync_states"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    revision: Mapped[int] = mapped_column(BigInteger)
