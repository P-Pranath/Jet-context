"""Deterministic hashing utilities for cache keys."""
import hashlib


def make_cache_key(dataset_id: str, query: str, model: str) -> str:
    """Generate a deterministic cache key from dataset ID and query text."""
    raw = repr((dataset_id, model, query.strip()))
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
    return f"query:{dataset_id}:{digest}"
