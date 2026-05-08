"""
Cosmetic Bag Analysis API Routes
Provides comprehensive routine analysis with compatibility checking,
synergy detection, and personalized recommendations.
"""

import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

# FIX #18: Corrected import path — backend.db.session does not exist;
# the project-wide DB session factory lives in backend.core.db.
from backend.core.db import get_db
from backend.models.models import (
    CosmeticProduct,
    Ingredient,
    IngredientInteraction,
    ProductType,
    Routine,
    RoutineProduct,
    UserProfile,
)
from backend.scoring.safety_scorer import SafetyScorer
from backend.scoring.synergy_scorer import SynergyScorer

logger = logging.getLogger(__name__)
router = APIRouter()


# ============ Request/Response Models ============


class CosmeticBagItemInput(BaseModel):
    id: str
    name: str
    product_type: str
    ingredients: List[Dict[str, Any]] = Field(default_factory=list)
    time_of_day: str = "am"  # am, pm, both


class CosmeticBagAnalysisRequest(BaseModel):
    items: List[CosmeticBagItemInput]
    skin_type: Optional[str] = None
    concerns: List[str] = Field(default_factory=list)
    goal: Optional[str] = None
    is_pregnant: bool = False
    strict_mode: bool = False


class RoutineConflict(BaseModel):
    severity: str  # critical, warning, info
    products: List[str]
    reason: str
    recommendation: str


class RoutineSynergy(BaseModel):
    products: List[str]
    benefit: str
    mechanism: str


class MissingStep(BaseModel):
    step: str
    importance: str  # critical, recommended
    reason: str
    suggested_products: List[str]


class RoutineOrderEntry(BaseModel):
    product_id: str
    step: int
    wait_time: Optional[int] = None  # seconds


class WeeklyScheduleEntry(BaseModel):
    day: str
    am: List[str]
    pm: List[str]
    notes: Optional[str] = None


class IntroPhaseWeek(BaseModel):
    """One adaptation week for a single active group (PR-AB).

    ``frequency`` is how many evenings per week the active is applied,
    ``days`` is the localised day labels (Пн..Вс) chosen for that week.
    """

    week: int = Field(..., ge=1)
    frequency: int = Field(..., ge=0)
    days: List[str]
    advice: Optional[str] = None


class IntroPhase(BaseModel):
    """Multi-week ramp-up plan for a class of actives (PR-AB).

    Recommended for users introducing retinoids / AHAs / BHAs into a
    routine; surfaces a 3- or 4-week schedule starting at 1×/week and
    increasing tolerance gradually. Sensitive skin gets a 4-week ramp,
    everyone else gets the canonical 3-week ramp.
    """

    active: str
    products: List[str]
    weeks: List[IntroPhaseWeek]
    advice: str


class CosmeticBagAnalysisResponse(BaseModel):
    overall_score: int = Field(..., ge=0, le=100)
    compatibility_score: int = Field(..., ge=0, le=100)
    goal_coverage: int = Field(..., ge=0, le=100)

    conflicts: List[RoutineConflict]
    synergies: List[RoutineSynergy]
    missing_steps: List[MissingStep]

    routine_order: Dict[str, List[RoutineOrderEntry]]  # am, pm
    weekly_schedule: List[WeeklyScheduleEntry]
    intro_phase: List[IntroPhase] = Field(default_factory=list)

    skin_type_match: int = Field(..., ge=0, le=100)
    concerns_addressed: List[str]
    concerns_missed: List[str]

    ai_conclusion: Optional[str] = None
    recommendations: List[str]


# ============ Known Conflicts Database ============

