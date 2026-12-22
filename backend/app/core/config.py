"""Application configuration loaded from environment variables."""
import os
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

    # OpenAI (or compatible)
    # Default URL is None (standard OpenAI), can be overridden for Groq/Gemini/Ollama
    openai_api_key: str = ""
    openai_base_url: Optional[str] = None
    model_name: str = "gpt-4o-mini"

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
        return value.strip().rstrip("/") if value else None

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
