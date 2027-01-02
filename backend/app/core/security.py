import base64
import hashlib
import hmac
import ipaddress
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import SecretStr

from .config import Settings
from .errors import AppError

ACCESS_SECONDS = 3600
ALGORITHM = "HS256"

_hasher = PasswordHasher()
_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


# Checked when there is no such account, so that the answer takes equally long.
_NO_PASSWORD = _hasher.hash(secrets.token_urlsafe())


def is_password(password: str, saved: str | None) -> bool:
    try:
        return _hasher.verify(saved or _NO_PASSWORD, password) and saved is not None
    except (VerificationError, InvalidHashError):
        return False


def new_token() -> str:
    return secrets.token_urlsafe(48)


def new_code() -> str:
    return f"{secrets.randbelow(1_000_000):06}"


def fingerprint(token: str) -> str:
    """What is stored instead of a token. Tokens are long and random, so a fast hash is enough."""
    return hashlib.sha256(token.encode()).hexdigest()


def client_address(request: Request, settings: Settings) -> str:
    """Only Vercel's own header is trusted, because anybody can send the others."""
    if settings.vercel:
        return request.headers.get("x-vercel-forwarded-for", "").split(",")[0].strip()
    return request.client.host if request.client else ""


def network_fingerprint(secret: SecretStr, address: str) -> str:
    """One home has a whole block of IPv6 addresses, so only the first half counts."""
    try:
        ip = ipaddress.ip_address(address)
        if ip.version == 6:
            address = str(ipaddress.ip_network((ip, 64), strict=False))
    except ValueError:
        pass
    return hmac.new(secret.get_secret_value().encode(), address.encode(), hashlib.sha256).hexdigest()


def create_access_token(secret: SecretStr, user_id: uuid.UUID) -> str:
    now = datetime.now(UTC)
    claims = {"sub": str(user_id), "iat": now, "exp": now + timedelta(seconds=ACCESS_SECONDS)}
    return jwt.encode(claims, secret.get_secret_value(), ALGORITHM)


def read_access_token(secret: SecretStr, token: str) -> uuid.UUID:
    try:
        claims = jwt.decode(
            token, secret.get_secret_value(), algorithms=[ALGORITHM], options={"require": ["exp", "sub"]}
        )
        return uuid.UUID(claims["sub"])
    except (jwt.InvalidTokenError, ValueError):
        # The app then gets a new one with its refresh token.
        raise AppError(401, "token_expired", "Your login has to be renewed. Try again.")


def get_user_id(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> uuid.UUID:
    token = credentials.credentials if credentials else ""
    return read_access_token(request.app.state.settings.jwt_secret, token)


# Whoever is logged in. Every feature uses it, and only ever touches the rows of this user.
UserId = Annotated[uuid.UUID, Depends(get_user_id)]


class Vault:
    """Encrypts what the database must not be able to read."""

    def __init__(self, secret: SecretStr):
        key = hashlib.sha256(secret.get_secret_value().encode()).digest()
        self._fernet = Fernet(base64.urlsafe_b64encode(key))

    def lock(self, text: str) -> str:
        return self._fernet.encrypt(text.encode()).decode()

    def unlock(self, text: str) -> str | None:
        """None if the secret has been changed."""
        try:
            return self._fernet.decrypt(text.encode()).decode()
        except InvalidToken:
            return None
