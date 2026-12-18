"""Deterministic hashing utilities for cache keys."""
import hashlib


def make_cache_key(dataset_id: str, query: str) -> str:
    """Generate a deterministic cache key from dataset ID and query text."""
    raw = f"jetcontext:{dataset_id}:{query.strip().lower()}"
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
    return f"query:{dataset_id}:{digest}"
