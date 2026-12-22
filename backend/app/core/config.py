"""Application configuration loaded from environment variables."""
from urllib.parse import urlsplit
from typing import Any, Optional
from pydantic import field_validator
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    """Global application settings."""

    port: int = 8000
    upload_dir: str = "/tmp/uploads"
    max_upload_mb: int = 500
    rate_limit_per_minute: int = 60

    # Database (Supabase / Postgres)
    # Force asyncpg driver if not present (required by create_async_engine)
    database_url: str = "postgresql+asyncpg://user:pass@localhost:5432/db"

    # Redis (Upstash)
    redis_url: str = "redis://localhost:6379/0"
    cache_ttl_seconds: int = 3600

    cors_origins: str = "https://jetcontext.vercel.app,http://localhost:5173,http://127.0.0.1:5173"
    database_ca_file: Optional[str] = None

    # Cost tracking (per 1K tokens) - default to GPT-4o-mini pricing
    input_token_cost: float = 0.00015
    output_token_cost: float = 0.0006

    # Supabase Auth
    supabase_jwt_secret: Optional[str] = None
    supabase_url: Optional[str] = None
    supabase_service_role_key: Optional[str] = None

    # Data engine (Polars + DuckDB)
    data_engine: str = "duckdb"
    duckdb_memory_limit: str = "1GB"
    polars_max_threads: int = 4

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}

    @field_validator("supabase_url")
    @classmethod
    def normalize_supabase_url(cls, value: Optional[str]) -> Optional[str]:
        if not value:
            return None
        origin = value.strip().rstrip("/")
        url = urlsplit(origin)
        local = url.hostname in {"localhost", "127.0.0.1", "::1"}
        if (not url.hostname or url.username or url.password or url.path or url.query or url.fragment
                or (url.scheme != "https" and not (local and url.scheme == "http"))):
            raise ValueError("SUPABASE_URL must be an HTTPS project origin")
        return origin

    @field_validator("database_url", mode="before")
    def assemble_db_connection(cls, v: str | None, info) -> Any:
        if isinstance(v, str):
            v = v.strip()
            # Handle standard Postgres schemes
            if v.startswith("postgres://"):
                v = v.replace("postgres://", "postgresql+asyncpg://", 1)
            elif v.startswith("postgresql://"):
                v = v.replace("postgresql://", "postgresql+asyncpg://", 1)
            elif v.startswith("postgresql+psycopg://"):
                v = v.replace("postgresql+psycopg://", "postgresql+asyncpg://", 1)
            
            # Handle missing scheme (likely copy-paste error in Render) -> //host...
            elif v.startswith("//"):
                v = f"postgresql+asyncpg:{v}"

            # Strip sslmode param if present — asyncpg doesn't support it as a URL param.
            # SSL is handled via connect_args in database.py instead.
            import re
            v = re.sub(r"[?&]sslmode=[^&]*", "", v)
        return v


@lru_cache()
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
