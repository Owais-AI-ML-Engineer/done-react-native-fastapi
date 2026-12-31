from typing import Annotated

from fastapi import APIRouter, Depends, Request

from .gemini import Gemini
from .schemas import AiReply, AiRequest, ApiKey, KeyCheck

# It also works without an account, like the rest of the app: every request brings its own API keys.
router = APIRouter(prefix="/ai", tags=["ai"])


def _gemini(request: Request) -> Gemini:
    return request.app.state.gemini


Ai = Annotated[Gemini, Depends(_gemini)]


@router.post("/tasks")
async def create_tasks(body: AiRequest, ai: Ai) -> AiReply:
    """Turns a spoken or typed request into tasks. Nothing is saved: the user reviews them first."""
    return await ai.create_tasks(body)


@router.post("/key")
async def check_key(body: ApiKey, ai: Ai) -> KeyCheck:
    return KeyCheck(valid=await ai.is_key_valid(body.key))
