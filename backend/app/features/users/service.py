"""Accounts. Other features use only this file, never the tables."""

import hashlib
import json
import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token as google_tokens
from sqlalchemy.orm import Session as Db

from app.core.config import Settings
from app.core.errors import AppError, session_expired
from app.core.security import (
    ACCESS_SECONDS, Vault, create_access_token, fingerprint, hash_password, is_password, network_fingerprint,
    new_code, new_token,
)

from . import repository
from .models import EmailCode, User, UserSession
from .schemas import ApiKeys, Purpose, Session

MAX_FAILED = 10
MAX_SIGN_UPS = 10  # In one hour from one network. Many phones can share one.
LOCK = timedelta(minutes=15)
CODE_LIFE = timedelta(hours=1)
CODE_PAUSE = timedelta(minutes=1)
SESSION_LIFE = timedelta(days=180)
# An answer can get lost on the way, so the token before the newest one works a little longer.
GRACE = timedelta(seconds=60)

SUBJECTS = {"signup": "Confirm your email", "recovery": "Reset your password"}

# Sends a text to an address. It may run later.
Send = Callable[[str, str, str], None]


def _now() -> datetime:
    return datetime.now(UTC)


def _start_session(db: Db, settings: Settings, user: User) -> Session:
    token = new_token()
    repository.add_session(db, UserSession(user_id=user.id, token_hash=fingerprint(token), renewed_at=_now()))
    return _session(settings, user, token)


def _session(settings: Settings, user: User, refresh_token: str) -> Session:
    return Session(
        email=user.email, access_token=create_access_token(settings.jwt_secret, user.id),
        refresh_token=refresh_token, expires_in=ACCESS_SECONDS,
    )


def limit_sign_ups(db: Db, settings: Settings, address: str) -> None:
    hour = _now().replace(minute=0, second=0, microsecond=0)
    count = repository.count_sign_up(db, network_fingerprint(settings.jwt_secret, address), hour)
    if count > MAX_SIGN_UPS:
        raise AppError(429, "too_many", "Too many new accounts from this network. Try again in an hour.")


def sign_up(db: Db, settings: Settings, send: Send, email: str, password: str) -> Session | None:
    """None if the user must first enter the code sent to the address."""
    user = repository.by_email(db, email)
    if user is None:
        user = repository.add_user(db, email, hash_password(password), confirmed=not settings.sends_email)
    elif not user.confirmed:
        user.password_hash = hash_password(password)  # The address was never proven, so anybody may start again.
    else:
        user = None
    if user is None:
        raise AppError(409, "user_already_exists", "This email already has an account. Log in instead.")
    if user.confirmed:
        return _start_session(db, settings, user)
    _send_code(db, send, user, "signup")
    return None


def log_in(db: Db, settings: Settings, email: str, password: str) -> Session | AppError:
    """An error is returned instead of raised, because the count of wrong passwords must still be saved."""
    user = repository.by_email(db, email)
    if user and user.locked_until and user.locked_until > _now():
        return AppError(429, "locked", "Too many wrong passwords. Try again in 15 minutes.")
    if not is_password(password, user and user.password_hash):
        if user:
            user.failed_logins += 1
            if user.failed_logins >= MAX_FAILED:
                user.failed_logins, user.locked_until = 0, _now() + LOCK
        return AppError(400, "invalid_credentials", "Wrong email or password.")
    user.failed_logins, user.locked_until = 0, None
    if not user.confirmed and settings.sends_email:
        return AppError(400, "email_not_confirmed", "Confirm your email first.")
    return _start_session(db, settings, user)


def log_in_with_google(db: Db, settings: Settings, id_token: str, nonce: str) -> Session:
    if not settings.google_client_id:
        raise AppError(400, "google_off", "Google login isn't set up on this server.")
    try:
        account = google_tokens.verify_oauth2_token(id_token, GoogleRequest(), settings.google_client_id)
    except TransportError:
        raise AppError(502, "unavailable", "Google can't be reached. Try again later.")
    except (GoogleAuthError, ValueError):
        raise AppError(400, "google_failed", "Google login failed. Try again.")
    # The app gave Google only the hash.
    if account.get("nonce") != hashlib.sha256(nonce.encode()).hexdigest() or not account.get("email_verified"):
        raise AppError(400, "google_failed", "Google login failed. Try again.")
    email = account["email"].lower()
    user = repository.by_email(db, email) or repository.add_user(db, email, None, confirmed=True)
    if user is None:
        raise AppError(409, "try_again", "Google login failed. Try again.")
    if not user.confirmed:
        # Whoever chose this password never proved that the address is theirs.
        user.password_hash, user.confirmed = None, True
        repository.delete_sessions(db, user.id)
    return _start_session(db, settings, user)


