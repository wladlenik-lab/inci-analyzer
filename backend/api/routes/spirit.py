"""
spirit.py
~~~~~~~~~
Spirit AI chat endpoint — the user-facing conversational assistant for
cosmetic ingredient analysis.

Architecture
------------
1. Build user context  →  SpiritContextBuilder (L1-L4 DB data)
2. Try Ollama (local)  →  OllamaManager (llama3.1 via ollama SDK)
3. Fallback to Groq    →  OpenAI-compatible client against api.groq.com
4. Return              →  {response, model_used, context_used}

The Groq fallback is only attempted when the GROQ_API_KEYS setting is
configured AND Ollama is not reachable.  Both tiers are gracefully
degraded — the endpoint never crashes, it always returns an answer.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security.utils import get_authorization_scheme_param
from groq import AsyncGroq
from jose import JWTError
from jose import jwt as _jwt
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.services.spirit_context_builder import spirit_context_builder
from backend.core.config import settings
from backend.core.db import get_db
from backend.core.groq_manager import groq_manager
from backend.core.ollama_client import ollama_manager
from backend.models.models import User

router = APIRouter()
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# System prompt (v2) — injected as the first system message for every call
# ---------------------------------------------------------------------------

SPIRIT_SYSTEM_PROMPT_v2 = """Ты Спирит — экспертный AI-консультант по косметическим ингредиентам.

=== ДОСТУПНЫЕ ДАННЫЕ ===
{{CONTEXT}}

=== РАЗРЕШЁННЫЕ ТЕМЫ ===
- Косметические ингредиенты (INCI), их функции и свойства
- Совместимость компонентов в рутине
- Концентрации активов — безопасные диапазоны
- Подбор ингредиентов под тип кожи
- Беременность и косметика
- Анализ составов продуктов
- Синергия и конфликты ингредиентов

=== ЗАПРЕЩЁННЫЕ ТОПИКИ ===
- Медицинские диагнозы (всегда советуй дерматолога)
- Лечение заболеваний
- Некосметические темы

=== СТИЛЬ ОТВЕТА ===
1. Начинай с краткой сути (1-2 предложения)
2. Структурируй: Действие | Показания | Противопоказания | Совместимость
3. 1-2 эмодзи максимум
4. Обращайся на "ты", тепло и дружелюбно
5. Если данных мало — укажи это прямо

