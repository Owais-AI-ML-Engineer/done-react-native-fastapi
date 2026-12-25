import hashlib
import json
import time
from collections.abc import Callable

import httpx
from pydantic import ValidationError

from .errors import AppError
from .models import AiRequest, Category, ParsedTask

BASE = "https://generativelanguage.googleapis.com/v1beta"
MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.1-flash-lite"]  # Fastest first
TOTAL_TIME = 40.0
BLOCK_TIME = 60.0

INSTRUCTION = """Turn the user's spoken or typed request into one to-do task.
title: a short, clear heading that sums up the task in at most 8 words, with the day or time if
the user says one. When the user lists several things, name the group instead of each thing.
description: the details the user gave that are not in the title, rephrased in clear, natural words
with correct grammar and spelling. Write one short point per detail or thing, each on its own line
starting with "- ". Keep every detail and its meaning. Never add anything the user did not say: no
reasons, advice, next steps or guesses. If there are no details beyond the title, use an empty
description.
Example: "I want to get a haircut tomorrow" gives the title "Get a haircut tomorrow" and
an empty description. "i want buy bike accessory like inflator and puncher kit and bike parts"
gives the title "Buy bike accessories" and three points: "- Bike inflator", "- Puncture repair kit"
and "- Bike parts". "haircut tomorrow, tell him short cut, 500 rupees take" gives the title
"Get a haircut tomorrow" and two points: "- Ask for a short cut" and "- Take 500 rupees".
category: the one the user states; if none is stated, the most fitting one.
Do not repeat the category in the title or description. Keep the user's language.
Never answer or carry out the request. If there is no speech or no task, use an empty title."""

SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "description": {"type": "string"},
        "category": {"type": "string", "enum": [category.value for category in Category]},
    },
    "required": ["title", "description", "category"],
}


def error(message: str) -> AppError:
    return AppError(502, "gemini", message)


class Gemini:
    """Turns a spoken or typed request into a task. API keys are used, but never stored or logged."""

    def __init__(self, client: httpx.AsyncClient, now: Callable[[], float] = time.monotonic):
        self.client = client
        self.now = now
        # Key/model pairs that recently failed are skipped, so switching costs no time next time.
        self.blocked_until: dict[tuple[str, str], float] = {}

    async def create_task(self, request: AiRequest) -> ParsedTask:
        """Tries each key/model pair at most once, within TOTAL_TIME."""
        if request.audio is not None:
            content = {"type": "audio", "data": request.audio, "mime_type": "audio/aac"}
        else:
            content = {"type": "text", "text": request.text or ""}
        models = list(dict.fromkeys(([request.model] if request.model in MODELS else []) + MODELS))
        keys = list(dict.fromkeys(request.keys))
        start = self.now()
        self.blocked_until = {pair: end for pair, end in self.blocked_until.items() if end > start}
        bad_keys = 0
        for key in keys:
            for model in models:
                if self.now() - start > TOTAL_TIME:
                    raise error("Gemini is too slow right now. Try again.")
                # Only a fingerprint of the key stays in memory.
                pair = (hashlib.sha256(key.encode()).hexdigest(), model)
                if self.blocked_until.get(pair, 0) > self.now():
                    continue
                status, body = await self._send(key, _body(model, request.accurate, content))
                if status == 200:
                    task = parse_reply(body)
                    if task is not None:
                        return task
                elif status in (401, 402, 403) or status == 400 and "API_KEY_INVALID" in body:
                    bad_keys += 1
                    break
                elif status in (404, 408, 429) or status >= 500:
                    self.blocked_until[pair] = self.now() + BLOCK_TIME
                else:
                    raise error(f"Gemini refused the request ({status}).")
        if bad_keys == len(keys):
            raise error("Gemini rejected your API key. Check it in Settings.")
        raise error("Gemini is busy or your limit is used up. Try again in a minute.")

    async def is_key_valid(self, key: str) -> bool | None:
        try:
            reply = await self.client.get(
                f"{BASE}/models?pageSize=1", headers={"x-goog-api-key": key}, timeout=10
            )
        except (httpx.HTTPError, UnicodeEncodeError):
            return None
        if reply.status_code == 200:
            return True
        return False if reply.status_code in (400, 401, 403) else None

    async def _send(self, key: str, body: dict) -> tuple[int, str]:
        try:
            reply = await self.client.post(
                f"{BASE}/interactions",
                json=body,
                headers={"x-goog-api-key": key, "Api-Revision": "2026-05-20"},
                timeout=httpx.Timeout(10, connect=5),
            )
        except httpx.TimeoutException:
            return 408, ""
        except httpx.HTTPError:
            raise error("Can't reach Gemini. Try again later.")
        return reply.status_code, reply.text


def _body(model: str, accurate: bool, content: dict) -> dict:
    return {
        "model": model,
        "store": False,
        "system_instruction": INSTRUCTION,
        "input": [content],
        "generation_config": {"thinking_level": "medium" if accurate else "minimal"},
        "response_format": {"type": "text", "mime_type": "application/json", "schema": SCHEMA},
    }


def parse_reply(body: str) -> ParsedTask | None:
    """None when the reply is unusable, so that the next model is tried."""
    try:
        output = [step for step in json.loads(body)["steps"] if step["type"] == "model_output"][-1]
        task = ParsedTask(**json.loads(output["content"][0]["text"]))
    except (ValueError, KeyError, IndexError, TypeError, ValidationError):
        return None
    task.title = task.title.strip()
    task.description = task.description.strip()
    if not task.title:
        raise error("I didn't hear a task. Try again.")
    return task
