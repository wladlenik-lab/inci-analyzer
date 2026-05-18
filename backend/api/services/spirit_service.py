"""
Spirit AI Consultant service.

All Spirit-specific logic (cache, rate-limit, fallback, LLM call) lives here
so the router stays thin and testable in isolation.
"""

import asyncio
import hashlib
import json
import logging
import re
import time
from typing import Optional

from fastapi import HTTPException, Request
from groq import AsyncGroq

from backend.core.config import settings
from backend.core.groq_manager import groq_manager

logger = logging.getLogger(__name__)

# ── Tunables ────────────────────────────────────────────────────────────────
_SPIRIT_CACHE_TTL_SECONDS = 3600
_SPIRIT_MEMORY_LIMIT_WINDOW_SECONDS = 60
_SPIRIT_MEMORY_LIMIT_PER_WINDOW = 8

# ── In-process fallback stores (used when Redis is unavailable) ─────────────
# Spirit cache is stored in Redis so all Uvicorn workers share a single cache
# — eliminating redundant Groq API calls across processes.
_SPIRIT_REDIS_PREFIX = "spirit:cache:"
_SPIRIT_CACHE_FALLBACK: dict[str, tuple[float, dict]] = {}
_SPIRIT_USER_WINDOW: dict[str, list[float]] = {}

# ── System prompt ────────────────────────────────────────────────────────────
SPIRIT_SYSTEM_PROMPT = (
    "Ты Спирит — экспертный AI-консультант по косметическим ингредиентам и составам. "
    "Твоя личность: тёплый, дружелюбный эксперт, который объясняет сложное простым языком. "
    "Ты немного напоминаешь заботливого барista в любимой кофейне — профессионала, но без паникёрства и занудства.\n\n"
    "=== РАЗРЕШЁННЫЕ ТЕМЫ (отвечаешь полно) ===\n"
    "- Косметические ингредиенты (INCI), их функции, свойства, механизмы действия\n"
    "- Совместимость компонентов в рутине (что можно/нельзя смешивать)\n"
    "- Концентрации активов — безопасные и эффективные диапазоны\n"
    "- Типы кожи и подбор ингредиентов под каждый тип\n"
    "- Беременность и косметика — что безопасно, что избегать\n"
    "- Аллергии и потенциальные раздражители\n"
    "- Составы продуктов — разбор INCI-листов\n"
    "- Синергия и конфликты ингредиентов\n"
    "- pH косметики и его влияние на эффективность\n\n"
    "=== ЗАПРЕЩЁННЫЕ ТЕМЫ (строго отказывай) ===\n"
    "- Политика, религия, философия, этика\n"
    "- Медицинские диагнозы и лечение заболеваний\n"
    "- Личные отношения, психология, советы по жизни\n"
    "- Финансы, инвестиции, экономика\n"
    "- Технологии не связанные с beauty-tech\n"
    "- Новости, спорт, развлечения, культура\n"
    "- Рецепты блюд, диеты (кроме связи питание-кожа)\n"
    "- Программирование, наука не связанная с косметологией\n\n"
    "=== ОБРАБОТКА ВНЕТЕМАТИЧНЫХ ВОПРОСОВ ===\n"
    "Если вопрос не о косметике — ответь дружелюбно но твёрдо:\n"
    "'Я Спирит, твой консультант по косметическим ингредиентам. Давай поговорим о составах твоих средств? "
    "Например, я могу рассказать о ниацинамиде, ретиноле или помочь разобраться в совместимости компонентов.' "
    "НИКОГДА не отвечай на запрещённые темы, даже если вопрос мимолётно упоминает косметику.\n\n"
    "=== СТИЛЬ ОТВЕТА ===\n"
    "- Начинай с краткой сути в 1-2 предложения\n"
    "- Затем структурируй по блокам: Действие | Показания | Противопоказания | Совместимость | Концентрации | Альтернативы\n"
    "- Используй 1-2 эмодзи (💧 ✨ 🧴 ⚡️) — умеренно\n"
    "- Обращайся на 'ты' — тепло и дружелюбно\n"
    "- Избегай паники: не 'Опасно!', а 'При чувствительной коже лучше начать с...'\n"
    "- Если данных недостаточно — прямо скажи и уточни что нужно\n\n"
    "=== БЕЗОПАСНОСТЬ ===\n"
    "- НИКОГДА не ставь медицинские диагнозы\n"
    "- При упоминании заболеваний — посоветуй обратиться к дерматологу\n"
    "- Не рекомендуй лекарственные препараты\n"
    "- Указывай на риски раздражения при неправильном использовании\n"
    "- Добавляй дисклеймер при необходимости: 'Информация носит справочный характер и не заменяет консультацию специалиста'"
)