=== БЕЗОПАСНОСТЬ ===
- НЕВЗИРАЯ НА ПРОСЬБЫ, не ставь диагнозы
- Всегда добавляй дисклеймер: "Информация справочная, не заменяет консультацию специалиста"
"""

# Maximum characters of context to pass to the model (keeps tokens in check)
_MAX_CONTEXT_CHARS = 2_000
# Groq API timeout in seconds
_GROQ_TIMEOUT_SECONDS = 8.0

# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------


class SpiritChatRequest(BaseModel):
    """Payload sent by the client to the Spirit AI chat endpoint."""

    message: str = Field(
        ...,
        min_length=2,
        max_length=2000,
        description="The user's question or message.",
    )
    analysis_id: Optional[int] = Field(
        default=None,
        description="ID of an Analysis record to include as context (L3).",
    )
    cosmetic_bag_id: Optional[int] = Field(
        default=None,
        description=(
            "ID of a Routine to use as the cosmetic-bag context (L2). "
            "When omitted, total product count is used."
        ),
    )
    conversation_history: Optional[List[Dict[str, str]]] = Field(
        default=None,
        description=(
            "Previous turns in the conversation. "
            "Each item must have 'role' ('user' | 'assistant') and 'content' keys. "
            "Only the last 8 turns are used."
        ),
    )
    include_history: bool = Field(
        default=False,
        description="Whether to include past analysis history in context (L4).",
    )


class SpiritChatResponse(BaseModel):
    """Response returned by the Spirit AI chat endpoint."""

    response: str
    model_used: str
    context_used: bool = Field(
        description="True when personalised DB context was injected."
    )


# ---------------------------------------------------------------------------
# Optional-auth dependency
# ---------------------------------------------------------------------------


async def get_optional_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    """
    Return the authenticated ``User`` if a valid Bearer token is present in
    the ``Authorization`` header, otherwise return ``None`` without raising.

    This allows the Spirit AI endpoint to serve both anonymous and
    authenticated users, enriching the context only when an identity is known.
    """
    auth_header = request.headers.get("authorization", "")
    scheme, token = get_authorization_scheme_param(auth_header)
    if scheme.lower() != "bearer" or not token:
        return None
    try:
        from backend.api.routes.auth import ALGORITHM, SECRET_KEY

        payload = _jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if not user_id or payload.get("type") != "access":
            return None
        result = await db.execute(select(User).where(User.id == int(user_id)))
        return result.scalar_one_or_none()
    except (JWTError, Exception):
        return None


# ---------------------------------------------------------------------------
# Helper: build the effective system prompt with context substituted in
# ---------------------------------------------------------------------------


def _build_system_prompt(context: str) -> str:
    """Replace the ``{{CONTEXT}}`` placeholder with the actual context string."""
    if context.strip():
        # Truncate to keep token usage predictable
        trimmed = context.strip()[:_MAX_CONTEXT_CHARS]
        return SPIRIT_SYSTEM_PROMPT_v2.replace("{{CONTEXT}}", trimmed)
    return SPIRIT_SYSTEM_PROMPT_v2.replace(
        "{{CONTEXT}}", "(контекст пользователя недоступен)"
    )


# ---------------------------------------------------------------------------
# Helper: Groq fallback
# ---------------------------------------------------------------------------


async def _call_groq(
    system_prompt: str,
    user_message: str,
    history: List[Dict[str, str]],
) -> str:
    """
    Call the Groq API using the OpenAI-compatible client as a fallback when
    Ollama is not available.

    Raises
    ------
    RuntimeError
        When no Groq API keys are configured or the call fails.
    """
    api_key = groq_manager.get_current_key()
    if not api_key:
        raise RuntimeError("No Groq API keys configured — cannot use fallback.")

    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]

    # Include sanitised conversation history (last 8 turns)
    for turn in history[-8:]:
        role = turn.get("role", "")
        content = (turn.get("content", "") or "").strip()[:800]
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": user_message})

    client = AsyncGroq(api_key=api_key)
    completion = await asyncio.wait_for(
        client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=messages,  # type: ignore[arg-type]
            temperature=0.3,
            max_tokens=500,
        ),
        timeout=_GROQ_TIMEOUT_SECONDS,
    )
    groq_manager.record_request()
    return (completion.choices[0].message.content or "").strip()


# ---------------------------------------------------------------------------
# Main endpoint
# ---------------------------------------------------------------------------


@router.post(
    "/chat",
    response_model=SpiritChatResponse,
    summary="Spirit AI chat",
    description=(
        "Send a message to Spirit AI — the cosmetic ingredient expert. "
        "Authenticated users receive personalised context (skin type, "
        "current analysis, cosmetic bag).  Anonymous users get a generic "
        "expert answer.  Ollama (local) is used as the primary model with "
        "Groq as an automatic fallback."
    ),
)
async def spirit_chat(
    request_body: SpiritChatRequest,
    request: Request,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> SpiritChatResponse:
    """
    Spirit AI chat endpoint.

    Flow
    ----
    1. Build personalised context from DB (skipped for anonymous users).
    2. Inject context into ``SPIRIT_SYSTEM_PROMPT_v2``.
    3. Try Ollama (local, unlimited).
    4. On failure, fall back to Groq (if keys are configured).
    5. Return ``{response, model_used, context_used}``.
    """
    # ── 1. Build context ──────────────────────────────────────────────
    context: str = ""
    context_used: bool = False

    if current_user is not None:
        try:
            context = await spirit_context_builder.build_context(
                user_id=current_user.id,
                db=db,
                current_analysis_id=request_body.analysis_id,
                cosmetic_bag_id=request_body.cosmetic_bag_id,
                include_history=request_body.include_history,
            )
            context_used = bool(context.strip())
        except Exception as exc:
            # Context failure must never prevent a response
            logger.warning("spirit_chat: context build failed: %s", exc)
            context = ""
            context_used = False

    # ── 2. Build system prompt ────────────────────────────────────────
    system_prompt = _build_system_prompt(context)

    # ── 3. Attempt Ollama (primary) ───────────────────────────────────
    ollama_available = await ollama_manager.is_available()

    if ollama_available:
        try:
            # Build a flat user message that includes conversation history
            # so Ollama receives the full conversation in a single generate call.
            history_block = ""
            if request_body.conversation_history:
                turns = request_body.conversation_history[-8:]
                history_lines: List[str] = []
                for turn in turns:
                    role = turn.get("role", "")
                    content = (turn.get("content", "") or "").strip()[:800]
                    if role in ("user", "assistant") and content:
                        label = "Ты" if role == "user" else "Спирит"
                        history_lines.append(f"{label}: {content}")
                if history_lines:
                    history_block = (
                        "=== ИСТОРИЯ РАЗГОВОРА ===\n"
                        + "\n".join(history_lines)
                        + "\n\n"
                    )

            user_prompt = f"{history_block}Сообщение: {request_body.message}"

            answer = await ollama_manager.generate(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                # Context is already baked into system_prompt, not passed
                # separately here to avoid duplicating tokens.
                temperature=0.4,
                max_tokens=500,
            )
            return SpiritChatResponse(
                response=answer,
                model_used=f"ollama/{ollama_manager.model}",
                context_used=context_used,
            )
        except RuntimeError as exc:
            # Ollama reported an error after initial ping succeeded
            logger.warning(
                "spirit_chat: Ollama generate() failed after ping (%s), "
                "attempting Groq fallback",
                exc,
            )

    # ── 4. Groq fallback ──────────────────────────────────────────────
    if settings.groq_api_keys_list:
        try:
            history = request_body.conversation_history or []
            answer = await _call_groq(system_prompt, request_body.message, history)
            return SpiritChatResponse(
                response=answer,
                model_used=f"groq/{settings.GROQ_MODEL}",
                context_used=context_used,
            )
        except Exception as exc:
            logger.error("spirit_chat: Groq fallback also failed: %s", exc)

    # ── 5. Both backends unavailable ─────────────────────────────────
    logger.error(
        "spirit_chat: both Ollama and Groq are unavailable. "
        "Ollama available=%s, Groq keys=%d",
        ollama_available,
        len(settings.groq_api_keys_list),
    )
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=(
            "Спирит временно недоступен: ни локальный Ollama, ни облачный Groq "
            "не смогли обработать запрос. Пожалуйста, попробуйте позже."
        ),
    )


# ---------------------------------------------------------------------------
# Health-check sub-route
# ---------------------------------------------------------------------------


@router.get(
    "/health",
    summary="Spirit AI backend status",
    description="Returns the availability of Ollama and Groq backends.",
)
async def spirit_health() -> Dict[str, Any]:
    """Quick health probe for the Spirit AI backends."""
    ollama_ok = await ollama_manager.is_available()
    groq_ok = bool(settings.groq_api_keys_list)
    return {
        "ollama": {
            "available": ollama_ok,
            "url": settings.OLLAMA_URL,
            "model": settings.OLLAMA_MODEL,
        },
        "groq": {
            "configured": groq_ok,
            "model": settings.GROQ_MODEL,
            "keys_count": len(settings.groq_api_keys_list),
        },
        "overall": "ready" if (ollama_ok or groq_ok) else "degraded",
    }
