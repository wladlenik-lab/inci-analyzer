import hashlib
import hmac
import logging
import re
import secrets
import time
import warnings
from datetime import datetime, timedelta
from typing import Optional

import redis.asyncio as redis
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.services.audit_service import AuditService
from backend.api.services.email_service import email_service
from backend.core.config import settings

# FIX: Use get_db from core.db (has proper finally/session.close())
from backend.core.db import get_db
from backend.models.models import AuthProvider, User, UserSession

logger = logging.getLogger(__name__)

# ========== JWT SECRET KEY ==========
_raw_jwt_key = settings.JWT_SECRET_KEY
if not _raw_jwt_key:
    warnings.warn(
        "JWT_SECRET_KEY is not set! Using insecure fallback. "
        "Set JWT_SECRET_KEY in .env (min 32 chars).",
        stacklevel=1,
    )
SECRET_KEY = _raw_jwt_key or "dev-secret-UNSAFE-change-immediately"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 15
REFRESH_TOKEN_EXPIRE_DAYS = 7
MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_TIME_MINUTES = 15
MAX_SESSIONS_PER_USER = 10  # FIX #16: limit concurrent sessions


# ========== PYDANTIC VALIDATORS ==========
class UserRegisterRequest(BaseModel):
    """SEC FIX: Input validation for user registration."""

    email: EmailStr = Field(..., description="User email address")
    password: str = Field(
        ...,
        min_length=8,
        max_length=128,
        description="User password - must be at least 8 characters",
    )

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        """Validate password complexity requirements."""
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one digit")
        if not re.search(r'[!@#$%^&*(),.?":{}|<>]', v):
            raise ValueError("Password must contain at least one special character")
        return v


class UserLoginRequest(BaseModel):
    """SEC FIX: Input validation for user login."""

    email: EmailStr = Field(..., description="User email address")
    password: str = Field(
        ..., min_length=1, max_length=128, description="User password"
    )


class RefreshTokenRequest(BaseModel):
    """SEC FIX: Input validation for token refresh."""

    refresh_token: str = Field(
        ..., min_length=32, max_length=512, description="Refresh token"
    )

class ForgotPasswordRequest(BaseModel):
    email: EmailStr = Field(..., description="User email address")

class ResetPasswordRequest(BaseModel):
    token: str = Field(..., description="Password reset token")
    new_password: str = Field(
        ...,
        min_length=8,
        max_length=128,
        description="New user password - must be at least 8 characters",
    )

    @field_validator("new_password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        """Validate password complexity requirements."""
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one digit")
        if not re.search(r'[!@#$%^&*(),.?":{}|<>]', v):
            raise ValueError("Password must contain at least one special character")
        return v


router = APIRouter()

# FIX: Lazy Redis client — created on first use, not at module import time.
# Prevents import-time crashes if Redis is temporarily unavailable at startup.
_auth_redis_client = None


def _get_auth_redis():
    """Return the shared Redis client, initialising it on first call."""
    global _auth_redis_client
    if _auth_redis_client is None:
        _url = settings.REDIS_URL
        if settings.REDIS_PASSWORD:
            if "://" in _url and "@" not in _url:
                _url = _url.replace("://", f":{settings.REDIS_PASSWORD}@", 1)
        _auth_redis_client = redis.from_url(_url, decode_responses=True)
    return _auth_redis_client


pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


async def check_login_attempts(identifier: str) -> bool:
    """SEC FIX: Check if login attempts exceeded. Returns True if allowed, False if locked."""
    key = f"login_attempts:{identifier}"
    attempts = await _get_auth_redis().get(key)
    if attempts and int(attempts) >= MAX_LOGIN_ATTEMPTS:
        return False
    return True


async def record_failed_login(identifier: str):
    """SEC FIX: Record failed login attempt."""
    key = f"login_attempts:{identifier}"
    r = _get_auth_redis()
    attempts = await r.incr(key)
    if attempts == 1:
        await r.expire(key, LOCKOUT_TIME_MINUTES * 60)


async def reset_login_attempts(identifier: str):
    """SEC FIX: Reset login attempts on successful login."""
    key = f"login_attempts:{identifier}"
    await _get_auth_redis().delete(key)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire, "type": "access"})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def create_refresh_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire, "type": "refresh"})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


async def get_current_user(
    token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        raw_sub = payload.get("sub")
        token_type: str = payload.get("type") or ""
        if raw_sub is None or token_type != "access":
            raise credentials_exception
        user_id = int(raw_sub)
    except (JWTError, ValueError):
        raise credentials_exception

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise credentials_exception
    return user


async def _enforce_session_limit(db: AsyncSession, user_id: int) -> None:
    """FIX #16: Remove oldest sessions when user exceeds MAX_SESSIONS_PER_USER."""
    result = await db.execute(
        select(UserSession)
        .where(UserSession.user_id == user_id)
        .order_by(UserSession.created_at.asc())
    )
    sessions = result.scalars().all()
    if len(sessions) >= MAX_SESSIONS_PER_USER:
        excess = sessions[: len(sessions) - MAX_SESSIONS_PER_USER + 1]
        for old_session in excess:
            await db.delete(old_session)


def _set_auth_cookies(
    response: Response, access_token: str, refresh_token: str
) -> None:
    """Helper: set httpOnly auth cookies (additional security layer alongside Bearer)."""
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        secure=True,
        samesite="strict",
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=True,
        samesite="strict",
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
    )


