from fastapi import APIRouter, BackgroundTasks, Request

from app.core.database import Db
from app.core.email import send_email
from app.core.errors import AppError
from app.core.security import UserId, client_address

from . import service
from .schemas import (
    ApiKeys, AskCode, Confirm, GoogleLogin, LogIn, RefreshToken, ResetPassword, SavedApiKeys, Session, SignUp,
    SignUpResult,
)

router = APIRouter(tags=["users"])


def _sender(request: Request, background: BackgroundTasks) -> service.Send:
    settings = request.app.state.settings
    return lambda to, subject, text: background.add_task(send_email, settings, to, subject, text)


def _finish(db: Db, result: Session | AppError) -> Session:
    """Saves the count of wrong tries before the error undoes the transaction."""
    if isinstance(result, AppError):
        db.commit()
        raise result
    return result


@router.post("/auth/signup")
def sign_up(body: SignUp, request: Request, background: BackgroundTasks, db: Db) -> SignUpResult:
    settings = request.app.state.settings
    # Saved on its own, so that it counts even if the sign-up fails.
    with request.app.state.sessions.begin() as counting:
        service.limit_sign_ups(counting, settings, client_address(request, settings))
    return SignUpResult(session=service.sign_up(db, settings, _sender(request, background), body.email, body.password))


@router.post("/auth/login")
def log_in(body: LogIn, request: Request, db: Db) -> Session:
    return _finish(db, service.log_in(db, request.app.state.settings, body.email, body.password))


@router.post("/auth/google")
def log_in_with_google(body: GoogleLogin, request: Request, db: Db) -> Session:
    return service.log_in_with_google(db, request.app.state.settings, body.id_token, body.nonce)


@router.post("/auth/code", status_code=204)
def ask_code(body: AskCode, request: Request, background: BackgroundTasks, db: Db) -> None:
    service.ask_code(db, request.app.state.settings, _sender(request, background), body.email, body.purpose)


@router.post("/auth/confirm")
def confirm(body: Confirm, request: Request, db: Db) -> Session:
    return _finish(db, service.confirm(db, request.app.state.settings, body.email, body.password, body.code))


@router.post("/auth/reset")
def reset_password(body: ResetPassword, request: Request, db: Db) -> Session:
    return _finish(db, service.reset_password(db, request.app.state.settings, body.email, body.code, body.password))


@router.post("/auth/refresh")
def refresh(body: RefreshToken, request: Request, db: Db) -> Session:
    return service.refresh(db, request.app.state.settings, body.refresh_token)


@router.post("/auth/logout", status_code=204)
def log_out(body: RefreshToken, db: Db) -> None:
    service.log_out(db, body.refresh_token)


@router.delete("/users/me", status_code=204)
def delete_account(user_id: UserId, db: Db) -> None:
    service.delete_account(db, user_id)


@router.get("/users/me/api-keys")
def load_keys(user_id: UserId, request: Request, db: Db) -> SavedApiKeys:
    return SavedApiKeys(saved=service.load_keys(db, request.app.state.vault, user_id))


@router.put("/users/me/api-keys", status_code=204)
def save_keys(body: ApiKeys, user_id: UserId, request: Request, db: Db) -> None:
    service.save_keys(db, request.app.state.vault, user_id, body)
