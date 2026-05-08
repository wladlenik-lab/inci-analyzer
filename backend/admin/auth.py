"""
Admin authentication — JWT with TOTP 2FA.
"""

import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import pyotp
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel

from backend.core.config import settings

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
    access_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds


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


async def get_current_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
) -> dict:
    """FastAPI dependency — validates Bearer token and returns admin payload."""
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin authorization required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return decode_admin_token(credentials.credentials)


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


async def perform_admin_login(
    body: AdminLoginRequest, client_ip: str, redis_client
) -> AdminTokenResponse:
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

    logger.info("Admin login successful from IP %s, jti=%s", client_ip, jti)

    return AdminTokenResponse(
        access_token=token,
        expires_in=ADMIN_TOKEN_EXPIRE_HOURS * 3600,
    )
