"""Query endpoint — natural language questions answered via SSE streaming."""
import json
import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Dataset, DatasetProfile, Query as QueryModel
from app.schemas.schemas import QueryRequest, QueryHistoryResponse, QueryHistoryItem, UsageSummary, ColumnMeta
from app.services import (
    ai_optimization_service as ai_opt,
    cache_service,
    cost_service,
    csv_service,
    openai_service,
)
from app.utils.hashing import make_cache_key
from app.utils.token_estimator import estimate_tokens

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["Query"])


@router.post("/dataset/{dataset_id}/query")
async def query_dataset(
    dataset_id: uuid.UUID,
    body: QueryRequest,
    request: Request,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EventSourceResponse:
    """Accept a natural language question, optimize the prompt, and stream the LLM response via SSE."""
    user_id_str: str = user["sub"]

    # Prompt injection check
    if ai_opt.detect_prompt_injection(body.question):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query rejected: potential prompt injection detected.",
        )

    # Fetch dataset
    ds_result = await db.execute(select(Dataset).where(Dataset.id == dataset_id))
    dataset = ds_result.scalar_one_or_none()
    if dataset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    # Fetch profile (cache first, then DB)
    profile_cache_key = f"profile:{dataset_id}"
    cached_profile = await cache_service.cache_get(profile_cache_key)

    if cached_profile:
        columns_meta = [ColumnMeta(**c) for c in cached_profile["columns"]]
        sample_rows = cached_profile["sample_rows"]
        summary_text = cached_profile.get("summary", "")
        row_count = cached_profile["row_count"]
    else:
        prof_result = await db.execute(
            select(DatasetProfile).where(DatasetProfile.dataset_id == dataset_id)
        )
        profile_db = prof_result.scalar_one_or_none()
        if profile_db is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset profile not found")
        columns_meta = [ColumnMeta(**c) for c in profile_db.columns_metadata]
        sample_rows = profile_db.sample_rows
        summary_text = profile_db.summary_text or ""
        row_count = dataset.row_count or 0

    # Check query cache
    query_cache_key = make_cache_key(str(dataset_id), body.question)
    cached_answer = await cache_service.cache_get(query_cache_key)

    db_user = await csv_service.get_or_create_user(db, user_id_str, user.get("email"))

    if cached_answer:
        async def cached_stream():
            yield {"event": "thinking", "data": json.dumps({"step": "cache_hit"})}
            yield {"event": "token", "data": json.dumps({"content": cached_answer["answer"]})}
            yield {
                "event": "done",
                "data": json.dumps({
                    "prompt_tokens": cached_answer.get("prompt_tokens", 0),
                    "completion_tokens": cached_answer.get("completion_tokens", 0),
                    "source": "cache",
                }),
            }

        return EventSourceResponse(cached_stream())

    # ─── AI Optimization Pipeline (Polars + DuckDB) ──────────────
    keywords = ai_opt.extract_keywords(body.question)
    relevant_cols = ai_opt.select_relevant_columns(columns_meta, keywords)

    # Create DuckDB connection from CSV for aggregation / filtering / compute
    con = None
    all_columns: list[str] = []
    try:
        con = csv_service.get_duckdb_connection(dataset.file_path)
        all_columns = [
            row[0] for row in con.execute(
                "SELECT column_name FROM information_schema.columns WHERE table_name='dataset'"
            ).fetchall()
        ]
    except Exception as exc:
        logger.warning("DuckDB connection failed: %s", exc)

    # ─── Compute-First: Exact Answer via DuckDB ──────────────────
    from app.services import compute_service
    pre_computed_result = None
    if con is not None and row_count > 0:
        pre_computed_result = await compute_service.compute_answer(
            question=body.question,
            con=con,
            columns_meta=columns_meta,
            row_count=row_count,
        )
        if pre_computed_result:
            logger.info("Pre-computed exact result for dataset %s", dataset_id)

    # Attempt row filtering via DuckDB
    source_table = "dataset"
    if con is not None:
        filter_applied = ai_opt.filter_rows_duckdb(con, body.question, all_columns)
        if filter_applied:
            source_table = "filtered"

    # Attempt pre-aggregation via DuckDB
    aggregation_result = None
    if con is not None:
        aggregation_result = ai_opt.attempt_aggregation(con, body.question, relevant_cols, all_columns)

    # Compress data for context via DuckDB
    data_context = ""
    if con is not None:
        data_context = ai_opt.compress_dataframe_for_context(con, relevant_cols, all_columns, source_table)

    # Build optimized prompt
    messages = await ai_opt.build_prompt(
        dataset_id=str(dataset_id),
        question=body.question,
        columns_meta=columns_meta,
        data_context=data_context,
        aggregation_result=aggregation_result,
        summary_text=summary_text,
        pre_computed_result=pre_computed_result,
    )

    # Estimate tokens before sending
    prompt_text = " ".join(m["content"] for m in messages)
    estimated_tokens = estimate_tokens(prompt_text)
    logger.info("Prompt estimated at %d tokens for dataset %s", estimated_tokens, dataset_id)

    # Close DuckDB connection after prompt building
    if con is not None:
        try:
            con.close()
        except Exception:
            pass

    # ─── SSE Streaming Generator ────────────────────────────────
    async def event_stream():
        full_answer = ""
        final_meta = {}

        yield {
            "event": "thinking",
            "data": json.dumps({
                "step": "analyzing",
                "relevant_columns": relevant_cols,
                "estimated_tokens": estimated_tokens,
            }),
        }

        try:
            async for chunk in openai_service.stream_completion(messages):
                if await request.is_disconnected():
                    logger.warning("Client disconnected mid-stream for dataset %s", dataset_id)
                    break

                if chunk["type"] == "token":
                    full_answer += chunk["content"]
                    yield {"event": "token", "data": json.dumps({"content": chunk["content"]})}

                elif chunk["type"] == "done":
                    final_meta = chunk
                    yield {
                        "event": "done",
                        "data": json.dumps({
                            "prompt_tokens": chunk.get("prompt_tokens", 0),
                            "completion_tokens": chunk.get("completion_tokens", 0),
                            "total_tokens": chunk.get("total_tokens", 0),
                            "latency_ms": chunk.get("latency_ms", 0),
                            "model": chunk.get("model", ""),
                            "source": "live",
                        }),
                    }

                elif chunk["type"] == "error":
                    yield {"event": "error", "data": json.dumps({"detail": chunk["content"]})}
                    return

        except Exception as exc:
            logger.exception("Streaming error for dataset %s", dataset_id)
            yield {"event": "error", "data": json.dumps({"detail": str(exc)})}
            return

        # Persist query and usage (fire-and-forget style within the generator)
        if full_answer and final_meta:
            try:
                async with db.begin_nested():
                    await cost_service.record_query(
                        db=db,
                        dataset_id=dataset_id,
                        user_id=db_user.id,
                        question=body.question,
                        answer=full_answer,
                        prompt_tokens=final_meta.get("prompt_tokens", 0),
                        completion_tokens=final_meta.get("completion_tokens", 0),
                        model_used=final_meta.get("model", ""),
                        latency_ms=final_meta.get("latency_ms"),
                    )
                    await db.commit()

                # Cache the answer
                await cache_service.cache_set(query_cache_key, {
                    "answer": full_answer,
                    "prompt_tokens": final_meta.get("prompt_tokens", 0),
                    "completion_tokens": final_meta.get("completion_tokens", 0),
                })
            except Exception as exc:
                logger.error("Failed to persist query result: %s", exc)

    return EventSourceResponse(event_stream())


@router.get("/dataset/{dataset_id}/queries", response_model=QueryHistoryResponse)
async def get_query_history(
    dataset_id: uuid.UUID,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> QueryHistoryResponse:
    """Return query history for a dataset."""
    result = await db.execute(
        select(QueryModel)
        .where(QueryModel.dataset_id == dataset_id)
        .order_by(QueryModel.created_at.desc())
        .limit(50)
    )
    queries = result.scalars().all()
    items = [
        QueryHistoryItem(
            id=q.id,
            question=q.question,
            answer=q.answer,
            prompt_tokens=q.prompt_tokens,
            completion_tokens=q.completion_tokens,
            cost_usd=q.cost_usd,
            model_used=q.model_used,
            latency_ms=q.latency_ms,
            created_at=q.created_at,
        )
        for q in queries
    ]
    return QueryHistoryResponse(queries=items, total=len(items))


@router.get("/usage", response_model=UsageSummary)
async def get_usage(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UsageSummary:
    """Return aggregated usage stats for the authenticated user."""
    db_user = await csv_service.get_or_create_user(db, user["sub"], user.get("email"))
    summary = await cost_service.get_user_usage_summary(db, db_user.id)
    return UsageSummary(**summary)
