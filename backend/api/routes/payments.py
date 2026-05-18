"""
Telegram Payments for Premium Subscription
=========================================

Endpoints
---------
POST /create-invoice          — generate a Telegram payment invoice link
POST /webhook/telegram        — receive payment events from Telegram
GET  /status                  — return current user's subscription status

Environment variables required
-------------------------------
TELEGRAM_BOT_TOKEN          — bot token from @BotFather
TELEGRAM_PAYMENT_TOKEN      — payment-provider token from @BotFather
TELEGRAM_WEBHOOK_SECRET     — secret for validating webhook requests (set in BotFather)
"""

import hmac
import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select

from backend.api.routes.auth import get_current_user
from backend.core.config import settings
from backend.core.db import AsyncSessionLocal
from backend.models.models import User

logger = logging.getLogger(__name__)

router = APIRouter()


# ──────────────────────────────────────────────────────────────────────────────
# Pydantic schemas
# ──────────────────────────────────────────────────────────────────────────────


class InvoiceRequest(BaseModel):
    plan: Literal["monthly", "yearly"]


# ──────────────────────────────────────────────────────────────────────────────
# Routes
# ──────────────────────────────────────────────────────────────────────────────


@router.post("/create-invoice")
async def create_telegram_invoice(
    request: InvoiceRequest,
    current_user: User = Depends(get_current_user),
):
    """Create a Telegram Stars / payment-provider invoice link for premium.

    Returns ``{"invoice_url": "<deep-link>"}`` on success.
    The caller should redirect the user to that URL (or open it in a Telegram
    WebApp) to complete the payment.
    """
    if not settings.TELEGRAM_BOT_TOKEN or not settings.TELEGRAM_PAYMENT_TOKEN:
        raise HTTPException(503, "Payment system not configured")

    try:
        from telegram import Bot, LabeledPrice  # python-telegram-bot >= 20

        bot = Bot(token=settings.TELEGRAM_BOT_TOKEN)

        # Prices are in the smallest currency unit (cents for USD)
        prices: dict[str, list[LabeledPrice]] = {
            "monthly": [LabeledPrice("Premium Monthly", 500)],  # $5.00
            "yearly": [LabeledPrice("Premium Yearly", 4800)],  # $48.00
        }

        invoice_url: str = await bot.create_invoice_link(
            title="INCI Analyzer Premium",
            description="Безлимитный Spirit.AI, косметичка и экспорт PDF",
            payload=f"user_{current_user.id}_plan_{request.plan}",
            provider_token=settings.TELEGRAM_PAYMENT_TOKEN,
            currency="USD",
            prices=prices[request.plan],
        )

        return {"invoice_url": invoice_url}

    except ImportError:
        raise HTTPException(503, "python-telegram-bot not installed")
    except Exception as exc:
        logger.error("Failed to create Telegram invoice: %s", exc)
        # FIX: Do not leak internal exception details to the client
        raise HTTPException(500, "Failed to create invoice. Please try again later.")


@router.post("/webhook/telegram")
async def telegram_payment_webhook(request: Request):
    """Handle Telegram Bot API webhook updates related to payments.

    FIX: Added TELEGRAM_WEBHOOK_SECRET verification.
    Telegram sends the secret in the X-Telegram-Bot-Api-Secret-Token header.
    Without this check, anyone could POST a fake "successful_payment" and
    activate Premium for arbitrary users.

    Telegram requires a response within **10 seconds** for pre-checkout
    queries, so we answer them immediately before any heavy processing.
    """
    # ── FIX: Verify webhook secret before processing anything ────────────────
    if settings.TELEGRAM_WEBHOOK_SECRET:
        incoming_secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
        if not hmac.compare_digest(incoming_secret, settings.TELEGRAM_WEBHOOK_SECRET):
            logger.warning(
                "Telegram webhook: invalid or missing X-Telegram-Bot-Api-Secret-Token"
            )
            raise HTTPException(status_code=401, detail="Unauthorized webhook request")
    else:
        logger.warning(
            "TELEGRAM_WEBHOOK_SECRET is not set — webhook signature verification skipped! "
            "Set TELEGRAM_WEBHOOK_SECRET in .env to secure this endpoint."
        )

    # Parse body
    try:
        update: dict = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON body")

    # ── Pre-checkout query: must be answered within 10 s ─────────────────────
    if "pre_checkout_query" in update:
        if settings.TELEGRAM_BOT_TOKEN:
            try:
                from telegram import Bot

                bot = Bot(token=settings.TELEGRAM_BOT_TOKEN)
                await bot.answer_pre_checkout_query(
                    update["pre_checkout_query"]["id"], ok=True
                )
            except Exception as exc:
                logger.warning("Failed to answer pre_checkout_query: %s", exc)
        return {"ok": True}

    # ── Successful payment ────────────────────────────────────────────────────
    if "message" in update and "successful_payment" in update["message"]:
        payment = update["message"]["successful_payment"]
        payload: str = payment.get("invoice_payload", "")
        redis_client = getattr(request.app.state, "redis_client", None)
        await _activate_premium_from_payload(payload, redis_client)

    return {"ok": True}


@router.get("/status")
async def get_subscription_status(
    current_user: User = Depends(get_current_user),
):
    """Return the authenticated user's current subscription tier."""
    return {
        "is_premium": current_user.is_premium,
        "user_id": current_user.id,
    }


# ──────────────────────────────────────────────────────────────────────────────
# Internal helpers
# ──────────────────────────────────────────────────────────────────────────────


async def _activate_premium_from_payload(payload: str, redis_client) -> None:
    """Parse the invoice payload and flip ``User.is_premium`` to ``True``.

    Expected payload format: ``user_<id>_plan_<monthly|yearly>``
    """
    from datetime import datetime, timedelta, timezone

    try:
        parts = payload.split("_")
        user_idx = parts.index("user")
        user_id = int(parts[user_idx + 1])
        
        plan_idx = parts.index("plan")
        plan = parts[plan_idx + 1]

        async with AsyncSessionLocal() as db:
            result = await db.execute(select(User).where(User.id == user_id))
            user = result.scalar_one_or_none()
            if user:
                user.is_premium = True
                user.premium_source = "telegram"
                
                now = datetime.now(timezone.utc)
                if plan == "yearly":
                    user.premium_ends_at = now + timedelta(days=365)
                else:
                    user.premium_ends_at = now + timedelta(days=30)

                await db.commit()
                
                # Update Redis cache so rate limits are lifted immediately
                if redis_client:
                    try:
                        await redis_client.set(f"user_tier:{user_id}", "premium", ex=86400)
                    except Exception as redis_exc:
                        logger.warning("Failed to update user_tier in Redis: %s", redis_exc)

                logger.info(
                    "Activated premium for user_id=%s (payload=%r)", user_id, payload
                )
            else:
                logger.warning("Payment received but user_id=%s not found", user_id)

    except Exception as exc:
        logger.error("Failed to activate premium from payload %r: %s", payload, exc)
