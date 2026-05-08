import logging
from typing import List, Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.models.models import Ingredient, ProductType, ScoringWeight
from backend.parser.models import ParsedIngredient
from backend.scoring.efficacy_scorer import EfficacyScorer
from backend.scoring.models import ScoringResult
from backend.scoring.personalization_scorer import PersonalizationScorer
from backend.scoring.product_intent_scorer import ProductIntentScorer
from backend.scoring.quality_scorer import QualityScorer
from backend.scoring.restrictions import RestrictionsScorer
from backend.scoring.safety_scorer import SafetyScorer
from backend.scoring.synergy_scorer import SynergyScorer

logger = logging.getLogger(__name__)


class ScoringEngine:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def calculate(
        self,
        ingredients: List[ParsedIngredient],
        product_type_id: int,
        skin_type: Optional[str] = None,
        is_pregnant: bool = False,
        strict_mode: bool = False,
        sensitivity: str = "low",
        concerns: Optional[List[str]] = None,
        allergies: Optional[List[str]] = None,
    ) -> ScoringResult:
        logger.info(f"Starting Scoring Engine for product type: {product_type_id}")

        # 1. Fetch Product Type & Weights
        product_type = None
        weights = None

        if product_type_id:
            pt_stmt = select(ProductType).where(ProductType.id == product_type_id)
            pt_res = await self.session.execute(pt_stmt)
            product_type = pt_res.scalar_one_or_none()

            if product_type:
                w_stmt = select(ScoringWeight).where(
                    ScoringWeight.product_type_id == product_type_id
                )
                w_res = await self.session.execute(w_stmt)
                weights = w_res.scalar_one_or_none()

        # Fallback weights if missing
        if not weights:

            class DummyWeights:
                safety_weight = 0.5
                efficacy_weight = 0.3
                quality_weight = 0.2
                synergy_weight = 1.0  # acts as a direct multiplier for modifier

            weights = DummyWeights()

        category_name = product_type.category.value if product_type else "face_care"

        # 2. Pre-fetch identified Ingredients from DB for deep analysis (Safety, Quality, Comedogenicity)
        ing_ids = [p.ingredient_id for p in ingredients if p.ingredient_id]
        ing_db_map = {}
        ing_data_map = {}  # For comedogenicity and other data
        if ing_ids:
            ing_stmt = select(Ingredient).where(Ingredient.id.in_(ing_ids))
            ing_res = await self.session.execute(ing_stmt)
            for db_ing in ing_res.scalars().all():
                ing_db_map[db_ing.id] = db_ing
                ing_data_map[db_ing.id] = {
                    "comedogenicity": db_ing.comedogenicity,
                    "irritancy_score": db_ing.irritancy_score,
                    "safety_score": db_ing.safety_score,
                    "eu_status": db_ing.eu_status.value if db_ing.eu_status else None,
                }

        # 3. Run individual Scorers
        # ``is_pregnant`` is intentionally not passed: pregnancy hits no longer
        # affect the formula's safety score — they are surfaced via the
        # restrictions block computed below.
        safety_score, safety_flags, safety_concerns = SafetyScorer.calculate(
            ingredients, ing_db_map, strict_mode=strict_mode
        )
        efficacy_score, key_actives, positive_highlights1 = EfficacyScorer.calculate(
            ingredients, category_name, product_type_id=product_type_id
        )
        quality_score, quality_ops = QualityScorer.calculate(ingredients, ing_db_map)
        synergy_modifier, synergies, conflicts = await SynergyScorer.calculate(
            self.session, ingredients
        )
        product_fit_score, fit_positives, fit_concerns = ProductIntentScorer.calculate(
            ingredients, product_type_id=product_type_id, strict_mode=strict_mode
        )

        personalization_score = None
        positive_highlights2 = []
        personalization_warnings = []
        if skin_type:
            # ``allergies`` is intentionally not used to penalise the score —
            # see the restrictions block below.  We still pass ``concerns`` so
            # the personalisation scorer can boost actives that target them.
            personalization_score, positive_highlights2, personalization_warnings = (
                PersonalizationScorer.calculate(
                    ingredients,
                    skin_type,
                    sensitivity=sensitivity,
                    concerns=(concerns or []) + safety_concerns,
                    ingredient_data=ing_data_map,
                )
            )

        # 3b. Personal-context restrictions (pregnancy / allergies)
        # These are user-specific and intentionally excluded from the numeric
        # score so the same product produces consistent intrinsic scores
        # across users.  The UI is expected to render this block prominently
        # whenever it is non-empty.
        restrictions = RestrictionsScorer.detect(
            ingredients,
            ing_db_map,
            is_pregnant=is_pregnant,
            allergies=allergies,
        )

        # ── Marketing dose detection ────────────────────────────────────────
        # Collect ingredients in trace tier — они присутствуют лишь номинально
        # (позиция 31+ или явная концентрация <0.1%).
        marketing_ingredients: list[str] = [
            ping.raw_text
            for ping in ingredients
            if ping.concentration_tier.value == "trace"
        ]
        marketing_dose_count = len(marketing_ingredients)

        # Join highlights and warnings
        all_highlights = list(
            set(positive_highlights1 + positive_highlights2 + fit_positives)
        )
        top_positive = all_highlights[:5]

        # Include comedogenicity warnings in concerns
        all_warnings = list(dict.fromkeys(personalization_warnings))[:5]
        top_concerns = list(
            dict.fromkeys(
                all_warnings + (concerns or []) + safety_concerns + fit_concerns
            )
        )[:5]

        # 4. Final Aggregation
        # Weighted base score
        base_score = (
            (safety_score * weights.safety_weight)
            + (efficacy_score * weights.efficacy_weight)
            + (quality_score * weights.quality_weight)
        )
        # Product-fit makes scoring product-specific (serum vs cleanser vs sunscreen, etc.).
        base_score = (base_score * 0.85) + (product_fit_score * 0.15)

        # Apply synergy modifier
        # To avoid breaking the 0-10 bounds with huge modifiers:
        strict_synergy_multiplier = (
            1.15 if strict_mode and synergy_modifier < 0 else 1.0
        )
        final = base_score + (
            synergy_modifier * weights.synergy_weight * strict_synergy_multiplier
        )
        final_clamped = max(0.0, min(10.0, final))

        # Build Response
        result = ScoringResult(
            final_score=round(final_clamped, 2),
            safety_score=safety_score,
            efficacy_score=efficacy_score,
            quality_score=quality_score,
            synergy_modifier=synergy_modifier,
            personalization_score=personalization_score,
            product_fit_score=product_fit_score,
            safety_flags=safety_flags,
            key_actives_found=key_actives,
            quality_observations=quality_ops,
            synergies_found=synergies,
            conflicts_found=conflicts,
            top_positive_ingredients=top_positive,
            top_concerns=top_concerns,
            product_fit_observations=fit_concerns,
            comedogenicity_warnings=personalization_warnings,
            marketing_ingredients=marketing_ingredients,
            marketing_dose_count=marketing_dose_count,
            restrictions=restrictions,
        )

        logger.info(f"Scoring Complete. Final Score: {result.final_score}")
        return result
