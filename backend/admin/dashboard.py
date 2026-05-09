"""
Admin dashboard — aggregated system statistics.
"""

import logging
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


# Number of historical days surfaced in the activity / signups time series.
# The dashboard renders a sparkline that is always exactly this wide,
# back-filling missing days with zeroes so the x-axis is uniform.
_TIMESERIES_DAYS = 30


def _date_range(now: datetime, days: int) -> List[str]:
    """Return ``days`` ISO-formatted UTC dates ending on ``now`` (inclusive).

    Helper used to back-fill bucketed time series so the chart always has
    the same number of ticks even on weeks with zero activity.
    """
    today = now.date()
    return [(today - timedelta(days=i)).isoformat() for i in range(days - 1, -1, -1)]


async def _bucket_by_day(
    db: AsyncSession,
    table,  # type: ignore[no-untyped-def]
    since: datetime,
    *,
    where=None,
) -> dict:
    """Group rows of ``table`` by ``DATE(created_at)`` since ``since``.

    Returns a ``{iso_date: count}`` map.  ``where`` is an optional extra
    SQL filter clause applied on top of the date range.
    """
    day = func.date(table.created_at)
    query = (
        select(day.label("day"), func.count().label("n"))
        .where(table.created_at >= since)
        .group_by(day)
        .order_by(day)
    )
    if where is not None:
        query = query.where(where)

    result = await db.execute(query)
    out: dict = {}
    for row in result.all():
        # SQLAlchemy may hand us either a ``date`` object or an ISO string
        # depending on the driver; normalise both shapes.
        d = row.day
        out[d.isoformat() if hasattr(d, "isoformat") else str(d)] = int(row.n)
    return out


async def get_system_stats(db: AsyncSession, redis_client) -> dict:
    """Build the full stats payload for the admin dashboard."""
    from backend.models.models import AnalysisHistory, SkinType, User, UserProfile

    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(days=1)
    week_ago = now - timedelta(days=7)
    timeseries_since = now - timedelta(days=_TIMESERIES_DAYS)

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

    # ---- Skin-type distribution ----
    # Aggregate over ``UserProfile`` because that is the table the user can
    # actually edit in onboarding / settings; ``User`` itself does not
    # carry skin type.  Profiles with NULL skin_type are bucketed under
    # ``"unknown"`` so the front-end pie chart always sums to the total
    # number of profiles.
    skin_rows = await db.execute(
        select(UserProfile.skin_type, func.count(UserProfile.id))
        .group_by(UserProfile.skin_type)
    )
    skin_distribution: dict = {st.value: 0 for st in SkinType}
    skin_distribution["unknown"] = 0
    for skin_type, count in skin_rows.all():
        if skin_type is None:
            skin_distribution["unknown"] += int(count)
        else:
            key = skin_type.value if hasattr(skin_type, "value") else str(skin_type)
            skin_distribution[key] = skin_distribution.get(key, 0) + int(count)

    # ---- Activity / signup time series (last N days) ----
    # We bucket by ``DATE(created_at)`` and back-fill any missing days
    # with zeroes so the dashboard chart has a uniform x-axis.
    analyses_buckets = await _bucket_by_day(db, AnalysisHistory, timeseries_since)
    signups_buckets = await _bucket_by_day(db, User, timeseries_since)

    days = _date_range(now, _TIMESERIES_DAYS)
    analyses_timeseries = [
        {"date": d, "count": int(analyses_buckets.get(d, 0))} for d in days
    ]
    signups_timeseries = [
        {"date": d, "count": int(signups_buckets.get(d, 0))} for d in days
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
        "skin_type_distribution": skin_distribution,
        "timeseries": {
            "days": _TIMESERIES_DAYS,
            "analyses": analyses_timeseries,
            "signups": signups_timeseries,
        },
        "recent_audit_logs": recent_logs,
    }
