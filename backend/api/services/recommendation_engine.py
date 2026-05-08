from typing import List, Optional, Tuple

from backend.scoring.models import ScoringResult


class RecommendationEngine:
    @staticmethod
    def build_score_breakdown(scoring_result: ScoringResult) -> List[dict]:
        breakdown = [
            {
                "id": "safety",
                "title": "Безопасность",
                "score": scoring_result.safety_score,
                "impact": "positive" if scoring_result.safety_score >= 7 else "negative" if scoring_result.safety_score < 4 else "mixed",
                "summary": "Оценка риска раздражения, спорных и нежелательных компонентов.",
            },
            {
                "id": "efficacy",
                "title": "Эффективность",
                "score": scoring_result.efficacy_score,
                "impact": "positive" if scoring_result.efficacy_score >= 7 else "negative" if scoring_result.efficacy_score < 4 else "mixed",
                "summary": "Наличие рабочих активов и реальная полезность формулы.",
            },
            {
                "id": "quality",
                "title": "Качество базы",
                "score": scoring_result.quality_score,
                "impact": "positive" if scoring_result.quality_score >= 7 else "negative" if scoring_result.quality_score < 4 else "mixed",
                "summary": "Насколько база средства выглядит продуманной и сбалансированной.",
            },
        ]
        if scoring_result.product_fit_score is not None:
            breakdown.append(
                {
                    "id": "product_fit",
                    "title": "Соответствие типу средства",
                    "score": scoring_result.product_fit_score,
                    "impact": "positive" if scoring_result.product_fit_score >= 7 else "negative" if scoring_result.product_fit_score < 4 else "mixed",
                    "summary": "Соответствует ли формула задачам выбранного типа продукта.",
                }
            )
        return breakdown

    @staticmethod
    def build_next_steps(
        scoring_result: ScoringResult,
        product_type_name: str,
        is_pregnant: bool = False,
        strict_mode: bool = False,
        skin_type: Optional[str] = None,
    ) -> List[str]:
        steps: List[str] = []
        # Pregnancy restrictions are surfaced via ``ScoringResult.restrictions``
        # rather than baked into ``safety_flags``.  Fall back to ``is_pregnant``
        # alone when an older payload (without the restrictions block) is fed in.
        has_pregnancy_hits = bool(
            scoring_result.restrictions
            and scoring_result.restrictions.pregnancy
        )
        if is_pregnant and has_pregnancy_hits:
            steps.append("Исключите это средство из ухода на период беременности или лактации.")
        if scoring_result.conflicts_found:
            steps.append("Не сочетайте средство в один уход с конфликтующими активами; лучше разводить по времени суток.")
        if scoring_result.quality_score < 5:
            steps.append(f"Рассмотрите более сбалансированную формулу в категории '{product_type_name}' с меньшим числом спорных компонентов.")
        if strict_mode and scoring_result.top_concerns:
            steps.append("В строгом режиме лучше выбирать формулы с минимальным числом неизвестных ингредиентов и без отдушки.")
        if skin_type and scoring_result.personalization_score is not None and scoring_result.personalization_score < 5:
            steps.append(f"Для типа '{skin_type}' эта формула не оптимальна; ищите продукт с более точным попаданием под ваши задачи.")
        if not steps:
            steps.append("Средство можно использовать по назначению; следите за реакцией кожи и не перегружайте уход дублирующими активами.")
        return steps[:4]

    @staticmethod
    def build_alternative_blueprints(
        product_type_name: str,
        scoring_result: ScoringResult,
        is_pregnant: bool = False,
        strict_mode: bool = False,
        skin_type: Optional[str] = None,
    ) -> List[dict]:
        base_traits: List[str] = []
        if is_pregnant:
            base_traits.append("pregnancy-safe")
        if strict_mode:
            base_traits.append("fragrance-free")
            base_traits.append("low-risk formula")
        if skin_type:
            base_traits.append(f"for {skin_type}")

        suggestions: List[Tuple[str, str, List[str]]] = []

        if scoring_result.safety_score < 6:
            suggestions.append((
                f"Более безопасный {product_type_name.lower()}",
                "Текущая формула проседает по безопасности и требует более мягкой альтернативы.",
                base_traits + ["без спорных консервантов", "без агрессивной отдушки"],
            ))
        if scoring_result.efficacy_score < 6:
            suggestions.append((
                f"Более рабочий {product_type_name.lower()} с активами",
                "Средству не хватает выраженных активов в значимой концентрации.",
                base_traits + ["с доказанными активами", "без маркетинговой дозировки"],
            ))
        if scoring_result.product_fit_score is not None and scoring_result.product_fit_score < 6:
            suggestions.append((
                f"{product_type_name} с лучшим попаданием в задачу",
                "Формула недостаточно хорошо соответствует назначению выбранного типа средства.",
                base_traits + ["точное соответствие категории", "сбалансированная база"],
            ))

        if not suggestions:
            suggestions.append((
                f"Улучшенный {product_type_name.lower()} для ежедневного использования",
                "Текущая формула в целом неплохая, но можно найти еще более комфортный вариант.",
                base_traits + ["минималистичный состав", "хорошая переносимость"],
            ))

        return [
            {"title": title, "why": why, "traits": traits[:4]}
            for title, why, traits in suggestions[:3]
        ]

    @staticmethod
    def build_routine_actions(
        conflicts: List[str],
        synergies: List[str],
        is_pregnant: bool = False,
        strict_mode: bool = False,
    ) -> List[str]:
        actions: List[str] = []
        if conflicts:
            actions.append("Разнесите конфликтующие продукты по разным рутинам: утро/вечер или через день.")
        if any("Беременность" in item for item in conflicts) and is_pregnant:
            actions.append("Во время беременности исключите продукты с flagged-компонентами полностью, а не только разводите по времени.")
        if synergies:
            actions.append("Сохраняйте удачные сочетания в одной рутине только если кожа переносит их без раздражения.")
        if strict_mode and conflicts:
            actions.append("В строгом режиме лучше оставить в одной рутине только один сильный актив за раз.")
        if not actions:
            actions.append("Рутину можно использовать вместе; сохраняйте умеренную частоту и отслеживайте переносимость.")
        return actions[:4]
