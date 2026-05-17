"""
LLM Gateway — single entry point for every LLM call in the application.

Why this exists
---------------
The previous setup talked to Groq directly (with a hand-rolled cascade of
5 API keys) and to Ollama directly (with a 5-minute httpx timeout and no
fallback). That had three concrete problems documented in the audit:

* If Groq returns 429 / 5xx the calling site sees a hard failure even
  though the next key in the cascade may have headroom.
* If Ollama hangs (which it does — first inference on a cold model takes
  60+ s) the calling worker is blocked for the full timeout.
* No circuit-breaker — when one provider is unhealthy we keep hammering it.

This module implements a tiny, dependency-free LLM router with the same
design philosophy as LiteLLM / Portkey, scaled down to what we actually
need:

* Pluggable providers (Groq, Ollama; trivial to add Anthropic / OpenAI /
  Together later — just implement :class:`LLMProvider`).
* Per-provider retry with exponential backoff and jitter.
* Provider-level circuit-breaker so an unhealthy backend stops eating
  request latency budget.
* Ordered fallback: try ``primary`` → on failure → ``fallback`` …
* Single ``LLMRouter.complete()`` and ``LLMRouter.stream()`` API used by
  every route handler.
* Structured logging of provider / model / latency / token counts so we
  can wire prom-exporter / Sentry breadcrumbs from one place.

This is intentionally NOT LiteLLM:
LiteLLM brings ~30MB of transitive deps (proxy server, observability
hooks, Web UI) that we do not run. Reimplementing the 200 lines we
actually need keeps the dependency tree small and lets us upgrade the
underlying SDKs independently.
"""

from __future__ import annotations

import asyncio
import logging
import random
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import (
    Any,
    AsyncIterator,
    Awaitable,
    Callable,
    Optional,
    Sequence,
)

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------


@dataclass
class LLMMessage:
    """A single chat-style message. ``role`` follows the OpenAI convention."""

    role: str  # "system" | "user" | "assistant"
    content: str


@dataclass
class LLMRequest:
    """Provider-agnostic completion request."""

    messages: list[LLMMessage]
    max_tokens: int = 1024
    temperature: float = 0.3
    json_mode: bool = False
    stop: Optional[list[str]] = None


@dataclass
class LLMResponse:
    """Provider-agnostic completion response."""

    content: str
    model: str  # canonical "provider/model-name"
    finish_reason: Optional[str] = None
    prompt_tokens: Optional[int] = None
    completion_tokens: Optional[int] = None
    latency_ms: int = 0


# ---------------------------------------------------------------------------
# Errors
# ---------------------------------------------------------------------------


class LLMError(Exception):
    """Base error for all LLM-side failures."""


class RateLimited(LLMError):
    """Provider responded with 429 / quota signal."""

    def __init__(self, retry_after_seconds: Optional[float] = None) -> None:
        super().__init__("Rate limited by provider")
        self.retry_after_seconds = retry_after_seconds


class ProviderUnavailable(LLMError):
    """Provider 5xx, network error, or circuit-breaker tripped."""


class InvalidResponse(LLMError):
    """Provider returned 2xx but the body could not be decoded."""


# ---------------------------------------------------------------------------
# Circuit breaker
# ---------------------------------------------------------------------------


@dataclass
class CircuitBreaker:
    """Trip-and-cooldown circuit breaker, one per provider.

    Three states:

    * **closed** — requests flow normally; failures bump a counter.
    * **open** — short-circuits all requests until ``cooldown_seconds``
      elapses since the last failure. Saves latency budget when a
      provider is dead.
    * **half-open** — after the cooldown one trial request is allowed.
      If it succeeds the breaker closes, on failure it re-opens.

    Counter resets on any success — we don't want a single 429 from
    Tuesday to keep a provider on probation forever.
    """

    fail_threshold: int = 4
    cooldown_seconds: float = 60.0

    failures: int = 0
    opened_at: Optional[float] = None
    half_open_in_flight: bool = False

    def allow_request(self) -> bool:
        if self.opened_at is None:
            return True
        elapsed = time.monotonic() - self.opened_at
        if elapsed < self.cooldown_seconds:
            return False
        # Cooldown elapsed → half-open: allow exactly one trial in flight.
        if self.half_open_in_flight:
            return False
        self.half_open_in_flight = True
        return True

    def on_success(self) -> None:
        self.failures = 0
        self.opened_at = None
        self.half_open_in_flight = False

    def on_failure(self) -> None:
        self.half_open_in_flight = False
        self.failures += 1
        if self.failures >= self.fail_threshold:
            self.opened_at = time.monotonic()


