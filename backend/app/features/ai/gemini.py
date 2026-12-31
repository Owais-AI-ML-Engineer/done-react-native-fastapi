import hashlib
import json
import time
from collections.abc import Callable
from datetime import datetime

import httpx
from pydantic import ValidationError

from app.core.errors import AppError
from app.features.reminders.service import remind_for
from app.features.tasks.schemas import Category, Repeat

from .prompt import HEARD, INSTRUCTION
from .schemas import AiReply, AiRequest, OpenTask, ParsedTask

BASE = "https://generativelanguage.googleapis.com/v1beta"
MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.1-flash-lite"]  # Fastest first
TOTAL_TIME = 40.0
BLOCK_TIME = 60.0

DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
REPEATS = {repeat.label: repeat for repeat in Repeat}

_TEXT = {"type": "string"}
_TASK = {
    "type": "object",
    "properties": {
        "title": _TEXT,
        "description": _TEXT,
        "category": {"type": "string", "enum": [category.value for category in Category]},
        "group": _TEXT,
        "add_to": {"type": "integer"},
        "points": _TEXT,
        "remind": _TEXT,
        "repeat": {"type": "string", "enum": list(REPEATS)},
    },
    "required": ["title", "description", "category", "group", "add_to", "points", "repeat", "remind"],
}


def error(message: str, code: str = "gemini") -> AppError:
    return AppError(502, code, message)


class Gemini:
    """Turns a spoken or typed request into tasks, using one call for everything.
    API keys are used, but never stored or logged."""

    def __init__(self, client: httpx.AsyncClient, now: Callable[[], float] = time.monotonic):
        self.client = client
        self.now = now
        # Key/model pairs that recently failed are skipped, so switching costs no time next time.
        self.blocked_until: dict[tuple[str, str], float] = {}

    async def create_tasks(self, request: AiRequest) -> AiReply:
        """Tries each key/model pair at most once, within TOTAL_TIME."""
        models = list(dict.fromkeys(([request.model] if request.model in MODELS else []) + MODELS))
        keys = list(dict.fromkeys(request.keys))
        start = self.now()
        self.blocked_until = {pair: end for pair, end in self.blocked_until.items() if end > start}
        bad_keys = requests = tokens = 0
        for key in keys:
            for model in models:
                if self.now() - start > TOTAL_TIME:
                    raise error("Gemini is too slow right now. Try again.")
                # Only a fingerprint of the key stays in memory.
                pair = (hashlib.sha256(key.encode()).hexdigest(), model)
                if self.blocked_until.get(pair, 0) > self.now():
                    continue
                status, body = await self._send(key, request_body(model, request))
                if status == 200:
                    requests += 1
                    tokens += _tokens(body)
                    found = parse_reply(body, request.open, request.groups, request.now)
                    if found is not None:
                        tasks, heard = found
                        return AiReply(tasks=tasks, heard=heard, requests=requests, tokens=tokens)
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
        except UnicodeEncodeError:
            return 401, ""  # Not a key at all
        except httpx.HTTPError:
            raise error("Can't reach Gemini. Try again later.")
        return reply.status_code, reply.text


def request_body(model: str, request: AiRequest) -> dict:
    spoken = request.audio is not None
    if spoken:
        content = {"type": "audio", "data": request.audio, "mime_type": "audio/aac"}
    else:
        content = {"type": "text", "text": request.text}
    # The name of the day must not depend on the language of the server.
    clock = f"{DAYS[request.now.weekday()]} {request.now:%Y-%m-%d %H:%M}"
    titles = "".join(f"\n{n}. {task.title}" for n, task in enumerate(request.open, 1)) or " none"
    lists = f"Now: {clock}\nExisting groups: {', '.join(request.groups) or 'none'}\nOpen tasks:{titles}"
    schema = {
        "type": "object",
        "properties": {**({"heard": _TEXT} if spoken else {}), "tasks": {"type": "array", "items": _TASK}},
        "required": (["heard"] if spoken else []) + ["tasks"],
    }
    return {
        "model": model,
        "store": False,
        "system_instruction": (f"{INSTRUCTION}\n{HEARD}" if spoken else INSTRUCTION) + f"\n{lists}",
        "input": [content],
        "generation_config": {"thinking_level": "medium" if request.accurate else "minimal"},
        "response_format": {"type": "text", "mime_type": "application/json", "schema": schema},
    }


def _tokens(body: str) -> int:
    try:
        return int(json.loads(body)["usage"]["total_tokens"])
    except (ValueError, KeyError, TypeError):
        return 0


def parse_reply(
    body: str, open: list[OpenTask], groups: list[str], now: datetime
) -> tuple[list[ParsedTask], str] | None:
    """None when the reply is unusable, so that the next model is tried."""
    try:
        output = [step for step in json.loads(body)["steps"] if step["type"] == "model_output"][-1]
        reply = json.loads(output["content"][0]["text"])
        tasks = [_parse_task(task, open, groups, now) for task in reply["tasks"]]
        heard = str(reply.get("heard", "")).strip()
    except (ValueError, KeyError, IndexError, TypeError, AttributeError, ValidationError):
        return None
    tasks = [task for task in tasks if task.title]
    if not tasks:
        raise error("I didn't hear a task. Try again.", "nothing_heard")
    return tasks, heard


def _parse_task(task: dict, open: list[OpenTask], groups: list[str], now: datetime) -> ParsedTask:
    points = task.get("points", "").strip()
    repeat = REPEATS.get(task.get("repeat", ""), Repeat.NEVER)
    remind = remind_for(task.get("remind", ""), repeat is not Repeat.NEVER, now)
    number = task.get("add_to") or 0
    # A repeat or a reminder needs a task of its own.
    own = not points or repeat is not Repeat.NEVER or remind or not 1 <= number <= len(open)
    return ParsedTask(
        title=task["title"].strip(), description=task["description"].strip(), category=task["category"],
        group=group_named(task.get("group", ""), groups), repeat=repeat, remind=remind,
        add_to=None if own else open[number - 1].id, points=points,
    )


def group_named(name: str, groups: list[str]) -> str:
    """"bike" becomes "Bike" if that group already exists."""
    name = name.strip()
    tidy = name[:1].upper() + name[1:]
    return next((group for group in groups if group.lower() == tidy.lower()), tidy)
