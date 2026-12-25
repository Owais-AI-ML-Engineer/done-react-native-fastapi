from enum import Enum

from pydantic import BaseModel, Field


class Category(str, Enum):
    IMPORTANT_URGENT = "IMPORTANT_URGENT"
    NOT_IMPORTANT_URGENT = "NOT_IMPORTANT_URGENT"
    IMPORTANT_NOT_URGENT = "IMPORTANT_NOT_URGENT"
    NOT_IMPORTANT_NOT_URGENT = "NOT_IMPORTANT_NOT_URGENT"


class Task(BaseModel):
    """Same columns as the table. The id is the creation time in milliseconds.

    A deleted task is kept without its text, so that other phones delete it too.
    """

    id: int
    title: str
    description: str
    category: Category
    completed_at: int | None = None
    updated_at: int
    deleted: bool = False


class Tasks(BaseModel):
    tasks: list[Task]


class Email(BaseModel):
    email: str


class Password(BaseModel):
    password: str


class Credentials(Email, Password):
    pass


class GoogleLogin(BaseModel):
    id_token: str
    nonce: str


class Code(Email):
    type: str = Field(pattern="^(signup|recovery)$")
    token: str


class RefreshToken(BaseModel):
    refresh_token: str


class Session(BaseModel):
    access_token: str
    refresh_token: str
    expires_in: int


class SignUpResult(BaseModel):
    """No session means that the code from the email must be entered first."""

    session: Session | None


class AiRequest(BaseModel):
    """Either text, or AAC audio as base64 (about 25 minutes at most)."""

    keys: list[str] = Field(min_length=1, max_length=20, repr=False)
    text: str | None = Field(default=None, max_length=10_000)
    audio: str | None = Field(default=None, max_length=8_000_000, repr=False)
    model: str | None = None
    accurate: bool = False


class ParsedTask(BaseModel):
    title: str
    description: str
    category: Category


class ApiKey(BaseModel):
    key: str = Field(repr=False)


class KeyCheck(BaseModel):
    """None means that Gemini could not be asked right now."""

    valid: bool | None