# ---------------------------------------------------------------------------
# Provider protocol
# ---------------------------------------------------------------------------


class LLMProvider:
    """Minimal interface every concrete provider implements.

    A provider exposes a canonical ``name`` (used for routing / logging)
    plus ``complete`` and optionally ``stream``. Both methods MUST raise
    one of :class:`RateLimited` / :class:`ProviderUnavailable` /
    :class:`InvalidResponse` on failure — the router relies on these to
    decide retry vs fallback vs hard-fail.
    """

    name: str
    model: str

    async def complete(self, request: LLMRequest) -> LLMResponse:
        raise NotImplementedError

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        raise NotImplementedError


# ---------------------------------------------------------------------------
# Router
# ---------------------------------------------------------------------------


@dataclass
class _ProviderEntry:
    provider: LLMProvider
    breaker: CircuitBreaker = field(default_factory=CircuitBreaker)


class LLMRouter:
    """Routes LLM requests across an ordered list of providers.

    The first provider in the list is the "primary" — what we'd use if
    everything is healthy. Subsequent providers are fallbacks tried in
    order.

    Per-call retry policy is cheap and fast: 2 retries with exponential
    backoff (200 ms, 600 ms; capped) and ±20 % jitter. Long backoffs are
    the circuit-breaker's job, not the retry loop's.
    """

    DEFAULT_RETRIES = 2
    DEFAULT_INITIAL_BACKOFF = 0.2
    DEFAULT_BACKOFF_MULTIPLIER = 3.0

    def __init__(self, providers: Sequence[LLMProvider]) -> None:
        if not providers:
            raise ValueError("LLMRouter requires at least one provider")
        self._providers: list[_ProviderEntry] = [
            _ProviderEntry(provider=p) for p in providers
        ]

    # ── Public API ────────────────────────────────────────────────────────

    async def complete(self, request: LLMRequest) -> LLMResponse:
        """Run ``request`` against the provider chain, returning the first
        successful response.

        Raises :class:`ProviderUnavailable` only if every provider in the
        chain fails after retries.
        """
        last_error: Optional[Exception] = None

        for entry in self._providers:
            if not entry.breaker.allow_request():
                logger.debug(
                    "llm.gateway breaker_open provider=%s skipping",
                    entry.provider.name,
                )
                continue

            try:
                response = await self._call_with_retry(entry, request)
                entry.breaker.on_success()
                return response
            except (RateLimited, ProviderUnavailable, InvalidResponse) as exc:
                entry.breaker.on_failure()
                last_error = exc
                logger.warning(
                    "llm.gateway provider_failed provider=%s err=%s — falling back",
                    entry.provider.name,
                    exc.__class__.__name__,
                )
                continue

        raise ProviderUnavailable(
            "All LLM providers exhausted; last error: "
            + repr(last_error if last_error else "no providers")
        )

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        """Stream the first provider that produces tokens.

        Streaming is a bit awkward to fall back: once we've yielded a
        partial token to the caller, we can't roll it back. We therefore
        only fall back if the *opening* of the stream fails. Mid-stream
        failures propagate to the caller as an exception.
        """
        last_error: Optional[Exception] = None

        for entry in self._providers:
            if not entry.breaker.allow_request():
                continue
            try:
                stream = entry.provider.stream(request)
                # Pull the first chunk to commit to this provider.
                aiter = stream.__aiter__()
                try:
                    first = await aiter.__anext__()
                except StopAsyncIteration:
                    # Empty stream — treat as failure, try next provider.
                    raise InvalidResponse("Empty stream from provider")
            except (RateLimited, ProviderUnavailable, InvalidResponse) as exc:
                entry.breaker.on_failure()
                last_error = exc
                continue

            entry.breaker.on_success()

            async def chained() -> AsyncIterator[str]:
                yield first
                async for chunk in aiter:
                    yield chunk

            async for chunk in chained():
                yield chunk
            return

        raise ProviderUnavailable(
            "All LLM providers exhausted on stream; last error: "
            + repr(last_error if last_error else "no providers")
        )

    # ── Health (used by /health endpoint) ─────────────────────────────────

    def health(self) -> dict[str, Any]:
        return {
            "providers": [
                {
                    "name": entry.provider.name,
                    "model": entry.provider.model,
                    "breaker_open": entry.breaker.opened_at is not None,
                    "failures": entry.breaker.failures,
                }
                for entry in self._providers
            ]
        }

    # ── Internals ─────────────────────────────────────────────────────────

    async def _call_with_retry(
        self,
        entry: _ProviderEntry,
        request: LLMRequest,
        retries: int = DEFAULT_RETRIES,
    ) -> LLMResponse:
        backoff = self.DEFAULT_INITIAL_BACKOFF
        attempt = 0

        while True:
            start = time.monotonic()
            try:
                response = await entry.provider.complete(request)
                response.latency_ms = int((time.monotonic() - start) * 1000)
                logger.info(
                    "llm.gateway ok provider=%s model=%s latency_ms=%d "
                    "prompt_tokens=%s completion_tokens=%s",
                    entry.provider.name,
                    response.model,
                    response.latency_ms,
                    response.prompt_tokens,
                    response.completion_tokens,
                )
                return response
            except RateLimited as exc:
                # Provider asked us to slow down — respect Retry-After,
                # but cap at 3 s so we never block the request thread for
                # half a minute on a single provider's 429.
                if attempt >= retries:
                    raise
                wait = min(exc.retry_after_seconds or backoff, 3.0)
                logger.info(
                    "llm.gateway rate_limited provider=%s wait=%.2fs",
                    entry.provider.name,
                    wait,
                )
                await asyncio.sleep(wait)
            except ProviderUnavailable:
                if attempt >= retries:
                    raise
                jitter = backoff * random.uniform(0.8, 1.2)
                await asyncio.sleep(jitter)
            attempt += 1
            backoff *= self.DEFAULT_BACKOFF_MULTIPLIER


