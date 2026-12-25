import httpx

from .errors import AppError
from .models import Session, Task

PAGE = 1000  # The most rows Supabase returns at once.

MESSAGES = {
    "invalid_credentials": "Wrong email or password.",
    "user_already_exists": "This email already has an account. Log in instead.",
    "email_exists": "This email already has an account. Log in instead.",
    "email_not_confirmed": "Confirm your email first.",
    "otp_expired": "The code is wrong or too old. Check it or ask for a new one.",
    "same_password": "This is already your password. Choose a new one.",
    "over_email_send_rate_limit": "Too many emails were sent. Try again later.",
    "email_address_not_authorized": "Password emails aren't set up for this address yet.",
}


def session_expired() -> AppError:
    return AppError(401, "session_expired", "Log in again to keep your tasks synced.")


def merge(local: list[Task], remote: list[Task]) -> list[Task]:
    """Both copies combined; of a task that is in both, the newest change is kept."""
    newest: dict[int, Task] = {}
    for task in remote + local:
        if task.id not in newest or task.updated_at > newest[task.id].updated_at:
            newest[task.id] = task
    return [newest[id] for id in sorted(newest)]


class Supabase:
    """Every call uses the user's own token, so the database rules protect each account."""

    def __init__(self, client: httpx.AsyncClient, url: str, key: str):
        self.client = client
        self.url = url.rstrip("/")
        self.key = key

    async def auth(self, path: str, body: dict, method: str = "POST", token: str | None = None) -> dict:
        reply = await self._request(method, f"/auth/v1/{path}", body, token)
        data = _json(reply)
        if reply.is_success:
            return data
        code = data.get("error_code") or "auth_failed"
        message = MESSAGES.get(code) or data.get("msg") or "Login isn't available right now. Try again."
        raise AppError(reply.status_code if reply.status_code < 500 else 502, code, message)

    async def log_in(self, grant: str, body: dict) -> Session:
        return Session(**await self.auth(f"token?grant_type={grant}", body))

    async def refresh(self, refresh_token: str) -> Session:
        reply = await self._request(
            "POST", "/auth/v1/token?grant_type=refresh_token", {"refresh_token": refresh_token}
        )
        if reply.status_code in (400, 401, 403):
            raise session_expired()
        return Session(**_json(_checked(reply)))

    async def log_out(self, token: str) -> None:
        await self._request("POST", "/auth/v1/logout?scope=local", None, token)

    async def delete_account(self, token: str) -> None:
        _checked(await self._request("POST", "/rest/v1/rpc/delete_account", {}, token), "Deleting")

    async def sync(self, token: str, local: list[Task]) -> list[Task]:
        """Saves what the server lacks and returns everything it should have."""
        remote = await self._pull(token)
        merged = merge(local, remote)
        saved = {task.id: task for task in remote}
        await self._push(token, [task for task in merged if saved.get(task.id) != task])
        return merged

    async def _pull(self, token: str) -> list[Task]:
        tasks: list[Task] = []
        while True:
            last = tasks[-1].id if tasks else 0
            path = f"/rest/v1/tasks?select=*&order=id&limit={PAGE}&id=gt.{last}"
            page = _checked(await self._request("GET", path, None, token)).json()
            tasks += [Task(**row) for row in page]
            if len(page) < PAGE:
                return tasks

    async def _push(self, token: str, tasks: list[Task]) -> None:
        for start in range(0, len(tasks), PAGE):
            rows = [task.model_dump(mode="json") for task in tasks[start : start + PAGE]]
            _checked(await self._request("POST", "/rest/v1/tasks", rows, token))

    async def _request(self, method: str, path: str, body, token: str | None = None) -> httpx.Response:
        headers = {"apikey": self.key, "Prefer": "resolution=merge-duplicates,return=minimal"}
        if token is not None:
            headers["Authorization"] = f"Bearer {token}"
        try:
            return await self.client.request(method, self.url + path, json=body, headers=headers)
        except httpx.HTTPError:
            raise AppError(502, "unavailable", "The server can't be reached. Try again later.")


def _json(reply: httpx.Response) -> dict:
    try:
        data = reply.json()
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def _checked(reply: httpx.Response, action: str = "Sync") -> httpx.Response:
    if reply.status_code == 401:
        raise AppError(401, "token_expired", f"{action} failed (401). Try again later.")
    if not reply.is_success:
        raise AppError(502, "failed", f"{action} failed ({reply.status_code}). Try again later.")
    return reply