KNOWN_CONFLICTS = [
    {
        "ingredients_a": ["retinol", "tretinoin", "adapalene", "tazarotene"],
        "ingredients_b": [
            "aha",
            "bha",
            "glycolic acid",
            "salicylic acid",
            "lactic acid",
            "mandelic acid",
        ],
        "severity": "warning",
        "reason": "Retinoids + Acids can cause irritation when used together",
        "recommendation": "Use acids in the morning, retinoids at night, or alternate days",
    },
    {
        "ingredients_a": ["vitamin c", "l-ascorbic acid", "ascorbic acid"],
        "ingredients_b": ["retinol", "tretinoin"],
        "severity": "warning",
        "reason": "Vitamin C (LAA) + Retinol can be irritating",
        "recommendation": "Use Vitamin C in AM, Retinol in PM",
    },
    {
        "ingredients_a": ["benzoyl peroxide"],
        "ingredients_b": ["retinol", "tretinoin", "tazarotene"],
        "severity": "warning",
        "reason": "Benzoyl Peroxide can deactivate retinoids",
        "recommendation": "Use at different times of day",
    },
    {
        "ingredients_a": ["copper peptide", "copper tripeptide", "ghk-cu"],
        "ingredients_b": ["vitamin c", "l-ascorbic acid", "ascorbic acid"],
        "severity": "warning",
        "reason": "Copper peptides may oxidize Vitamin C",
        "recommendation": "Use at different times or alternate days",
    },
    {
        "ingredients_a": ["niacinamide"],
        "ingredients_b": ["vitamin c", "l-ascorbic acid"],
        "severity": "info",
        "reason": "Old concern about Niacinamide + Vitamin C - actually fine at normal pH",
        "recommendation": "Safe to use together in modern formulations",
    },
]

KNOWN_SYNERGIES = [
    {
        "ingredients": ["vitamin c", "vitamin e", "ferulic acid"],
        "benefit": "Enhanced antioxidant protection",
        "mechanism": "Vitamin E regenerates Vitamin C, Ferulic acid stabilizes both",
    },
    {
        "ingredients": ["niacinamide", "zinc"],
        "benefit": "Improved sebum control and pore reduction",
        "mechanism": "Niacinamide regulates sebum, zinc has antimicrobial properties",
    },
    {
        "ingredients": ["retinol", "niacinamide"],
        "benefit": "Reduced retinol irritation",
        "mechanism": "Niacinamide strengthens barrier, making retinol more tolerable",
    },
    {
        "ingredients": ["hyaluronic acid", "ceramide", "cholesterol", "fatty acid"],
        "benefit": "Enhanced hydration and barrier repair",
        "mechanism": "HA provides hydration, ceramides seal it in",
    },
    {
        "ingredients": ["aha", "bha"],
        "benefit": "Comprehensive exfoliation",
        "mechanism": "AHA for surface, BHA for pores - use together or alternate",
    },
]

# ============ Routine Order Constants ============

ROUTINE_STEP_ORDER = {
    "cleanser": 1,
    "toner": 2,
    "essence": 3,
    "ampoule": 4,
    "serum": 5,
    "eye_cream": 6,
    "moisturizer": 7,
    "cream": 7,
    "oil": 8,
    "spf": 9,
    "mask": 10,
    "other": 99,
}

WAIT_TIMES = {
    ("toner", "serum"): 30,  # Let toner absorb
    ("serum", "moisturizer"): 60,  # Let active serums work
    ("bha", "moisturizer"): 120,  # BHA needs time
    ("aha", "moisturizer"): 120,  # AHA needs time
    ("retinol", "moisturizer"): 120,  # Retinol penetration
}


# ============ Analysis Functions ============


def extract_ingredient_names(ingredients: List[Dict]) -> List[str]:
    """Extract normalized ingredient names from product ingredients."""
    names = []
    for ing in ingredients:
        name = ing.get("name", "").lower()
        if name:
            names.append(name)
        # Also add english name if available
        eng_name = ing.get("englishName", "").lower()
        if eng_name and eng_name != name:
            names.append(eng_name)
    return names


