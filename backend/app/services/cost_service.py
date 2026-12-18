"""Cost tracking service — records token usage and estimates dollar cost."""
import logging
import uuid
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.models import Query, UsageLog

logger = logging.getLogger(__name__)
settings = get_settings()


def estimate_cost(prompt_tokens: int, completion_tokens: int) -> float:
    """Estimate the USD cost of an LLM call based on configured per-1K-token rates."""
    input_cost = (prompt_tokens / 1000) * settings.input_token_cost
    output_cost = (completion_tokens / 1000) * settings.output_token_cost
    return round(input_cost + output_cost, 8)


async def record_query(
    db: AsyncSession,
    dataset_id: uuid.UUID,
    user_id: uuid.UUID,
    question: str,
    answer: str,
    prompt_tokens: int,
    completion_tokens: int,
    model_used: str,
    latency_ms: Optional[int] = None,
) -> Query:
    """Persist a completed query with its cost metadata."""
    total_tokens = prompt_tokens + completion_tokens
    cost = estimate_cost(prompt_tokens, completion_tokens)

    query_record = Query(
        dataset_id=dataset_id,
        user_id=user_id,
        question=question,
        answer=answer,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        total_tokens=total_tokens,
        cost_usd=cost,
        model_used=model_used,
        latency_ms=latency_ms,
    )
    db.add(query_record)

    # Also log to usage_logs for aggregate tracking
    usage_log = UsageLog(
        user_id=user_id,
        action="query",
        tokens_used=total_tokens,
        cost_usd=cost,
        metadata_={"dataset_id": str(dataset_id), "model": model_used},
    )
    db.add(usage_log)
    await db.flush()

    logger.info(
        "Query recorded: user=%s tokens=%d cost=$%.6f",
        user_id,
        total_tokens,
        cost,
    )
    return query_record


async def get_user_usage_summary(db: AsyncSession, user_id: uuid.UUID) -> dict:
    """Return aggregate token usage and cost for a user."""
    result = await db.execute(
        select(
            func.coalesce(func.sum(UsageLog.tokens_used), 0).label("total_tokens"),
            func.coalesce(func.sum(UsageLog.cost_usd), 0).label("total_cost"),
            func.count(UsageLog.id).label("query_count"),
        ).where(UsageLog.user_id == user_id)
    )
    row = result.one()
    return {
        "total_tokens": int(row.total_tokens),
        "total_cost_usd": round(float(row.total_cost), 6),
        "query_count": int(row.query_count),
    }
