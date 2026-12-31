from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.features.tasks.schemas import Category, Repeat


class OpenTask(BaseModel):
    id: int
    title: str = Field(max_length=1_000)


class AiRequest(BaseModel):
    """Either text, or AAC audio as base64."""

    keys: list[str] = Field(min_length=1, max_length=20, repr=False)
    text: str | None = Field(default=None, max_length=10_000)
    audio: str | None = Field(default=None, max_length=8_000_000, repr=False)
    model: str | None = None
    accurate: bool = False
    now: datetime = Field(description="The user's own time when it was said, without a zone")
    groups: list[str] = Field(default=[], max_length=500)
    open: list[OpenTask] = Field(default=[], max_length=5_000)

    @model_validator(mode="after")
    def one_input(self):
        if (self.text is None) == (self.audio is None):
            raise ValueError("Send text or audio")
        self.now = self.now.replace(tzinfo=None)
        return self


class ParsedTask(BaseModel):
    title: str
    description: str
    category: Category
    group: str = ""
    repeat: Repeat = Repeat.NEVER
    remind: str = ""
    add_to: int | None = Field(default=None, description="The open task that this could be added to, as these points")
    points: str = ""


class AiReply(BaseModel):
    """[requests] and [tokens] are what Gemini itself counted."""

    tasks: list[ParsedTask]
    heard: str = ""
    requests: int
    tokens: int


class ApiKey(BaseModel):
    key: str = Field(max_length=400, repr=False)


class KeyCheck(BaseModel):
    """None means that Gemini could not be asked right now."""

    valid: bool | None