def _send_code(db: Db, send: Send, user: User, purpose: Purpose) -> None:
    old = repository.get_code(db, user.id, purpose)
    if old and old.sent_at > _now() - CODE_PAUSE:
        return  # The code from a moment ago still works.
    code = new_code()
    repository.save_code(db, EmailCode(
        user_id=user.id, purpose=purpose, code_hash=hash_password(code), sent_at=_now(), attempts=0,
    ))
    send(user.email, f"Done: {SUBJECTS[purpose]}",
         f"Your code is {code}\n\nIt works for one hour. If you didn't ask for it, ignore this email.")


def ask_code(db: Db, settings: Settings, send: Send, email: str, purpose: Purpose) -> None:
    """Never tells whether the account exists."""
    if not settings.sends_email:
        raise AppError(400, "email_off", "Password emails aren't set up on this server yet.")
    user = repository.by_email(db, email)
    if user and (purpose == "recovery" or not user.confirmed):
        _send_code(db, send, user, purpose)


def _use_code(db: Db, email: str, purpose: Purpose, code: str) -> User | None:
    """The user if the code is right. Five wrong tries make it useless."""
    user = repository.by_email(db, email)
    saved = user and repository.get_code(db, user.id, purpose)
    if not saved or saved.attempts >= 5 or saved.sent_at < _now() - CODE_LIFE:
        return None
    saved.attempts += 1
    if not is_password(code, saved.code_hash):
        return None
    saved.attempts = 5  # It works once.
    return user


def _wrong_code() -> AppError:
    return AppError(400, "otp_expired", "The code is wrong or too old. Check it or ask for a new one.")


def confirm(db: Db, settings: Settings, email: str, password: str, code: str) -> Session | AppError:
    """Without the password, somebody could sign up with a stranger's address, and the stranger
    would then confirm a password that somebody else knows."""
    user = _use_code(db, email, "signup", code)
    if user is None or not is_password(password, user.password_hash):
        return _wrong_code()
    user.confirmed = True
    return _start_session(db, settings, user)


def reset_password(db: Db, settings: Settings, email: str, code: str, password: str) -> Session | AppError:
    """Logs out all other phones, in case somebody else knew the old password."""
    user = _use_code(db, email, "recovery", code)
    if user is None:
        return _wrong_code()
    user.password_hash, user.confirmed = hash_password(password), True
    user.failed_logins, user.locked_until = 0, None
    repository.delete_sessions(db, user.id)
    return _start_session(db, settings, user)


def refresh(db: Db, settings: Settings, token: str) -> Session:
    now, given = _now(), fingerprint(token)
    session = repository.session_by_token(db, given)
    if session is None or session.renewed_at < now - SESSION_LIFE:
        raise session_expired()
    if session.token_hash != given and session.renewed_at < now - GRACE:
        raise session_expired()
    new = new_token()
    session.previous_hash, session.token_hash, session.renewed_at = given, fingerprint(new), now
    return _session(settings, repository.by_id(db, session.user_id), new)


def log_out(db: Db, token: str) -> None:
    session = repository.session_by_token(db, fingerprint(token))
    if session:
        db.delete(session)


def check(db: Db, user_id: uuid.UUID) -> None:
    """An access token lives a little longer than a deleted account."""
    if repository.by_id(db, user_id) is None:
        raise session_expired()


def delete_account(db: Db, user_id: uuid.UUID) -> None:
    repository.delete_user(db, user_id)


def load_keys(db: Db, vault: Vault, user_id: uuid.UUID) -> ApiKeys | None:
    check(db, user_id)
    saved = repository.get_keys(db, user_id)
    text = saved and vault.unlock(saved.encrypted)
    return ApiKeys(keys=json.loads(text), changed_at=saved.changed_at) if text else None


def save_keys(db: Db, vault: Vault, user_id: uuid.UUID, keys: ApiKeys) -> None:
    check(db, user_id)
    repository.save_keys(db, user_id, vault.lock(json.dumps(keys.keys)), keys.changed_at)