def check_conflicts(items: List[CosmeticBagItemInput]) -> List[RoutineConflict]:
    """Check for ingredient conflicts between products."""
    conflicts = []

    # Build product -> ingredients mapping
    product_ingredients = {}
    for item in items:
        product_ingredients[item.id] = extract_ingredient_names(item.ingredients)

    # Check each pair of products
    for i, item1 in enumerate(items):
        for item2 in items[i + 1 :]:
            ing1_set = set(product_ingredients[item1.id])
            ing2_set = set(product_ingredients[item2.id])

            # Check known conflicts
            for conflict in KNOWN_CONFLICTS:
                set_a = set(conflict["ingredients_a"])
                set_b = set(conflict["ingredients_b"])

                # Check if product1 has group A and product2 has group B
                has_a_in_1 = any(a in ing for a in set_a for ing in ing1_set)
                has_b_in_2 = any(b in ing for b in set_b for ing in ing2_set)

                # Check reverse: product1 has B and product2 has A
                has_b_in_1 = any(b in ing for b in set_b for ing in ing1_set)
                has_a_in_2 = any(a in ing for a in set_a for ing in ing2_set)

                if (has_a_in_1 and has_b_in_2) or (has_b_in_1 and has_a_in_2):
                    conflicts.append(
                        RoutineConflict(
                            severity=conflict["severity"],
                            products=[item1.name, item2.name],
                            reason=conflict["reason"],
                            recommendation=conflict["recommendation"],
                        )
                    )

    return conflicts


def check_synergies(items: List[CosmeticBagItemInput]) -> List[RoutineSynergy]:
    """Check for beneficial ingredient combinations."""
    synergies = []

    # Collect all ingredients from all products
    all_ingredients = set()
    product_ingredient_map = {}
    for item in items:
        ingredients = extract_ingredient_names(item.ingredients)
        product_ingredient_map[item.id] = ingredients
        all_ingredients.update(ingredients)

    # Check for known synergies
    for synergy in KNOWN_SYNERGIES:
        synergy_ingredients = set(synergy["ingredients"])

        # Check if any products contain these ingredients
        matching_products = []
        matched_ingredients = set()

        for item in items:
            item_ings = set(product_ingredient_map[item.id])
            matches = synergy_ingredients & item_ings
            if matches:
                matching_products.append(item.name)
                matched_ingredients.update(matches)

        # If we have matches from multiple products and enough ingredients
        if len(matching_products) >= 2 and len(matched_ingredients) >= 2:
            synergies.append(
                RoutineSynergy(
                    products=matching_products,
                    benefit=synergy["benefit"],
                    mechanism=synergy["mechanism"],
                )
            )

    return synergies


def check_missing_steps(
    items: List[CosmeticBagItemInput], skin_type: Optional[str]
) -> List[MissingStep]:
    """Check for missing essential routine steps."""
    missing = []

    # Get present product types
    present_types = set(item.product_type.lower() for item in items)

    # AM requirements
    am_items = [i for i in items if i.time_of_day in ("am", "both")]
    pm_items = [i for i in items if i.time_of_day in ("pm", "both")]

    # Check cleanser
    if "cleanser" not in present_types:
        missing.append(
            MissingStep(
                step="Очищение",
                importance="critical",
                reason="Базовый шаг для удаления загрязнений",
                suggested_products=["Gentle cleanser", "Micellar water"],
            )
        )

    # Check SPF for AM
    am_types = set(i.product_type.lower() for i in am_items)
    if "spf" not in am_types and "sunscreen" not in am_types:
        missing.append(
            MissingStep(
                step="SPF защита (утро)",
                importance="critical",
                reason="Защита от UV-излучения необходима каждый день",
                suggested_products=["SPF 30+ moisturizer", "Mineral sunscreen"],
            )
        )

    # Check moisturizer for dry/sensitive skin
    if skin_type in ("dry", "sensitive"):
        if "cream" not in present_types and "moisturizer" not in present_types:
            missing.append(
                MissingStep(
                    step="Увлажняющий крем",
                    importance="critical" if skin_type == "dry" else "recommended",
                    reason=f"{'Критично' if skin_type == 'dry' else 'Важно'} для {skin_type} кожи",
                    suggested_products=[
                        "Ceramide cream",
                        "Hyaluronic acid moisturizer",
                    ],
                )
            )

    # Check treatment product for specific concerns
    treatment_types = {"serum", "ampoule", "essence"}
    if not present_types & treatment_types:
        missing.append(
            MissingStep(
                step="Лечебная сыворотка",
                importance="recommended",
                reason="Активные ингредиенты для целевого ухода",
                suggested_products=["Niacinamide serum", "Hyaluronic acid serum"],
            )
        )

    return missing


