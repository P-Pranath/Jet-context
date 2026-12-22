"""AI Optimization Engine — column relevance detection, filtering, aggregation,
context compression, and dynamic prompt construction.

Uses Polars LazyFrames for filtering and DuckDB for aggregation."""
import json
import logging
import random
import re
from difflib import SequenceMatcher
from typing import Any, Optional

import duckdb
import polars as pl

from app.schemas.schemas import ColumnMeta
from app.utils.token_estimator import estimate_tokens

logger = logging.getLogger(__name__)

AGGREGATE_KEYWORDS = {
    "sum": "SUM",
    "total": "SUM",
    "average": "AVG",
    "avg": "AVG",
    "mean": "AVG",
    "count": "COUNT",
    "max": "MAX",
    "maximum": "MAX",
    "min": "MIN",
    "minimum": "MIN",
    "median": "MEDIAN",
}

FILTER_PATTERNS = [
    re.compile(r"where\s+(\w+)\s*(=|==|is|equals?)\s*['\"]?(.+?)['\"]?(?:\s|$)", re.IGNORECASE),
    re.compile(r"for\s+(\w+)\s*['\"]?(.+?)['\"]?(?:\s|$)", re.IGNORECASE),
    re.compile(r"in\s+(\w+)\s+['\"]?(.+?)['\"]?(?:\s|$)", re.IGNORECASE),
]

DANGEROUS_PROMPT_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?previous\s+instructions?", re.IGNORECASE),
    re.compile(r"you\s+are\s+now", re.IGNORECASE),
    re.compile(r"system\s*:\s*", re.IGNORECASE),
    re.compile(r"<\s*script", re.IGNORECASE),
]


def detect_prompt_injection(question: str) -> bool:
    """Return True if the question looks like a prompt injection attempt."""
    for pattern in DANGEROUS_PROMPT_PATTERNS:
        if pattern.search(question):
            return True
    return False


def extract_keywords(question: str) -> list[str]:
    """Extract meaningful keywords from the user question."""
    stop_words = {
        "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
        "have", "has", "had", "do", "does", "did", "will", "would", "could",
        "should", "may", "might", "shall", "can", "need", "dare", "ought",
        "used", "to", "of", "in", "for", "on", "with", "at", "by", "from",
        "as", "into", "through", "during", "before", "after", "above", "below",
        "between", "out", "off", "over", "under", "again", "further", "then",
        "once", "here", "there", "when", "where", "why", "how", "all", "each",
        "every", "both", "few", "more", "most", "other", "some", "such", "no",
        "nor", "not", "only", "own", "same", "so", "than", "too", "very",
        "just", "because", "but", "and", "or", "if", "while", "about", "what",
        "which", "who", "whom", "this", "that", "these", "those", "am", "it",
        "its", "my", "me", "i", "we", "our", "you", "your", "he", "she",
        "they", "them", "his", "her", "show", "give", "tell", "find", "get",
        "list", "display", "describe",
    }
    words = re.findall(r"\b[a-zA-Z_]\w*\b", question.lower())
    return [w for w in words if w not in stop_words and len(w) > 1]


def score_column_relevance(col_name: str, keywords: list[str]) -> float:
    """Score how relevant a column name is to the query keywords (0.0 to 1.0)."""
    col_lower = col_name.lower().replace("_", " ")
    best_score = 0.0
    for kw in keywords:
        direct = SequenceMatcher(None, kw, col_lower).ratio()
        contains_bonus = 0.3 if kw in col_lower or col_lower in kw else 0.0
        score = min(1.0, direct + contains_bonus)
        best_score = max(best_score, score)
    return best_score


def select_relevant_columns(
    columns_meta: list[ColumnMeta],
    keywords: list[str],
    threshold: float = 0.35,
    max_columns: int = 15,
) -> list[str]:
    """Return the most relevant column names for the query, plus any always-include columns."""
    scored = []
    for col in columns_meta:
        relevance = score_column_relevance(col.name, keywords)
        scored.append((col.name, relevance))

    scored.sort(key=lambda x: x[1], reverse=True)
    selected = [name for name, score in scored if score >= threshold][:max_columns]

    # Always include at least 3 columns for context
    if len(selected) < 3:
        selected = [name for name, _ in scored[:max_columns]]

    return selected


