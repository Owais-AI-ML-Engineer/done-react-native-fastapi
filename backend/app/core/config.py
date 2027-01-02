from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from the environment or from .env."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    # For changes of the tables, if the usual address goes through a connection pool.
    database_url_unpooled: str = ""
    jwt_secret: SecretStr = Field(min_length=32)
    keys_secret: SecretStr = Field(min_length=32)

    # Set by Vercel itself.
    vercel: bool = False

    google_client_id: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: SecretStr = SecretStr("")
    smtp_from: str = ""

    @field_validator("database_url", "database_url_unpooled")
    @classmethod
    def with_driver(cls, url: str) -> str:
        """Hosting services give an address that starts with postgres:// or postgresql://."""
        kind, separator, rest = url.partition("://")
        return f"postgresql+psycopg://{rest}" if separator and kind in ("postgres", "postgresql") else url

    @property
    def sends_email(self) -> bool:
        return self.smtp_host != ""
