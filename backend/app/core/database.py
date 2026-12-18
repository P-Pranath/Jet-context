"""Async SQLAlchemy database engine and session management."""
import ssl

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings

settings = get_settings()

# Build connect_args for asyncpg:
#  - SSL context for Supabase (all non-localhost connections)
#  - Disable prepared statement cache (required for Supabase pgBouncer pooler)
_is_remote = "localhost" not in settings.database_url and "127.0.0.1" not in settings.database_url

_connect_args: dict = {}
if _is_remote:
    _ssl_ctx = ssl.create_default_context()
    _ssl_ctx.check_hostname = False
    _ssl_ctx.verify_mode = ssl.CERT_NONE          # Supabase uses self-signed certs
    _connect_args["ssl"] = _ssl_ctx
    # Session mode supports prepared statements, so we DON'T need to disable them.
    # We only need the SSL context for remote connections.
    _connect_args["ssl"] = _ssl_ctx

engine = create_async_engine(
    settings.database_url,
    echo=False,
    pool_size=5,
    max_overflow=10,
    pool_pre_ping=True,
    connect_args=_connect_args,
)

async_session_factory = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""
    pass


async def get_db() -> AsyncSession:  # type: ignore[misc]
    """FastAPI dependency that yields an async database session."""
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
