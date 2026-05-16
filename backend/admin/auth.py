"""
Admin authentication — JWT with TOTP 2FA.
"""

import logging
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import pyotp
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel

from backend.core.config import settings

# Cookie names — kept here so the routes module and the front-end client
# stay in sync via a single constant.
ADMIN_SESSION_COOKIE = "admin_session"
ADMIN_CSRF_COOKIE = "admin_csrf"
ADMIN_CSRF_HEADER = "X-Admin-CSRF"

logger = logging.getLogger(__name__)

ALGORITHM = "HS256"
ADMIN_TOKEN_EXPIRE_HOURS = 2

_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
_bearer_scheme = HTTPBearer(auto_error=False)

# -------------------------------------------------------------------------
# Pydantic models
# -------------------------------------------------------------------------


class AdminLoginRequest(BaseModel):
    password: str
    totp_code: str


class AdminTokenResponse(BaseModel):
    """Returned by /admin-panel/login.

    SEC: ``access_token`` is no longer included — the JWT is set as an
    httpOnly cookie, unreachable from JavaScript. The front-end only needs
    ``expires_in`` to know when to refresh / log out, and ``csrf`` (the
    matching double-submit CSRF token) which it echoes in
    ``X-Admin-CSRF`` on every state-changing request.
    """

    token_type: str = "cookie"
    expires_in: int  # seconds
    csrf: str


# -------------------------------------------------------------------------
# Helpers
# -------------------------------------------------------------------------


def _get_admin_secret_key() -> str:
    key = settings.JWT_SECRET_KEY
    if not key:
        raise RuntimeError("JWT_SECRET_KEY must be set for admin auth")
    return key


def _get_admin_password_hash() -> str:
    """Read admin password hash from env. Must be pre-generated bcrypt hash."""
    h = os.environ.get("ADMIN_PANEL_PASSWORD_HASH", "")
    if not h:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin panel not configured: ADMIN_PANEL_PASSWORD_HASH not set",
        )
    return h


def _get_admin_totp_secret() -> str:
    """Read TOTP secret from env."""
    s = os.environ.get("ADMIN_PANEL_TOTP_SECRET", "")
    if not s:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin panel not configured: ADMIN_PANEL_TOTP_SECRET not set",
        )
    return s


def verify_admin_password(plain: str, hashed: str) -> bool:
    return _pwd_context.verify(plain, hashed)


def verify_admin_totp(totp_secret: str, code: str) -> bool:
    totp = pyotp.TOTP(totp_secret)
    # Allow +-30s window (1 step tolerance)
    return totp.verify(code, valid_window=1)


def create_admin_token(jti: Optional[str] = None) -> tuple[str, int]:
    """Returns (token, expire_timestamp_unix)."""
    now = datetime.now(timezone.utc)
    expire = now + timedelta(hours=ADMIN_TOKEN_EXPIRE_HOURS)
    payload = {
        "sub": "admin",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "jti": jti or str(uuid.uuid4()),
        "role": "admin",
    }
    token = jwt.encode(payload, _get_admin_secret_key(), algorithm=ALGORITHM)
    return token, int(expire.timestamp())


def decode_admin_token(token: str) -> dict:
    """Decode and validate admin JWT. Raises HTTPException on failure."""
    try:
        payload = jwt.decode(token, _get_admin_secret_key(), algorithms=[ALGORITHM])
        if payload.get("role") != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Not an admin token"
            )
        return payload
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid admin token: {exc}",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def _is_admin_dev() -> bool:
    """Admin cookies relax ``secure`` outside production so localhost-only
    deployments over plain HTTP still work."""
    return settings.ENVIRONMENT.lower() in ("development", "dev", "test")


async def get_current_admin(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
) -> dict:
    """FastAPI dependency — accepts EITHER an httpOnly session cookie (new,
    preferred) OR a legacy ``Authorization: Bearer`` header.

    For state-changing requests (POST/PUT/PATCH/DELETE) the cookie path
    additionally requires a matching CSRF token in the
    ``X-Admin-CSRF`` header — defends against cross-site form / fetch
    posts now that the JWT is sent automatically by the browser.
    """

    cookie_token = request.cookies.get(ADMIN_SESSION_COOKIE)

    if cookie_token:
        payload = decode_admin_token(cookie_token)
        if request.method not in ("GET", "HEAD", "OPTIONS", "TRACE"):
            expected = request.cookies.get(ADMIN_CSRF_COOKIE)
            provided = request.headers.get(ADMIN_CSRF_HEADER)
            if not expected or not provided or not secrets.compare_digest(
                expected, provided
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Missing or invalid admin CSRF token",
                )
        return payload

    if credentials:
        # Legacy header-based auth. Kept for any external tooling that
        # still uses the old contract; new front-end uses the cookie.
        return decode_admin_token(credentials.credentials)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Admin authorization required",
        headers={"WWW-Authenticate": "Bearer"},
    )


_ADMIN_LOGIN_GLOBAL_KEY = "admin_login_attempts:_global"


def _admin_login_ip_key(client_ip: str) -> str:
    return f"admin_login_attempts:{client_ip}"