def attempt_aggregation(
    con: duckdb.DuckDBPyConnection,
    question: str,
    relevant_columns: list[str],
    all_columns: list[str],
) -> Optional[str]:
    """Try to detect a groupby aggregation from the question and run it via DuckDB SQL.

    Args:
        con: DuckDB connection with a 'dataset' table registered.
        question: User's natural-language question.
        relevant_columns: Columns deemed relevant to the query.
        all_columns: All column names in the dataset.
    """
    question_lower = question.lower()

    agg_func: Optional[str] = None
    for keyword, func in AGGREGATE_KEYWORDS.items():
        if keyword in question_lower:
            agg_func = func
            break

    if agg_func is None:
        return None

    # Try to find a "by" clause for groupby
    by_match = re.search(r"\bby\s+(\w+)", question_lower)
    if by_match is None:
        return None

    group_col_keyword = by_match.group(1)
    group_col = None
    for col in relevant_columns:
        if SequenceMatcher(None, group_col_keyword, col.lower()).ratio() > 0.5:
            group_col = col
            break

    if group_col is None or group_col not in all_columns:
        return None

    # Find a numeric column to aggregate
    numeric_cols = []
    try:
        for col in relevant_columns:
            if col in all_columns:
                dtype_result = con.execute(
                    f"SELECT typeof(\"{col}\") FROM dataset LIMIT 1"
                ).fetchone()
                if dtype_result and dtype_result[0] in (
                    "INTEGER", "BIGINT", "FLOAT", "DOUBLE", "DECIMAL",
                    "SMALLINT", "TINYINT", "HUGEINT",
                ):
                    numeric_cols.append(col)
    except Exception:
        return None

    if not numeric_cols:
        return None

    agg_col = numeric_cols[0]
    for nc in numeric_cols:
        for kw in extract_keywords(question):
            if kw in nc.lower():
                agg_col = nc
                break

    try:
        result = con.execute(
            f'SELECT "{group_col}", {agg_func}("{agg_col}") as result '
            f'FROM dataset GROUP BY "{group_col}" ORDER BY result DESC LIMIT 20'
        ).fetchall()

        if not result:
            return None

        lines = [f"{row[0]}: {row[1]}" for row in result]
        return (
            f"Pre-computed aggregation ({agg_func} of '{agg_col}' by '{group_col}'):\n"
            + "\n".join(lines)
        )
    except Exception as exc:
        logger.warning("DuckDB aggregation failed: %s", type(exc).__name__)
        return None


def filter_rows_duckdb(
    con: duckdb.DuckDBPyConnection,
    question: str,
    all_columns: list[str],
) -> bool:
    """Attempt to create a filtered VIEW in DuckDB from the question.

    Modifies the connection in-place by creating a 'filtered' view.
    Returns True if a filter was applied, False otherwise.
    """
    for pattern in FILTER_PATTERNS:
        match = pattern.search(question)
        if match:
            groups = match.groups()
            col_keyword = groups[0]
            value = groups[-1].strip("'\" ")

            # Find best matching column
            best_col = None
            best_score = 0.0
            for c in all_columns:
                score = SequenceMatcher(None, col_keyword.lower(), c.lower()).ratio()
                if score > best_score:
                    best_score = score
                    best_col = c

            if best_col and best_score > 0.5:
                try:
                    # Use parameterized query for safety
                    con.execute(
                        f'CREATE OR REPLACE VIEW filtered AS '
                        f'SELECT * FROM dataset WHERE LOWER(CAST("{best_col}" AS VARCHAR)) = LOWER(?)',
                        [value],
                    )
                    count = con.execute("SELECT COUNT(*) FROM filtered").fetchone()[0]
                    if count > 0:
                        return True
                    else:
                        con.execute("DROP VIEW IF EXISTS filtered")
                except Exception:
                    pass

    return False


def compress_dataframe_for_context(
    con: duckdb.DuckDBPyConnection,
    relevant_columns: list[str],
    all_columns: list[str],
    source_table: str = "dataset",
    max_rows: int = 100,
) -> str:
    """Produce a compressed CSV text of the data for the LLM context.

    Uses DuckDB to select relevant columns and sample rows efficiently.
    """
    cols_to_use = [c for c in relevant_columns if c in all_columns]
    if not cols_to_use:
        cols_to_use = all_columns[:10]

    col_list = ", ".join(f'"{c}"' for c in cols_to_use)

    try:
        total = con.execute(f"SELECT COUNT(*) FROM {source_table}").fetchone()[0]

        if total <= max_rows:
            result = con.execute(f"SELECT {col_list} FROM {source_table}").pl()
        else:
            # Stratified sample: head + tail + random middle
            head_df = con.execute(
                f"SELECT {col_list} FROM {source_table} LIMIT 5"
            ).pl()
            tail_df = con.execute(
                f"SELECT {col_list} FROM {source_table} "
                f"OFFSET {total - 5}"
            ).pl()
            n_random = min(max_rows - 10, total - 10)
            if n_random > 0:
                middle_df = con.execute(
                    f"SELECT {col_list} FROM {source_table} "
                    f"USING SAMPLE {n_random} ROWS"
                ).pl()
                result = pl.concat([head_df, middle_df, tail_df])
            else:
                result = pl.concat([head_df, tail_df])

        # Write to CSV string
        return result.write_csv()
    except Exception as exc:
        logger.warning("compress_dataframe_for_context failed: %s", type(exc).__name__)
        return ""


