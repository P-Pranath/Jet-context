"""Token count estimation using tiktoken."""
import tiktoken


_ENCODING_CACHE: dict[str, tiktoken.Encoding] = {}


def _get_encoding(model: str) -> tiktoken.Encoding:
    """Return a cached tiktoken encoding for the given model."""
    if model not in _ENCODING_CACHE:
        try:
            _ENCODING_CACHE[model] = tiktoken.encoding_for_model(model)
        except KeyError:
            _ENCODING_CACHE[model] = tiktoken.get_encoding("cl100k_base")
    return _ENCODING_CACHE[model]


def estimate_tokens(text: str, model: str = "gpt-4o-mini") -> int:
    """Estimate the token count for a given text string."""
    encoding = _get_encoding(model)
    return len(encoding.encode(text))