def calculate_routine_order(
    items: List[CosmeticBagItemInput],
) -> Dict[str, List[RoutineOrderEntry]]:
    """Calculate optimal product application order with wait times."""
    result = {"am": [], "pm": []}

    for time_key in ["am", "pm"]:
        # Filter items for this time of day
        if time_key == "am":
            time_items = [i for i in items if i.time_of_day in ("am", "both")]
        else:
            time_items = [i for i in items if i.time_of_day in ("pm", "both")]

        # Sort by routine order
        sorted_items = sorted(
            time_items, key=lambda x: ROUTINE_STEP_ORDER.get(x.product_type.lower(), 99)
        )

        # Build order entries with wait times
        for idx, item in enumerate(sorted_items):
            wait_time = None
            if idx < len(sorted_items) - 1:
                next_type = sorted_items[idx + 1].product_type.lower()
                current_type = item.product_type.lower()

                # Check for specific wait times
                wait_key = (current_type, next_type)
                if wait_key in WAIT_TIMES:
                    wait_time = WAIT_TIMES[wait_key]

            result[time_key].append(
                RoutineOrderEntry(product_id=item.id, step=idx + 1, wait_time=wait_time)
            )

    return result


# PR-AB: shared active-class detector used by both the weekly schedule
# (persona-aware throttling) and the intro-phase generator. Substring match
# is intentional for parity with the rest of the module — see PR-AA notes
# for the substring-vs-word-boundary trade-off.
_RETINOID_KEYS: tuple[str, ...] = (
    "retinol",
    "retinal",
    "retinaldehyde",
    "retinyl",
    "retinoid",
    "tretinoin",
    "adapalene",
    "tazarotene",
)
_AHA_KEYS: tuple[str, ...] = (
    "glycolic acid",
    "lactic acid",
    "mandelic acid",
    "malic acid",
    "tartaric acid",
    " aha",
)
_BHA_KEYS: tuple[str, ...] = (
    "salicylic acid",
    "betaine salicylate",
    " bha",
)


def _product_has_any(item: CosmeticBagItemInput, keys: tuple[str, ...]) -> bool:
    """Return True if any ingredient name contains one of the active keys."""
    return any(
        any(k in (ing.get("name", "") or "").lower() for k in keys)
        for ing in item.ingredients
    )


