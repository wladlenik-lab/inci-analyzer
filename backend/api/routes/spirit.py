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
from fastapi.responses import StreamingResponse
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
        # Truncate to keep token usage predictable, but do it gracefully
        trimmed = context.strip()
        if len(trimmed) > _MAX_CONTEXT_CHARS:
            trimmed = trimmed[:_MAX_CONTEXT_CHARS]
            # Try to cut at the last dot to avoid cutting mid-sentence
            last_dot = trimmed.rfind('.')
            if last_dot > _MAX_CONTEXT_CHARS // 2:
                trimmed = trimmed[:last_dot + 1]
            else:
                # If no dot found in the second half, just add ellipsis
                trimmed = trimmed + "..."
                
        return SPIRIT_SYSTEM_PROMPT_v2.replace("{{CONTEXT}}", trimmed)
    return SPIRIT_SYSTEM_PROMPT_v2.replace(
        "{{CONTEXT}}", "(контекст пользователя недоступен)"
    )


# ---------------------------------------------------------------------------
# Helper: Groq fallback
# ---------------------------------------------------------------------------


async def _call_groq_stream(
    system_prompt: str,
    user_message: str,
    history: List[Dict[str, str]],
):
    """
    Call the Groq API using the OpenAI-compatible client with streaming.
    Returns an async generator of string chunks.
    """
    api_key = groq_manager.get_current_key()
    if not api_key:
        raise RuntimeError("No Groq API keys configured — cannot use fallback.")

    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]

    for turn in history[-8:]:
        role = turn.get("role", "")
        content = (turn.get("content", "") or "").strip()[:800]
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": user_message})

    client = AsyncGroq(api_key=api_key)
    try:
        completion = await asyncio.wait_for(
            client.chat.completions.create(
                model=settings.GROQ_MODEL,
                messages=messages,  # type: ignore[arg-type]
                temperature=0.3,
                max_tokens=500,
                stream=True,
            ),
            timeout=_GROQ_TIMEOUT_SECONDS,
        )
        groq_manager.record_request()
        async for chunk in completion:
            content = chunk.choices[0].delta.content
            if content:
                yield content
    except Exception as exc:
        raise RuntimeError(f"Groq streaming error: {exc}") from exc


# ---------------------------------------------------------------------------
# Main endpoint
# ---------------------------------------------------------------------------


@router.post(
    "/chat",
    summary="Spirit AI chat stream",
    description=(
        "Stream a response from Spirit AI using SSE (Server-Sent Events). "
        "Returns a meta event with model/context info, followed by chunk events."
    ),
)
async def spirit_chat(
    request_body: SpiritChatRequest,
    request: Request,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
):
    import json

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
            logger.warning("spirit_chat: context build failed: %s", exc)
            context = ""
            context_used = False

    system_prompt = _build_system_prompt(context)
    history = request_body.conversation_history or []

    async def event_generator():
        ollama_available = await ollama_manager.is_available()
        
        # Determine which stream to use
        stream_generator = None
        model_used = ""

        if ollama_available:
            history_msgs = []
            for turn in history[-8:]:
                role = turn.get("role", "")
                content = (turn.get("content", "") or "").strip()[:800]
                if role in ("user", "assistant") and content:
                    history_msgs.append({"role": role, "content": content})

            try:
                stream_generator = ollama_manager.generate_stream(
                    system_prompt=system_prompt,
                    user_prompt=request_body.message,
                    history=history_msgs,
                    temperature=0.4,
                    max_tokens=500,
                )
                model_used = f"ollama/{ollama_manager.model}"
            except Exception as exc:
                logger.warning("spirit_chat: Ollama generate_stream failed (%s)", exc)
                stream_generator = None

        # Fallback to Groq
        if not stream_generator and settings.groq_api_keys_list:
            try:
                stream_generator = _call_groq_stream(system_prompt, request_body.message, history)
                model_used = f"groq/{settings.GROQ_MODEL}"
            except Exception as exc:
                logger.error("spirit_chat: Groq fallback failed: %s", exc)
                stream_generator = None

        if not stream_generator:
            yield f"data: {json.dumps({'type': 'error', 'content': 'Извините, ИИ сервис временно недоступен.'})}\n\n"
            return

        # Send meta event
        meta_payload = {
            "type": "meta",
            "model_used": model_used,
            "context_used": context_used
        }
        yield f"data: {json.dumps(meta_payload)}\n\n"

        # Send chunks
        try:
            async for chunk in stream_generator:
                if chunk:
                    yield f"data: {json.dumps({'type': 'chunk', 'content': chunk})}\n\n"
        except Exception as exc:
            logger.error("Error during streaming: %s", exc)
            yield f"data: {json.dumps({'type': 'error', 'content': ' Ошибка генерации ответа.'})}\n\n"

        # Send done event
        yield f"data: {json.dumps({'type': 'done'})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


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
