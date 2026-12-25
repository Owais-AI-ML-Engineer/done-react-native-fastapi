"""The whole backend in one app: accounts, tasks and AI."""

from contextlib import asynccontextmanager
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import Settings
from .errors import AppError
from .gemini import Gemini
from .models import (
    AiRequest, ApiKey, Code, Credentials, Email, GoogleLogin, KeyCheck, ParsedTask, Password,
    RefreshToken, Session, SignUpResult, Tasks,
)
from .supabase import Supabase, session_expired

bearer = HTTPBearer(auto_error=False)


def user_token(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]) -> str:
    if credentials is None:
        raise session_expired()
    return credentials.credentials


Token = Annotated[str, Depends(user_token)]


def create_app(settings: Settings | None = None, transport: httpx.AsyncBaseTransport | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(timeout=15, transport=transport) as client:
            app.state.supabase = Supabase(client, settings.supabase_url, settings.supabase_key)
            app.state.gemini = Gemini(client)
            yield

    app = FastAPI(title="Done", lifespan=lifespan)

    def supabase(request: Request) -> Supabase:
        return request.app.state.supabase

    def gemini(request: Request) -> Gemini:
        return request.app.state.gemini

    Cloud = Annotated[Supabase, Depends(supabase)]
    Ai = Annotated[Gemini, Depends(gemini)]

    @app.exception_handler(AppError)
    async def app_error(_: Request, e: AppError):
        return JSONResponse({"code": e.code, "message": e.message}, e.status)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, e: RequestValidationError):
        # The default answer repeats the input, which may hold a password or an API key.
        return JSONResponse({"code": "invalid", "message": "The app sent something unexpected."}, 422)

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    # Accounts

    @app.post("/auth/signup")
    async def sign_up(body: Credentials, cloud: Cloud) -> SignUpResult:
        reply = await cloud.auth("signup", body.model_dump())
        return SignUpResult(session=Session(**reply) if "access_token" in reply else None)

    @app.post("/auth/login")
    async def log_in(body: Credentials, cloud: Cloud) -> Session:
        return await cloud.log_in("password", body.model_dump())

    @app.post("/auth/google")
    async def log_in_with_google(body: GoogleLogin, cloud: Cloud) -> Session:
        return await cloud.log_in("id_token", {"provider": "google", **body.model_dump()})

    @app.post("/auth/verify")
    async def verify(body: Code, cloud: Cloud) -> Session:
        return Session(**await cloud.auth("verify", body.model_dump()))

    @app.post("/auth/resend", status_code=204)
    async def resend(body: Email, cloud: Cloud) -> None:
        await cloud.auth("resend", {"type": "signup", "email": body.email})

    @app.post("/auth/recover", status_code=204)
    async def recover(body: Email, cloud: Cloud) -> None:
        # Never tells whether the account exists.
        await cloud.auth("recover", body.model_dump())

    @app.put("/auth/password", status_code=204)
    async def change_password(body: Password, token: Token, cloud: Cloud) -> None:
        await cloud.auth("user", body.model_dump(), "PUT", token)

    @app.post("/auth/refresh")
    async def refresh(body: RefreshToken, cloud: Cloud) -> Session:
        return await cloud.refresh(body.refresh_token)

    @app.post("/auth/logout", status_code=204)
    async def log_out(token: Token, cloud: Cloud) -> None:
        await cloud.log_out(token)

    @app.delete("/account", status_code=204)
    async def delete_account(token: Token, cloud: Cloud) -> None:
        await cloud.delete_account(token)

    # Tasks

    @app.post("/tasks/sync")
    async def sync(body: Tasks, token: Token, cloud: Cloud) -> Tasks:
        return Tasks(tasks=await cloud.sync(token, body.tasks))

    # AI

    @app.post("/ai/task")
    async def create_task(body: AiRequest, ai: Ai) -> ParsedTask:
        return await ai.create_task(body)

    @app.post("/ai/key")
    async def check_key(body: ApiKey, ai: Ai) -> KeyCheck:
        return KeyCheck(valid=await ai.is_key_valid(body.key))

    return app
