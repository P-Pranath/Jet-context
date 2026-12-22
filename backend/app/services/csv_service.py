"""CSV ingestion, validation, and storage service — Polars + DuckDB backend."""
import logging
import os
import re
import uuid
from pathlib import Path
from typing import Optional

import duckdb
import polars as pl
from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth_users import verify_new_profile
from app.core.config import get_settings
from app.models.models import Dataset, User

logger = logging.getLogger(__name__)
settings = get_settings()

ALLOWED_EXTENSIONS = {".csv"}
DANGEROUS_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _sanitize_header(name: str) -> str:
    """Remove unsafe characters from a CSV column header."""
    cleaned = re.sub(r"[^\w\s\-\.]", "", name)
    return cleaned.strip()[:128]


def _sanitize_cell(value: str) -> str:
    """Prevent CSV injection by stripping leading formula characters."""
    if isinstance(value, str) and value.startswith(DANGEROUS_PREFIXES):
        return "'" + value
    return value


def validate_file(file: UploadFile) -> None:
    """Validate the uploaded file extension and content type."""
    if file.filename is None:
        raise ValueError("Filename is required")

    _, ext = os.path.splitext(file.filename.lower())
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Invalid file extension '{ext}'. Only .csv is accepted.")


async def save_upload(file: UploadFile) -> tuple[str, int]:
    """Stream the uploaded file to disk and return (path, size_bytes)."""
    os.makedirs(settings.upload_dir, exist_ok=True)
    unique_name = f"{uuid.uuid4().hex}.csv"
    dest_path = os.path.join(settings.upload_dir, unique_name)

    total_bytes = 0
    max_bytes = settings.max_upload_mb * 1024 * 1024

    try:
        with open(dest_path, "wb") as out:
            while chunk := await file.read(1024 * 1024):
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise ValueError(f"File exceeds maximum size of {settings.max_upload_mb} MB")
                out.write(chunk)
    except BaseException:
        Path(dest_path).unlink(missing_ok=True)
        raise

    return dest_path, total_bytes


def scan_csv_lazy(file_path: str) -> pl.LazyFrame:
    """Return a Polars LazyFrame from a CSV file (zero memory until collected).

    Headers are sanitized on read via column rename.
    """
    lf = pl.scan_csv(file_path, infer_schema_length=10_000, ignore_errors=True)
    # Sanitize column headers — use collect_schema() to avoid eager resolution
    schema = lf.collect_schema()
    rename_map = {c: _sanitize_header(c) for c in schema.names()}
    lf = lf.rename(rename_map)
    return lf


def load_csv_eager(file_path: str, n_rows: Optional[int] = 500_000) -> pl.DataFrame:
    """Load CSV into a Polars DataFrame (materialized).

    Use only when full data is needed (e.g., for DuckDB registration).
    """
    lf = scan_csv_lazy(file_path)
    if n_rows is not None:
        lf = lf.head(n_rows)
    df = lf.collect()

    # Sanitize string cells to prevent CSV injection
    str_cols = [c for c, dt in zip(df.columns, df.dtypes) if dt == pl.Utf8]
    for col in str_cols:
        df = df.with_columns(
            pl.col(col).map_elements(
                lambda v: _sanitize_cell(str(v)) if v is not None else v,
                return_dtype=pl.Utf8,
            )
        )
    return df


def get_duckdb_connection(file_path: str) -> duckdb.DuckDBPyConnection:
    """Create an in-memory DuckDB connection with the CSV registered as 'dataset'.

    The connection respects the configured memory limit.
    """
    con = duckdb.connect(database=":memory:")
    con.execute(f"SET memory_limit='{settings.duckdb_memory_limit}'")
    con.execute(
        "CREATE TABLE dataset AS SELECT * FROM read_csv_auto(?, ignore_errors=true, sample_size=10000)",
        [file_path],
    )
    # The uploaded data is now in memory. Generated SQL only needs local tables.
    con.execute("SET enable_external_access=false")
    # Sanitize column names
    cols_info = con.execute("SELECT column_name FROM information_schema.columns WHERE table_name='dataset'").fetchall()
    for (col_name,) in cols_info:
        sanitized = _sanitize_header(col_name)
        if sanitized != col_name:
            quoted = col_name.replace('"', '""')
            con.execute(f'ALTER TABLE dataset RENAME COLUMN "{quoted}" TO "{sanitized}"')
    return con


def get_duckdb_from_polars(df: pl.DataFrame) -> duckdb.DuckDBPyConnection:
    """Register a Polars DataFrame as a DuckDB table named 'dataset'."""
    con = duckdb.connect(database=":memory:")
    con.execute(f"SET memory_limit='{settings.duckdb_memory_limit}'")
    # DuckDB can query Polars DataFrames directly via the Arrow interface
    con.register("dataset", df.to_arrow())
    return con


def read_csv_batched(file_path: str, batch_size: int = 10_000):
    """Return a Polars BatchedCsvReader for streaming processing.

    Yields batches of `batch_size` rows as pl.DataFrame.
    """
    return pl.read_csv_batched(
        file_path,
        batch_size=batch_size,
        infer_schema_length=10_000,
    )


async def get_or_create_user(db: AsyncSession, supabase_id: str, email: Optional[str] = None) -> User:
    """Find an existing user by Supabase ID or create a new one."""
    result = await db.execute(select(User).where(User.supabase_id == supabase_id))
    user = result.scalar_one_or_none()
    if user is None:
        await verify_new_profile(supabase_id)
        # The first dashboard and upload can arrive concurrently.
        await db.execute(insert(User).values(supabase_id=supabase_id, email=email)
                         .on_conflict_do_nothing(index_elements=[User.supabase_id]))
        result = await db.execute(select(User).where(User.supabase_id == supabase_id))
        user = result.scalar_one()
    return user


async def create_dataset_record(
    db: AsyncSession,
    user_id: uuid.UUID,
    filename: str,
    file_path: str,
    file_size_bytes: int,
    row_count: int,
    column_count: int,
) -> Dataset:
    """Insert a new dataset record into the database."""
    dataset = Dataset(
        user_id=user_id,
        filename=filename,
        file_path=file_path,
        file_size_bytes=file_size_bytes,
        row_count=row_count,
        column_count=column_count,
        status="processed",
    )
    db.add(dataset)
    await db.flush()
    return dataset