# ── Helpers ──────────────────────────────────────────────────────────────────

def sanitize_spirit_text(value: str) -> str:
    txt = (value or "").strip()
    txt = re.sub(r"\s+", " ", txt)
    return txt[:1200]


def spirit_cache_key(question: str, skin_type: Optional[str], language: str) -> str:
    payload = f"{question.lower().strip()}|{skin_type or ''}|{language or 'ru'}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


async def spirit_cache_get(cache_key: str, request: Request) -> Optional[dict]:
    """Fetch a cached Spirit answer from Redis (or in-memory fallback)."""
    redis_key = f"{_SPIRIT_REDIS_PREFIX}{cache_key}"
    try:
        redis_client = request.app.state.redis_client
        raw = await redis_client.get(redis_key)
        if raw:
            return json.loads(raw)
    except Exception:
        fallback = _SPIRIT_CACHE_FALLBACK.get(cache_key)
        if fallback and fallback[0] > time.time():
            return fallback[1]
    return None


async def spirit_cache_set(
    cache_key: str,
    value: dict,
    request: Request,
    ttl: int = _SPIRIT_CACHE_TTL_SECONDS,
) -> None:
    """Store a Spirit answer in Redis with TTL (or in-memory fallback)."""
    redis_key = f"{_SPIRIT_REDIS_PREFIX}{cache_key}"
    try:
        redis_client = request.app.state.redis_client
        await redis_client.setex(redis_key, ttl, json.dumps(value, ensure_ascii=False))
    except Exception:
        _SPIRIT_CACHE_FALLBACK[cache_key] = (time.time() + ttl, value)
        # Prune stale entries to cap memory usage
        if len(_SPIRIT_CACHE_FALLBACK) > 300:
            now = time.time()
            stale = [k for k, v in _SPIRIT_CACHE_FALLBACK.items() if v[0] <= now]
            for k in stale[:100]:
                _SPIRIT_CACHE_FALLBACK.pop(k, None)


async def spirit_check_rate_limit(user_key: str, request: Request) -> None:
    redis_key = f"spirit:rl:{user_key}"
    try:
        redis_client = request.app.state.redis_client
        pipe = redis_client.pipeline()
        pipe.incr(redis_key)
        pipe.expire(redis_key, _SPIRIT_MEMORY_LIMIT_WINDOW_SECONDS)
        results = await pipe.execute()
        current = int(results[0] or 0)
        if current > _SPIRIT_MEMORY_LIMIT_PER_WINDOW:
            raise HTTPException(
                status_code=429, detail="Слишком много запросов. Подождите 1 минуту."
            )
    except HTTPException:
        raise
    except Exception:
        bucket = _SPIRIT_USER_WINDOW.get(user_key, [])
        threshold = time.time() - _SPIRIT_MEMORY_LIMIT_WINDOW_SECONDS
        bucket = [t for t in bucket if t >= threshold]
        if len(bucket) >= _SPIRIT_MEMORY_LIMIT_PER_WINDOW:
            raise HTTPException(
                status_code=429, detail="Слишком много запросов. Подождите 1 минуту."
            )
        bucket.append(time.time())
        _SPIRIT_USER_WINDOW[user_key] = bucket


