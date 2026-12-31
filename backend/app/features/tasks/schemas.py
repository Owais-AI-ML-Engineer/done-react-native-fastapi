from enum import Enum
from typing import Annotated

from pydantic import BaseModel, Field, model_validator

from app.features.reminders.service import is_time


class Category(str, Enum):
    IMPORTANT_URGENT = "IMPORTANT_URGENT"
    NOT_IMPORTANT_URGENT = "NOT_IMPORTANT_URGENT"
    IMPORTANT_NOT_URGENT = "IMPORTANT_NOT_URGENT"
    NOT_IMPORTANT_NOT_URGENT = "NOT_IMPORTANT_NOT_URGENT"


class Repeat(str, Enum):
    NEVER = "NEVER"
    DAILY = "DAILY"
    WEEKLY = "WEEKLY"
    MONDAY = "MONDAY"
    TUESDAY = "TUESDAY"
    WEDNESDAY = "WEDNESDAY"
    THURSDAY = "THURSDAY"
    FRIDAY = "FRIDAY"
    SATURDAY = "SATURDAY"
    SUNDAY = "SUNDAY"

    @property
    def label(self) -> str:
        names = {"NEVER": "Never", "DAILY": "Every day", "WEEKLY": "Every week"}
        return names.get(self.value) or f"Every {self.value.capitalize()}"

    @property
    def daily(self) -> bool | None:
        """None for a task that is done once."""
        return None if self is Repeat.NEVER else self is Repeat.DAILY


Millis = Annotated[int, Field(ge=1, le=9_999_999_999_999)]
Line = Annotated[str, Field(max_length=1_000, pattern=r"^[^\x00]*$")]


class Task(BaseModel):
    id: Millis
    title: Line
    description: str = Field(max_length=20_000, pattern=r"^[^\x00]*$")
    category: Category
    group: str = Field(default="", max_length=200, pattern=r"^[^\x00]*$")
    repeat: Repeat = Repeat.NEVER
    due_on: int = Field(default=0, ge=0, le=2_000_000, description="Hidden until this day, counted from 1970-01-01")
    remind: str = ""
    completed_at: Millis | None = None
    updated_at: Millis
    deleted: bool = False

    @model_validator(mode="after")
    def readable_reminder(self):
        if self.remind and not is_time(self.remind, self.repeat is not Repeat.NEVER):
            self.remind = ""
        return self


class SyncRequest(BaseModel):
    """What changed on the phone, and the cursor of its last sync (0 the first time)."""

    cursor: int = Field(ge=0, lt=2**63)
    tasks: list[Task] = Field(max_length=2_000)


class SyncReply(BaseModel):
    """What changed since the cursor. [reset] asks the phone to send everything again."""

    cursor: int
    tasks: list[Task]
    more: bool = False
    reset: bool = False
