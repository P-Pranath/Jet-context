"""Pydantic v2 schemas for request/response validation."""
import uuid
from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


# ─── Dataset ────────────────────────────────────────────────────
class DatasetUploadResponse(BaseModel):
    dataset_id: uuid.UUID
    filename: str
    file_size_bytes: int
    row_count: int
    column_count: int
    status: str
    message: str = "File uploaded and profiled successfully"


class DatasetListItem(BaseModel):
    id: uuid.UUID
    filename: str
    file_size_bytes: int
    row_count: Optional[int] = None
    column_count: Optional[int] = None
    status: str
    created_at: datetime


class DatasetListResponse(BaseModel):
    datasets: list[DatasetListItem]
    total: int


# ─── Profile ────────────────────────────────────────────────────
class ColumnMeta(BaseModel):
    name: str
    dtype: str
    null_count: int = 0
    null_pct: float = 0.0
    unique_count: int = 0
    min: Optional[Any] = None
    max: Optional[Any] = None
    mean: Optional[float] = None
    median: Optional[float] = None
    std: Optional[float] = None
    top_values: Optional[list[Any]] = None


class DatasetProfileResponse(BaseModel):
    dataset_id: uuid.UUID
    row_count: int
    column_count: int
    columns: list[ColumnMeta]
    sample_rows: list[dict[str, Any]]
    summary: Optional[str] = None


# ─── Query ──────────────────────────────────────────────────────
class QueryRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=2000)


class QueryHistoryItem(BaseModel):
    id: uuid.UUID
    question: str
    answer: Optional[str] = None
    prompt_tokens: int = 0
    completion_tokens: int = 0
    cost_usd: float = 0.0
    model_used: Optional[str] = None
    latency_ms: Optional[int] = None
    created_at: datetime


class QueryHistoryResponse(BaseModel):
    queries: list[QueryHistoryItem]
    total: int


# ─── Usage / Cost ───────────────────────────────────────────────
class UsageSummary(BaseModel):
    total_tokens: int
    total_cost_usd: float
    query_count: int


# ─── Health ─────────────────────────────────────────────────────
class HealthResponse(BaseModel):
    status: str = "ok"
    version: str = "1.0.0"
    database: str = "connected"
    redis: str = "connected"


# ─── Errors ─────────────────────────────────────────────────────
class ErrorResponse(BaseModel):
    detail: str