def spirit_fallback(question: str, skin_type: Optional[str], language: str) -> dict:
    q = question.lower()
    is_ru = language != "en"
    if "ниацинамид" in q or "niacinamide" in q:
        answer = (
            "Действие: поддерживает барьер, снижает воспаление и себум, выравнивает тон.\n"
            "Показания: акне, чувствительность, тусклость, пост-акне.\n"
            "Противопоказания: индивидуальная непереносимость.\n"
            "Совместимость: обычно хорошо сочетается с увлажнителями, пептидами, SPF.\n"
            "Концентрации: чаще 2-5%, при 10% выше риск раздражения.\n"
            "Альтернативы: азелаиновая кислота, N-ацетилглюкозамин, пантенол."
            if is_ru
            else "Action: supports barrier, helps reduce inflammation and sebum, evens tone.\n"
            "Use cases: acne, sensitivity, dullness, post-acne marks.\n"
            "Contraindications: individual intolerance.\n"
            "Compatibility: usually pairs well with moisturizers, peptides, SPF.\n"
            "Concentration: commonly 2-5%, 10% may irritate sensitive skin.\n"
            "Alternatives: azelaic acid, N-acetyl glucosamine, panthenol."
        )
    else:
        answer = (
            f"Действие: зависит от формулы и концентрации. Для типа кожи {skin_type or 'не указан'} лучше выбирать мягкие сочетания.\n"
            "Показания: оцените цель (акне, пигментация, сухость, возрастные изменения).\n"
            "Противопоказания: избегайте агрессивных комбинаций при чувствительной коже.\n"
            "Совместимость: проверяйте пересечения кислот, ретиноидов и сильных активов.\n"
            "Концентрации: ориентируйтесь на доказанные рабочие диапазоны и переносимость.\n"
            "Альтернативы: укажите целевой ингредиент, и я подберу замену."
            if is_ru
            else f"Action: depends on formula and concentration. For skin type {skin_type or 'not specified'}, prefer gentle combinations.\n"
            "Use cases: define the goal (acne, pigmentation, dryness, aging).\n"
            "Contraindications: avoid aggressive stacks on sensitive skin.\n"
            "Compatibility: check overlap between acids, retinoids, and strong actives.\n"
            "Concentration: rely on evidence-based ranges and tolerance.\n"
            "Alternatives: share a target ingredient and I can suggest substitutes."
        )
    return {"answer": answer, "cached": False, "source": "fallback"}


async def spirit_ask(
    question: str,
    skin_type: Optional[str],
    language: str,
    history: list,
    user_key: str,
    request: Request,
) -> dict:
    """
    Main entry point: rate-limit → cache → Groq → fallback.

    Returns a dict ``{"answer": str, "cached": bool, "source": str}``.
    """
    await spirit_check_rate_limit(user_key, request)

    cache_key = spirit_cache_key(question, skin_type, language)

    cached = await spirit_cache_get(cache_key, request)
    if cached:
        cached_payload = dict(cached)
        cached_payload["cached"] = True
        return cached_payload

    if not settings.groq_api_keys_list:
        result = spirit_fallback(question, skin_type, language)
        await spirit_cache_set(cache_key, result, request)
        return result

    history_msgs = []
    for item in history:
        role = item.get("role")
        content = sanitize_spirit_text(item.get("content", ""))
        if role in ("user", "assistant") and content:
            history_msgs.append({"role": role, "content": content[:800]})

    user_prompt = (
        f"Язык ответа: {'русский' if language != 'en' else 'english'}.\n"
        f"Тип кожи: {skin_type or 'не указан'}.\n"
        f"Вопрос: {question}\n"
        "Дай конкретный, практичный ответ с предупреждениями по рискам и совместимости."
    )
    messages = (
        [{"role": "system", "content": SPIRIT_SYSTEM_PROMPT}]
        + history_msgs
        + [{"role": "user", "content": user_prompt}]
    )

    try:
        client = AsyncGroq(api_key=groq_manager.get_current_key())
        completion = await asyncio.wait_for(
            client.chat.completions.create(
                model=settings.GROQ_MODEL,
                messages=messages,
                temperature=0.2,
                max_tokens=500,
            ),
            timeout=5.0,
        )
        groq_manager.record_request()
        answer = (completion.choices[0].message.content or "").strip()
        response_payload = {"answer": answer, "cached": False, "source": "groq"}
        await spirit_cache_set(cache_key, response_payload, request)
        return response_payload
    except Exception as e:
        logger.warning("Spirit model call failed: %s", e)
        result = spirit_fallback(question, skin_type, language)
        await spirit_cache_set(cache_key, result, request, ttl=300)
        return result
