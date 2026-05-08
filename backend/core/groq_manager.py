"""
Groq API Key Manager — Redis-backed, multi-process safe.

FIX #7: Replaced JSON-file counter storage with Redis INCR (atomic).
With multiple Uvicorn workers, concurrent reads/writes to a JSON file caused:
  - Race conditions (two workers read stale count simultaneously)
  - File corruption on concurrent writes
  - Incorrect key-rotation decisions

Redis INCR is atomic by specification — safe for any number of workers.
"""

import logging
from typing import Optional

import redis as sync_redis  # sync redis-py (NOT redis.asyncio)

from backend.core.config import settings

logger = logging.getLogger(__name__)

# Redis key naming
_REDIS_USAGE_PREFIX = "groq:usage:"  # groq:usage:{key_index} → int count
_REDIS_CURRENT_IDX = "groq:current_key"  # current active key index
_REDIS_KEY_TTL = 86_400  # 24 h — counters reset automatically each day


class GroqKeyManager:
    """
    Manages Groq API keys with cascade rotation.

    Counters are stored in Redis so all Uvicorn workers share a single
    consistent view.  Falls back gracefully when Redis is unavailable
    (counter not recorded, rotation skipped — service stays up).
    """

    def __init__(self) -> None:
        self.keys: list[str] = settings.groq_api_keys_list
        self.request_limit: int = settings.GROQ_REQUEST_LIMIT
        self._redis: Optional[sync_redis.Redis] = None  # lazy init
        
        # In-memory fallback
        self._local_usage: dict[int, int] = {i: 0 for i in range(len(self.keys))}
        self._local_current_idx: int = 0

    # ------------------------------------------------------------------
    # Internal Redis helpers
    # ------------------------------------------------------------------

    def _get_redis(self) -> Optional[sync_redis.Redis]:
        """Return a healthy Redis client, or None if unavailable."""
        if self._redis is not None:
            try:
                self._redis.ping()
                return self._redis
            except Exception:
                self._redis = None  # stale connection — rebuild below

        try:
            redis_url = settings.REDIS_URL
            if settings.REDIS_PASSWORD and "://" in redis_url and "@" not in redis_url:
                redis_url = redis_url.replace("://", f":{settings.REDIS_PASSWORD}@", 1)
            client = sync_redis.from_url(
                redis_url,
                decode_responses=True,
                socket_timeout=2.0,
                socket_connect_timeout=2.0,
            )
            client.ping()
            self._redis = client
            return self._redis
        except Exception as exc:
            logger.warning(
                "GroqKeyManager: Redis unavailable — key rotation counters "
                "will not be persisted this call. Error: %s",
                exc,
            )
            return None

    def _redis_get_int(self, key: str) -> int:
        r = self._get_redis()
        if r is None:
            return 0
        try:
            val = r.get(key)
            return int(val) if val is not None else 0
        except Exception as exc:
            logger.debug("GroqKeyManager: Redis GET failed for %s: %s", key, exc)
            return 0

    def _redis_set(self, key: str, value: str) -> None:
        r = self._get_redis()
        if r is None:
            return
        try:
            r.set(key, value)
        except Exception as exc:
            logger.debug("GroqKeyManager: Redis SET failed for %s: %s", key, exc)

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def _get_current_index(self) -> int:
        """Read the currently active key index from Redis or local memory."""
        r = self._get_redis()
        if r is None:
            idx = self._local_current_idx
        else:
            idx = self._redis_get_int(_REDIS_CURRENT_IDX)
        
        # Guard against stale index if keys list shrank
        if not self.keys or idx >= len(self.keys):
            return 0
        return idx

    def _set_current_index(self, idx: int) -> None:
        self._local_current_idx = idx
        self._redis_set(_REDIS_CURRENT_IDX, str(idx))

    def _get_usage(self, key_index: int) -> int:
        r = self._get_redis()
        if r is None:
            return self._local_usage.get(key_index, 0)
        return self._redis_get_int(f"{_REDIS_USAGE_PREFIX}{key_index}")

    def get_current_key(self) -> Optional[str]:
        """Return the active API key, rotating to the next one if the limit is reached."""
        if not self.keys:
            logger.warning("GroqKeyManager: no API keys configured")
            return None

        idx = self._get_current_index()
        usage = self._get_usage(idx)

        if usage >= self.request_limit:
            logger.info(
                "GroqKeyManager: key %d reached %d/%d requests — rotating",
                idx,
                usage,
                self.request_limit,
            )
            idx = self._rotate_key(idx)

        return self.keys[idx]

    def _rotate_key(self, current_idx: int) -> int:
        """
        Find the next key with remaining capacity.
        If all keys are exhausted, reset all counters and restart from 0.
        Returns the new active index.
        """
        if not self.keys:
            return 0

        for _ in range(len(self.keys)):
            current_idx = (current_idx + 1) % len(self.keys)
            if self._get_usage(current_idx) < self.request_limit:
                logger.info("GroqKeyManager: rotated to key %d", current_idx)
                self._set_current_index(current_idx)
                return current_idx

        # All keys exhausted — reset and start over
        logger.warning("GroqKeyManager: all keys exhausted — resetting all counters")
        self.reset_usage()
        self._set_current_index(0)
        return 0

    def record_request(self) -> None:
        """
        Atomically increment the request counter for the current key.
        Redis INCR is atomic — safe for concurrent workers.
        """
        if not self.keys:
            return

        idx = self._get_current_index()
        self._local_usage[idx] = self._local_usage.get(idx, 0) + 1

        r = self._get_redis()
        if r is None:
            logger.debug("GroqKeyManager: Redis unavailable — using in-memory counter")
            return

        redis_key = f"{_REDIS_USAGE_PREFIX}{idx}"
        try:
            new_count = r.incr(redis_key)
            # Set TTL on the very first increment so counters auto-expire daily
            if new_count == 1:
                r.expire(redis_key, _REDIS_KEY_TTL)
            logger.debug(
                "GroqKeyManager: key %d → %d/%d requests",
                idx,
                new_count,
                self.request_limit,
            )
        except Exception as exc:
            logger.warning("GroqKeyManager: Redis INCR failed: %s", exc)

    def reset_usage(self, key_index: Optional[int] = None) -> None:
        """Reset counters for one key or all keys."""
        if key_index is not None:
            self._local_usage[key_index] = 0
        else:
            for i in range(len(self.keys)):
                self._local_usage[i] = 0

        r = self._get_redis()
        if r is None:
            return
        try:
            if key_index is not None:
                r.delete(f"{_REDIS_USAGE_PREFIX}{key_index}")
                logger.info("GroqKeyManager: reset counter for key %d", key_index)
            else:
                keys_to_del = [
                    f"{_REDIS_USAGE_PREFIX}{i}" for i in range(len(self.keys))
                ]
                if keys_to_del:
                    r.delete(*keys_to_del)
                logger.info(
                    "GroqKeyManager: reset counters for all %d keys", len(self.keys)
                )
        except Exception as exc:
            logger.warning("GroqKeyManager: Redis DELETE failed: %s", exc)

    def get_usage_stats(self) -> dict:
        """Return a snapshot of current usage for monitoring / admin endpoints."""
        usage = {str(i): self._get_usage(i) for i in range(len(self.keys))}
        return {
            "keys": len(self.keys),
            "limit": self.request_limit,
            "current_index": self._get_current_index(),
            "usage": usage,
        }


# Module-level singleton — Redis client is initialised lazily on first call
groq_manager = GroqKeyManager()
