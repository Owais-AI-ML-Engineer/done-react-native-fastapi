import logging
import time

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError

from .errors import AppError

log = logging.getLogger("uvicorn.error")

# Voice recordings are the largest requests.
MAX_BODY = 12_000_000


def add_middleware(app: FastAPI) -> None:
    """Logging, limits and errors. There is no CORS: only the phone app talks to this server, no website."""

    @app.middleware("http")
    async def limit_and_log(request: Request, call_next):
        size = request.headers.get("content-length", "")
        # Android and every normal client say how much they send.
        if request.method in ("POST", "PUT") and not size.isdigit():
            return _answer(411, "invalid", "The app sent something unexpected.")
        if size.isdigit() and int(size) > MAX_BODY:
            return _answer(413, "too_large", "This is too much at once.")
        start = time.perf_counter()
        response = await call_next(request)
        # Never the content: it holds passwords, tasks and API keys.
        log.info("%s %s %s %d ms", request.method, request.url.path, response.status_code,
                 (time.perf_counter() - start) * 1000)
        return response

    @app.exception_handler(AppError)
    async def app_error(_: Request, e: AppError):
        return _answer(e.status, e.code, e.message)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, e: RequestValidationError):
        # The default answer repeats the input, which may hold a password or an API key.
        return _answer(422, "invalid", "The app sent something unexpected.")

    @app.exception_handler(OperationalError)
    async def database_down(_: Request, e: OperationalError):
        log.error("Database: %s", type(e.orig).__name__)
        return _answer(503, "unavailable", "The server isn't available right now. Try again later.")


def _answer(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"code": code, "message": message}, status)