# ---------------------------------------------------------------------------
# Helpers used by callers
# ---------------------------------------------------------------------------


@asynccontextmanager
async def measured(label: str):
    """Context manager that logs how long a block took. Used by callers
    that want to track end-to-end latency (e.g. analyze handler) without
    cluttering each call site."""
    start = time.monotonic()
    try:
        yield
    finally:
        elapsed_ms = int((time.monotonic() - start) * 1000)
        logger.info("timing label=%s ms=%d", label, elapsed_ms)


def build_messages(
    *,
    system: Optional[str] = None,
    user: str,
    history: Optional[list[LLMMessage]] = None,
) -> list[LLMMessage]:
    """Convenience builder so callers don't have to instantiate LLMMessage
    objects by hand. Keeps the system prompt in front, then any history,
    then the new user turn."""
    msgs: list[LLMMessage] = []
    if system:
        msgs.append(LLMMessage(role="system", content=system))
    if history:
        msgs.extend(history)
    msgs.append(LLMMessage(role="user", content=user))
    return msgs


def first_valid(
    candidates: Sequence[Callable[[], Awaitable[LLMResponse]]],
) -> Awaitable[LLMResponse]:
    """Run the first call that returns successfully — sometimes used by
    higher-level callers that want N-best ranking. Currently unused but
    documented as part of the public API."""
    raise NotImplementedError("first_valid is reserved for future use")