def generate_weekly_schedule(
    items: List[CosmeticBagItemInput],
    skin_type: Optional[str] = None,
    concerns: Optional[List[str]] = None,
) -> List[WeeklyScheduleEntry]:
    """Generate recommended weekly usage schedule.

    Persona-aware (PR-AB): for ``skin_type == "sensitive"`` actives are
    throttled to fixed evenings (retinoid Tue/Sat, acids Wed/Sun) instead
    of the standard even/odd alternation, leaving the rest of the week
    barrier-only. ``concerns`` is currently used to surface morning
    advice on the schedule entries (e.g. anti-aging → antioxidant
    reminder, acne → SPF reminder) without altering product placement.
    """
    days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]
    schedule: List[WeeklyScheduleEntry] = []
    concerns_lc = {c.lower() for c in (concerns or [])}
    is_sensitive = (skin_type or "").lower() == "sensitive"

    am_products = [i for i in items if i.time_of_day in ("am", "both")]
    pm_products = [i for i in items if i.time_of_day in ("pm", "both")]

    has_acids = any(
        _product_has_any(p, _AHA_KEYS) or _product_has_any(p, _BHA_KEYS)
        for p in pm_products
    )
    has_retinol = any(_product_has_any(p, _RETINOID_KEYS) for p in pm_products)

    # Sensitive skin: fixed-day throttling so actives never share an
    # evening and barrier-only nights are guaranteed in between.
    sensitive_retinoid_days = {1, 5}  # Вт, Сб
    sensitive_acid_days = {2, 6}  # Ср, Вс

    am_concern_note: Optional[str] = None
    if "aging" in concerns_lc:
        am_concern_note = "Утро: антиоксидант (vit. C / феруловая) под SPF"
    elif "acne" in concerns_lc:
        am_concern_note = "Утро: ниацинамид + SPF; не пропускать SPF"
    elif "hydration" in concerns_lc:
        am_concern_note = "Утро: многослойное увлажнение (HA + крем)"

    for day_idx, day in enumerate(days):
        am_names = [p.name for p in am_products]
        pm_names = [p.name for p in pm_products]
        evening_note: Optional[str] = None

        if is_sensitive and (has_acids or has_retinol):
            allow_retinoid = day_idx in sensitive_retinoid_days and has_retinol
            allow_acid = day_idx in sensitive_acid_days and has_acids
            pm_names = [
                p.name
                for p in pm_products
                if (
                    (not _product_has_any(p, _RETINOID_KEYS) or allow_retinoid)
                    and (
                        not (
                            _product_has_any(p, _AHA_KEYS)
                            or _product_has_any(p, _BHA_KEYS)
                        )
                        or allow_acid
                    )
                )
            ]
            if allow_retinoid:
                evening_note = "Вечер: ретиноид (чувствительная кожа — 2×/нед)"
            elif allow_acid:
                evening_note = "Вечер: кислоты (чувствительная кожа — 2×/нед)"
            else:
                evening_note = "Вечер: без активов — восстановление барьера"
        elif has_acids and has_retinol:
            if day_idx % 2 == 0:  # Even days
                pm_names = [
                    p.name
                    for p in pm_products
                    if not _product_has_any(p, _RETINOID_KEYS)
                ]
                evening_note = "Вечер: без ретинола (чередование)"
            else:
                pm_names = [
                    p.name
                    for p in pm_products
                    if not (
                        _product_has_any(p, _AHA_KEYS)
                        or _product_has_any(p, _BHA_KEYS)
                    )
                ]
                evening_note = "Вечер: без кислот (чередование)"

        notes_parts = [n for n in (am_concern_note, evening_note) if n]
        notes = " · ".join(notes_parts) if notes_parts else None

        schedule.append(
            WeeklyScheduleEntry(day=day, am=am_names, pm=pm_names, notes=notes)
        )

    return schedule


# PR-AB: weekly day labels for the intro-phase ramp-up — chosen so that
# week 1 lands on Saturday (skin has the weekend to recover before any
# Monday-morning meetings/photos), and weeks 2–3 add evenly-spaced days.
_INTRO_DAYS_3WK: Dict[int, List[str]] = {
    1: ["Сб"],
    2: ["Вт", "Сб"],
    3: ["Пн", "Ср", "Сб"],
}
# Sensitive skin gets a 4-week ramp: 1×, 1×, 2×, 3×.
_INTRO_DAYS_4WK: Dict[int, List[str]] = {
    1: ["Сб"],
    2: ["Сб"],
    3: ["Вт", "Сб"],
    4: ["Пн", "Ср", "Сб"],
}


