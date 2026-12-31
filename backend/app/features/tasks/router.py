from fastapi import APIRouter

from app.core.database import Db
from app.core.security import UserId

from . import service
from .schemas import SyncReply, SyncRequest

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.post("/sync")
def sync(body: SyncRequest, user_id: UserId, db: Db) -> SyncReply:
    """The phone keeps working offline, so it sends its changes together and gets those of other phones."""
    return service.sync(db, user_id, body.cursor, body.tasks)