@router.post("/register")
async def register(
    request_data: UserRegisterRequest, db: AsyncSession = Depends(get_db)
):
    """Register new user with validated input data."""
    email = request_data.email.lower().strip()
    password = request_data.password

    result = await db.execute(select(User).where(User.email == email))
    existing_user = result.scalar_one_or_none()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered"
        )

    hashed_password = get_password_hash(password)

    # FIX: Generate email verification token on registration
    verification_token = secrets.token_urlsafe(32)

    new_user = User(
        email=email,
        hashed_password=hashed_password,
        auth_provider=AuthProvider.email,
        is_email_verified=False,
        email_verification_token=verification_token,
        email_verification_sent_at=datetime.utcnow(),
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)

    # Use email service to send the verification link
    try:
        await email_service.send_verification_email(email, verification_token)
    except Exception as e:
        logger.error(f"Failed to send verification email during registration for {email}: {e}")

    access_token = create_access_token(data={"sub": str(new_user.id)})
    refresh_token = create_refresh_token(data={"sub": str(new_user.id)})

    # FIX: enforce session limit on register (was missing, only existed in login)
    await _enforce_session_limit(db, new_user.id)

    expires_at = datetime.utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    new_session = UserSession(
        user_id=new_user.id,
        refresh_token=refresh_token,
        expires_at=expires_at,
    )
    db.add(new_session)
    await db.commit()

    response = Response()
    _set_auth_cookies(response, access_token, refresh_token)

    # FIX #1: Return access_token in body so frontend can store in localStorage
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": new_user.id,
            "email": new_user.email,
            "is_premium": new_user.is_premium,
        },
    }


@router.post("/login", response_model=None)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    request: Request = None,
    db: AsyncSession = Depends(get_db),
):
    # FIX #4: Normalize email before lookup
    identifier = form_data.username.lower().strip()
    ip_address = request.client.host if (request and request.client) else None
    user_agent = request.headers.get("user-agent") if request else None
    request_id = getattr(request.state, "request_id", None) if request else None

    if not await check_login_attempts(identifier):
        AuditService.log_login(
            user_id=None,
            email=identifier,
            ip_address=ip_address,
            user_agent=user_agent,
            success=False,
            failure_reason="Too many failed attempts",
            request_id=request_id,
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Please try again in {LOCKOUT_TIME_MINUTES} minutes.",
        )

    # FIX #4: Query with normalized email
    result = await db.execute(select(User).where(User.email == identifier))
    user = result.scalar_one_or_none()

    if not user or not verify_password(form_data.password, user.hashed_password):
        await record_failed_login(identifier)
        AuditService.log_login(
            user_id=user.id if user else None,
            email=identifier,
            ip_address=ip_address,
            user_agent=user_agent,
            success=False,
            failure_reason="Incorrect email or password",
            request_id=request_id,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    await reset_login_attempts(identifier)

    # FIX: Reject login for blocked users (check added — was missing before)
    if getattr(user, "is_blocked", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been blocked. Please contact support.",
        )

    AuditService.log_login(
        user_id=user.id,
        email=user.email,
        ip_address=ip_address,
        user_agent=user_agent,
        success=True,
        request_id=request_id,
    )

    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    # FIX #16: enforce session limit before creating new one
    await _enforce_session_limit(db, user.id)

    expires_at = datetime.utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    new_session = UserSession(
        user_id=user.id,
        refresh_token=refresh_token,
        expires_at=expires_at,
        user_agent=user_agent,
        ip_address=ip_address,
    )
    db.add(new_session)
    await db.commit()

    response = Response()
    _set_auth_cookies(response, access_token, refresh_token)

    # FIX #1: Return access_token in body for frontend localStorage
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "is_premium": user.is_premium,
        },
    }


