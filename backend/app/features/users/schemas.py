from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field

Email = Annotated[
    str, Field(max_length=320, pattern=r"^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$"), AfterValidator(lambda e: e.strip().lower())
]
NewPassword = Annotated[str, Field(min_length=8, max_length=200, repr=False)]
Purpose = Literal["signup", "recovery"]


class SignUp(BaseModel):
    email: Email
    password: NewPassword


class LogIn(BaseModel):
    email: Email
    password: str = Field(max_length=200, repr=False)


class GoogleLogin(BaseModel):
    """The nonce proves that Google made the token for this login."""

    id_token: str = Field(max_length=10_000, repr=False)
    nonce: str = Field(min_length=16, max_length=200, repr=False)


class AskCode(BaseModel):
    email: Email
    purpose: Purpose


class Confirm(LogIn):
    """The password shows that the code is entered by the same person who signed up."""

    code: str = Field(max_length=20, repr=False)


class ResetPassword(BaseModel):
    email: Email
    code: str = Field(max_length=20, repr=False)
    password: NewPassword


class RefreshToken(BaseModel):
    refresh_token: str = Field(max_length=200, repr=False)


class Session(BaseModel):
    email: str
    access_token: str
    refresh_token: str
    expires_in: int


class SignUpResult(BaseModel):
    """No session means that the code from the email must be entered first."""

    session: Session | None


class ApiKeys(BaseModel):
    keys: list[Annotated[str, Field(min_length=1, max_length=400)]] = Field(max_length=20, repr=False)
    changed_at: int = Field(ge=1, lt=2**63)


class SavedApiKeys(BaseModel):
    """None if no keys were ever saved."""

    saved: ApiKeys | None
