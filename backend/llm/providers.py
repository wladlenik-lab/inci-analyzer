"""
Concrete LLM providers used by ``LLMRouter``.

Each provider is a thin wrapper that translates an :class:`LLMRequest`
into the upstream SDK's native call shape and translates errors back
into the gateway's three-error taxonomy
(:class:`RateLimited` / :class:`ProviderUnavailable` / :class:`InvalidResponse`).

Add a new provider by sub-classing :class:`LLMProvider` and registering
it in :func:`build_default_router` below.
"""

from __future__ import annotations

import json
import logging
from typing import AsyncIterator, Optional

import httpx

from backend.core.config import settings
from backend.core.groq_manager import GroqKeyManager
from backend.llm.gateway import (
    InvalidResponse,
    LLMMessage,
    LLMProvider,
    LLMRequest,
    LLMResponse,
    LLMRouter,
    ProviderUnavailable,
    RateLimited,
)

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Groq
# ---------------------------------------------------------------------------


class GroqProvider(LLMProvider):
    """Wraps the official ``groq`` SDK.

    Reuses the existing :class:`GroqKeyManager` so we keep the multi-key
    rotation (which is internally consistent — the keys are owned by
    different free-tier accounts; the gateway is not the right place to
    re-litigate that decision today).

    The provider does NOT do its own retry loop; that's the router's
    responsibility. Here we focus on three things:

    1. Translate ``LLMRequest`` → Groq SDK args (chat.completions).
    2. Surface the right exception type for each upstream error.
    3. Increment the per-key usage counter on success so the cascade
       advances one slot.
    """

    name = "groq"

    def __init__(self, model: Optional[str] = None) -> None:
        self.model = model or settings.GROQ_MODEL
        self._manager = GroqKeyManager()
        self._client = None  # lazy: avoid SDK import if no keys configured.

    def _has_keys(self) -> bool:
        return bool(self._manager.keys)

    def _client_for_key(self, api_key: str):
        try:
            from groq import AsyncGroq
        except ImportError as exc:
            raise ProviderUnavailable("groq SDK not installed") from exc
        # We rebuild the client per key so a rotated key takes effect
        # immediately; the SDK is cheap to construct.
        return AsyncGroq(api_key=api_key, timeout=15.0)

    async def complete(self, request: LLMRequest) -> LLMResponse:
        if not self._has_keys():
            raise ProviderUnavailable("No Groq API keys configured")

        api_key = self._manager.get_current_key()
        if not api_key:
            raise ProviderUnavailable("Groq key manager returned no key")

        client = self._client_for_key(api_key)

        kwargs: dict = {
            "model": self.model,
            "messages": [{"role": m.role, "content": m.content} for m in request.messages],
            "max_tokens": request.max_tokens,
            "temperature": request.temperature,
        }
        if request.json_mode:
            kwargs["response_format"] = {"type": "json_object"}
        if request.stop:
            kwargs["stop"] = request.stop

        try:
            completion = await client.chat.completions.create(**kwargs)
        except Exception as exc:  # noqa: BLE001
            self._classify_and_raise(exc)

        try:
            choice = completion.choices[0]
            content = choice.message.content or ""
            usage = getattr(completion, "usage", None)
            response = LLMResponse(
                content=content,
                model=f"groq/{self.model}",
                finish_reason=getattr(choice, "finish_reason", None),
                prompt_tokens=getattr(usage, "prompt_tokens", None) if usage else None,
                completion_tokens=getattr(usage, "completion_tokens", None) if usage else None,
            )
        except (AttributeError, IndexError) as exc:
            raise InvalidResponse(f"Malformed Groq response: {exc}") from exc

        # Bump the usage counter so the cascade rotates after N requests.
        try:
            self._manager.record_request()
        except Exception:  # pragma: no cover — tracking is best-effort
            logger.exception("Groq usage counter bump failed")

        return response

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        if not self._has_keys():
            raise ProviderUnavailable("No Groq API keys configured")
        api_key = self._manager.get_current_key()
        if not api_key:
            raise ProviderUnavailable("Groq key manager returned no key")

        client = self._client_for_key(api_key)

        kwargs: dict = {
            "model": self.model,
            "messages": [{"role": m.role, "content": m.content} for m in request.messages],
            "max_tokens": request.max_tokens,
            "temperature": request.temperature,
            "stream": True,
        }
        if request.json_mode:
            kwargs["response_format"] = {"type": "json_object"}
        if request.stop:
            kwargs["stop"] = request.stop

        try:
            stream = await client.chat.completions.create(**kwargs)
        except Exception as exc:  # noqa: BLE001
            self._classify_and_raise(exc)

        try:
            async for chunk in stream:
                # Groq follows OpenAI shape: choices[0].delta.content.
                delta = (
                    chunk.choices[0].delta.content
                    if chunk.choices and chunk.choices[0].delta
                    else None
                )
                if delta:
                    yield delta
        except Exception as exc:  # noqa: BLE001
            raise ProviderUnavailable(f"Groq stream broke: {exc}") from exc

        try:
            self._manager.record_request()
        except Exception:
            logger.exception("Groq usage counter bump failed (stream)")

    @staticmethod
    def _classify_and_raise(exc: Exception):
        """Map a heterogeneous SDK exception into our taxonomy."""
        msg = str(exc).lower()
        # The Groq SDK raises a typed APIError hierarchy, but we don't
        # want a hard import dependency on those internals.
        status = getattr(exc, "status_code", None)
        if status == 429 or "rate limit" in msg or "quota" in msg:
            retry_after = None
            response = getattr(exc, "response", None)
            if response is not None:
                ra = response.headers.get("retry-after") if hasattr(response, "headers") else None
                try:
                    retry_after = float(ra) if ra else None
                except (TypeError, ValueError):
                    retry_after = None
            raise RateLimited(retry_after_seconds=retry_after) from exc
        if status and 500 <= int(status) < 600:
            raise ProviderUnavailable(f"Groq 5xx: {exc}") from exc
        if "timeout" in msg or "connection" in msg:
            raise ProviderUnavailable(f"Groq network: {exc}") from exc
        raise ProviderUnavailable(f"Groq unexpected: {exc}") from exc


