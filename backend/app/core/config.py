from pathlib import Path
from typing import Annotated, List
from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]
ROOT_ENV_PATH = BASE_DIR.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(ROOT_ENV_PATH), ".env"],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "MIL-SECURE"
    APP_TAGLINE: str = "Xavfsizlik — bizning ustuvor vazifamiz"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'mil_secure.db').as_posix()}"

    SECRET_KEY: str = "dev-only-replace-in-production-mil-secure-secret-key"
    SESSION_TIMEOUT_MINUTES: int = 30
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    SESSION_COOKIE_NAME: str = "mil_secure_session"
    CSRF_COOKIE_NAME: str = "mil_secure_csrf"

    CORS_ORIGINS: Annotated[List[str], NoDecode] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
    ]

    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_WINDOW_MINUTES: int = 5
    AUDIT_RETENTION_DAYS: int = 90

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        if not isinstance(v, str):
            return v
        if v.startswith("sqlite:///./"):
            rel_path = v[len("sqlite:///./") :]
            return f"sqlite:///{(BASE_DIR / rel_path).as_posix()}"
        if v.startswith("postgres://"):
            return "postgresql+psycopg://" + v[len("postgres://") :]
        if v.startswith("postgresql://"):
            return "postgresql+psycopg://" + v[len("postgresql://") :]
        return v

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v):
        if isinstance(v, str):
            return [origin.strip() for origin in v.split(",") if origin.strip()]
        return v


settings = Settings()
