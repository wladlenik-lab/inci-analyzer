"""
Admin Panel REST API routes.

All write endpoints are protected by JWT admin auth and produce an audit trail.
IP-level access control is enforced by IPWhitelistMiddleware in main.py.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import joinedload

from backend.admin.audit import AdminAuditLog, log_admin_action
from backend.admin.auth import AdminLoginRequest, get_current_admin, perform_admin_login
from backend.admin.dashboard import get_system_stats
from backend.api.services.audit_service import AuditService
from backend.core.db import get_db
from backend.models.models import AnalysisHistory, CosmeticProduct, User, UserProfile

logger = logging.getLogger(__name__)

router = APIRouter()


# ---------------------------------------------------------------------------
# Pydantic request bodies
# ---------------------------------------------------------------------------


class PremiumActionRequest(BaseModel):
    action: Literal["grant", "revoke"]
    duration_days: int = 30
    reason: str = ""


class BlockActionRequest(BaseModel):
    action: Literal["block", "unblock"]
    reason: str = ""


class DeleteUserRequest(BaseModel):
    """Body for ``DELETE /admin-panel/users/{user_id}``.

    A non-empty ``reason`` is required so the operation is always
    traceable back to a justification in the audit log — admins
    cannot silently nuke accounts.
    """

    reason: str = ""


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _get(obj: Any, attr: str, default: Any = None) -> Any:
    """Safely read an attribute that may not exist on the model yet."""
    try:
        return getattr(obj, attr, default)
    except Exception:
        return default


def serialize_user(user: User) -> dict:
    """Return a flat dict representation of a User suitable for API responses."""
    return {
        "id": user.id,
        "email": user.email,
        "auth_provider": user.auth_provider.value if user.auth_provider else None,
        "is_premium": user.is_premium,
        "is_blocked": _get(user, "is_blocked", False),
        "premium_ends_at": _isoformat(_get(user, "premium_ends_at")),
        "premium_source": _get(user, "premium_source"),
        "created_at": _isoformat(user.created_at),
        "last_active": _isoformat(_get(user, "last_active")),
    }


def _isoformat(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


# ---------------------------------------------------------------------------
# 1. POST /login  (public)
# ---------------------------------------------------------------------------


@router.post("/login")
async def admin_login(body: AdminLoginRequest, request: Request):
    """
    Authenticate as admin.  Returns a short-lived JWT on success.
    Rate-limiting / brute-force protection is handled inside perform_admin_login.
    """
    redis_client = request.app.state.redis_client
    client_ip = request.client.host if request.client else "unknown"
    return await perform_admin_login(request, client_ip, redis_client)


# ---------------------------------------------------------------------------
# 2. GET /stats
# ---------------------------------------------------------------------------


@router.get("/stats")
async def admin_stats(
    request: Request,
    admin=Depends(get_current_admin),
    db=Depends(get_db),
):
    """Return high-level system statistics."""
    redis_client = request.app.state.redis_client
    return await get_system_stats(db, redis_client)


# ---------------------------------------------------------------------------
# 3. GET /users  (paginated list)
# ---------------------------------------------------------------------------


@router.get("/users")
async def list_users(
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
    premium_only: bool = Query(False),
    blocked_only: bool = Query(False),
    search: Optional[str] = Query(None),
    sort_by: str = Query("created_at"),
    admin=Depends(get_current_admin),
    db=Depends(get_db),
):
    """
    Return a paginated list of users.

    Supports filtering by premium/blocked status and free-text search on
    email (or exact id when the search term is numeric).
    """
    offset = (page - 1) * per_page

    query = select(User)
    count_query = select(func.count()).select_from(User)

    # --- filters ---
    filters = []

    if premium_only:
        filters.append(User.is_premium.is_(True))

    if blocked_only:
        try:
            filters.append(User.is_blocked.is_(True))  # type: ignore[attr-defined]
        except AttributeError:
            # Column not yet migrated — skip filter gracefully
            pass

    if search:
        search_filters = [User.email.ilike(f"%{search}%")]
        if search.isdigit():
            search_filters.append(User.id == int(search))
        filters.append(or_(*search_filters))

    if filters:
        for f in filters:
            query = query.where(f)
            count_query = count_query.where(f)

    # --- sorting ---
    # FIX: Whitelist allowed sort columns to prevent arbitrary attribute access via getattr
    _ALLOWED_SORT_COLUMNS = {"created_at", "id", "email", "is_premium", "last_active"}
    if sort_by not in _ALLOWED_SORT_COLUMNS:
        sort_by = "created_at"
    sort_column = getattr(User, sort_by)
    query = query.order_by(sort_column.desc())

    # --- pagination ---
    query = query.offset(offset).limit(per_page)

    total_result = await db.execute(count_query)
    total = total_result.scalar_one()

    users_result = await db.execute(query)
    users = users_result.scalars().all()

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": max(1, (total + per_page - 1) // per_page),
        "items": [serialize_user(u) for u in users],
    }


# ---------------------------------------------------------------------------
# 4. GET /users/{user_id}  (single user detail)
# ---------------------------------------------------------------------------


@router.get("/users/{user_id}")
async def get_user_detail(
    user_id: int,
    admin=Depends(get_current_admin),
    db=Depends(get_db),
):
    """Return full details for a single user including profile summary."""
    result = await db.execute(
        select(User).options(joinedload(User.profile)).where(User.id == user_id)
    )
    user: Optional[User] = result.unique().scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
        )

    # Product count
    prod_count_res = await db.execute(
        select(func.count())
        .select_from(CosmeticProduct)
        .where(CosmeticProduct.user_id == user_id)
    )
    product_count: int = prod_count_res.scalar_one()

    # Recent analysis history count (last 30 days)
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    hist_count_res = await db.execute(
        select(func.count())
        .select_from(AnalysisHistory)
        .where(AnalysisHistory.user_id == user_id)
        .where(AnalysisHistory.created_at >= cutoff)
    )
    recent_history_count: int = hist_count_res.scalar_one()

    # Build profile summary
    profile_summary: Optional[dict] = None
    if user.profile is not None:
        p: UserProfile = user.profile
        profile_summary = {
            "skin_type": p.skin_type.value if p.skin_type else None,
            "sensitivity": p.sensitivity,
            "concerns": p.concerns,
            "allergies": p.allergies,
            "pregnancy": p.pregnancy,
            "language": p.language,
        }

    return {
        **serialize_user(user),
        "premium_starts_at": _isoformat(_get(user, "premium_starts_at")),
        "premium_granted_by": _get(user, "premium_granted_by"),
        "blocked_at": _isoformat(_get(user, "blocked_at")),
        "blocked_reason": _get(user, "blocked_reason"),
        "updated_at": _isoformat(user.updated_at),
        "profile": profile_summary,
        "product_count": product_count,
        "recent_history_count": recent_history_count,
    }


# ---------------------------------------------------------------------------
# 5. POST /users/{user_id}/premium
# ---------------------------------------------------------------------------


@router.post("/users/{user_id}/premium")
async def manage_premium(
    user_id: int,
    body: PremiumActionRequest,
    request: Request,
    admin=Depends(get_current_admin),
    db=Depends(get_db),
):
    """Grant or revoke premium for a user. Updates the Redis rate-limiter cache."""
    result = await db.execute(select(User).where(User.id == user_id))
    user: Optional[User] = result.scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
        )

    redis = request.app.state.redis_client
    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")
    admin_jti: str = admin.get("jti", "unknown")

    old_value = {"is_premium": user.is_premium}

    now = datetime.now(timezone.utc)

    if body.action == "grant":
        user.is_premium = True

        try:
            user.premium_starts_at = now  # type: ignore[attr-defined]
            user.premium_ends_at = now + timedelta(days=body.duration_days)  # type: ignore[attr-defined]
            user.premium_source = "admin"  # type: ignore[attr-defined]
            user.premium_granted_by = admin_jti  # type: ignore[attr-defined]
        except AttributeError:
            logger.warning(
                "premium_* columns not yet available on User model — skipping"
            )

        # Update rate-limiter cache
        await redis.set(f"user_tier:{user_id}", "premium")

    else:  # revoke
        user.is_premium = False

        try:
            user.premium_ends_at = now  # type: ignore[attr-defined]
            user.premium_source = None  # type: ignore[attr-defined]
            user.premium_granted_by = None  # type: ignore[attr-defined]
        except AttributeError:
            logger.warning(
                "premium_* columns not yet available on User model — skipping"
            )

        # Remove from rate-limiter cache
        await redis.delete(f"user_tier:{user_id}")

    new_value = {
        "is_premium": user.is_premium,
        "duration_days": body.duration_days if body.action == "grant" else None,
    }

    await db.commit()
    await db.refresh(user)

    await log_admin_action(
        admin_jti=admin_jti,
        action=f"premium_{body.action}",
        target_user_id=user_id,
        old_value=str(old_value),
        new_value=str(new_value),
        reason=body.reason,
        ip_address=client_ip,
        user_agent=user_agent,
    )

    return {
        "user_id": user_id,
        "action": body.action,
        "is_premium": user.is_premium,
        "premium_ends_at": _isoformat(_get(user, "premium_ends_at")),
    }


# ---------------------------------------------------------------------------
# 6. POST /users/{user_id}/block
# ---------------------------------------------------------------------------


@router.post("/users/{user_id}/block")
async def manage_block(
    user_id: int,
    body: BlockActionRequest,
    request: Request,
    admin=Depends(get_current_admin),
    db=Depends(get_db),
):
    """Block or unblock a user account."""
    result = await db.execute(select(User).where(User.id == user_id))
    user: Optional[User] = result.scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
        )

    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")
    admin_jti: str = admin.get("jti", "unknown")

    old_is_blocked = _get(user, "is_blocked", False)

    try:
        if body.action == "block":
            user.is_blocked = True  # type: ignore[attr-defined]
            user.blocked_at = datetime.now(timezone.utc)  # type: ignore[attr-defined]
            user.blocked_reason = body.reason  # type: ignore[attr-defined]
        else:  # unblock
            user.is_blocked = False  # type: ignore[attr-defined]
            user.blocked_at = None  # type: ignore[attr-defined]
            user.blocked_reason = None  # type: ignore[attr-defined]
    except AttributeError:
        logger.warning(
            "is_blocked / blocked_* columns not yet available on User model — skipping"
        )

    await db.commit()
    await db.refresh(user)

    await log_admin_action(
        admin_jti=admin_jti,
        action=f"user_{body.action}",
        target_user_id=user_id,
        old_value=str({"is_blocked": old_is_blocked}),
        new_value=str({"is_blocked": body.action == "block", "reason": body.reason}),
        reason=body.reason,
        ip_address=client_ip,
        user_agent=user_agent,
    )

    return {
        "user_id": user_id,
        "action": body.action,
        "is_blocked": _get(user, "is_blocked", body.action == "block"),
        "blocked_at": _isoformat(_get(user, "blocked_at")),
    }


# ---------------------------------------------------------------------------
# 7. DELETE /users/{user_id}  (GDPR — admin-initiated)
# ---------------------------------------------------------------------------


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user_account(
    user_id: int,
    body: DeleteUserRequest,
    request: Request,
    admin=Depends(get_current_admin),
    db=Depends(get_db),
):
    """GDPR / Section 3 PR-K: admin-initiated account deletion.

    Mirrors the cleanup contract of the user-side ``DELETE /users/me/account``
    endpoint (PR-F):

    * The ``User`` row is deleted; ``UserSession``, ``UserProfile``,
      ``AnalysisHistory``, ``CosmeticProduct`` and ``Routine`` rows
      cascade off it (configured on the ORM relationships).
    * ``Analysis`` and ``UserAuditLog`` rows are kept — their FKs are
      ``ON DELETE SET NULL`` so historical aggregates and the audit
      trail survive the user.

    Two parallel audit entries are emitted:

    * ``AdminAuditLog`` (``log_admin_action``) — proves *which admin*
      issued the order and why, and is queryable from the existing
      audit-log screen in the admin panel.
    * ``UserAuditLog`` (``log_account_delete_by_admin``) — keeps the
      "user X was deleted" event on the user-event timeline alongside
      logins / profile updates / etc., so compliance pipelines do not
      need to scrape the admin-only table.

    A non-empty ``reason`` is required.  The endpoint refuses to delete
    the row that the JWT subject points at (admins must not be able to
    pull their own plug from the panel).
    """
    if not body.reason or not body.reason.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A non-empty reason is required for account deletion",
        )

    # Refuse self-delete.  ``sub`` for the admin token is a string user-id
    # in current builds; older tokens carried only ``jti`` so we tolerate
    # both shapes rather than assuming the schema.
    admin_jti: str = admin.get("jti", "unknown")
    admin_sub_raw = admin.get("sub")
    try:
        admin_sub = int(admin_sub_raw) if admin_sub_raw is not None else None
    except (TypeError, ValueError):
        admin_sub = None
    if admin_sub is not None and admin_sub == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot delete their own account from the panel",
        )

    result = await db.execute(select(User).where(User.id == user_id))
    user: Optional[User] = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
        )

    # Snapshot identifying fields *before* the cascade detaches the ORM
    # object — ``user.email`` is unreadable after the commit.
    deleted_email = user.email
    auth_provider = user.auth_provider.value if user.auth_provider else None

    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")
    request_id = getattr(request.state, "request_id", None)

    await db.delete(user)
    await db.commit()

    await log_admin_action(
        admin_jti=admin_jti,
        action="user_delete",
        target_user_id=user_id,
        old_value=str(
            {
                "email": deleted_email,
                "auth_provider": auth_provider,
            }
        ),
        new_value=str({"deleted": True}),
        reason=body.reason,
        ip_address=client_ip,
        user_agent=user_agent,
    )

    AuditService.log_account_delete_by_admin(
        user_id=user_id,
        email=deleted_email,
        admin_jti=admin_jti,
        ip_address=client_ip,
        user_agent=user_agent,
        reason=body.reason,
        request_id=request_id,
    )

    return None


# ---------------------------------------------------------------------------
# 8. GET /audit-logs
# ---------------------------------------------------------------------------


@router.get("/audit-logs")
async def list_audit_logs(
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
    action: Optional[str] = Query(None, description="Filter by action name"),
    admin=Depends(get_current_admin),
    db=Depends(get_db),
):
    """Return paginated admin audit log entries, newest first."""
    offset = (page - 1) * per_page

    base_query = select(AdminAuditLog)
    count_query = select(func.count()).select_from(AdminAuditLog)

    if action:
        base_query = base_query.where(AdminAuditLog.action == action)
        count_query = count_query.where(AdminAuditLog.action == action)

    base_query = (
        base_query.order_by(AdminAuditLog.created_at.desc())
        .offset(offset)
        .limit(per_page)
    )

    total_result = await db.execute(count_query)
    total: int = total_result.scalar_one()

    logs_result = await db.execute(base_query)
    logs = logs_result.scalars().all()

    def _serialize_log(log: AdminAuditLog) -> dict:
        return {
            "id": log.id,
            "admin_jti": log.admin_jti,
            "action": log.action,
            "target_user_id": log.target_user_id,
            "old_value": log.old_value,
            "new_value": log.new_value,
            "reason": log.reason,
            "ip_address": log.ip_address,
            "user_agent": log.user_agent,
            "created_at": _isoformat(log.created_at),
        }

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": max(1, (total + per_page - 1) // per_page),
        "items": [_serialize_log(log) for log in logs],
    }


# ---------------------------------------------------------------------------
# 8. GET /health  (public, no auth)
# ---------------------------------------------------------------------------


@router.get("/health")
async def admin_health():
    """Lightweight liveness probe for the admin panel routes."""
    return {"status": "ok", "panel": "admin"}
