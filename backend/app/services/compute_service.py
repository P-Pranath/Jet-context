"""Compute Service — "Compute First, Explain Second" pipeline.

Uses the LLM to generate a DuckDB SQL query from a natural language question,
executes it safely on the dataset, and returns the exact result.
"""
import logging
import re
import traceback
from typing import Any, Optional

import duckdb
import polars as pl

from app.schemas.schemas import ColumnMeta
from app.services import openai_service

logger = logging.getLogger(__name__)

# Maximum rows to process (safety valve)
MAX_COMPUTE_ROWS = 500_000


def _format_schema_for_codegen(columns_meta: list[ColumnMeta], con: duckdb.DuckDBPyConnection) -> str:
    """Build a rich schema description with sample values for accurate SQL generation."""
    lines = []
    for col in columns_meta:
        dtype = col.dtype
        info = f"  - \"{col.name}\" ({dtype})"
        if col.unique_count is not None:
            info += f", {col.unique_count} unique"
        if col.null_pct > 0:
            info += f", {col.null_pct}% null"
        if col.mean is not None:
            info += f", range [{col.min}, {col.max}], mean={col.mean}"
        if col.top_values:
            top = ", ".join(repr(v) for v in col.top_values[:8])
            info += f", sample values: [{top}]"
        else:
            # Fetch a few sample values from DuckDB for better context
            try:
                samples = con.execute(
                    f'SELECT DISTINCT "{col.name}" FROM dataset WHERE "{col.name}" IS NOT NULL LIMIT 5'
                ).fetchall()
                if samples:
                    sample_vals = ", ".join(repr(row[0]) for row in samples)
                    info += f", sample values: [{sample_vals}]"
            except Exception:
                pass
        lines.append(info)
    return "\n".join(lines)


def _extract_sql(raw: str) -> str:
    """Extract a SQL query from LLM output, stripping markdown fences."""
    # Strip markdown code blocks if present
    fence_match = re.search(r"```(?:sql)?\s*\n?(.*?)```", raw, re.DOTALL)
    if fence_match:
        sql = fence_match.group(1).strip()
    else:
        # Take the full text as SQL
        lines = [line.strip() for line in raw.strip().split("\n") if line.strip()]
        sql = " ".join(lines) if lines else raw.strip()

    # Remove trailing semicolons
    sql = sql.rstrip(";").strip()

    return sql


def _validate_sql(sql: str) -> None:
    """Block dangerous SQL operations to prevent mutation/injection."""
    dangerous_patterns = [
        r"\bDROP\b", r"\bDELETE\b", r"\bALTER\b", r"\bINSERT\b",
        r"\bUPDATE\b", r"\bCREATE\b", r"\bGRANT\b", r"\bREVOKE\b",
        r"\bTRUNCATE\b", r"\bEXEC\b", r"\bEXECUTE\b",
        r"\bATTACH\b", r"\bDETACH\b", r"\bCOPY\b", r"\bEXPORT\b",
        r"\bIMPORT\b", r"\bLOAD\b", r"\bINSTALL\b",
    ]
    sql_upper = sql.upper()
    for pattern in dangerous_patterns:
        if re.search(pattern, sql_upper):
            raise ValueError(f"Blocked dangerous SQL pattern: '{pattern}'")

    # Must be a SELECT query
    if not sql_upper.lstrip().startswith("SELECT"):
        raise ValueError("Only SELECT queries are allowed")


def _safe_execute(sql: str, con: duckdb.DuckDBPyConnection) -> Any:
    """Execute a DuckDB SQL query safely.

    Only allows SELECT queries on the registered 'dataset' table.
    Returns the result as a Polars DataFrame.
    """
    _validate_sql(sql)
    if len(con.extract_statements(sql)) != 1:
        raise ValueError("Expected one SELECT statement")
    result = con.execute(sql).pl()
    return result


def _serialize_result(result: Any) -> str:
    """Convert a Polars/DuckDB result to a clean string."""
    if isinstance(result, pl.DataFrame):
        if len(result) > 50:
            header = result.head(50).write_csv()
            return f"Result with {len(result)} rows:\n{header}... ({len(result) - 50} more rows)"
        # Use write_csv for clean output
        csv_str = result.write_csv()
        return csv_str.strip()
    if isinstance(result, pl.Series):
        values = result.to_list()
        if len(values) > 50:
            return f"Series with {len(values)} entries:\n" + "\n".join(str(v) for v in values[:50]) + f"\n... ({len(values) - 50} more)"
        return "\n".join(str(v) for v in values)
    return str(result)


async def compute_answer(
    question: str,
    con: duckdb.DuckDBPyConnection,
    columns_meta: list[ColumnMeta],
    row_count: int,
) -> Optional[str]:
    """Attempt to compute an exact answer using LLM-generated DuckDB SQL.

    Args:
        question: User's natural-language question.
        con: DuckDB connection with a 'dataset' table registered.
        columns_meta: Column metadata from profiling.
        row_count: Total row count of the dataset.

    Returns:
        A string with the exact computed result, or None if computation fails.
    """
    if row_count == 0:
        return None

    schema = _format_schema_for_codegen(columns_meta, con)

    # Fetch a few sample rows for the LLM to understand data patterns
    try:
        sample_rows = con.execute("SELECT * FROM dataset LIMIT 3").fetchall()
        col_names = [desc[0] for desc in con.description]
        sample_text = "\nSample rows:\n"
        for row in sample_rows:
            sample_text += "  " + ", ".join(f'"{c}"={repr(v)}' for c, v in zip(col_names, row)) + "\n"
    except Exception:
        sample_text = ""

    code_gen_prompt = [
        {
            "role": "system",
            "content": (
                "You are a DuckDB SQL expert. You receive a table schema with sample data and a user question. "
                "You MUST output ONLY a single valid DuckDB SQL SELECT query that PRECISELY answers the question. "
                "The table is named `dataset`. "
                "CRITICAL RULES:\n"
                "- Use double quotes for ALL column names: \"column_name\"\n"
                "- Use ILIKE for case-insensitive string matching (not = or LIKE)\n"
                "- Use CAST() when comparing mixed types\n"
                "- Use COALESCE() or FILTER to handle NULLs\n"
                "- Match column values EXACTLY as shown in sample data\n"
                "- For aggregations, include meaningful labels in output\n"
                "- LIMIT results to 50 rows unless user asks for all\n"
                "- If the question is ambiguous, write the most likely interpretation\n"
                "Output ONLY the SQL query, nothing else."
            ),
        },
        {
            "role": "user",
            "content": (
                f"Table `dataset` has {row_count:,} rows.\n"
                f"Schema:\n{schema}\n"
                f"{sample_text}\n"
                f"Question: {question}\n\n"
                f"Write a single DuckDB SQL SELECT query:"
            ),
        },
    ]

    # Pass 1: Generate SQL
    raw_sql = await openai_service.complete(code_gen_prompt, temperature=0.0, max_tokens=512)
    if not raw_sql:
        logger.warning("SQL generation returned empty response")
        return None

    sql = _extract_sql(raw_sql)
    logger.info("Generated DuckDB SQL: %s", sql)

    # Pass 2: Execute safely
    try:
        result = _safe_execute(sql, con)
        serialized = _serialize_result(result)
        logger.info("Compute result: %s", serialized[:200])
        return serialized
    except Exception as exc:
        logger.warning("DuckDB execution failed: %s\nSQL was: %s\nTraceback: %s", exc, sql, traceback.format_exc())
        return None
