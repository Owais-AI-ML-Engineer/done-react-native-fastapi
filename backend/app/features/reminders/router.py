from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query

from app.core.database import Db
from app.core.security import UserId
from app.features.tasks import service as tasks

from . import service
from .schemas import Upcoming, UpcomingList

router = APIRouter(prefix="/reminders", tags=["reminders"])


@router.get("")
def upcoming(
    user_id: UserId, db: Db, now: Annotated[datetime, Query(description="The user's own time, without a zone")]
) -> UpcomingList:
    """The next reminder of every open task, soonest first. The phone rings by itself, also offline."""
    now = now.replace(tzinfo=None)
    times = service.of_user(db, user_id)
    found = []
    for task in tasks.open_tasks(db, user_id, times):
        at = service.next_time(times[task.id], task.repeat.daily, task.due_on, now)
        if at:
            found.append(Upcoming(task_id=task.id, title=task.title, at=at))
    return UpcomingList(reminders=sorted(found, key=lambda reminder: reminder.at))
