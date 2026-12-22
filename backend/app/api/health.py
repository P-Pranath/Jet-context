"""Health check endpoint — verifies database and Redis connectivity."""
import logging

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.schemas import HealthResponse
from app.services import cache_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
async def health_check(db: AsyncSession = Depends(get_db)) -> HealthResponse:
    """Return health status of the API, database, and Redis."""
    db_status = "connected"
    redis_status = "connected"

    try:
        await db.execute(text("SELECT 1"))
    except Exception as exc:
        logger.error("Database health check failed: %s", type(exc).__name__)
        db_status = "disconnected"

    try:
        redis_ok = await cache_service.health_check()
        if not redis_ok:
            redis_status = "disconnected"
    except Exception as exc:
        logger.error("Redis health check failed: %s", type(exc).__name__)
        redis_status = "disconnected"

    return HealthResponse(
        status="ok" if db_status == "connected" else "degraded",
        database=db_status,
        redis=redis_status,
    )
