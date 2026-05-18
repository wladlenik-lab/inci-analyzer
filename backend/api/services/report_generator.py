"""
Analysis Report Generator — генерирует структурированный микрорепорт через Groq LLM.

Новый формат (structured_report):
  flash_verdict : str       — вердикт за 5 секунд
  findings      : list[dict] — ключевые ингредиенты с иконками ✅/⚠️/❌/💡
  skin_match    : list[dict] — соответствие типам кожи
  conclusion    : str       — итоговый вывод

Legacy поля report_summary / report_pros / report_cons / report_skin_verdict /
report_recommendations заполняются из structured_report для обратной совместимости
с фронтендом.
"""

import json
import logging
import re
from typing import Any

from groq import AsyncGroq

from backend.core.config import settings
from backend.core.groq_manager import groq_manager
from backend.scoring.models import ScoringResult

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Security helper
# ─────────────────────────────────────────────────────────────────────────────


def _sanitize(text: str) -> str:
    """Remove XSS vectors from LLM output."""
    if not text:
        return text
    text = re.sub(
        r"<script[^>]*>.*?</script>", "", text, flags=re.IGNORECASE | re.DOTALL
    )
    text = re.sub(r"on\w+\s*=", "", text, flags=re.IGNORECASE)
    text = re.sub(r"javascript:", "", text, flags=re.IGNORECASE)
    text = re.sub(
        r"<iframe[^>]*>.*?</iframe>", "", text, flags=re.IGNORECASE | re.DOTALL
    )
    return text