# ---------------------------------------------------------------------------
# Ollama
# ---------------------------------------------------------------------------


class OllamaProvider(LLMProvider):
    """Talks to a local Ollama server via plain HTTP.

    The official ``ollama`` SDK works but pins ``httpx<0.28`` which
    blocks us from upgrading other deps. We use httpx directly here.

    Important: we cap the per-request timeout at 30 s instead of the
    legacy 5-minute wall. The router's responsibility is to fall back
    to keyword/template responses when the user's session can't wait —
    we do NOT keep a worker hostage for 5 minutes.
    """

    name = "ollama"

    DEFAULT_TIMEOUT_SECONDS = 30.0

    def __init__(
        self,
        base_url: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
    ) -> None:
        self.base_url = (base_url or settings.OLLAMA_URL).rstrip("/")
        self.model = model or settings.OLLAMA_MODEL
        self._timeout = timeout_seconds
        self._client = httpx.AsyncClient(timeout=timeout_seconds)

    async def complete(self, request: LLMRequest) -> LLMResponse:
        prompt = self._build_prompt(request.messages, request.json_mode)
        payload = {
            "model": self.model,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": request.temperature,
                "num_predict": request.max_tokens,
            },
        }
        if request.stop:
            payload["options"]["stop"] = request.stop
        if request.json_mode:
            payload["format"] = "json"

        try:
            resp = await self._client.post(f"{self.base_url}/api/generate", json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderUnavailable(f"Ollama timeout after {self._timeout}s") from exc
        except httpx.HTTPError as exc:
            raise ProviderUnavailable(f"Ollama transport error: {exc}") from exc

        if resp.status_code == 503:
            raise ProviderUnavailable("Ollama 503 (model loading?)")
        if resp.status_code >= 500:
            raise ProviderUnavailable(f"Ollama 5xx: {resp.status_code}")
        if resp.status_code >= 400:
            raise InvalidResponse(f"Ollama 4xx: {resp.status_code} {resp.text[:200]}")

        try:
            body = resp.json()
        except json.JSONDecodeError as exc:
            raise InvalidResponse("Ollama returned non-JSON") from exc

        content = body.get("response", "").strip()
        if not content:
            raise InvalidResponse("Ollama returned empty response")

        return LLMResponse(
            content=content,
            model=f"ollama/{self.model}",
            finish_reason=body.get("done_reason"),
            prompt_tokens=body.get("prompt_eval_count"),
            completion_tokens=body.get("eval_count"),
        )

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        prompt = self._build_prompt(request.messages, request.json_mode)
        payload = {
            "model": self.model,
            "prompt": prompt,
            "stream": True,
            "options": {
                "temperature": request.temperature,
                "num_predict": request.max_tokens,
            },
        }
        if request.json_mode:
            payload["format"] = "json"

        try:
            async with self._client.stream(
                "POST", f"{self.base_url}/api/generate", json=payload
            ) as resp:
                if resp.status_code >= 500:
                    raise ProviderUnavailable(f"Ollama stream 5xx: {resp.status_code}")
                if resp.status_code >= 400:
                    raise InvalidResponse(f"Ollama stream 4xx: {resp.status_code}")
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    try:
                        chunk = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    piece = chunk.get("response")
                    if piece:
                        yield piece
                    if chunk.get("done"):
                        return
        except httpx.TimeoutException as exc:
            raise ProviderUnavailable(f"Ollama stream timeout") from exc
        except httpx.HTTPError as exc:
            raise ProviderUnavailable(f"Ollama stream transport: {exc}") from exc

    @staticmethod
    def _build_prompt(messages: list[LLMMessage], json_mode: bool) -> str:
        """Ollama /api/generate is single-prompt, not chat-shaped. We
        flatten the chat into a Llama-3 instruction template so the
        model still respects role boundaries."""
        parts = []
        for m in messages:
            if m.role == "system":
                parts.append(f"<<SYS>>\n{m.content}\n<</SYS>>")
            elif m.role == "user":
                parts.append(f"[USER]\n{m.content}\n[/USER]")
            elif m.role == "assistant":
                parts.append(f"[ASSISTANT]\n{m.content}\n[/ASSISTANT]")
        if json_mode:
            parts.append(
                "Respond ONLY with a single valid JSON object. No prose, "
                "no markdown fences, just the JSON."
            )
        parts.append("[ASSISTANT]")
        return "\n\n".join(parts)


# ---------------------------------------------------------------------------
# Default wiring
# ---------------------------------------------------------------------------


def build_default_router() -> LLMRouter:
    """Build the production router with the providers we have today.

    Order matters: Groq is fast (40+ tok/s) and free, so it goes first.
    Ollama is slow on CPU (2-3 tok/s) but always available locally —
    perfect last-resort fallback for short prompts. If you add Anthropic
    Haiku or OpenAI gpt-4o-mini later, slot them between the two.
    """
    providers: list[LLMProvider] = []

    # Groq — only if at least one key configured.
    try:
        groq = GroqProvider()
        if groq._has_keys():  # pylint: disable=protected-access
            providers.append(groq)
    except Exception:  # pragma: no cover
        logger.exception("Failed to initialise Groq provider")

    # Ollama — always added; it'll just fail fast if the binary isn't running,
    # which trips the breaker after a few attempts.
    try:
        providers.append(OllamaProvider())
    except Exception:  # pragma: no cover
        logger.exception("Failed to initialise Ollama provider")

    if not providers:
        raise RuntimeError(
            "No LLM providers available — configure GROQ_API_KEYS or run Ollama."
        )

    return LLMRouter(providers)


# Module-level singleton — initialised lazily so tests can monkey-patch
# providers without paying the import-time cost of building one.
_router_singleton: Optional[LLMRouter] = None


def get_router() -> LLMRouter:
    global _router_singleton
    if _router_singleton is None:
        _router_singleton = build_default_router()
    return _router_singleton
