"""
Celery tasks: push notifications and daily digest e-mail.

FCM: optional ``firebase-admin`` + ``FIREBASE_CREDENTIALS_PATH`` + device tokens in Redis
(list JSON at key ``fcm:tokens:{user_id}``). Without these, push returns ``skipped``.

Digest: users with ``notifications_enabled`` receive a short summary when SMTP is configured.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
from typing import Any

import redis as sync_redis

from backend.core.celery_app import celery_app
from backend.core.config import settings

logger = logging.getLogger(__name__)


def _sync_redis() -> sync_redis.Redis:
    url = settings.REDIS_URL
    if settings.REDIS_PASSWORD and "://" in url and "@" not in url:
        url = url.replace("://", f":{settings.REDIS_PASSWORD}@", 1)
    return sync_redis.Redis.from_url(url, decode_responses=True)


def _ensure_firebase_app() -> Any | None:
    cred_path = (settings.FIREBASE_CREDENTIALS_PATH or "").strip()
    if not cred_path or not os.path.isfile(cred_path):
        return None
    try:
        import firebase_admin
        from firebase_admin import credentials
    except ImportError:
        logger.warning(
            "firebase-admin is not installed; install it to enable FCM delivery"
        )
        return None
    try:
        firebase_admin.get_app()
    except ValueError:
        cred = credentials.Certificate(cred_path)
        firebase_admin.initialize_app(cred)
    return firebase_admin


@celery_app.task(name="notifications.send_push")
def send_push_notification(
    user_id: str, title: str, body: str, channel: str = "web_push"
) -> dict[str, Any]:
    """
    Deliver a push notification when FCM is configured and at least one device token exists.

    Device tokens are read from Redis key ``fcm:tokens:{user_id}`` as a JSON list of strings.
    Register tokens via your API layer when the client obtains an FCM registration token.
    """
    logger.info("Sending %s notification to user %s: %s", channel, user_id, title)

    fb = _ensure_firebase_app()
    if fb is None:
        logger.warning(
            "FCM disabled (set FIREBASE_CREDENTIALS_PATH and install firebase-admin)"
        )
        return {
            "status": "skipped",
            "reason": "fcm_not_configured",
            "user_id": user_id,
            "channel": channel,
        }

    try:
        r = _sync_redis()
        raw = r.get(f"fcm:tokens:{user_id}")
        if not raw:
            logger.warning("No FCM device tokens in Redis for user %s", user_id)
            return {
                "status": "skipped",
                "reason": "no_device_tokens",
                "user_id": user_id,
                "channel": channel,
            }
        tokens = json.loads(raw)
        if not isinstance(tokens, list) or not tokens:
            return {
                "status": "skipped",
                "reason": "invalid_token_payload",
                "user_id": user_id,
                "channel": channel,
            }

        from firebase_admin import messaging

        sent = 0
        for token in tokens:
            if not isinstance(token, str) or not token:
                continue
            try:
                messaging.send(
                    messaging.Message(
                        notification=messaging.Notification(title=title, body=body),
                        token=token,
                    )
                )
                sent += 1
            except Exception:
                logger.exception("FCM send failed for user %s token …%s", user_id, token[-8:])

        if sent == 0:
            return {
                "status": "failed",
                "user_id": user_id,
                "channel": channel,
                "delivered": 0,
            }
        return {
            "status": "sent",
            "user_id": user_id,
            "channel": channel,
            "delivered": sent,
        }
    except Exception:
        logger.exception("send_push_notification failed for user %s", user_id)
        return {"status": "error", "user_id": user_id, "channel": channel}


async def _run_daily_digest() -> dict[str, Any]:
    from sqlalchemy import func, select

    from backend.api.services.email_service import email_service
    from backend.core.db import AsyncSessionLocal
    from backend.models.models import AnalysisHistory, User, UserProfile

    async with AsyncSessionLocal() as session:
        stmt = (
            select(User, UserProfile)
            .join(UserProfile, UserProfile.user_id == User.id)
            .where(
                UserProfile.notifications_enabled.is_(True),
                User.is_blocked.is_(False),
            )
        )
        result = await session.execute(stmt)
        rows = result.all()

        if not settings.SMTP_HOST or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
            logger.warning(
                "batch_daily_digest: SMTP not configured — no digest e-mails will be sent"
            )
            return {
                "status": "skipped",
                "reason": "smtp_not_configured",
                "emails_sent": 0,
                "errors": 0,
                "candidates": len(rows),
            }

        emails_sent = 0
        errors = 0

        for user, prof in rows:
            try:
                cnt_stmt = select(func.count()).where(
                    AnalysisHistory.user_id == user.id
                )
                total = int((await session.execute(cnt_stmt)).scalar_one() or 0)
                await email_service.send_daily_digest_email(
                    to_email=user.email,
                    display_name=(prof.first_name or "").strip(),
                    saved_analyses_count=total,
                )
                emails_sent += 1
            except Exception:
                errors += 1
                logger.exception("Digest e-mail failed for user id=%s", user.id)

        return {
            "status": "completed",
            "emails_sent": emails_sent,
            "errors": errors,
            "candidates": len(rows),
        }


@celery_app.task(name="notifications.batch_daily_digest")
def batch_daily_digest() -> dict[str, Any]:
    """Send a simple daily digest to users who opted in (requires SMTP)."""
    logger.info("batch_daily_digest task started")
    try:
        return asyncio.run(_run_daily_digest())
    except Exception:
        logger.exception("batch_daily_digest failed")
        return {"status": "error", "emails_sent": 0}