async def _admin_lockout_state(redis_client, key: str) -> tuple[int, int]:
    """Return ``(attempts, ttl_seconds)`` for ``key``.

    ``ttl_seconds`` is ``0`` when no TTL is set (or the key is missing); we
    use it to populate the ``Retry-After`` header without re-issuing the
    counter.
    """

    attempts_raw = await redis_client.get(key)
    attempts = int(attempts_raw) if attempts_raw else 0
    ttl = await redis_client.ttl(key) if attempts > 0 else 0
    return attempts, max(ttl, 0)


async def _record_admin_login_failure(redis_client, client_ip: str) -> None:
    """Increment per-IP and global counters, refreshing the TTL on each
    failure (sliding window).

    Refreshing the TTL on every failure is intentional — it prevents an
    attacker from pacing requests to fall just inside the original window
    so the lockout never actually fires.
    """

    window = settings.ADMIN_LOGIN_LOCKOUT_SECONDS
    for key in (_admin_login_ip_key(client_ip), _ADMIN_LOGIN_GLOBAL_KEY):
        await redis_client.incr(key)
        await redis_client.expire(key, window)


def _too_many_attempts(retry_after: int) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Too many login attempts. Try again later.",
        headers={"Retry-After": str(max(retry_after, 1))},
    )


def set_admin_session_cookies(response, jwt_token: str, csrf: str) -> None:
    """Plant the (httpOnly session) + (readable CSRF) cookie pair on
    ``response``. Both expire together with the JWT."""
    max_age = ADMIN_TOKEN_EXPIRE_HOURS * 3600
    is_dev = _is_admin_dev()
    response.set_cookie(
        key=ADMIN_SESSION_COOKIE,
        value=jwt_token,
        max_age=max_age,
        httponly=True,
        secure=not is_dev,
        samesite="strict",
        path="/api/v1/admin-panel",
    )
    response.set_cookie(
        key=ADMIN_CSRF_COOKIE,
        value=csrf,
        max_age=max_age,
        httponly=False,  # JS reads this and echoes it in X-Admin-CSRF
        secure=not is_dev,
        samesite="strict",
        path="/api/v1/admin-panel",
    )


def clear_admin_session_cookies(response) -> None:
    for key in (ADMIN_SESSION_COOKIE, ADMIN_CSRF_COOKIE):
        response.delete_cookie(key, path="/api/v1/admin-panel")


async def perform_admin_login(
    body: AdminLoginRequest, client_ip: str, redis_client
) -> tuple[str, "AdminTokenResponse", str]:
    """Return ``(jwt_token, response_body, csrf)``. The caller plants the
    cookies via :func:`set_admin_session_cookies`."""
    """Full login flow: rate-check -> password verify -> TOTP verify -> issue token.

    Lockout is enforced on two keys: the per-IP counter (default 5/15min,
    matches the audit spec) and a global counter so an attacker rotating
    IPs still hits a hard ceiling. Both windows slide on each failure.
    """

    ip_key = _admin_login_ip_key(client_ip)
    ip_attempts, ip_ttl = await _admin_lockout_state(redis_client, ip_key)
    if ip_attempts >= settings.ADMIN_LOGIN_MAX_ATTEMPTS:
        logger.warning(
            "Admin login per-IP lockout active for IP %s (attempts=%d)",
            client_ip,
            ip_attempts,
        )
        raise _too_many_attempts(ip_ttl or settings.ADMIN_LOGIN_LOCKOUT_SECONDS)

    global_attempts, global_ttl = await _admin_lockout_state(
        redis_client, _ADMIN_LOGIN_GLOBAL_KEY
    )
    if global_attempts >= settings.ADMIN_LOGIN_GLOBAL_MAX_ATTEMPTS:
        logger.warning(
            "Admin login GLOBAL lockout active (attempts=%d, last IP=%s)",
            global_attempts,
            client_ip,
        )
        raise _too_many_attempts(
            global_ttl or settings.ADMIN_LOGIN_LOCKOUT_SECONDS
        )

    # Verify password
    password_hash = _get_admin_password_hash()
    totp_secret = _get_admin_totp_secret()

    if not verify_admin_password(body.password, password_hash):
        await _record_admin_login_failure(redis_client, client_ip)
        logger.warning("Admin login failed (bad password) from IP %s", client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials"
        )

    # Verify TOTP
    if not verify_admin_totp(totp_secret, body.totp_code):
        await _record_admin_login_failure(redis_client, client_ip)
        logger.warning("Admin login failed (bad TOTP) from IP %s", client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid 2FA code"
        )

    # Success — clear per-IP lockout (global counter survives so a broad
    # attack still throttles even if a real admin happens to log in).
    await redis_client.delete(ip_key)
    jti = str(uuid.uuid4())
    token, _expires_at = create_admin_token(jti=jti)
    csrf = secrets.token_urlsafe(32)

    logger.info("Admin login successful from IP %s, jti=%s", client_ip, jti)

    # NOTE: the route handler is responsible for setting the cookies; we
    # return both values so it can plant them on the response object.
    return token, AdminTokenResponse(
        expires_in=ADMIN_TOKEN_EXPIRE_HOURS * 3600,
        csrf=csrf,
    ), csrf
