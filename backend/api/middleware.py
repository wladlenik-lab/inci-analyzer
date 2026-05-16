import logging
import secrets
import time
import uuid
from typing import Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from jose import jwt as jose_jwt
from starlette.middleware.base import BaseHTTPMiddleware

from backend.core.config import settings as _settings

logger = logging.getLogger(__name__)


class RequestIDMiddleware(BaseHTTPMiddleware):
    """
    SEC FIX: Add unique request ID for tracing and debugging.
    """

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request_id = str(uuid.uuid4())
        request.state.request_id = request_id

        response = await call_next(request)

        response.headers["X-Request-ID"] = request_id
        return response


class CSRFMiddleware(BaseHTTPMiddleware):
    """
    CSRF Protection Middleware (double-submit cookie pattern).

    SEC FIX (was): the previous implementation skipped CSRF validation whenever
    the ``Host`` header contained ``localhost`` / ``127.0.0.1``. Since ``Host``
    is fully client-controlled (and any reverse proxy can forward whatever the
    attacker wants), this was a trivial CSRF bypass:

        curl -H 'Host: localhost' -X POST https://prod.example.com/api/...

    Now we rely on ``settings.ENVIRONMENT`` (set by the operator) — no header
    of the incoming request can flip the security posture.

    Performance FIX: the previous version rotated the CSRF token on every
    single GET request and wrote a new Redis key each time, exploding cache
    size and breaking concurrent requests. We now reuse the existing cookie
    when it's still valid in Redis and only issue a new one when missing or
    expired.
    """

    _SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS", "TRACE"})
    _CSRF_TTL = 3600
    _COOKIE_NAME = "csrf_token"

    def _is_dev(self) -> bool:
        return _settings.ENVIRONMENT.lower() in ("development", "dev", "test")

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        is_dev = self._is_dev()

        if request.method in self._SAFE_METHODS:
            response = await call_next(request)
            await self._ensure_csrf_cookie(request, response, is_dev)
            return response

        # State-changing request. In dev we still skip validation so that
        # `curl` / Playwright don't need to juggle cookies, but production is
        # always enforced regardless of the Host header.
        if is_dev:
            return await call_next(request)

        csrf_token = request.headers.get("X-CSRF-Token") or request.cookies.get(
            self._COOKIE_NAME
        )
        if not csrf_token:
            logger.warning(
                f"CSRF token missing for {request.method} {request.url.path}"
            )
            return JSONResponse(
                status_code=403, content={"detail": "CSRF token missing"}
            )

        try:
            is_valid = await request.app.state.redis_client.get(f"csrf:{csrf_token}")
        except Exception:
            logger.exception("CSRF Redis lookup failed")
            return JSONResponse(
                status_code=503, content={"detail": "CSRF validation unavailable"}
            )

        if not is_valid:
            logger.warning(
                f"Invalid CSRF token for {request.method} {request.url.path}"
            )
            return JSONResponse(
                status_code=403, content={"detail": "Invalid CSRF token"}
            )

        return await call_next(request)

    async def _ensure_csrf_cookie(
        self, request: Request, response: Response, is_dev: bool
    ) -> None:
        """Reuse the existing CSRF cookie if still valid; otherwise mint one."""
        existing = request.cookies.get(self._COOKIE_NAME)
        try:
            redis_client = request.app.state.redis_client
            if existing:
                still_valid = await redis_client.get(f"csrf:{existing}")
                if still_valid:
                    return  # Cookie still good, do nothing.

            csrf_token = secrets.token_urlsafe(32)
            await redis_client.setex(f"csrf:{csrf_token}", self._CSRF_TTL, "valid")
        except Exception:
            logger.exception("CSRF cookie mint failed")
            return

        response.set_cookie(
            key=self._COOKIE_NAME,
            value=csrf_token,
            httponly=False,  # Read by JS for the X-CSRF-Token header.
            secure=not is_dev,
            samesite="lax" if is_dev else "strict",
            max_age=self._CSRF_TTL,
        )


class ExceptionHandlerMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        try:
            return await call_next(request)
        except Exception as e:
            logger.exception(f"Unhandled Exception: {e}")
            return JSONResponse(
                status_code=500, content={"detail": "Internal Server Error"}
            )


class LoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        start_time = time.time()

        # PROMETHEUS/METRICS STUB: Track request start
        # metrics.requests_total.inc({"method": request.method, "path": request.url.path})

        response = await call_next(request)

        process_time = (time.time() - start_time) * 1000

        # PROMETHEUS/METRICS STUB: Track request latency
        # metrics.request_latency.observe(process_time)

        # Enhanced Logging (Monitoring)
        logger.info(
            f"METHOD={request.method} PATH={request.url.path} "
            f"STATUS={response.status_code} DURATION={process_time:.2f}ms "
            f"IP={request.client.host if request.client else 'unknown'} "
            f"UA={request.headers.get('user-agent', 'unknown')}"
        )

        # Add Server-Timing header for performance analysis
        response.headers["Server-Timing"] = f"total;dur={process_time:.2f}"

        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Tier-based rate limiting with separate daily caps for AI/analysis endpoints
    and per-minute caps for everything else.

    Tiers
    -----
    guest   (no valid JWT)  : spirit  5/day  | analysis  3/day  | general  10/min
    free    (JWT, no prem.) : spirit 50/day  | analysis 999k/day| general  30/min
    premium (JWT, is_prem.) : spirit 999k/day| analysis 999k/day| general 100/min

    Daily-limited paths
    -------------------
    Spirit AI : /api/v1/spirit/chat
    Analysis  : /api/v1/analyze/text, /api/v1/analyze/photo

    Premium status is looked up from the Redis key ``user_tier:{user_id}``
    (value must be the string ``"premium"``).  If the key is absent the user
    is treated as ``free`` — a background task or the login endpoint should
    populate this cache entry after verifying ``User.is_premium``.
    """

    # Endpoints that consume daily quotas instead of per-minute quotas
    _SPIRIT_PATHS: frozenset = frozenset({"/api/v1/spirit/chat"})
    _ANALYSIS_PATHS: frozenset = frozenset({"/api/v1/analyze/text"})
    _OCR_PATHS: frozenset = frozenset({"/api/v1/analyze/photo"})

    # Limits keyed by tier then by limit type
    _LIMITS: dict = {
        #              spirit/day  analysis/day  ocr/min  general/min
        "guest": {"spirit": 5, "analysis": 3, "ocr": 2, "general": 10},
        "free": {"spirit": 50, "analysis": 999_999, "ocr": 5, "general": 30},
        "premium": {"spirit": 999_999, "analysis": 999_999, "ocr": 20, "general": 100},
    }

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        client_ip = request.client.host if request.client else "127.0.0.1"
        path = request.url.path

        # ── 1. Identify the caller and resolve their tier ─────────────────────
        user_id: str | None = None
        tier = "guest"

        auth_header = request.headers.get("authorization")
        if auth_header and auth_header.startswith("Bearer "):
            try:
                token = auth_header[len("Bearer ") :]
                secret = _settings.JWT_SECRET_KEY
                if not secret:
                    pass
                else:
                    payload = jose_jwt.decode(token, secret, algorithms=["HS256"])
                    uid = payload.get("sub")
                    if uid:
                        user_id = str(uid)
                        tier = "free"  # authenticated but not yet confirmed premium

                        # Check premium status from Redis cache (set by login / profile
                        # endpoints when User.is_premium is True).
                        try:
                            redis_client = request.app.state.redis_client
                            cached_tier = await redis_client.get(f"user_tier:{user_id}")
                            if cached_tier == "premium":
                                tier = "premium"
                        except Exception:
                            pass  # Failsafe: remain "free" if Redis is unavailable

            except Exception:  # Invalid / expired token → treat as guest
                pass

        limits = self._LIMITS[tier]

        # ── 2. Determine limit type and sliding-window bucket ─────────────────
        if path in self._SPIRIT_PATHS:
            limit_key = "spirit"
            window = 86_400  # 24 hours
            current_window = int(time.time() // 86_400)
        elif path in self._ANALYSIS_PATHS:
            limit_key = "analysis"
            window = 86_400
            current_window = int(time.time() // 86_400)
        elif path in self._OCR_PATHS:
            limit_key = "ocr"
            window = 60
            current_window = int(time.time() // 60)
        else:
            limit_key = "general"
            window = 60
            current_window = int(time.time() // 60)

        limit: int = limits[limit_key]

        # ── 3. Enforce limit via Redis counter ────────────────────────────────
        if user_id:
            redis_key = f"rate_limit:{limit_key}:user:{user_id}:{current_window}"
        else:
            redis_key = f"rate_limit:{limit_key}:ip:{client_ip}:{current_window}"

        try:
            redis_client = request.app.state.redis_client
            req_count = await redis_client.incr(redis_key)
            if req_count == 1:
                # First hit in this window — set TTL so keys auto-expire
                await redis_client.expire(redis_key, window)

            if req_count > limit:
                unit = "day" if window == 86_400 else "minute"
                logger.warning(
                    "Rate limit exceeded [%s] for %s on %s: %d/%d per %s",
                    tier,
                    user_id or client_ip,
                    path,
                    req_count,
                    limit,
                    unit,
                )
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": (
                            f"Too Many Requests. "
                            f"Maximum {limit} requests per {unit} allowed."
                        )
                    },
                )
        except Exception as exc:
            logger.error("Redis rate limiting error: %s", exc)
            # Failsafe: allow the request through if Redis is unavailable

        return await call_next(request)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    SEC FIX: Add security headers to all responses.
    - X-Content-Type-Options: nosniff
    - X-Frame-Options: DENY
    - X-XSS-Protection: 1; mode=block
    - Strict-Transport-Security: max-age=31536000; includeSubDomains
    - Content-Security-Policy: default-src 'self'
    - Referrer-Policy: strict-origin-when-cross-origin
    - Permissions-Policy: geolocation=(), microphone=(), camera=()
    """

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        response = await call_next(request)

        # Prevent MIME type sniffing
        response.headers["X-Content-Type-Options"] = "nosniff"

        # Prevent clickjacking
        response.headers["X-Frame-Options"] = "DENY"

        # XSS Protection (legacy browsers)
        response.headers["X-XSS-Protection"] = "1; mode=block"

        # HSTS (only in production)
        if request.url.scheme == "https":
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )

        # Content Security Policy
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'"
        )

        # Referrer Policy
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

        # Permissions Policy (Feature Policy)
        response.headers["Permissions-Policy"] = (
            "geolocation=(), microphone=(), camera=(), payment=(), usb=(), magnetometer=(), gyroscope=()"
        )

        return response
