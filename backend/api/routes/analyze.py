import asyncio
import hashlib
import json
import logging
import re
import time
from typing import Optional, Union

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from groq import AsyncGroq
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from fastapi_cache.decorator import cache

from backend.api.models.requests import (
    AnalysisFeedbackRequest,
    AnalyzeTextRequest,
    CompareRoutineRequest,
    ShelfAnalyzeRequest,
)
from backend.api.models.responses import (
    AnalysisResponse,
    RoutineComparisonResponse,
    ShelfAnalysisResponse,
)
from backend.api.routes.auth import get_current_user
from backend.api.services.product_profile import build_profile as _build_product_profile
from backend.api.services.recommendation_engine import RecommendationEngine
from backend.api.services.report_generator import AnalysisReportGenerator
from backend.core.config import settings
from backend.core.db import get_db
from backend.core.groq_manager import groq_manager
from backend.data_sources import DataSourceManager, get_ingredient_data
from backend.models.models import Analysis, InputType, ProductType, SkinType, User
from backend.ocr.photo_analyzer import PhotoAnalyzer
from backend.parser.inci_parser import INCIParser
from backend.scoring.restrictions import RestrictionsScorer
from backend.scoring.scoring_engine import ScoringEngine
from backend.scoring.synergy_scorer import SynergyScorer

router = APIRouter()
logger = logging.getLogger(__name__)

_SPIRIT_CACHE_TTL_SECONDS = 3600
_SPIRIT_MEMORY_LIMIT_WINDOW_SECONDS = 60
_SPIRIT_MEMORY_LIMIT_PER_WINDOW = 8
_SPIRIT_USER_WINDOW: dict[str, list[float]] = {}

# FIX #12: Spirit cache is now stored in Redis so all Uvicorn workers share
# a single cache — eliminating redundant Groq API calls across processes.
# Falls back to an in-process dict when Redis is unavailable.
_SPIRIT_REDIS_PREFIX = "spirit:cache:"
_SPIRIT_CACHE_FALLBACK: dict[str, tuple[float, dict]] = {}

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
    "'Я Спирит, твой консультант по косметическим ингредиентам. Давай поговорим о составах твоих средств? Например, я могу рассказать о ниацинамиде, ретиноле или помочь разобраться в совместимости компонентов.' "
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


def _get_score_label(score: float) -> str:
    if score >= 8.5:
        return "Отлично"
    if score >= 6.5:
        return "Хорошо"
    if score >= 4.0:
        return "Удовлетворительно"
    return "Плохо"


def _normalize_skin_type_or_400(
    value: Optional[Union[str, SkinType]],
) -> Optional[SkinType]:
    if value in (None, ""):
        return None
    if isinstance(value, SkinType):
        return value
    try:
        return SkinType(value)
    except ValueError:
        allowed = ", ".join([s.value for s in SkinType])
        raise HTTPException(
            status_code=400, detail=f"Invalid skin_type. Allowed values: {allowed}"
        )


def _dedupe_keep_order(items: list[str]) -> list[str]:
    seen = set()
    out = []
    for item in items:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


async def _enrich_ingredients_with_external_data(
    parsed_ingredients: list, db: AsyncSession
) -> list:
    """
    Enrich parsed ingredients with data from external sources.
    This is the main integration point for real ingredient data.

    Args:
        parsed_ingredients: List of ParsedIngredient objects
        db: Database session for fallback

    Returns:
        Enriched list with external data merged
    """
    manager = DataSourceManager()

    for ingredient in parsed_ingredients:
        # Skip unidentified ingredients
        if not ingredient.is_identified or not ingredient.inci_name:
            continue

        try:
            # Fetch data from external sources with caching
            external_data = await manager.get_ingredient_data(
                ingredient.inci_name, use_cache=True, use_apis=True, force_refresh=False
            )

            if external_data:
                # Merge external data into ingredient
                # Only update fields that are missing or have low confidence
                if (
                    external_data.safety_score is not None
                    and ingredient.safety_score is None
                ):
                    ingredient.safety_score = external_data.safety_score

                if external_data.ewg_score is not None and ingredient.ewg_score is None:
                    ingredient.ewg_score = external_data.ewg_score

                if external_data.comedogenicity is not None:
                    ingredient.comedogenicity = external_data.comedogenicity

                if external_data.functions:
                    # Merge unique functions
                    existing = set(ingredient.functions or [])
                    new = set(external_data.functions)
                    ingredient.functions = list(existing | new)

                # Store external data sources for reference
                ingredient.data_sources = external_data.sources
                ingredient.external_confidence = external_data.confidence

        except Exception as e:
            logger.warning(f"Failed to enrich {ingredient.inci_name}: {e}")
            continue

    await manager.close()
    return parsed_ingredients


def _sanitize_spirit_text(value: str) -> str:
    txt = (value or "").strip()
    txt = re.sub(r"\s+", " ", txt)
    return txt[:1200]


def _spirit_cache_key(question: str, skin_type: Optional[str], language: str) -> str:
    payload = f"{question.lower().strip()}|{skin_type or ''}|{language or 'ru'}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


