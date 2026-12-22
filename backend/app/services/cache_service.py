"""Redis caching service — stores profiling and query results with TTL."""
import json
import logging
from typing import Any, Optional

import redis.asyncio as redis

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

_pool: Optional[redis.Redis] = None


async def get_redis() -> redis.Redis:
    """Return a reusable async Redis client (lazy-initialized connection pool)."""
    global _pool
    if _pool is None:
        _pool = redis.from_url(
            settings.redis_url,
            decode_responses=True,
            socket_connect_timeout=5,
            socket_timeout=10,
        )
    return _pool


async def cache_get(key: str) -> Optional[Any]:
    """Retrieve a JSON-deserialized value from Redis, or None."""
    try:
        client = await get_redis()
        raw = await client.get(key)
        if raw is not None:
            logger.debug("Cache HIT: %s", key)
            return json.loads(raw)
        logger.debug("Cache MISS: %s", key)
        return None
    except Exception as exc:
        logger.warning("Redis GET failed (key=%s): %s", key, type(exc).__name__)
        return None


async def cache_set(key: str, value: Any, ttl: Optional[int] = None) -> None:
    """Store a JSON-serializable value in Redis with optional TTL."""
    try:
        client = await get_redis()
        ttl = ttl or settings.cache_ttl_seconds
        payload = json.dumps(value, default=str)
        await client.setex(key, ttl, payload)
        logger.debug("Cache SET: %s (TTL=%ds)", key, ttl)
    except Exception as exc:
        logger.warning("Redis SET failed (key=%s): %s", key, type(exc).__name__)


async def cache_delete(key: str) -> None:
    """Delete a key from Redis."""
    try:
        client = await get_redis()
        await client.delete(key)
    except Exception as exc:
        logger.warning("Redis DELETE failed (key=%s): %s", key, type(exc).__name__)


async def health_check() -> bool:
    """Return True if Redis is reachable."""
    try:
        client = await get_redis()
        return await client.ping()
    except Exception:
        return False


async def clear_dataset_cache(dataset_id: str) -> bool:
    """Remove profile, indexed rows and cached answers for a dataset."""
    try:
        client = await get_redis()
        await client.delete(f"profile:{dataset_id}", f"data:{dataset_id}:rows",
                            f"index:{dataset_id}:words")
        batch = []
        async for key in client.scan_iter(match=f"query:{dataset_id}:*", count=100):
            batch.append(key)
            if len(batch) >= 100:
                await client.delete(*batch)
                batch.clear()
        if batch:
            await client.delete(*batch)
        return True
    except Exception as exc:
        logger.warning("Cache cleanup incomplete for %s: %s", dataset_id, type(exc).__name__)
        return False
