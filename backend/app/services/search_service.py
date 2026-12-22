"""Redis-based Search Service for Chunk-wise Retrieval.

Implements an Inverted Index (Keyword -> Row IDs) and Row Storage in Redis
to allow fast retrieval of relevant data chunks (rows) based on user queries.

Supports both full-dataset and chunk-by-chunk indexing for streaming uploads.
Uses Polars DataFrames instead of Pandas.
"""
import json
import logging
import re
from typing import Any, List, Set, Dict

import polars as pl

from app.services import cache_service

logger = logging.getLogger(__name__)

# Row indexing cap (across all chunks)
MAX_INDEX_ROWS = 5000
TTL_SECONDS = 86400  # 24 hours

# Stop words to exclude from index
STOP_WORDS = {
    "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
    "have", "has", "had", "do", "does", "did", "to", "of", "in", "for",
    "on", "with", "at", "by", "from", "as", "into", "through", "during",
    "before", "after", "above", "below", "between", "out", "off", "over",
    "under", "again", "further", "then", "once", "here", "there", "when",
    "where", "why", "how", "all", "each", "every", "both", "few", "more",
    "most", "other", "some", "such", "no", "nor", "not", "only", "own",
    "same", "so", "than", "too", "very", "just", "because", "but", "and",
    "or", "if", "while", "this", "that", "these", "those", "it", "its",
}


def tokenize(text: str) -> Set[str]:
    """Split text into unique lowercase tokens, excluding stop words."""
    if not isinstance(text, str):
        return set()
    words = re.findall(r"[a-zA-Z0-9]+", text.lower())
    return {w for w in words if w not in STOP_WORDS and len(w) > 2}


async def index_chunk(
    dataset_id: str,
    chunk: pl.DataFrame,
    offset: int,
) -> int:
    """Index a single chunk of rows into Redis progressively.

    Args:
        dataset_id: Dataset UUID string.
        chunk: Polars DataFrame chunk to index.
        offset: Starting row index for this chunk (absolute position in file).

    Returns:
        Number of rows actually indexed from this chunk.
    """
    if offset >= MAX_INDEX_ROWS:
        return 0  # Already hit the cap

    try:
        data_key = f"data:{dataset_id}:rows"
        index_key = f"index:{dataset_id}:words"
        client = await cache_service.get_redis()

        # Only index up to MAX_INDEX_ROWS total
        rows_remaining = MAX_INDEX_ROWS - offset
        target = chunk.head(rows_remaining)

        row_data: Dict[str, str] = {}
        inverted_index: Dict[str, List[int]] = {}

        col_names = target.columns

        for i, row_tuple in enumerate(target.iter_rows()):
            global_idx = offset + i

            # Build row dict
            row_dict = {}
            for col_name, val in zip(col_names, row_tuple):
                if val is not None:
                    row_dict[col_name] = val
                else:
                    row_dict[col_name] = None

            # Store row as JSON
            row_json = json.dumps(row_dict, default=str)
            row_data[str(global_idx)] = row_json

            # Tokenize and build inverted index
            full_text = " ".join(str(v) for v in row_tuple if v is not None)
            tokens = tokenize(full_text)

            for token in tokens:
                if token not in inverted_index:
                    inverted_index[token] = []
                inverted_index[token].append(global_idx)

        # Batch write rows
        if row_data:
            await client.hset(data_key, mapping=row_data)
            await client.expire(data_key, TTL_SECONDS)

        # Merge inverted index (append to existing)
        if inverted_index:
            pipe = client.pipeline()
            token_list = list(inverted_index.keys())
            for token in token_list:
                pipe.hget(index_key, token)
            existing = await pipe.execute()

            merged: Dict[str, str] = {}
            for token, existing_val in zip(token_list, existing):
                new_indices = ",".join(map(str, inverted_index[token]))
                if existing_val:
                    merged[token] = existing_val + "," + new_indices
                else:
                    merged[token] = new_indices

            if merged:
                await client.hset(index_key, mapping=merged)
                await client.expire(index_key, TTL_SECONDS)

        indexed = len(target)
        logger.info("Indexed chunk: %d rows at offset %d for dataset %s", indexed, offset, dataset_id)
        return indexed

    except Exception as exc:
        logger.error("Failed to index chunk for dataset %s at offset %d: %s", dataset_id, offset, type(exc).__name__)
        return 0


async def index_dataset(dataset_id: str, df: pl.DataFrame) -> None:
    """Index a full dataset (wrapper around index_chunk for backward compat)."""
    await index_chunk(dataset_id, df, offset=0)


async def search_dataset(dataset_id: str, query: str, limit: int = 15) -> List[Dict[str, Any]]:
    """Search for relevant rows in Redis based on query keywords."""
    try:
        client = await cache_service.get_redis()
        data_key = f"data:{dataset_id}:rows"
        index_key = f"index:{dataset_id}:words"

        tokens = tokenize(query)
        if not tokens:
            return []

        # Pipeline HGET for all tokens
        pipe = client.pipeline()
        for token in tokens:
            pipe.hget(index_key, token)

        results = await pipe.execute()

        # Tally scores: row_idx -> hit count
        row_scores: Dict[int, int] = {}
        for res in results:
            if res:
                try:
                    indices = [int(i) for i in res.split(",")]
                    for idx in indices:
                        row_scores[idx] = row_scores.get(idx, 0) + 1
                except ValueError:
                    pass

        if not row_scores:
            return []

        # Sort by relevance (hit count desc)
        sorted_rows = sorted(row_scores.items(), key=lambda x: x[1], reverse=True)
        top_indices = [idx for idx, _ in sorted_rows[:limit]]

        # Fetch actual row data
        rows_pipe = client.pipeline()
        for idx in top_indices:
            rows_pipe.hget(data_key, str(idx))

        row_json_list = await rows_pipe.execute()

        found_rows = []
        for r_json in row_json_list:
            if r_json:
                try:
                    found_rows.append(json.loads(r_json))
                except json.JSONDecodeError:
                    pass

        return found_rows

    except Exception as exc:
        logger.error("Search failed for dataset %s: %s", dataset_id, type(exc).__name__)
        return []