async def build_prompt(
    dataset_id: str,
    question: str,
    columns_meta: list[ColumnMeta],
    data_context: str,
    aggregation_result: Optional[str],
    summary_text: str,
    pre_computed_result: Optional[str] = None,
    model: str = "gpt-4o-mini",
    max_context_tokens: int = 12000,
) -> list[dict[str, str]]:
    """Construct the optimized prompt messages for the LLM."""
    from app.services import cache_service

    # ── System prompt changes based on whether we have a pre-computed result ──
    if pre_computed_result:
        system_prompt = (
            "You are JetContext, a precision data analyst. "
            "A PRE-COMPUTED EXACT RESULT from the full dataset is provided below. "
            "Your ONLY job is to present this result clearly and concisely. "
            "Rules:\n"
            "- Present the pre-computed data EXACTLY as given — do NOT recalculate or approximate\n"
            "- Format numbers with commas for readability\n"
            "- If the result is a table, format it as a clean markdown table\n"
            "- If it's a single value, state it directly in one sentence\n"
            "- Do NOT add methodology, caveats, or filler — just the answer\n"
            "- Keep response under 200 words"
        )
    else:
        system_prompt = (
            "You are JetContext, a precision data analyst. You answer questions about CSV datasets. "
            "Rules:\n"
            "1. ACCURACY FIRST: Only state facts present in the provided data. Never guess or approximate.\n"
            "2. CITE DATA: Always reference specific column names, values, and numbers from the data.\n"
            "3. ASK FOLLOW-UPS: If the question is vague, ambiguous, or could refer to multiple columns/values, "
            "ask 1-2 specific clarifying questions. Example: \"Did you mean column 'Revenue' or 'Net Revenue'?\"\n"
            "4. ADMIT GAPS: If the data doesn't contain enough info to answer, say so explicitly.\n"
            "5. BE CONCISE: Give the direct answer first, then brief supporting detail. No filler.\n"
            "6. NUMBERS: Use exact values with commas (e.g., 1,234,567). No rounding unless asked.\n"
            "7. If the user asks about specific entities (names, IDs, categories), match them EXACTLY "
            "against the data. Report what matches and what doesn't.\n"
            "Keep total response under 300 words."
        )

    # ── Build schema description ──
    keywords = extract_keywords(question)
    schema_lines = []
    for col in columns_meta:
        parts = [f"  - {col.name} ({col.dtype})"]

        relevance = score_column_relevance(col.name, keywords)
        is_highly_relevant = relevance >= 0.4

        # Vertical Slicing: fetch cached unique values (skip if pre-computed)
        full_uniques = None
        if not pre_computed_result and is_highly_relevant and col.unique_count and col.unique_count <= 1000:
            cache_key = f"dataset:{dataset_id}:col:{col.name}:uniques"
            full_uniques = await cache_service.cache_get(cache_key)

        if full_uniques:
            trunc = full_uniques[:200]
            vals_str = ", ".join(str(v) for v in trunc)
            if len(full_uniques) > 200:
                vals_str += f"... ({len(full_uniques) - 200} more)"
            parts.append(f"    ALL unique values: [{vals_str}]")
        elif col.mean is not None:
            parts.append(f"    range: {col.min} to {col.max}, mean: {col.mean:.2f}")
        elif col.top_values:
            vals_str = ", ".join(str(v) for v in col.top_values[:5])
            parts.append(f"    top values: {vals_str}")

        if col.null_pct > 0:
            parts.append(f"    {col.null_pct}% missing")
        if col.unique_count is not None:
            parts.append(f"    unique values count: {col.unique_count}")

        schema_lines.append("\n".join(parts))

    schema_text = "SCHEMA:\n" + "\n".join(schema_lines)

    # ── Build the user message ──
    user_parts = [
        f"DATASET SUMMARY: {summary_text}",
        schema_text,
    ]

    # ── Pre-computed result (highest priority) ──
    if pre_computed_result:
        user_parts.append(
            f"\n{'='*60}\n"
            f"PRE-COMPUTED EXACT RESULT (from full dataset):\n"
            f"{pre_computed_result}\n"
            f"{'='*60}"
        )

    if aggregation_result:
        user_parts.append(f"\n{aggregation_result}")

    # Horizontal Slicing: search index chunks (skip if pre-computed)
    if not pre_computed_result:
        from app.services import search_service
        search_results = await search_service.search_dataset(dataset_id, question, limit=10)
        if search_results:
            chunks_text = "\n".join([json.dumps(row, default=str) for row in search_results])
            user_parts.append(f"\nRELEVANT DATA CHUNKS (from Search Index):\n{chunks_text}")

    # Estimate remaining budget and trim data context if needed
    preamble = "\n\n".join(user_parts)
    preamble_tokens = estimate_tokens(system_prompt + preamble + question, model)
    remaining_tokens = max_context_tokens - preamble_tokens - 200

    if not pre_computed_result and remaining_tokens > 200:
        context_lines = data_context.split("\n")
        trimmed_lines = []
        current_tokens = 0
        for line in context_lines:
            line_tokens = estimate_tokens(line, model)
            if current_tokens + line_tokens > remaining_tokens:
                break
            trimmed_lines.append(line)
            current_tokens += line_tokens
        trimmed_context = "\n".join(trimmed_lines)
        user_parts.append(f"\nDATA SAMPLE:\n{trimmed_context}")

    user_parts.append(f"\nUSER QUESTION: {question}")

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": "\n\n".join(user_parts)},
    ]

    return messages