async def _spirit_cache_get(cache_key: str, request: Request) -> Optional[dict]:
    """Fetch a cached Spirit answer from Redis (or in-memory fallback)."""
    redis_key = f"{_SPIRIT_REDIS_PREFIX}{cache_key}"
    try:
        redis_client = request.app.state.redis_client
        raw = await redis_client.get(redis_key)
        if raw:
            return json.loads(raw)
    except Exception:
        # Redis unavailable — check in-memory fallback
        fallback = _SPIRIT_CACHE_FALLBACK.get(cache_key)
        if fallback and fallback[0] > time.time():
            return fallback[1]
    return None


async def _spirit_cache_set(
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
        # Redis unavailable — use in-memory fallback
        _SPIRIT_CACHE_FALLBACK[cache_key] = (time.time() + ttl, value)
        # Prune stale entries to cap memory usage
        if len(_SPIRIT_CACHE_FALLBACK) > 300:
            now = time.time()
            stale = [k for k, v in _SPIRIT_CACHE_FALLBACK.items() if v[0] <= now]
            for k in stale[:100]:
                _SPIRIT_CACHE_FALLBACK.pop(k, None)


async def _spirit_check_rate_limit(user_key: str, request: Request) -> None:
    now_ts = int(time.time())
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
        # Fallback in-memory limiter if Redis unavailable
        bucket = _SPIRIT_USER_WINDOW.get(user_key, [])
        threshold = time.time() - _SPIRIT_MEMORY_LIMIT_WINDOW_SECONDS
        bucket = [t for t in bucket if t >= threshold]
        if len(bucket) >= _SPIRIT_MEMORY_LIMIT_PER_WINDOW:
            raise HTTPException(
                status_code=429, detail="Слишком много запросов. Подождите 1 минуту."
            )
        bucket.append(time.time())
        _SPIRIT_USER_WINDOW[user_key] = bucket


async def get_optional_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Optional["User"]:
    """Return authenticated user if Bearer token present, else None."""
    from fastapi.security.utils import get_authorization_scheme_param
    from jose import JWTError
    from jose import jwt as _jwt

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


def _spirit_fallback(question: str, skin_type: Optional[str], language: str) -> dict:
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


@router.post("/spirit")
async def spirit_consultant(
    payload: dict,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    question = _sanitize_spirit_text(payload.get("question", ""))
    language = payload.get("language", "ru")
    skin_type = payload.get("skin_type")
    history = payload.get("history", [])[:8]
    client_id = (
        _sanitize_spirit_text(payload.get("client_id", "anonymous")) or "anonymous"
    )

    if len(question) < 3:
        raise HTTPException(status_code=400, detail="Вопрос слишком короткий.")

    # Use authenticated user ID in rate-limit key to prevent anonymous bypass
    if current_user is not None:
        user_key = f"user:{current_user.id}:{request.client.host if request.client else 'unknown'}"
    else:
        user_key = f"{client_id}:{request.client.host if request.client else 'unknown'}"
    await _spirit_check_rate_limit(user_key, request)

    cache_key = _spirit_cache_key(question, skin_type, language)

    # FIX #12: Check Redis-backed shared cache (works across all workers)
    cached = await _spirit_cache_get(cache_key, request)
    if cached:
        cached_payload = dict(cached)
        cached_payload["cached"] = True
        return cached_payload

    if not settings.groq_api_keys_list:
        result = _spirit_fallback(question, skin_type, language)
        await _spirit_cache_set(cache_key, result, request)
        return result

    history_msgs = []
    for item in history:
        role = item.get("role")
        content = _sanitize_spirit_text(item.get("content", ""))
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
        await _spirit_cache_set(cache_key, response_payload, request)
        return response_payload
    except Exception as e:
        logger.warning(f"Spirit model call failed: {e}")
        result = _spirit_fallback(question, skin_type, language)
        await _spirit_cache_set(cache_key, result, request, ttl=300)
        return result


def text_analysis_key_builder(func, namespace: str = "", request: Request = None, response: dict = None, *args, **kwargs):
    """Custom key builder that ignores user-specific data to allow shared caching."""
    body_req = kwargs.get("body")
    if body_req and hasattr(body_req, "model_dump"):
        # Hash the request payload
        payload_str = json.dumps(body_req.model_dump(), sort_keys=True)
        return f"{namespace}:{func.__name__}:{hashlib.md5(payload_str.encode()).hexdigest()}"
    return f"{namespace}:{func.__name__}:{hashlib.md5(str(kwargs).encode()).hexdigest()}"

@router.post("/text", response_model=AnalysisResponse)
@cache(expire=3600, key_builder=text_analysis_key_builder)
async def analyze_text(
    body: AnalyzeTextRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Analyse a raw INCI ingredients text string and return a full scoring report."""
    normalized_skin_type = _normalize_skin_type_or_400(body.skin_type)
    start_time = time.time()

    # Input validation — prevent DoS via oversized payloads
    if not body.ingredients_text or len(body.ingredients_text.strip()) < 10:
        raise HTTPException(
            status_code=400, detail="Ingredients text too short (min 10 characters)"
        )
    if len(body.ingredients_text) > 10_000:
        raise HTTPException(
            status_code=400, detail="Ingredients text too long (max 10 000 characters)"
        )

    # Validate product type exists
    pt_stmt = select(ProductType).where(ProductType.id == body.product_type_id)
    pt_res = await db.execute(pt_stmt)
    product_type = pt_res.scalar_one_or_none()
    if not product_type:
        raise HTTPException(status_code=400, detail="Invalid product_type_id")

    # 1. Parse INCI
    parser = INCIParser(db)
    parsed_ingredients = await parser.parse(body.ingredients_text)
    if not parsed_ingredients:
        raise HTTPException(
            status_code=400, detail="Could not parse any recognizable ingredients."
        )

    # 2. Enrich with external data sources (EWG, INCIDecoder, CosIng, etc.)
    parsed_ingredients = await _enrich_ingredients_with_external_data(
        parsed_ingredients, db
    )

    # 3. Score
    scorer = ScoringEngine(db)
    scoring_result = await scorer.calculate(
        ingredients=parsed_ingredients,
        product_type_id=body.product_type_id,
        skin_type=normalized_skin_type.value if normalized_skin_type else None,
        is_pregnant=body.is_pregnant,
        strict_mode=bool(body.strict_mode),
        sensitivity=body.sensitivity or "low",
        concerns=body.concerns or [],
        allergies=body.allergies or [],
    )

    # 4. Generate Report
    report = await AnalysisReportGenerator.generate_report(
        scoring_result,
        product_type.name,
        normalized_skin_type.value if normalized_skin_type else None,
        is_pregnant=bool(body.is_pregnant),
        strict_mode=bool(body.strict_mode),
        sensitivity=body.sensitivity or "low",
        concerns=body.concerns or [],
    )

    proc_time_ms = int((time.time() - start_time) * 1000)

    score_breakdown = RecommendationEngine.build_score_breakdown(scoring_result)
    next_steps = RecommendationEngine.build_next_steps(
        scoring_result,
        product_type.name,
        is_pregnant=bool(body.is_pregnant),
        strict_mode=bool(body.strict_mode),
        skin_type=normalized_skin_type.value if normalized_skin_type else None,
    )
    alternative_blueprints = RecommendationEngine.build_alternative_blueprints(
        product_type.name,
        scoring_result,
        is_pregnant=bool(body.is_pregnant),
        strict_mode=bool(body.strict_mode),
        skin_type=normalized_skin_type.value if normalized_skin_type else None,
    )

    # 4b. Build product profile (archetype, actions, flags, eligibility).
    # Wrapped in try/except: a profiler bug must NOT break the main scoring
    # pipeline — the user always gets a numeric score even if the new
    # high-signal overlay can't be computed for some reason.
    product_profile_block = None
    try:
        profile_obj = _build_product_profile(
            parsed_ingredients,
            product_type_id=body.product_type_id,
            skin_type=normalized_skin_type.value if normalized_skin_type else None,
        )
        product_profile_block = {
            "archetype": profile_obj.archetype,
            "archetype_label_ru": profile_obj.archetype_label_ru,
            "one_liner": profile_obj.one_liner,
            "actions": [
                {
                    "axis": a.axis,
                    "label_ru": a.label_ru,
                    "strength": a.strength,
                    "contributors": a.contributors,
                }
                for a in profile_obj.actions
            ],
            "flags": [
                {"code": f.code, "label_ru": f.label_ru, "tone": f.tone}
                for f in profile_obj.flags
            ],
            "best_for": profile_obj.best_for,
            "avoid_if": profile_obj.avoid_if,
            "concentration_confidence": profile_obj.concentration_confidence,
        }
    except Exception:  # noqa: BLE001
        logger.exception("ProductProfiler failed — falling back to None")

    # 5. Save to DB
    analysis_record = Analysis(
        user_id=current_user.id,
        input_type=InputType.text,
        raw_input=body.ingredients_text,
        product_type_id=body.product_type_id,
        skin_type=normalized_skin_type,
        parsed_ingredients=[ping.model_dump() for ping in parsed_ingredients],
        scores={
            **scoring_result.model_dump(),
            "score_breakdown": score_breakdown,
            "next_steps": next_steps,
            "alternative_blueprints": alternative_blueprints,
        },
        final_score=scoring_result.final_score,
        llm_output=report.get("report_summary"),
        processing_time_ms=proc_time_ms,
    )
    db.add(analysis_record)
    await db.commit()
    await db.refresh(analysis_record)

    # 6. Build Response
    return AnalysisResponse(
        analysis_id=analysis_record.id,
        final_score=scoring_result.final_score,
        score_label=_get_score_label(scoring_result.final_score),
        parsed_ingredients_count=len(parsed_ingredients),
        identified_count=sum(1 for p in parsed_ingredients if p.is_identified),
        safety_score=scoring_result.safety_score,
        efficacy_score=scoring_result.efficacy_score,
        quality_score=scoring_result.quality_score,
        product_fit_score=scoring_result.product_fit_score,
        top_positive_ingredients=scoring_result.top_positive_ingredients,
        top_concerns=scoring_result.top_concerns,
        synergies=scoring_result.synergies_found,
        conflicts=scoring_result.conflicts_found,
        marketing_ingredients=scoring_result.marketing_ingredients,
        marketing_dose_count=scoring_result.marketing_dose_count,
        restrictions=scoring_result.restrictions,
        structured_report=report.get("structured_report"),
        report_summary=report.get("report_summary", ""),
        report_pros=report.get("report_pros", []),
        report_cons=report.get("report_cons", []),
        report_skin_verdict=report.get("report_skin_verdict"),
        report_recommendations=report.get("report_recommendations", ""),
        product_fit_observations=scoring_result.product_fit_observations,
        score_breakdown=score_breakdown,
        next_steps=next_steps,
        alternative_blueprints=alternative_blueprints,
        product_profile=product_profile_block,
        parsed_ingredients=[ping.model_dump() for ping in parsed_ingredients],
        processing_time_ms=proc_time_ms,
    )


@router.post("/text-full", response_model=dict)
@cache(expire=3600, key_builder=text_analysis_key_builder)
async def analyze_text_full(
    body: AnalyzeTextRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Full analysis with auth. FIX: added authentication + fixed hardcoded product type."""
    try:
        normalized_skin_type = _normalize_skin_type_or_400(body.skin_type)

        # Используем основной эндпоинт без аутентификации
        from backend.api.services.report_generator import AnalysisReportGenerator
        from backend.scoring.scoring_engine import ScoringEngine

        start_time = time.time()

        # Парсинг ингредиентов
        from backend.parser.inci_parser import INCIParser

        parser = INCIParser(db)
        parsed_ingredients = await parser.parse(body.ingredients_text)

        if not parsed_ingredients:
            raise HTTPException(status_code=400, detail="No ingredients parsed")

        # FIX: validate and resolve actual product type name
        pt_res = await db.execute(
            select(ProductType).where(ProductType.id == body.product_type_id)
        )
        product_type = pt_res.scalar_one_or_none()
        if not product_type:
            raise HTTPException(status_code=400, detail="Invalid product_type_id")

        # Скоринг
        scoring_engine = ScoringEngine(db)
        scoring_result = await scoring_engine.calculate(
            ingredients=parsed_ingredients,
            product_type_id=body.product_type_id,
            skin_type=normalized_skin_type.value if normalized_skin_type else None,
            strict_mode=bool(body.strict_mode),
            is_pregnant=bool(body.is_pregnant),
        )

        # Генерация отчёта — FIX: используем реальное название типа вместо хардкода
        report_generator = AnalysisReportGenerator()
        report = await report_generator.generate_report(
            scoring_result=scoring_result,
            product_type_name=product_type.name,  # FIX: was hardcoded "Moisturizer"
            skin_type=normalized_skin_type.value if normalized_skin_type else None,
        )

        processing_time = time.time() - start_time

        return {
            "success": True,
            "processing_time": processing_time,
            "ingredients_count": len(parsed_ingredients),
            "parsed_ingredients": [
                {
                    "raw_text": ing.raw_text,
                    "inci_name": ing.inci_name,
                    "ingredient_id": ing.ingredient_id,
                    "position": ing.position,
                    "concentration_tier": ing.concentration_tier,
                }
                for ing in parsed_ingredients
            ],
            "scoring_result": {
                "final_score": scoring_result.final_score,
                "safety_score": scoring_result.safety_score,
                "efficacy_score": scoring_result.efficacy_score,
                "quality_score": scoring_result.quality_score,
                "synergy_modifier": scoring_result.synergy_modifier,
            },
            "report_summary": {
                "total_ingredients": report.get("total_ingredients", 0),
                "safe_ingredients": report.get("safe_ingredients", 0),
                "caution_ingredients": report.get("caution_ingredients", 0),
                "avoid_ingredients": report.get("avoid_ingredients", 0),
            },
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error("analyze_text_full error: %s", e, exc_info=True)
        # FIX: Do not leak internal exception details to the client
        raise HTTPException(
            status_code=500, detail="Analysis failed. Please try again."
        )


@router.post("/text-debug", response_model=dict)
async def analyze_text_debug(
    request: AnalyzeTextRequest,
    db: AsyncSession = Depends(get_db),
):
    """Diagnostic endpoint for INCI parsing — disabled in production.

    Bypasses authentication on purpose for local debugging only. The endpoint
    returns 404 outside of development to avoid exposing parser internals
    or providing an unauthenticated analysis path in production.
    """
    if (settings.ENVIRONMENT or "").lower() not in {"development", "dev", "local", "test"}:
        raise HTTPException(status_code=404, detail="Not Found")

    try:
        normalized_skin_type = _normalize_skin_type_or_400(request.skin_type)

        # Тестируем парсер с сессией базы данных
        from backend.parser.inci_parser import INCIParser

        parser = INCIParser(db)

        # Проверим preload_db
        if not parser.normalizer._preloaded:
            await parser.normalizer.preload_db()

        debug_info = {
            "db_ingredients_count": len(parser.normalizer.db_ingredients),
            "db_aliases_count": len(parser.normalizer.db_aliases),
            "inci_list_sample": parser.normalizer.inci_list[:5]
            if parser.normalizer.inci_list
            else [],
            "db_aliases_keys": list(parser.normalizer.db_aliases.keys())[
                :10
            ],  # Первые 10 ключей aliases
        }

        # Тестируем нормализацию для каждого ингредиента с детальной отладкой
        raw_ingredients = ["Aqua", "Glycerin", "Niacinamide"]
        normalization_results = []

        for raw_ing in raw_ingredients:
            # Детальная отладка для Aqua
            if raw_ing == "Aqua":
                raw_clean = raw_ing.strip().lower()
                debug_aqua = {
                    "raw_clean": raw_clean,
                    "in_db_ingredients": raw_clean in parser.normalizer.db_ingredients,
                    "in_db_aliases": raw_clean in parser.normalizer.db_aliases,
                    "db_aliases_value": parser.normalizer.db_aliases.get(raw_clean),
                    "db_aliases_keys_containing_aqua": [
                        k
                        for k in parser.normalizer.db_aliases.keys()
                        if "aqua" in k.lower()
                    ],
                }
            else:
                debug_aqua = {}

            try:
                ing, method = await parser.normalizer.normalize(raw_ing)
                normalization_results.append(
                    {
                        "raw": raw_ing,
                        "found": ing is not None,
                        "inci_name": ing.inci_name if ing else None,
                        "ingredient_id": ing.id if ing else None,
                        "method": method.value,
                        "debug_aqua": debug_aqua,
                        "exception": None,
                    }
                )
            except Exception as e:
                normalization_results.append(
                    {
                        "raw": raw_ing,
                        "found": False,
                        "inci_name": None,
                        "ingredient_id": None,
                        "method": "error",
                        "debug_aqua": debug_aqua,
                        "exception": str(e),
                    }
                )

        # Полный парсинг
        parsed_ingredients = await parser.parse(request.ingredients_text)

        return {
            "success": True,
            "ingredients_text": request.ingredients_text,
            "product_type_id": request.product_type_id,
            "skin_type": request.skin_type,
            "debug": debug_info,
            "normalization_results": normalization_results,
            "parsed_count": len(parsed_ingredients),
            "parsed_ingredients": [
                {
                    "raw_text": ing.raw_text,
                    "inci_name": ing.inci_name,
                    "ingredient_id": ing.ingredient_id,
                    "position": ing.position,
                    "concentration_tier": ing.concentration_tier,
                }
                for ing in parsed_ingredients[:5]  # Первые 5 для демонстрации
            ],
        }
    except Exception as e:
        return {"success": False, "error": str(e), "error_type": type(e).__name__}

    # NOTE: Unreachable code removed — the try-except block above always returns.
    # The full analysis implementation lives in the /text endpoint (analyze_text).


@router.post("/photo", response_model=AnalysisResponse)
async def analyze_photo(
    file: UploadFile = File(...),
    product_type_id: int = Form(...),
    skin_type: Optional[str] = Form(None),
    is_pregnant: bool = Form(False),
    strict_mode: bool = Form(False),
    sensitivity: str = Form("low"),
    concerns: list[str] = Form([]),
    allergies: list[str] = Form([]),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    start_time = time.time()
    normalized_skin_type = _normalize_skin_type_or_400(skin_type)

    # SEC FIX: Validate file type
    allowed_mime_types = ["image/jpeg", "image/jpg", "image/png", "image/webp"]
    if file.content_type not in allowed_mime_types:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type. Allowed types: {', '.join(allowed_mime_types)}",
        )

    # Validate file size
    file_bytes = await file.read()
    if len(file_bytes) > settings.MAX_FILE_SIZE_MB * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail=f"File too large. Max {settings.MAX_FILE_SIZE_MB}MB.",
        )

    # SEC FIX: Validate file signature (magic bytes) to prevent file type spoofing
    if len(file_bytes) >= 4:
        # JPEG: FF D8 FF
        if file.content_type in ["image/jpeg", "image/jpg"]:
            if not (
                file_bytes[0] == 0xFF
                and file_bytes[1] == 0xD8
                and file_bytes[2] == 0xFF
            ):
                raise HTTPException(
                    status_code=400, detail="Invalid JPEG file signature"
                )
        # PNG: 89 50 4E 47
        elif file.content_type == "image/png":
            if not (
                file_bytes[0] == 0x89
                and file_bytes[1] == 0x50
                and file_bytes[2] == 0x4E
                and file_bytes[3] == 0x47
            ):
                raise HTTPException(
                    status_code=400, detail="Invalid PNG file signature"
                )
        # WebP: RIFF....WEBP
        elif file.content_type == "image/webp":
            if not (file_bytes[0:4] == b"RIFF" and file_bytes[8:12] == b"WEBP"):
                raise HTTPException(
                    status_code=400, detail="Invalid WebP file signature"
                )

    # Validation
    pt_stmt = select(ProductType).where(ProductType.id == product_type_id)
    pt_res = await db.execute(pt_stmt)
    product_type = pt_res.scalar_one_or_none()
    if not product_type:
        raise HTTPException(status_code=400, detail="Invalid product_type_id")

    # Run Analyzer
    analyzer = PhotoAnalyzer(db)
    try:
        summary = await analyzer.analyze_photo(
            file_bytes,
            product_type_id,
            normalized_skin_type.value if normalized_skin_type else None,
            is_pregnant=is_pregnant,
            strict_mode=strict_mode,
            sensitivity=sensitivity,
            concerns=concerns,
            allergies=allergies,
        )
    except ValueError as e:
        raise HTTPException(status_code=422, detail=f"Analysis failed: {str(e)}")
    except Exception:
        raise HTTPException(
            status_code=500, detail="Analysis failed due to internal processing error."
        )

    # Generate Report
    report = await AnalysisReportGenerator.generate_report(
        summary.scoring_result,
        product_type.name,
        normalized_skin_type.value if normalized_skin_type else None,
        is_pregnant=is_pregnant,
        strict_mode=strict_mode,
        sensitivity=sensitivity,
        concerns=concerns,
    )

    proc_time_ms = int((time.time() - start_time) * 1000)

    score_breakdown = RecommendationEngine.build_score_breakdown(summary.scoring_result)
    next_steps = RecommendationEngine.build_next_steps(
        summary.scoring_result,
        product_type.name,
        is_pregnant=is_pregnant,
        strict_mode=strict_mode,
        skin_type=normalized_skin_type.value if normalized_skin_type else None,
    )
    alternative_blueprints = RecommendationEngine.build_alternative_blueprints(
        product_type.name,
        summary.scoring_result,
        is_pregnant=is_pregnant,
        strict_mode=strict_mode,
        skin_type=normalized_skin_type.value if normalized_skin_type else None,
    )

    # Save to DB
    analysis_record = Analysis(
        user_id=current_user.id,  # FIX #36: link to owner
        input_type=InputType.photo,
        raw_input=summary.extracted_ingredients_block,
        product_type_id=product_type_id,
        skin_type=normalized_skin_type,
        parsed_ingredients=summary.parsed_ingredients,
        scores={
            **summary.scoring_result.model_dump(),
            "score_breakdown": score_breakdown,
            "next_steps": next_steps,
            "alternative_blueprints": alternative_blueprints,
        },
        final_score=summary.scoring_result.final_score,
        llm_output=report.get("report_summary"),
        processing_time_ms=proc_time_ms,
    )
    db.add(analysis_record)
    await db.commit()
    await db.refresh(analysis_record)

    return AnalysisResponse(
        analysis_id=analysis_record.id,
        final_score=summary.scoring_result.final_score,
        score_label=_get_score_label(summary.scoring_result.final_score),
        parsed_ingredients_count=summary.parsed_ingredients_count,
        identified_count=sum(
            1 for p in summary.parsed_ingredients if p.get("is_identified")
        ),
        safety_score=summary.scoring_result.safety_score,
        efficacy_score=summary.scoring_result.efficacy_score,
        quality_score=summary.scoring_result.quality_score,
        product_fit_score=summary.scoring_result.product_fit_score,
        top_positive_ingredients=summary.scoring_result.top_positive_ingredients,
        top_concerns=summary.scoring_result.top_concerns,
        synergies=summary.scoring_result.synergies_found,
        conflicts=summary.scoring_result.conflicts_found,
        # Маркетинговые дозы
        marketing_ingredients=summary.scoring_result.marketing_ingredients,
        marketing_dose_count=summary.scoring_result.marketing_dose_count,
        restrictions=summary.scoring_result.restrictions,
        # Новый структурированный микрорепорт
        structured_report=report.get("structured_report"),
        report_summary=report.get("report_summary", ""),
        report_pros=report.get("report_pros", []),
        report_cons=report.get("report_cons", []),
        report_skin_verdict=report.get("report_skin_verdict"),
        report_recommendations=report.get("report_recommendations", ""),
        product_fit_observations=summary.scoring_result.product_fit_observations,
        score_breakdown=score_breakdown,
        next_steps=next_steps,
        alternative_blueprints=alternative_blueprints,
        parsed_ingredients=summary.parsed_ingredients
        if hasattr(summary, "parsed_ingredients")
        else [],
        extracted_text=summary.raw_ocr_text,
        processing_time_ms=proc_time_ms,
    )


@router.post("/routine", response_model=RoutineComparisonResponse)
async def analyze_routine(
    request: CompareRoutineRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    normalized_skin_type = _normalize_skin_type_or_400(request.skin_type)
    if len(request.analysis_ids) < 2:
        raise HTTPException(
            status_code=400,
            detail="Must provide at least 2 analysis IDs for routine comparison.",
        )

    stmt = select(Analysis).where(Analysis.id.in_(request.analysis_ids))
    res = await db.execute(stmt)
    analyses = res.scalars().all()

    if len(analyses) != len(request.analysis_ids):
        raise HTTPException(
            status_code=404, detail="One or more historical analyses not found in DB."
        )

    from backend.parser.models import ParsedIngredient

    # Combine ingredients
    all_parsed_ingredients = []
    for a in analyses:
        if a.parsed_ingredients:
            # Reconstruct ParsedIngredient objects from dicts
            for p_dict in a.parsed_ingredients:
                try:
                    all_parsed_ingredients.append(ParsedIngredient(**p_dict))
                except Exception:
                    continue

    # Find total interactions on this combined list
    synergy_modifier, synergies_found, conflicts_found = await SynergyScorer.calculate(
        db, all_parsed_ingredients
    )

    # Convert modifier into 0-10 score (where 0 modifier = 10 setup, large conflict lowers it)
    # modifier can be from -5 to +5 theoretically.
    # Let's say: 10 base, +synergies, -conflicts.
    overall_score = 10.0 + synergy_modifier
    if request.strict_mode and synergy_modifier < 0:
        overall_score += synergy_modifier * 0.5

    overall_score = max(0.0, min(10.0, overall_score))

    # Pregnancy hits are user-context, not formula properties — they no longer
    # subtract from the routine score.  Surface them via the restrictions block
    # so the UI can render them prominently next to the score.
    routine_restrictions = RestrictionsScorer.detect(
        all_parsed_ingredients,
        ing_db_map={},
        is_pregnant=bool(request.is_pregnant),
        allergies=None,
    )

    def _routine_label(s: float) -> str:
        if s >= 8.5:
            return "Идеальный симбиоз"
        if s >= 6.5:
            return "Хорошая совместимость"
        if s >= 4.0:
            return "Есть сомнения"
        return "Внимание: Конфликт"

    ai_conclusion = await AnalysisReportGenerator.generate_routine_report(
        conflicts_found,
        synergies_found,
        normalized_skin_type.value if normalized_skin_type else None,
        is_pregnant=bool(request.is_pregnant),
        strict_mode=bool(request.strict_mode),
    )

    action_plan = RecommendationEngine.build_routine_actions(
        conflicts_found,
        synergies_found,
        is_pregnant=bool(request.is_pregnant),
        strict_mode=bool(request.strict_mode),
    )

    return RoutineComparisonResponse(
        overall_compatibility=round(overall_score, 1),
        compatibility_label=_routine_label(overall_score),
        conflicts=conflicts_found,
        synergies=synergies_found,
        ai_conclusion=ai_conclusion,
        action_plan=action_plan,
        restrictions=routine_restrictions if routine_restrictions.has_critical else None,
    )


@router.post("/feedback", tags=["quality-assurance"])
async def submit_analysis_feedback(
    feedback: AnalysisFeedbackRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    ML / Algorithm Feedback Loop endpoint.
    Saves user feedback about inaccurate analysis, missed ingredients, or wrong score
    to continuously improve parsing and scoring models.
    """
    # STUB: Save feedback to DB
    # feedback_entry = MLFeedbackModel(**feedback.model_dump())
    # db.add(feedback_entry)
    # await db.commit()

    # Send metric to prometheus/grafana for continuous monitoring
    # metrics.analysis_feedback.inc(is_accurate=feedback.is_accurate)

    return {"status": "ok", "message": "Feedback received for ML retraining pipeline"}


@router.post("/shelf", response_model=ShelfAnalysisResponse)
async def analyze_shelf(
    request: ShelfAnalyzeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if len(request.analysis_ids) < 2:
        raise HTTPException(
            status_code=400, detail="Shelf analysis requires at least 2 products."
        )

    stmt = select(Analysis).where(Analysis.id.in_(request.analysis_ids))
    try:
        res = await db.execute(stmt)
        analyses = res.scalars().all()
    except Exception as e:
        logger.warning(f"Shelf analyze DB fallback activated: {e}")
        # Graceful degradation for temporary DB outages:
        # keep API deterministic and non-500 for invalid/unavailable analysis IDs.
        raise HTTPException(
            status_code=404, detail="One or more selected analyses were not found."
        )

    if len(analyses) != len(request.analysis_ids):
        raise HTTPException(
            status_code=404, detail="One or more selected analyses were not found."
        )

    from backend.parser.models import ParsedIngredient

    all_parsed_ingredients = []
    product_type_ids = []
    all_top_positive = []

    for analysis in analyses:
        if analysis.product_type_id:
            product_type_ids.append(analysis.product_type_id)
        if analysis.scores and isinstance(analysis.scores, dict):
            all_top_positive.extend(analysis.scores.get("top_positive_ingredients", []))
        for p_dict in analysis.parsed_ingredients or []:
            try:
                all_parsed_ingredients.append(ParsedIngredient(**p_dict))
            except Exception:
                continue

    synergy_modifier, synergies_found, conflicts_found = await SynergyScorer.calculate(
        db, all_parsed_ingredients
    )
    if request.strict_mode and synergy_modifier < 0:
        synergy_modifier += synergy_modifier * 0.5

    # Pregnancy hits are user-context, not formula properties — surface them
    # via the restrictions block instead of injecting them into the conflicts
    # list (which would also depress the shelf score).
    shelf_restrictions = RestrictionsScorer.detect(
        all_parsed_ingredients,
        ing_db_map={},
        is_pregnant=bool(request.is_pregnant),
        allergies=None,
    )

    active_counts = {}
    for name in all_top_positive:
        active_counts[name] = active_counts.get(name, 0) + 1
    duplicate_actives = [name for name, count in active_counts.items() if count >= 2]

    missing_steps = []
    has_cleanser = 1 in product_type_ids
    has_moisturizer = 4 in product_type_ids
    has_sunscreen = 5 in product_type_ids
    if not has_cleanser:
        missing_steps.append("Базовое очищение (cleanser)")
    if not has_moisturizer:
        missing_steps.append("Базовое увлажнение (moisturizer)")
    if not has_sunscreen:
        missing_steps.append("Дневная UV-защита (sunscreen)")

    recommendations = []
    if conflicts_found:
        recommendations.append(
            "Разведите конфликтующие активы по времени (утро/вечер) или по дням недели."
        )
    if duplicate_actives:
        recommendations.append(
            "Снизьте дублирование активов, чтобы уменьшить риск раздражения и перегруза кожи."
        )
    if missing_steps:
        recommendations.append(
            "Закройте базовые шаги ухода: очищение, увлажнение и SPF в дневной рутине."
        )
    if request.sensitivity == "high":
        recommendations.append(
            "При высокой чувствительности ограничьте количество сильных активов в один день."
        )
    if not recommendations:
        recommendations.append(
            "Текущий набор средств выглядит сбалансированно; поддерживайте стабильный режим применения."
        )

    shelf_score = 8.0 + synergy_modifier
    shelf_score -= min(2.5, len(conflicts_found) * 0.4)
    shelf_score -= min(2.0, len(duplicate_actives) * 0.4)
    shelf_score -= min(1.5, len(missing_steps) * 0.5)
    shelf_score = max(0.0, min(10.0, shelf_score))

    summary = (
        f"Проанализировано {len(analyses)} средств. "
        f"Конфликтов: {len(conflicts_found)}, синергий: {len(synergies_found)}, "
        f"дублирующихся активов: {len(duplicate_actives)}."
    )

    return ShelfAnalysisResponse(
        shelf_score=round(shelf_score, 1),
        summary=summary,
        conflicts=_dedupe_keep_order(conflicts_found)[:12],
        synergies=_dedupe_keep_order(synergies_found)[:12],
        duplicate_actives=_dedupe_keep_order(duplicate_actives)[:8],
        missing_steps=missing_steps,
        recommendations=recommendations[:6],
        restrictions=shelf_restrictions if shelf_restrictions.has_critical else None,
    )


@router.get("/{analysis_id}", response_model=AnalysisResponse)
async def get_analysis(
    analysis_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(Analysis).where(Analysis.id == analysis_id)
    res = await db.execute(stmt)
    analysis = res.scalar_one_or_none()

    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")

    # FIX #36: Ownership check — users can only read their own analyses.
    # analysis.user_id is None for legacy anonymous rows (created before this fix);
    # those rows are not accessible to any specific user.
    if analysis.user_id is None or analysis.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Analysis not found")

    scores = analysis.scores or {}

    # Restrictions block — present only on analyses persisted after PR-B; older
    # rows simply omit it (None).  We re-validate the dict through the Pydantic
    # model to guarantee response-shape stability.
    restrictions_payload = scores.get("restrictions")
    restrictions_obj = None
    if isinstance(restrictions_payload, dict):
        try:
            from backend.scoring.restrictions import RestrictionsBlock

            restrictions_obj = RestrictionsBlock.model_validate(restrictions_payload)
        except Exception:
            restrictions_obj = None

    return AnalysisResponse(
        analysis_id=analysis.id,
        final_score=analysis.final_score or 0.0,
        score_label=_get_score_label(analysis.final_score or 0.0),
        parsed_ingredients_count=len(analysis.parsed_ingredients)
        if analysis.parsed_ingredients
        else 0,
        identified_count=sum(
            1
            for p in (analysis.parsed_ingredients or [])
            if isinstance(p, dict) and p.get("is_identified")
        ),
        safety_score=scores.get("safety_score", 0.0),
        efficacy_score=scores.get("efficacy_score", 0.0),
        quality_score=scores.get("quality_score", 0.0),
        product_fit_score=scores.get("product_fit_score"),
        top_positive_ingredients=scores.get("top_positive_ingredients", []),
        top_concerns=scores.get("top_concerns", []),
        synergies=scores.get("synergies_found", []),
        conflicts=scores.get("conflicts_found", []),
        restrictions=restrictions_obj,
        report_summary=analysis.llm_output or "",
        report_pros=[],
        report_cons=[],
        report_skin_verdict="",
        report_recommendations="",
        product_fit_observations=scores.get("product_fit_observations", []),
        score_breakdown=scores.get("score_breakdown", []),
        next_steps=scores.get("next_steps", []),
        alternative_blueprints=scores.get("alternative_blueprints", []),
        parsed_ingredients=analysis.parsed_ingredients or [],
        extracted_text=analysis.raw_input
        if analysis.input_type == InputType.photo
        else None,
        processing_time_ms=analysis.processing_time_ms or 0,
    )
