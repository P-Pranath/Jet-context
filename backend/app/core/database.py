"""Async SQLAlchemy database engine and session management."""
import ssl

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings

settings = get_settings()

_db = make_url(settings.database_url)
_connect_args: dict = {}
if _db.host not in (None, "localhost", "::1", "127.0.0.1"):
    _connect_args["ssl"] = ssl.create_default_context(cafile=settings.database_ca_file or None)
if _db.port == 6543:
    _connect_args.update(statement_cache_size=0, prepared_statement_cache_size=0)

engine = create_async_engine(
    settings.database_url,
    echo=False,
    hide_parameters=True,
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
