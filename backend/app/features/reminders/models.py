import uuid

from sqlalchemy import BigInteger, ForeignKeyConstraint, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Reminder(Base):
    """When to remind the user of a task. It is deleted together with the task."""

    __tablename__ = "reminders"
    __table_args__ = (
        ForeignKeyConstraint(["user_id", "task_id"], ["tasks.user_id", "tasks.id"], ondelete="CASCADE"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    # "21:00" for a repeating task, "2027-01-03T15:00" for one that is done once, in the user's own time.
    at: Mapped[str] = mapped_column(String(16))
