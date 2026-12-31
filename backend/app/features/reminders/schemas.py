from datetime import datetime

from pydantic import BaseModel


class Upcoming(BaseModel):
    task_id: int
    title: str
    at: datetime


class UpcomingList(BaseModel):
    reminders: list[Upcoming]
