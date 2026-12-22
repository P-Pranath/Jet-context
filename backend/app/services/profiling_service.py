"""Dataset profiling — generates column metadata, statistics, and samples.

Uses Polars LazyFrames for single-pass profiling and DuckDB for heavy
aggregations. Replaces the legacy Pandas StreamingProfiler.
"""
import logging
import math
from typing import Any

import duckdb
import polars as pl
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import DatasetProfile
from app.schemas.schemas import ColumnMeta

logger = logging.getLogger(__name__)

MAX_TOP_VALUES = 10
SAMPLE_ROW_COUNT = 5
MAX_UNIQUE_CACHE = 1000


def _safe_float(val: Any) -> float | None:
    """Convert a value to Python float, handling None/NaN/Inf."""
    if val is None:
        return None
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return round(f, 6)
    except (TypeError, ValueError):
        return None


def _safe_value(val: Any) -> Any:
    """Convert Polars/Python types to JSON-serializable Python types."""
    if val is None:
        return None
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    if isinstance(val, (int, float, str, bool)):
        return val
    # Handle date/time types
    try:
        return str(val)
    except Exception:
        return None


def profile_dataset(file_path: str) -> tuple[list[ColumnMeta], list[dict[str, Any]], str, dict[str, list[Any]]]:
    """Profile a CSV file using Polars LazyFrames and DuckDB.

    Returns (columns_meta, sample_rows, summary_text, col_uniques).

    This replaces the old StreamingProfiler — Polars handles streaming
    internally via its lazy engine, so no manual chunking is required.
    """
    # Lazy scan — zero memory until collect
    lf = pl.scan_csv(file_path, infer_schema_length=10_000, ignore_errors=True)

    # Sanitize column names — use collect_schema() to avoid eager resolution
    from app.services.csv_service import _sanitize_header
    schema = lf.collect_schema()
    rename_map = {c: _sanitize_header(c) for c in schema.names()}
    lf = lf.rename(rename_map)

    # Re-resolve schema after rename
    schema = lf.collect_schema()
    col_names = schema.names()
    col_dtypes = schema.dtypes()

    # ── Collect row count ──
    row_count = lf.select(pl.len()).collect().item()

    # ── Collect sample rows (first 5) ──
    sample_df = lf.head(SAMPLE_ROW_COUNT).collect()
    sample_rows = [
        {k: _safe_value(v) for k, v in zip(sample_df.columns, row)}
        for row in sample_df.iter_rows()
    ]

    # ── Collect basic stats per column via Polars ──
    # Null counts
    null_exprs = [pl.col(c).null_count().alias(f"{c}__null") for c in col_names]
    null_counts = lf.select(null_exprs).collect().row(0)

    # Unique counts
    unique_exprs = [pl.col(c).n_unique().alias(f"{c}__nunique") for c in col_names]
    unique_counts = lf.select(unique_exprs).collect().row(0)

    # Numeric stats (min, max, mean, std, median)
    numeric_cols = [
        c for c, dt in zip(col_names, col_dtypes)
        if dt.is_numeric()
    ]
    numeric_stats: dict[str, dict[str, float | None]] = {}
    if numeric_cols:
        stat_exprs = []
        for c in numeric_cols:
            stat_exprs.extend([
                pl.col(c).min().alias(f"{c}__min"),
                pl.col(c).max().alias(f"{c}__max"),
                pl.col(c).mean().alias(f"{c}__mean"),
                pl.col(c).std().alias(f"{c}__std"),
                pl.col(c).median().alias(f"{c}__median"),
            ])
        stats_row = lf.select(stat_exprs).collect().row(0)
        idx = 0
        for c in numeric_cols:
            numeric_stats[c] = {
                "min": _safe_float(stats_row[idx]),
                "max": _safe_float(stats_row[idx + 1]),
                "mean": _safe_float(stats_row[idx + 2]),
                "std": _safe_float(stats_row[idx + 3]),
                "median": _safe_float(stats_row[idx + 4]),
            }
            idx += 5

    # ── Top values for categorical columns via DuckDB ──
    categorical_cols = [
        c for c, dt in zip(col_names, col_dtypes)
        if not dt.is_numeric()
    ]
    top_values: dict[str, list[Any]] = {}
    if categorical_cols:
        try:
            con = duckdb.connect(database=":memory:")
            con.execute(
                "CREATE TABLE profile_data AS SELECT * FROM read_csv_auto(?, ignore_errors=true, sample_size=10000)",
                [file_path],
            )
            con.execute("SET enable_external_access=false")
            # Rename columns to match sanitized names
            db_cols = con.execute(
                "SELECT column_name FROM information_schema.columns WHERE table_name='profile_data'"
            ).fetchall()
            for (orig_col,) in db_cols:
                sanitized = _sanitize_header(orig_col)
                if sanitized != orig_col:
                    quoted = orig_col.replace('"', '""')
                    con.execute(f'ALTER TABLE profile_data RENAME COLUMN "{quoted}" TO "{sanitized}"')

            for c in categorical_cols:
                try:
                    result = con.execute(
                        f'SELECT "{c}", COUNT(*) as cnt FROM profile_data '
                        f'WHERE "{c}" IS NOT NULL '
                        f'GROUP BY "{c}" ORDER BY cnt DESC LIMIT {MAX_TOP_VALUES}'
                    ).fetchall()
                    top_values[c] = [_safe_value(row[0]) for row in result]
                except Exception as exc:
                    logger.debug("Top values query failed for column '%s': %s", c, type(exc).__name__)
            con.close()
        except Exception as exc:
            logger.warning("DuckDB top-values profiling failed: %s", type(exc).__name__)

    # ── Unique values for caching (capped) ──
    col_uniques: dict[str, list[Any]] = {}
    for i, c in enumerate(col_names):
        uc = unique_counts[i]
        if uc is not None and uc <= MAX_UNIQUE_CACHE:
            try:
                vals = (
                    lf.select(pl.col(c).drop_nulls().unique())
                    .collect()
                    .to_series()
                    .to_list()
                )
                vals = [_safe_value(v) for v in vals]
                try:
                    vals.sort()
                except TypeError:
                    pass
                col_uniques[c] = vals
            except Exception:
                pass

    # ── Build ColumnMeta objects ──
    columns_meta: list[ColumnMeta] = []
    for i, c in enumerate(col_names):
        nc = null_counts[i] if null_counts[i] is not None else 0
        uc = unique_counts[i] if unique_counts[i] is not None else 0
        null_pct = round((nc / row_count) * 100, 2) if row_count > 0 else 0.0

        meta = ColumnMeta(
            name=c,
            dtype=str(col_dtypes[i]),
            null_count=nc,
            null_pct=null_pct,
            unique_count=uc,
        )

        if c in numeric_stats:
            s = numeric_stats[c]
            meta.min = s["min"]
            meta.max = s["max"]
            meta.mean = s["mean"]
            meta.std = s["std"]
            meta.median = s["median"]
        elif c in top_values:
            meta.top_values = top_values[c]

        columns_meta.append(meta)

    # ── Summary text ──
    summary_parts = [
        f"Dataset has {row_count:,} rows and {len(col_names)} columns.",
    ]
    num_names = [m.name for m in columns_meta if m.mean is not None]
    cat_names = [m.name for m in columns_meta if m.top_values is not None]

    if num_names:
        summary_parts.append(f"Numeric columns: {', '.join(num_names)}.")
    if cat_names:
        summary_parts.append(f"Categorical columns: {', '.join(cat_names)}.")

    high_null = [m.name for m in columns_meta if m.null_pct > 20]
    if high_null:
        summary_parts.append(f"Columns with >20% missing: {', '.join(high_null)}.")

    summary_text = " ".join(summary_parts)

    return columns_meta, sample_rows, summary_text, col_uniques


async def save_profile(
    db: AsyncSession,
    dataset_id: Any,
    columns_meta: list[ColumnMeta],
    sample_rows: list[dict[str, Any]],
    summary_text: str,
    col_uniques: dict[str, list[Any]] | None = None,
) -> DatasetProfile:
    """Persist the profiling results into the database and cache uniques in Redis."""
    from app.services import cache_service

    profile = DatasetProfile(
        dataset_id=dataset_id,
        columns_metadata=[m.model_dump() for m in columns_meta],
        sample_rows=sample_rows,
        summary_text=summary_text,
    )
    db.add(profile)
    await db.flush()

    # Cache column uniques in Redis for fast "Vertical Slicing" retrieval
    if col_uniques:
        for col, values in col_uniques.items():
            cache_key = f"dataset:{dataset_id}:col:{col}:uniques"
            await cache_service.cache_set(cache_key, values, ttl=86400)

    return profile
