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


async def perform_admin_login(
    request: AdminLoginRequest, client_ip: str, redis_client
) -> AdminTokenResponse:
    """Full login flow: rate-check -> password verify -> TOTP verify -> issue token."""

    # Rate limiting: max 5 attempts per 5 minutes per IP
    rate_key = f"admin_login_attempts:{client_ip}"
    attempts = await redis_client.get(rate_key)
    if attempts and int(attempts) >= 5:
        logger.warning("Admin login rate limit exceeded for IP %s", client_ip)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Try again in 5 minutes.",
        )

    # Verify password
    try:
        password_hash = _get_admin_password_hash()
        totp_secret = _get_admin_totp_secret()
    except HTTPException:
        raise

    if not verify_admin_password(request.password, password_hash):
        # Increment rate limit counter
        count = await redis_client.incr(rate_key)
        if count == 1:
            await redis_client.expire(rate_key, 300)  # 5 minutes
        logger.warning("Admin login failed (bad password) from IP %s", client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials"
        )

    # Verify TOTP
    if not verify_admin_totp(totp_secret, request.totp_code):
        count = await redis_client.incr(rate_key)
        if count == 1:
            await redis_client.expire(rate_key, 300)
        logger.warning("Admin login failed (bad TOTP) from IP %s", client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid 2FA code"
        )

    # Success — clear rate limit, issue token
    await redis_client.delete(rate_key)
    jti = str(uuid.uuid4())
    token, expires_at = create_admin_token(jti=jti)

    logger.info("Admin login successful from IP %s, jti=%s", client_ip, jti)

    return AdminTokenResponse(
        access_token=token,
        expires_in=ADMIN_TOKEN_EXPIRE_HOURS * 3600,
    )
