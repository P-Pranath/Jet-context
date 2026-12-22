import asyncio
import json
import os
import unittest
from unittest.mock import patch

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.api.provider import router
from app.core.security import get_current_user
from app.services import openai_service as ai
from app.utils.hashing import make_cache_key


def request_for(name="openai", key="test-key-one-123", model="chat"):
    headers = [(b"x-ai-provider", name.encode()), (b"x-ai-key", key.encode()),
               (b"x-ai-model", model.encode())]
    return Request({"type": "http", "headers": headers})


class ProviderTests(unittest.TestCase):
    def test_required_even_with_server_key(self):
        with patch.dict(os.environ, OPENAI_API_KEY="deployment-test-only"):
            for request in [request_for(key=""), request_for(model=""), request_for(key="sb_secret_test_only"),
                            request_for(name="https://example.org"), request_for(model="chat\ninvalid")]:
                with self.assertRaises(HTTPException) as error:
                    ai.chat_provider(request)
                self.assertEqual(error.exception.status_code, 400)

    def test_model_discovery_requires_authentication(self):
        app = FastAPI()
        app.include_router(router)
        client = TestClient(app)
        self.assertEqual(client.post("/api/ai/models").status_code, 401)
        app.dependency_overrides[get_current_user] = lambda: {"sub": "owner"}
        bad = client.post("/api/ai/models", headers={"X-AI-Provider": "untrusted", "X-AI-Key": "test-key-one-123"})
        self.assertEqual(bad.status_code, 400)
        self.assertNotIn("test-key-one", bad.text)

    def test_cache_and_repr(self):
        one = ai.chat_provider(request_for())
        self.assertNotIn(one.key, repr(one))
        self.assertNotEqual(make_cache_key("dataset", "question", one.label),
                            make_cache_key("dataset", "question", "groq:chat"))


class ProviderTransportTests(unittest.IsolatedAsyncioTestCase):
    def mock_provider(self, handler):
        original = httpx.AsyncClient
        def create(**kwargs):
            return original(transport=httpx.MockTransport(handler), **kwargs)
        mock = patch.object(ai, "AsyncClient", side_effect=create)
        mock.start()
        self.addCleanup(mock.stop)

    async def test_concurrent_requests_use_own_key_and_model_for_both_passes(self):
        seen = []
        async def handle(request):
            await asyncio.sleep(0)
            self.assertNotIn("OpenAI-Project", request.headers)
            self.assertNotIn("OpenAI-Organization", request.headers)
            data = json.loads(request.content)
            seen.append((request.url.host, request.headers["authorization"], data["model"], data["stream"]))
            if not data["stream"]:
                return httpx.Response(200, json={"choices": [{"message": {"content": "SELECT 1"}}]})
            return httpx.Response(200, headers={"content-type": "text/event-stream"},
                                  text='data: {"choices":[{"delta":{"content":"done"}}]}\n\ndata: [DONE]\n\n')

        self.mock_provider(handle)
        async def run(provider):
            self.assertEqual(await ai.complete([], provider), "SELECT 1")
            chunks = [chunk async for chunk in ai.stream_completion([], provider)]
            self.assertEqual(chunks[0]["content"], "done")
            self.assertEqual(chunks[-1]["model"], provider.label)

        await asyncio.gather(run(ai.Provider("openai", "first-test-key", "a")),
                             run(ai.Provider("groq", "second-test-key", "b")))
        self.assertCountEqual(seen, [
            (host, "Bearer " + key, model, stream)
            for host, key, model in [("api.openai.com", "first-test-key", "a"),
                                     ("api.groq.com", "second-test-key", "b")]
            for stream in (True, False)
        ])

    async def test_model_discovery(self):
        def handle(request):
            self.assertEqual(str(request.url), "https://api.groq.com/openai/v1/models")
            return httpx.Response(200, json={"data": [{"id": "available-model"}, {"id": "bad id"}]})
        self.mock_provider(handle)
        self.assertEqual(await ai.list_models(ai.Provider("groq", "test-only-value")), ["available-model"])

    async def test_no_redirect_or_error_echo(self):
        seen = []
        def handle(request):
            seen.append(request.url.host)
            if len(seen) == 1:
                return httpx.Response(307, headers={"location": "https://example.org/redirect"})
            return httpx.Response(401, json={"error": {"message": "sensitive test details"}})
        self.mock_provider(handle)
        for _ in range(2):
            with self.assertRaises(ai.ProviderError) as raised:
                await ai.list_models(ai.Provider("openai", "test-only-value"))
            self.assertNotIn("sensitive", str(raised.exception))
        self.assertEqual(seen, ["api.openai.com", "api.openai.com"])

    async def test_echo_split_across_tokens_is_blocked(self):
        def handle(request):
            events = ["data: " + json.dumps({"choices": [{"delta": {"content": piece}}]})
                      for piece in ("example-", "private-value")]
            return httpx.Response(200, headers={"content-type": "text/event-stream"},
                                  text="\n\n".join(events) + "\n\ndata: [DONE]\n\n")
        self.mock_provider(handle)
        parts = []
        with self.assertRaises(ai.ProviderError):
            async for part in ai.stream_completion([], ai.Provider("openai", "example-private-value", "chat")):
                parts.append(part)
        self.assertEqual(parts, [])