def generate_intro_phase(
    items: List[CosmeticBagItemInput],
    skin_type: Optional[str] = None,
) -> List[IntroPhase]:
    """Build adaptation-phase plans for new actives in the routine (PR-AB).

    For each detected class of actives present in PM products
    (retinoid / AHA / BHA) we emit a multi-week ramp-up. Sensitive skin
    gets a 4-week plan, everyone else a 3-week plan. Empty list when no
    actives are detected.
    """
    pm_products = [i for i in items if i.time_of_day in ("pm", "both")]
    is_sensitive = (skin_type or "").lower() == "sensitive"
    days_by_week = _INTRO_DAYS_4WK if is_sensitive else _INTRO_DAYS_3WK
    week_count = len(days_by_week)

    groups: List[tuple[str, str, str, tuple[str, ...]]] = [
        (
            "retinoid",
            "Ретиноид",
            "После применения — увлажняющий крем; SPF утром обязателен.",
            _RETINOID_KEYS,
        ),
        (
            "aha",
            "AHA-кислоты",
            "Не сочетать с ретиноидом в один вечер; SPF утром обязателен.",
            _AHA_KEYS,
        ),
        (
            "bha",
            "BHA-кислоты",
            "Точечно или на всё лицо — по переносимости; SPF утром обязателен.",
            _BHA_KEYS,
        ),
    ]

    phases: List[IntroPhase] = []
    for _, label, advice, keys in groups:
        carriers = [p for p in pm_products if _product_has_any(p, keys)]
        if not carriers:
            continue

        weeks: List[IntroPhaseWeek] = []
        for w in range(1, week_count + 1):
            day_labels = days_by_week[w]
            weeks.append(
                IntroPhaseWeek(
                    week=w,
                    frequency=len(day_labels),
                    days=day_labels,
                    advice=(
                        "Чувствительная кожа — две недели по 1×, затем "
                        "увеличиваем"
                        if is_sensitive and w <= 2
                        else None
                    ),
                )
            )

        phases.append(
            IntroPhase(
                active=label,
                products=[p.name for p in carriers],
                weeks=weeks,
                advice=advice,
            )
        )

    return phases


def calculate_skin_type_match(
    items: List[CosmeticBagItemInput], skin_type: Optional[str]
) -> int:
    """Calculate how well routine matches skin type (0-100)."""
    if not skin_type:
        return 50  # Neutral if no profile

    score = 50
    all_ingredients = []
    for item in items:
        all_ingredients.extend(extract_ingredient_names(item.ingredients))

    all_ing_text = " ".join(all_ingredients)

    # Skin type specific adjustments
    if skin_type == "oily":
        # Good for oily: niacinamide, zinc, BHA, gel formulas
        if any(i in all_ing_text for i in ["niacinamide", "zinc", "salicylic"]):
            score += 20
        # Bad for oily: heavy oils, petrolatum, heavy silicones
        if any(i in all_ing_text for i in ["petrolatum", "mineral oil", "lanolin"]):
            score -= 15

    elif skin_type == "dry":
        # Good for dry: ceramides, hyaluronic acid, oils, glycerin
        if any(
            i in all_ing_text
            for i in ["ceramide", "hyaluronic", "glycerin", "squalane"]
        ):
            score += 20
        # Bad for dry: high alcohol, harsh sulfates
        if "alcohol denat" in all_ing_text or "sodium lauryl sulfate" in all_ing_text:
            score -= 15

    elif skin_type == "sensitive":
        # Good for sensitive: centella, allantoin, minimal fragrance
        if any(i in all_ing_text for i in ["centella", "allantoin", "madecassoside"]):
            score += 20
        # Bad for sensitive: fragrance, essential oils, high actives
        if any(
            i in all_ing_text
            for i in ["fragrance", "parfum", "essential oil", "eucalyptus"]
        ):
            score -= 20

    elif skin_type == "combination":
        # Good for combo: balanced formulas, niacinamide, light textures
        if "niacinamide" in all_ing_text:
            score += 15

    return max(0, min(100, score))


def calculate_compatibility_score(
    conflicts: List[RoutineConflict], synergies: List[RoutineSynergy]
) -> int:
    """Calculate overall compatibility score (0-100)."""
    score = 70  # Base score

    # Adjust for conflicts
    for conflict in conflicts:
        if conflict.severity == "critical":
            score -= 20
        elif conflict.severity == "warning":
            score -= 10
        else:
            score -= 5

    # Boost for synergies
    score += len(synergies) * 10

    return max(0, min(100, score))


