"""
Admin dashboard — aggregated system statistics.
"""

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


async def get_system_stats(db: AsyncSession, redis_client) -> dict:
    """Build the full stats payload for the admin dashboard."""
    from backend.models.models import AnalysisHistory, User

    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(days=1)
    week_ago = now - timedelta(days=7)

    # ---- Users ----
    total_users = await db.scalar(select(func.count(User.id))) or 0
    new_today = (
        await db.scalar(select(func.count(User.id)).where(User.created_at >= day_ago))
        or 0
    )
    new_week = (
        await db.scalar(select(func.count(User.id)).where(User.created_at >= week_ago))
        or 0
    )
    premium_users = (
        await db.scalar(select(func.count(User.id)).where(User.is_premium == True)) or 0
    )
    blocked_users = (
        await db.scalar(select(func.count(User.id)).where(User.is_blocked == True)) or 0
    )
    # last_active may be NULL if field not yet populated
    active_today = (
        await db.scalar(select(func.count(User.id)).where(User.last_active >= day_ago))
        or 0
    )

    # ---- Analyses ----
    total_analyses = await db.scalar(select(func.count(AnalysisHistory.id))) or 0
    analyses_today = (
        await db.scalar(
            select(func.count(AnalysisHistory.id)).where(
                AnalysisHistory.created_at >= day_ago
            )
        )
        or 0
    )
    analyses_week = (
        await db.scalar(
            select(func.count(AnalysisHistory.id)).where(
                AnalysisHistory.created_at >= week_ago
            )
        )
        or 0
    )

    # ---- Redis ----
    redis_memory_mb: Optional[float] = None
    try:
        info = await redis_client.info("memory")
        redis_memory_mb = round(info.get("used_memory", 0) / 1024 / 1024, 2)
    except Exception as exc:
        logger.warning("Could not read Redis memory info: %s", exc)

    # ---- Admin audit logs (recent) ----
    from backend.admin.audit import AdminAuditLog

    recent_logs_result = await db.execute(
        select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(10)
    )
    recent_logs = [
        {
            "id": log.id,
            "action": log.action,
            "target_user_id": log.target_user_id,
            "admin_jti": log.admin_jti[:8] + "...",  # Truncate for display
            "ip_address": log.ip_address,
            "created_at": log.created_at.isoformat() if log.created_at else None,
        }
        for log in recent_logs_result.scalars()
    ]

    return {
        "users": {
            "total": total_users,
            "new_today": new_today,
            "new_this_week": new_week,
            "premium": premium_users,
            "blocked": blocked_users,
            "active_today": active_today,
            "premium_rate": round(premium_users / total_users * 100, 1)
            if total_users
            else 0,
        },
        "analyses": {
            "total": total_analyses,
            "today": analyses_today,
            "this_week": analyses_week,
        },
        "system": {
            "redis_memory_mb": redis_memory_mb,
        },
        "recent_audit_logs": recent_logs,
    }
