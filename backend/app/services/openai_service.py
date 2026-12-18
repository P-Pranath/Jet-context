"""OpenAI API service — streaming completions with retry and fallback."""
import asyncio
import logging
import time
from typing import AsyncGenerator

from openai import AsyncOpenAI, APIError, RateLimitError

from app.core.config import get_settings

logger = logging.getLogger("jetcontext.completions")
settings = get_settings()

_client: AsyncOpenAI | None = None


def get_openai_client() -> AsyncOpenAI:
    """Return a singleton async OpenAI client."""
    global _client
    if _client is None:
        _client = AsyncOpenAI(
            api_key=settings.openai_api_key,
            base_url=settings.openai_base_url,
        )
    return _client


async def stream_completion(
    messages: list[dict[str, str]],
    model: str | None = None,
    max_retries: int = 3,
) -> AsyncGenerator[dict, None]:
    """Stream a chat completion and yield dicts with token chunks and usage metadata.

    Yields dicts of shape:
        {"type": "token", "content": "..."}   — a text chunk
        {"type": "done", "prompt_tokens": int, "completion_tokens": int, "total_tokens": int}
    """
    client = get_openai_client()
    model = model or settings.model_name
    attempt = 0
    start_time = time.monotonic()

    while attempt < max_retries:
        attempt += 1
        try:
            stream = await client.chat.completions.create(
                model=model,
                messages=messages,  # type: ignore[arg-type]
                stream=True,
                stream_options={"include_usage": True},
                temperature=0.3,
                max_tokens=2048,
            )

            prompt_tokens = 0
            completion_tokens = 0

            async for chunk in stream:
                # Usage data arrives in the final chunk
                if chunk.usage is not None:
                    prompt_tokens = chunk.usage.prompt_tokens
                    completion_tokens = chunk.usage.completion_tokens

                if chunk.choices:
                    delta = chunk.choices[0].delta
                    if delta and delta.content:
                        yield {"type": "token", "content": delta.content}

            total_tokens = prompt_tokens + completion_tokens
            latency_ms = int((time.monotonic() - start_time) * 1000)

            yield {
                "type": "done",
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": total_tokens,
                "latency_ms": latency_ms,
                "model": model,
            }
            return  # success — exit retry loop

        except RateLimitError:
            wait_seconds = 2 ** attempt
            logger.warning("Request rate limit hit, retrying in %ds (attempt %d/%d)", wait_seconds, attempt, max_retries)
            await asyncio.sleep(wait_seconds)

        except APIError as exc:
            logger.error("Completion request failed (attempt %d/%d)", attempt, max_retries)
            if attempt >= max_retries:
                yield {
                    "type": "error",
                    "content": f"OpenAI API error after {max_retries} attempts: {exc}",
                }
                return
            await asyncio.sleep(1)

        except Exception as exc:
            logger.error("Unexpected completion request error")
            yield {
                "type": "error",
                "content": f"Unexpected error: {exc}",
            }
            return

    yield {
        "type": "error",
        "content": f"Failed after {max_retries} retries due to rate limiting.",
    }


async def complete(
    messages: list[dict[str, str]],
    model: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 512,
) -> str | None:
    """Non-streaming completion for internal use (e.g., code generation).

    Returns the raw text response or None on failure.
    """
    client = get_openai_client()
    model = model or settings.model_name

    try:
        response = await client.chat.completions.create(
            model=model,
            messages=messages,  # type: ignore[arg-type]
            stream=False,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        choice = response.choices[0]
        return choice.message.content or ""
    except Exception:
        logger.error("Non-streaming completion failed")
        return None