def generate_recommendations(
    conflicts: List[RoutineConflict],
    synergies: List[RoutineSynergy],
    missing_steps: List[MissingStep],
    concerns: List[str],
) -> List[str]:
    """Generate actionable recommendations."""
    recs = []

    # Conflict-based recommendations
    for conflict in conflicts:
        recs.append(f"⚠️ {conflict.recommendation}")

    # Synergy-based recommendations
    for synergy in synergies:
        recs.append(f"✨ Хорошая комбинация: {synergy.benefit}")

    # Missing step recommendations
    for step in missing_steps:
        if step.importance == "critical":
            recs.append(f"❗ Добавьте: {step.step} — {step.reason}")
        else:
            recs.append(f"💡 Рекомендуется: {step.step}")

    # Concern-based recommendations
    if "acne" in concerns:
        recs.append(
            "🎯 Для борьбы с акне: используйте BHA по вечерам, никогда не пропускайте SPF"
        )
    if "aging" in concerns:
        recs.append("🎯 Антивозрастной уход: ретинол вечером, антиоксиданты утром")
    if "hydration" in concerns:
        recs.append("🎯 Увлажнение: многослойное нанесение (7-skin method)")

    return recs


# ============ API Endpoints ============


@router.post("/analyze", response_model=CosmeticBagAnalysisResponse)
async def analyze_cosmetic_bag(
    request: CosmeticBagAnalysisRequest, db: AsyncSession = Depends(get_db)
) -> CosmeticBagAnalysisResponse:
    """
    Analyze cosmetic bag routine for conflicts, synergies, and optimization.
    """
    try:
        logger.info(f"Analyzing cosmetic bag with {len(request.items)} items")

        # 1. Check for conflicts
        conflicts = check_conflicts(request.items)

        # 2. Check for synergies
        synergies = check_synergies(request.items)

        # 3. Check for missing steps
        missing_steps = check_missing_steps(request.items, request.skin_type)

        # 4. Calculate routine order
        routine_order = calculate_routine_order(request.items)

        # 5. Generate weekly schedule (PR-AB: persona-aware throttling
        #    for sensitive skin + concern-driven AM advice).
        weekly_schedule = generate_weekly_schedule(
            request.items,
            skin_type=request.skin_type,
            concerns=request.concerns,
        )

        # 5b. Adaptation ramp-up plan for retinoid / AHA / BHA actives
        #     present in PM products (PR-AB).
        intro_phase = generate_intro_phase(
            request.items, skin_type=request.skin_type
        )

        # 6. Calculate scores
        compatibility_score = calculate_compatibility_score(conflicts, synergies)
        skin_type_match = calculate_skin_type_match(request.items, request.skin_type)

        # Overall score is weighted average
        overall_score = int(
            compatibility_score * 0.4
            + skin_type_match * 0.3
            + (100 - len(missing_steps) * 15) * 0.3
        )

        # 7. Check concerns
        concerns_addressed = []
        concerns_missed = []
        for concern in request.concerns:
            # Simple keyword matching (would be more sophisticated in production)
            all_ingredients = " ".join(
                [
                    ing.get("name", "").lower()
                    for item in request.items
                    for ing in item.ingredients
                ]
            )

            concern_keywords = {
                "acne": ["salicylic", "benzoyl", "niacinamide", "tea tree"],
                "aging": ["retinol", "peptide", "vitamin c", "antioxidant"],
                "hydration": ["hyaluronic", "glycerin", "ceramide"],
                "brightening": ["vitamin c", "niacinamide", "arbutin"],
            }

            keywords = concern_keywords.get(concern.lower(), [])
            if any(kw in all_ingredients for kw in keywords):
                concerns_addressed.append(concern)
            else:
                concerns_missed.append(concern)

        # 8. Generate recommendations
        recommendations = generate_recommendations(
            conflicts, synergies, missing_steps, request.concerns
        )

        return CosmeticBagAnalysisResponse(
            overall_score=max(0, min(100, overall_score)),
            compatibility_score=compatibility_score,
            goal_coverage=len(concerns_addressed) * 20 if request.concerns else 50,
            conflicts=conflicts,
            synergies=synergies,
            missing_steps=missing_steps,
            routine_order=routine_order,
            weekly_schedule=weekly_schedule,
            intro_phase=intro_phase,
            skin_type_match=skin_type_match,
            concerns_addressed=concerns_addressed,
            concerns_missed=concerns_missed,
            recommendations=recommendations[:8],  # Limit to top 8
            ai_conclusion=None,  # Can be populated with LLM analysis
        )

    except Exception as e:
        logger.error(f"Error analyzing cosmetic bag: {e}")
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")