def _sanitize_dict(obj) -> Any:
    """Recursively sanitize strings inside a dict/list structure."""
    if isinstance(obj, str):
        return _sanitize(obj)
    if isinstance(obj, dict):
        return {k: _sanitize_dict(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_sanitize_dict(i) for i in obj]
    return obj


# ─────────────────────────────────────────────────────────────────────────────
# Prompts
# ─────────────────────────────────────────────────────────────────────────────

_SYSTEM_PROMPT = """\
Ты — строгий, честный эксперт-косметолог. Анализируешь состав косметики и даёшь\
 структурированный вердикт.

Правила:
1. Краткость — каждое поле max 1-2 предложения.
2. Честность — не смягчай плохие оценки. 6/10 — это не «хорошо», а «средне».
3. Конкретность — называй ингредиент, называй причину.
4. ВНИМАНИЕ К БЕРЕМЕННОСТИ: Если статус "Беременность: ДА", ты ОБЯЗАН проверить наличие ретиноидов, салициловой кислоты и опасных эфирных масел. Если они есть - пиши КРАСНЫЙ ФЛАГ и запрет на использование!
5. НЕ придумывай ингредиенты — используй только те, что переданы в данных.
6. Язык ответа: РУССКИЙ.
7. Возвращай ТОЛЬКО валидный JSON — никакого текста вне JSON.
"""

_USER_PROMPT_TEMPLATE = """\
Продукт: {product_type}
Тип кожи пользователя: {skin_type}
Беременность: {pregnancy}
Чувствительность: {sensitivity}
Проблемы/цели: {concerns}

ДАННЫЕ СКОРИНГА:
- Итог: {final_score}/10 ({score_label})
- Безопасность: {safety_score}/10
- Эффективность: {efficacy_score}/10
- Качество формулы: {quality_score}/10
- Соответствие типу: {product_fit_score}

Ключевые активы (рабочие концентрации): {key_actives}
Маркетинговые дозы (trace): {marketing}
Проблемные ингредиенты: {concerns_list}
Синергии: {synergies}
Конфликты: {conflicts}
Наблюдения по формуле: {quality_obs}

Сформируй ответ СТРОГО в этом JSON:
{{
  "flash_verdict": "Одно-два предложения: суть продукта и главный вывод",
  "findings": [
    {{"icon": "✅", "name": "Название ингредиента", "note": "Почему хорошо (кратко)"}},
    {{"icon": "⚠️", "name": "Название", "note": "Почему стоит учесть"}},
    {{"icon": "❌", "name": "Название", "note": "Почему плохо"}},
    {{"icon": "💡", "name": "Название", "note": "Маркетинг — следовое кол-во, не работает"}}
  ],
  "skin_match": [
    {{"type": "Жирная", "verdict": "✅ Подходит", "reason": "..."}},
    {{"type": "Комбинированная", "verdict": "✅ Подходит", "reason": "..."}},
    {{"type": "Нормальная", "verdict": "✅ Подходит", "reason": "..."}},
    {{"type": "Сухая", "verdict": "⚠️ Осторожно", "reason": "..."}},
    {{"type": "Чувствительная", "verdict": "❌ Риск", "reason": "..."}}
  ],
  "conclusion": "1-2 предложения: стоит ли брать и кому"
}}

Используй иконки строго по смыслу:
✅ — явный плюс в рабочей концентрации
⚠️ — есть, но с оговоркой / пограничная ситуация
❌ — проблема / против рекомендаций
💡 — маркетинговый ингредиент (trace), не влияет на эффективность

Если данных по коже нет — оцени для ВСЕХ пяти типов по умолчанию.
"""


# ─────────────────────────────────────────────────────────────────────────────
# Fallback (без API ключа)
# ─────────────────────────────────────────────────────────────────────────────


def _score_to_label(score: float) -> str:
    if score >= 8.5:
        return "Отлично"
    if score >= 6.5:
        return "Хорошо"
    if score >= 4.0:
        return "Удовлетворительно"
    return "Плохо"


def _fallback_structured(s: ScoringResult, skin_type: str | None) -> dict:
    """Детерминированный fallback без LLM."""
    label = _score_to_label(s.final_score)

    findings = []
    for ing in s.key_actives_found[:3]:
        findings.append({"icon": "✅", "name": ing, "note": "Рабочий актив"})
    for concern in s.safety_flags[:2]:
        findings.append({"icon": "❌", "name": concern, "note": "Требует внимания"})
    for m_ing in s.marketing_ingredients[:2]:
        findings.append(
            {"icon": "💡", "name": m_ing, "note": "Следовое количество — маркетинг"}
        )

    skin_match = [
        {
            "type": "Жирная",
            "verdict": "✅ Нейтрально",
            "reason": "Нет специфических данных",
        },
        {
            "type": "Комбинированная",
            "verdict": "✅ Нейтрально",
            "reason": "Нет специфических данных",
        },
        {
            "type": "Нормальная",
            "verdict": "✅ Нейтрально",
            "reason": "Нет специфических данных",
        },
        {
            "type": "Сухая",
            "verdict": "⚠️ Уточните",
            "reason": "Нет специфических данных",
        },
        {
            "type": "Чувствительная",
            "verdict": "⚠️ Уточните",
            "reason": "Нет специфических данных",
        },
    ]

    summary = f"{label} ({s.final_score}/10). "
    if s.key_actives_found:
        summary += f"Активы: {', '.join(s.key_actives_found[:3])}."
    if s.marketing_dose_count > 0:
        summary += f" Маркетинговых доз: {s.marketing_dose_count}."

    return {
        "flash_verdict": summary,
        "findings": findings,
        "skin_match": skin_match,
        "conclusion": f"Оценка {s.final_score}/10 — {label.lower()}. Проверьте состав самостоятельно.",
        # Legacy
        "report_summary": summary,
        "report_pros": s.key_actives_found[:3] or ["Базовый уход"],
        "report_cons": s.safety_flags[:3]
        or (["Нет критичных проблем"] if s.final_score >= 5 else ["Слабая формула"]),
        "report_skin_verdict": f"Оценка для кожи {skin_type}: уточните по составу."
        if skin_type
        else None,
        "report_recommendations": "Используйте согласно инструкции.",
    }


# ─────────────────────────────────────────────────────────────────────────────
# Main generator
# ─────────────────────────────────────────────────────────────────────────────


class AnalysisReportGenerator:
    @staticmethod
    async def generate_report(
        scoring_result: ScoringResult,
        product_type_name: str,
        skin_type: str | None = None,
        is_pregnant: bool = False,
        strict_mode: bool = False,
        sensitivity: str = "low",
        concerns: list[str] | None = None,
    ) -> dict:
        """
        Генерирует структурированный микрорепорт.
        Возвращает dict с полями structured_report + legacy report_* fields.
        """
        if not settings.groq_api_keys_list:
            fb = _fallback_structured(scoring_result, skin_type)
            return {**fb, "structured_report": fb}

        label = _score_to_label(scoring_result.final_score)

        user_prompt = _USER_PROMPT_TEMPLATE.format(
            product_type=product_type_name,
            skin_type=skin_type or "не указан",
            pregnancy="да" if is_pregnant else "нет",
            sensitivity=sensitivity or "низкая",
            concerns=", ".join(concerns or []) or "не указаны",
            final_score=scoring_result.final_score,
            score_label=label,
            safety_score=scoring_result.safety_score,
            efficacy_score=scoring_result.efficacy_score,
            quality_score=scoring_result.quality_score,
            product_fit_score=(
                f"{scoring_result.product_fit_score}/10"
                if scoring_result.product_fit_score is not None
                else "не рассчитано"
            ),
            key_actives=", ".join(scoring_result.key_actives_found[:6]) or "не найдены",
            marketing=(", ".join(scoring_result.marketing_ingredients[:5]) or "нет"),
            concerns_list=", ".join(scoring_result.safety_flags[:5]) or "нет",
            synergies=", ".join(scoring_result.synergies_found[:3]) or "нет",
            conflicts=", ".join(scoring_result.conflicts_found[:3]) or "нет",
            quality_obs=", ".join(scoring_result.quality_observations[:3]) or "нет",
        )

        try:
            client = AsyncGroq(api_key=groq_manager.get_current_key())
            response = await client.chat.completions.create(
                model=settings.GROQ_MODEL,
                messages=[
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.3,  # Низкая температура — меньше галлюцинаций
                max_tokens=1200,
                response_format={"type": "json_object"},  # Groq поддерживает JSON mode
            )
            groq_manager.record_request()

            raw = response.choices[0].message.content or "{}"
            parsed = json.loads(raw)
            sanitized = _sanitize_dict(parsed)

            # Наполняем legacy поля из structured_report
            findings = sanitized.get("findings", [])
            pros = [f["name"] for f in findings if f.get("icon") == "✅"]
            cons = [f["name"] for f in findings if f.get("icon") == "❌"]
            skin_match = sanitized.get("skin_match", [])
            skin_verdict = None
            if skin_type and skin_match:
                match_ru = {
                    "oily": "Жирная",
                    "dry": "Сухая",
                    "combination": "Комбинированная",
                    "sensitive": "Чувствительная",
                    "normal": "Нормальная",
                }.get(skin_type, skin_type)
                entry = next(
                    (m for m in skin_match if match_ru in m.get("type", "")), None
                )
                if entry:
                    skin_verdict = f"{entry['verdict']}: {entry['reason']}"

            result = {
                "structured_report": sanitized,
                "report_summary": sanitized.get("flash_verdict", ""),
                "report_pros": pros[:4] or ["Базовый уход"],
                "report_cons": cons[:4]
                or (
                    ["Нет критичных проблем"]
                    if scoring_result.final_score >= 5
                    else ["Слабая формула"]
                ),
                "report_skin_verdict": skin_verdict,
                "report_recommendations": sanitized.get("conclusion", ""),
            }
            logger.info(
                "Structured report generated. Score: %s, Findings: %d",
                scoring_result.final_score,
                len(findings),
            )
            return result

        except (json.JSONDecodeError, KeyError, Exception) as exc:
            logger.warning("Report generation failed (%s): %s", type(exc).__name__, exc)
            fb = _fallback_structured(scoring_result, skin_type)
            return {**fb, "structured_report": fb}

    # ── Cosmetic-bag report (PR-AC) ───────────────────────────────────────────

    @staticmethod
    async def generate_bag_report(
        overall_score: int,
        compatibility_score: int,
        skin_type_match: int,
        conflicts: list[str],
        synergies: list[str],
        missing_steps: list[str],
        concerns_addressed: list[str],
        concerns_missed: list[str],
        skin_type: str | None = None,
        is_pregnant: bool = False,
    ) -> str:
        """Cosmetic-bag-tailored AI conclusion (PR-AC).

        Builds on the same Groq+sanitize machinery as the per-product report,
        but composes a richer prompt that surfaces routine-level signals
        (missing steps, addressed/missed concerns, score deltas) rather than
        only conflicts and synergies. Falls back to a deterministic template
        when no Groq API key is configured, identical in spirit to
        ``generate_routine_report``.
        """
        if not settings.groq_api_keys_list:
            parts: list[str] = []
            if conflicts:
                parts.append(
                    f"Найдено конфликтов: {len(conflicts)} — разнесите средства "
                    "по времени или по дням."
                )
            else:
                parts.append("Конфликтов между средствами не обнаружено.")
            if synergies:
                parts.append(f"Удачные сочетания: {len(synergies)}.")
            if missing_steps:
                parts.append(
                    "Не хватает базовых шагов: " + ", ".join(missing_steps[:3]) + "."
                )
            if concerns_missed:
                parts.append(
                    "Не закрыты задачи: " + ", ".join(concerns_missed[:3]) + "."
                )
            return " ".join(parts)

        prompt = (
            "Сформируй короткий вывод о наборе уходовых средств (косметичка). "
            f"Тип кожи: {skin_type or 'не указан'}. "
            f"Беременность: {'да' if is_pregnant else 'нет'}.\n"
            f"Общая оценка: {overall_score}/100, совместимость: "
            f"{compatibility_score}/100, соответствие типу кожи: "
            f"{skin_type_match}/100.\n"
            f"Конфликты ({len(conflicts)}): "
            f"{', '.join(conflicts[:5]) if conflicts else 'нет'}.\n"
            f"Синергии ({len(synergies)}): "
            f"{', '.join(synergies[:5]) if synergies else 'нет'}.\n"
            f"Недостающие шаги: "
            f"{', '.join(missing_steps[:5]) if missing_steps else 'нет'}.\n"
            f"Закрытые задачи: "
            f"{', '.join(concerns_addressed) if concerns_addressed else 'нет'}.\n"
            f"Незакрытые задачи: "
            f"{', '.join(concerns_missed) if concerns_missed else 'нет'}.\n\n"
            "Напиши 3-4 предложения на русском: насколько сбалансирована "
            "рутина, что именно работает хорошо, что стоит изменить, и одно "
            "самое приоритетное действие. Без JSON, без списков, без "
            "эмодзи — только связный текст."
        )
        try:
            client = AsyncGroq(api_key=groq_manager.get_current_key())
            resp = await client.chat.completions.create(
                model=settings.GROQ_MODEL,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,
                max_tokens=400,
            )
            groq_manager.record_request()
            return _sanitize((resp.choices[0].message.content or "").strip())
        except Exception as exc:
            logger.warning("Cosmetic-bag report generation failed: %s", exc)
            if conflicts:
                return (
                    "Внимание: между средствами есть конфликты. "
                    "Разнесите их по времени или по дням и вернитесь к "
                    "анализу позже."
                )
            return (
                "Набор средств выглядит совместимым. "
                "Поддерживайте стабильный режим применения и SPF днём."
            )

    # ── Routine report (unchanged interface) ──────────────────────────────────

    @staticmethod
    async def generate_routine_report(
        conflicts: list,
        synergies: list,
        skin_type: str | None = None,
        is_pregnant: bool = False,
        strict_mode: bool = False,
    ) -> str:
        if not settings.groq_api_keys_list:
            if conflicts:
                return "Найдены конфликты компонентов. Рекомендуется разнести средства по времени."
            return "Составы совместимы. Хорошая синергия."

        prompt = (
            f"Оцени совместимость средств в уходе. Тип кожи: {skin_type or 'не указан'}.\n"
            f"Беременность: {'да' if is_pregnant else 'нет'}.\n"
            f"Конфликты: {', '.join(conflicts) if conflicts else 'нет'}.\n"
            f"Синергии: {', '.join(synergies) if synergies else 'нет'}.\n\n"
            "Напиши 2-3 предложения на русском: насколько безопасно и эффективно "
            "использовать эти средства вместе. Если есть конфликты — предупреди чётко. "
            "Только текст, без JSON."
        )
        try:
            client = AsyncGroq(api_key=groq_manager.get_current_key())
            resp = await client.chat.completions.create(
                model=settings.GROQ_MODEL,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,
                max_tokens=300,
            )
            groq_manager.record_request()
            return _sanitize(resp.choices[0].message.content.strip())
        except Exception as exc:
            logger.warning("Routine report generation failed: %s", exc)
            return (
                "Внимание: найдены конфликты между составами. Разнесите по времени."
                if conflicts
                else "Составы не конфликтуют между собой."
            )
