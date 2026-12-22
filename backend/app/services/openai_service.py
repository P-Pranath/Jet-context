"""Per-request chat providers. Never read a deployment key or a caller-supplied URL."""
import re
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field

from httpx import AsyncClient
from fastapi import HTTPException, Request
from openai import AsyncOpenAI, APIStatusError

ENDPOINTS = {
    "openai": "https://api.openai.com/v1",
    "groq": "https://api.groq.com/openai/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
    "deepseek": "https://api.deepseek.com",
}
MODEL_ID = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,110}")


@dataclass(frozen=True)
class Provider:
    name: str
    key: str = field(repr=False)
    model: str = ""

    @property
    def label(self) -> str:
        return f"{self.name}:{self.model}"


def provider_credentials(request: Request) -> Provider:
    # Read the secret outside Pydantic to keep it out of validation errors.
    name = request.headers.get("x-ai-provider", "")
    key = request.headers.get("x-ai-key", "")
    if name not in ENDPOINTS or not re.fullmatch(r"[!-~]{12,512}", key):
        raise HTTPException(400, "Choose a supported AI provider and enter your API key.")
    if key.startswith(("sb_", "eyJ", "ghp_", "github_pat_")):
        raise HTTPException(400, "Use a model provider key, not a login or project token.")
    if (key.startswith("gsk_") and name != "groq") or (key.startswith("AIza") and name != "gemini") or (
        key.startswith("sk-") and name not in ("openai", "deepseek")
    ):
        raise HTTPException(400, "Check that the API key matches the selected provider.")
    return Provider(name, key)


def chat_provider(request: Request) -> Provider:
    provider = provider_credentials(request)
    model = request.headers.get("x-ai-model", "")
    if not MODEL_ID.fullmatch(model) or provider.key in model:
        raise HTTPException(400, "Choose a valid chat model in AI settings.")
    return Provider(provider.name, provider.key, model)


class ProviderError(Exception):
    """Only fixed public messages may cross the API boundary."""


def _failure(status: int) -> ProviderError:
    if status in (401, 403):
        return ProviderError("Provider access denied. Check your API key and permissions in AI settings.")
    if status == 429:
        return ProviderError("Provider limit reached. Check your quota or try again later.")
    if status in (400, 404, 422):
        return ProviderError("The provider rejected this request. Choose another chat model in AI settings.")
    return ProviderError("The AI provider is unavailable. Please try again.")


@asynccontextmanager
async def _client(provider: Provider):
    if provider.name not in ENDPOINTS or not provider.key.strip():
        raise ProviderError("Connect your provider in AI settings.")
    try:
        async with AsyncClient(trust_env=False, follow_redirects=False, timeout=60) as transport:
            client = AsyncOpenAI(
                api_key=provider.key,
                base_url=ENDPOINTS[provider.name],
                http_client=transport,
                max_retries=0,
                timeout=60,
            )
            # The SDK can inherit these from the host even with an explicit key.
            client.organization = client.project = None
            yield client
    except ProviderError:
        raise
    except APIStatusError as exc:
        raise _failure(exc.status_code) from None
    except Exception:
        raise _failure(503) from None


async def list_models(provider: Provider) -> list[str]:
    async with _client(provider) as client:
        page = await client.models.list()
        models = sorted({
            m.id for m in page.data if MODEL_ID.fullmatch(m.id) and provider.key not in m.id
        })
    if not models:
        raise ProviderError("No models available. Check the provider and API key permissions.")
    return models


async def complete(messages: list[dict[str, str]], provider: Provider) -> str:
    """Generate SQL using the same provider settings as the explanation."""
    async with _client(provider) as client:
        response = await client.chat.completions.create(
            model=provider.model, messages=messages, stream=False,
        )
        content = response.choices[0].message.content or ""
        return content if provider.key not in content else ""


async def stream_completion(messages: list[dict[str, str]], provider: Provider):
    start = time.monotonic()
    async with _client(provider) as client:
        stream = await client.chat.completions.create(
            model=provider.model, messages=messages, stream=True,
            stream_options={"include_usage": True},
        )
        prompt_tokens = completion_tokens = 0
        received = False
        pending = ""
        async for chunk in stream:
            if chunk.usage:
                prompt_tokens = chunk.usage.prompt_tokens
                completion_tokens = chunk.usage.completion_tokens
            if chunk.choices and chunk.choices[0].delta.content:
                received = True
                # Do not persist or stream an echoed credential, even across chunks.
                pending += chunk.choices[0].delta.content
                if provider.key in pending:
                    raise ProviderError("The provider returned a sensitive response. Please change your key.")
                keep = min(len(provider.key) - 1, len(pending))
                while keep and not pending.endswith(provider.key[:keep]):
                    keep -= 1
                if len(pending) > keep:
                    yield {"type": "token", "content": pending[:len(pending) - keep]}
                    pending = pending[len(pending) - keep:]
        if pending:
            yield {"type": "token", "content": pending}
        if not received:
            raise ProviderError("The model returned no text. Choose a chat model in AI settings.")
        yield {
            "type": "done",
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "total_tokens": prompt_tokens + completion_tokens,
            "latency_ms": int((time.monotonic() - start) * 1000),
            "model": provider.label,
        }