@router.post("/refresh")
async def refresh(request: Request, db: AsyncSession = Depends(get_db)):
    """FIX #2: Refresh token rotation — old token invalidated, new pair issued."""
    # Prefer cookie, fall back to Authorization header body
    refresh_token = request.cookies.get("refresh_token")
    ip_address = request.client.host if (request and request.client) else None
    user_agent = request.headers.get("user-agent") if request else None
    request_id = getattr(request.state, "request_id", None) if request else None

    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token missing",
        )

    try:
        payload = jwt.decode(refresh_token, SECRET_KEY, algorithms=[ALGORITHM])
        raw_sub = payload.get("sub")
        token_type: str = payload.get("type") or ""
        if raw_sub is None or token_type != "refresh":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token",
            )
        user_id = int(raw_sub)
    except (JWTError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    # Validate session exists and is not expired
    result = await db.execute(
        select(UserSession).where(
            UserSession.refresh_token == refresh_token,
            UserSession.expires_at > datetime.utcnow(),
        )
    )
    session = result.scalar_one_or_none()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid",
        )

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    # FIX #2: ROTATE — delete old session, issue new tokens
    await db.delete(session)

    new_access_token = create_access_token(data={"sub": str(user.id)})
    new_refresh_token = create_refresh_token(data={"sub": str(user.id)})

    new_expires_at = datetime.utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    new_session = UserSession(
        user_id=user.id,
        refresh_token=new_refresh_token,
        expires_at=new_expires_at,
        user_agent=user_agent,
        ip_address=ip_address,
    )
    db.add(new_session)
    await db.commit()

    AuditService.log_token_refresh(
        user_id=user.id,
        ip_address=ip_address,
        user_agent=user_agent,
        request_id=request_id,
    )

    response = Response()
    _set_auth_cookies(response, new_access_token, new_refresh_token)

    # FIX #1: Return new access_token in body so frontend can update localStorage
    return {
        "access_token": new_access_token,
        "token_type": "bearer",
    }


@router.post("/logout")
async def logout(request: Request, db: AsyncSession = Depends(get_db)):
    """Invalidate the current refresh token session."""
    refresh_token = request.cookies.get("refresh_token")
    ip_address = request.client.host if (request and request.client) else None
    user_agent = request.headers.get("user-agent") if request else None
    request_id = getattr(request.state, "request_id", None) if request else None

    if refresh_token:
        result = await db.execute(
            select(UserSession).where(UserSession.refresh_token == refresh_token)
        )
        session = result.scalar_one_or_none()
        if session:
            AuditService.log_logout(
                user_id=session.user_id,
                ip_address=ip_address,
                user_agent=user_agent,
                request_id=request_id,
            )
            await db.delete(session)
            await db.commit()

    response = Response()
    response.delete_cookie("access_token")
    response.delete_cookie("refresh_token")
    return {"message": "Logged out successfully"}


@router.get("/google")
async def google_auth():
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Google OAuth2 not implemented yet. Use email/password or Telegram login.",
    )


@router.post("/forgot-password")
async def forgot_password(request: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Generate password reset token and send email."""
    email = request.email.lower().strip()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if user and user.auth_provider == AuthProvider.email:
        # Generate token
        reset_token = create_access_token(
            data={"sub": str(user.id), "type": "password_reset"},
            expires_delta=timedelta(hours=1)
        )
        
        try:
            await email_service.send_password_reset_email(user.email, reset_token)
        except Exception as e:
            logger.error(f"Failed to send password reset email for {email}: {e}")
            
    # Always return a success message to prevent email enumeration
    return {"message": "If that email is registered, we have sent a password reset link."}

@router.post("/reset-password")
async def reset_password(request: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Reset password using token."""
    try:
        payload = jwt.decode(request.token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        token_type = payload.get("type")
        if not user_id or token_type != "password_reset":
            raise HTTPException(status_code=400, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=400, detail="Invalid or expired token")

    result = await db.execute(select(User).where(User.id == int(user_id)))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.hashed_password = get_password_hash(request.new_password)
    
    # Optional: Invalidating all existing sessions could be good here
    await db.execute(UserSession.__table__.delete().where(UserSession.user_id == user.id))
    
    await db.commit()

    AuditService.log_password_change(
        user_id=user.id,
        ip_address=None,
        user_agent=None,
    )
    
    return {"message": "Password reset successfully. You can now log in."}

@router.get("/verify-email/{token}")
async def verify_email(token: str, db: AsyncSession = Depends(get_db)):
    """Verify email address using the token sent during registration."""
    if not token or len(token) < 16:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification token",
        )

    result = await db.execute(
        select(User).where(User.email_verification_token == token)
    )
    user = result.scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired email verification token",
        )

    user.is_email_verified = True
    user.email_verification_token = None
    await db.commit()

    logger.info("Email verified for user_id=%s", user.id)
    return {"message": "Email verified successfully. You can now log in."}


