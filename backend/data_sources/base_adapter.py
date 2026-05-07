"""
Base adapter class for external data sources.
"""

import asyncio
import logging
import random
import time
from abc import ABC, abstractmethod
from typing import Any, Dict, Optional

import aiohttp

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# User-Agent pool — fake_useragent is tried first, list is the fallback.
# ---------------------------------------------------------------------------
try:
    from fake_useragent import UserAgent as _UAClass

    _ua_instance = _UAClass(fallback="Mozilla/5.0")
    _has_fake_ua: bool = True
    logger.debug("fake_useragent loaded successfully")
except Exception:
    _ua_instance = None
    _has_fake_ua = False
    logger.debug("fake_useragent not available — using built-in fallback pool")

_FALLBACK_UA_POOL = [
    # Chrome on Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    # Chrome on macOS
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    # Firefox on Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
    # Firefox on Linux
    "Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0",
    # Safari on macOS
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4_1) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/17.4.1 Safari/605.1.15",
    # Edge on Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
]


def _random_ua() -> str:
    """Return a random User-Agent string."""
    if _has_fake_ua and _ua_instance is not None:
        try:
            return _ua_instance.random  # type: ignore[union-attr]
        except Exception:
            pass
    return random.choice(_FALLBACK_UA_POOL)


class BaseDataAdapter(ABC):
    """
    Abstract base class for all data source adapters.

    Implements common functionality:
    - User-Agent rotation via fake_useragent (with fallback)
    - Per-source rate limiting (1 request / second by default)
    - HTML fetching with exponential-backoff retries (up to 3 attempts)
    - Graceful handling of 429 / 503 / timeout errors
    """

    # ------------------------------------------------------------------
    # Class-level rate-limit state — each concrete subclass inherits its
    # OWN copy once the first assignment is made via __class__.
    # ------------------------------------------------------------------
    _last_request_time: float = 0.0
    _min_request_interval: float = 1.0  # seconds between requests per source

    def __init__(self, cache_ttl_hours: int = 168):  # Default 7 days
        self.cache_ttl_hours = cache_ttl_hours
        self._session: Optional[aiohttp.ClientSession] = None

    # ------------------------------------------------------------------
    # Abstract interface
    # ------------------------------------------------------------------

    @property
    @abstractmethod
    def source_name(self) -> str:
        """Unique identifier for this data source."""
        pass

    @property
    @abstractmethod
    def base_url(self) -> str:
        """Base URL for requests."""
        pass

    # ------------------------------------------------------------------
    # Session management
    # ------------------------------------------------------------------

    async def _get_session(self) -> aiohttp.ClientSession:
        """Return (or lazily create) an aiohttp ClientSession.

        Headers are NOT set at session level so each request can carry its
        own freshly-rotated User-Agent via per-request ``headers=`` kwarg.
        """
        if self._session is None or self._session.closed:
            self._session = aiohttp.ClientSession(
                timeout=aiohttp.ClientTimeout(total=30),
            )
        return self._session

    # ------------------------------------------------------------------
    # Headers & User-Agent rotation
    # ------------------------------------------------------------------

    def _get_headers(self) -> Dict[str, str]:
        """Return browser-like request headers with a rotated User-Agent.

        Sub-classes may call ``super()._get_headers()`` and extend the dict
        with source-specific headers (e.g. extra ``Accept`` values).
        """
        return {
            "User-Agent": _random_ua(),
            "Accept": (
                "text/html,application/xhtml+xml,application/xml;"
                "q=0.9,image/avif,image/webp,*/*;q=0.8"
            ),
            "Accept-Language": "en-US,en;q=0.9",
            "Accept-Encoding": "gzip, deflate, br",
            "Connection": "keep-alive",
            "Upgrade-Insecure-Requests": "1",
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "none",
        }

    # ------------------------------------------------------------------
    # Rate limiting
    # ------------------------------------------------------------------

    async def _rate_limit(self) -> None:
        """Ensure at least ``_min_request_interval`` seconds elapse between
        consecutive requests to the same data source.

        Uses ``time.monotonic()`` so it is immune to system-clock adjustments.
        The timestamp is stored on the *concrete subclass* so CosIngAdapter and
        EWGAdapter each maintain their own independent rate-limit counters.
        """
        now = time.monotonic()
        elapsed = now - self.__class__._last_request_time
        wait = self.__class__._min_request_interval - elapsed
        if wait > 0:
            await asyncio.sleep(wait)
        self.__class__._last_request_time = time.monotonic()

    # ------------------------------------------------------------------
    # HTML fetching with retries
    # ------------------------------------------------------------------

    async def fetch_html(
        self,
        url: str,
        params: Optional[Dict[str, Any]] = None,
    ) -> Optional[str]:
        """Fetch a URL and return the raw HTML string.

        Retry strategy:
        - Up to 3 attempts total.
        - Exponential backoff with jitter: ``0.5 * 2^attempt + U(0.5, 2.0)`` s
        - 429 (Too Many Requests) and 503 (Service Unavailable) are retried.
        - 404 and other non-retryable statuses return ``None`` immediately.
        - ``asyncio.TimeoutError`` and ``aiohttp.ClientError`` are also retried.

        Returns the HTML string on success, or ``None`` on permanent failure.
        """
        max_retries = 3
        base_delay = 0.5

        for attempt in range(max_retries):
            try:
                session = await self._get_session()
                async with session.get(
                    url,
                    params=params,
                    headers=self._get_headers(),  # fresh UA per request
                    allow_redirects=True,
                ) as response:
                    if response.status == 200:
                        html = await response.text(errors="replace")
                        logger.debug(
                            "[%s] Fetched %s (attempt %d)",
                            self.source_name,
                            url,
                            attempt + 1,
                        )
                        return html

                    elif response.status in (429, 503):
                        # Honour Retry-After header when present
                        retry_after = response.headers.get("Retry-After")
                        if retry_after:
                            try:
                                wait = float(retry_after)
                            except ValueError:
                                wait = base_delay * (2**attempt) + random.uniform(
                                    0.5, 2.0
                                )
                        else:
                            wait = base_delay * (2**attempt) + random.uniform(0.5, 2.0)

                        logger.warning(
                            "[%s] HTTP %d for %s — waiting %.1fs (attempt %d/%d)",
                            self.source_name,
                            response.status,
                            url,
                            wait,
                            attempt + 1,
                            max_retries,
                        )
                        if attempt < max_retries - 1:
                            await asyncio.sleep(wait)
                        else:
                            logger.warning(
                                "[%s] Giving up on %s after %d retries",
                                self.source_name,
                                url,
                                max_retries,
                            )
                            return None

                    elif response.status == 404:
                        logger.debug("[%s] 404 Not Found: %s", self.source_name, url)
                        return None

                    elif response.status == 403:
                        logger.warning(
                            "[%s] 403 Forbidden: %s (access denied / bot protection)",
                            self.source_name,
                            url,
                        )
                        return None

                    else:
                        logger.warning(
                            "[%s] Unexpected HTTP %d for %s",
                            self.source_name,
                            response.status,
                            url,
                        )
                        return None

            except asyncio.TimeoutError:
                wait = base_delay * (2**attempt) + random.uniform(0.5, 2.0)
                logger.warning(
                    "[%s] Timeout on %s (attempt %d/%d) — retrying in %.1fs",
                    self.source_name,
                    url,
                    attempt + 1,
                    max_retries,
                    wait,
                )
                if attempt < max_retries - 1:
                    await asyncio.sleep(wait)
                else:
                    return None

            except aiohttp.ClientError as exc:
                wait = base_delay * (2**attempt) + random.uniform(0.5, 2.0)
                logger.warning(
                    "[%s] Client error on %s: %s (attempt %d/%d) — retrying in %.1fs",
                    self.source_name,
                    url,
                    exc,
                    attempt + 1,
                    max_retries,
                    wait,
                )
                if attempt < max_retries - 1:
                    await asyncio.sleep(wait)
                else:
                    return None

            except Exception as exc:
                logger.error(
                    "[%s] Unexpected error fetching %s: %s",
                    self.source_name,
                    url,
                    exc,
                )
                return None

        return None  # should be unreachable, but satisfies type checkers

    # ------------------------------------------------------------------
    # Legacy JSON fetch (kept for backward-compatibility)
    # ------------------------------------------------------------------

    async def fetch(
        self,
        endpoint: str,
        params: Optional[Dict[str, Any]] = None,
    ) -> Optional[Dict[str, Any]]:
        """Make a GET request and return a parsed JSON response.

        Args:
            endpoint: API endpoint (relative to base_url).
            params:   Query parameters.

        Returns:
            Parsed JSON dict or ``None`` on failure.
        """
        try:
            session = await self._get_session()
            url = f"{self.base_url}/{endpoint.lstrip('/')}"

            async with session.get(
                url,
                params=params,
                headers=self._get_headers(),
            ) as response:
                if response.status == 200:
                    return await response.json()
                elif response.status == 404:
                    logger.debug("Not found in %s: %s", self.source_name, endpoint)
                    return None
                else:
                    logger.warning(
                        "Error from %s: HTTP %d", self.source_name, response.status
                    )
                    return None

        except asyncio.TimeoutError:
            logger.warning("Timeout fetching from %s", self.source_name)
            return None
        except Exception as exc:
            logger.error("Error fetching from %s: %s", self.source_name, exc)
            return None

    # ------------------------------------------------------------------
    # Abstract scraping interface
    # ------------------------------------------------------------------

    @abstractmethod
    async def search_ingredient(self, inci_name: str) -> Optional[Dict[str, Any]]:
        """Search for an ingredient by INCI name.

        Args:
            inci_name: Standardised INCI name.

        Returns:
            Normalised ingredient data dict, or ``None`` if not found.
        """
        pass

    @abstractmethod
    def normalize_data(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """Convert raw scraped data to the standard internal format.

        Args:
            raw_data: Intermediate dict produced by the concrete adapter.

        Returns:
            Normalised data dict with standard fields.
        """
        pass

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    async def close(self) -> None:
        """Close the underlying HTTP session."""
        if self._session and not self._session.closed:
            await self._session.close()

    def __del__(self) -> None:
        """Best-effort cleanup on garbage collection."""
        if self._session and not self._session.closed:
            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    loop.create_task(self.close())
                else:
                    loop.run_until_complete(self.close())
            except Exception:
                pass