@router.get("/me")
async def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "is_premium": current_user.is_premium,
        "auth_provider": current_user.auth_provider,
        "created_at": current_user.created_at,
    }


@router.get("/telegram")
async def telegram_auth(
    id: int,
    first_name: Optional[str] = None,
    last_name: Optional[str] = None,
    username: Optional[str] = None,
    hash: str = "",
    auth_date: int = 0,
    db: AsyncSession = Depends(get_db),
):
    """Telegram Login Widget OAuth endpoint.

    Verifies the HMAC-SHA256 signature produced by the Telegram Login Widget,
    then issues JWT tokens for the matching (or newly-created) local user.
    """
    # ------------------------------------------------------------------ #
    # Guard: Telegram integration must be enabled via TELEGRAM_BOT_TOKEN  #
    # ------------------------------------------------------------------ #
    if not settings.TELEGRAM_BOT_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Telegram authentication is not configured on this server",
        )

    # ------------------------------------------------------------------ #
    # Step 1: Rebuild data-check-string (sorted, non-null params exc. hash)#
    # ------------------------------------------------------------------ #
    data_fields: dict[str, str] = {
        "auth_date": str(auth_date),
        "id": str(id),
    }
    if first_name is not None:
        data_fields["first_name"] = first_name
    if last_name is not None:
        data_fields["last_name"] = last_name
    if username is not None:
        data_fields["username"] = username

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(data_fields.items()))

    # ------------------------------------------------------------------ #
    # Step 2: Verify HMAC-SHA256 signature                                 #
    # ------------------------------------------------------------------ #
    secret_key = hashlib.sha256(settings.TELEGRAM_BOT_TOKEN.encode()).digest()
    expected_hash = hmac.new(
        secret_key, data_check_string.encode(), hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(expected_hash, hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Telegram authentication signature",
        )

    # ------------------------------------------------------------------ #
    # Step 3: Check auth_date freshness (must be within the last 24 h)    #
    # ------------------------------------------------------------------ #
    if int(time.time()) - auth_date > 86400:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Telegram authentication data has expired (older than 24 hours)",
        )

    # ------------------------------------------------------------------ #
    # Step 4: Get-or-create local user mapped to this Telegram account    #
    # User model has no telegram_id column, so we use a synthetic e-mail  #
    # as the stable unique identifier: tg_<telegram_id>@telegram.local    #
    # ------------------------------------------------------------------ #
    tg_email = f"tg_{id}@telegram.local"

    result = await db.execute(select(User).where(User.email == tg_email))
    user = result.scalar_one_or_none()

    if user is None:
        # AuthProvider enum has no 'telegram' value yet — use 'email' as
        # a generic fallback so existing DB constraints are satisfied.
        provider = (
            AuthProvider.telegram  # type: ignore[attr-defined]
            if hasattr(AuthProvider, "telegram")
            else AuthProvider.email
        )
        user = User(
            email=tg_email,
            hashed_password=None,  # Telegram users have no password
            auth_provider=provider,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)

    # ------------------------------------------------------------------ #
    # Step 5: Issue JWT access + refresh token pair                        #
    # ------------------------------------------------------------------ #
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    await _enforce_session_limit(db, user.id)

    expires_at = datetime.utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    new_session = UserSession(
        user_id=user.id,
        refresh_token=refresh_token,
        expires_at=expires_at,
    )
    db.add(new_session)
    await db.commit()

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "is_premium": user.is_premium,
        },
    }
