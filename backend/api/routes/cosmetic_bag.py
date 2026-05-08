"""
Cosmetic Bag Analysis API Routes
Provides comprehensive routine analysis with compatibility checking,
synergy detection, and personalized recommendations.
"""

import logging
import re
from typing import Any, Dict, List, Literal, Optional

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


class DuplicateActive(BaseModel):
    """One active ingredient that appears in two or more products of the
    same product category (PR-AA).

    ``severity`` is ``warning`` only when at least two products carry an
    explicit ≥5% concentration label — a strong signal of actual
    over-application; otherwise it falls back to ``info`` so we don't cry
    wolf about trace-amount marketing claims.
    """

    name: str
    category: str
    count: int
    products: List[str]
    severity: Literal["warning", "info"] = "info"
    reason: str


class CosmeticBagAnalysisResponse(BaseModel):
    overall_score: int = Field(..., ge=0, le=100)
    compatibility_score: int = Field(..., ge=0, le=100)
    goal_coverage: int = Field(..., ge=0, le=100)

    conflicts: List[RoutineConflict]
    synergies: List[RoutineSynergy]
    missing_steps: List[MissingStep]
    duplicate_actives: List[DuplicateActive] = Field(default_factory=list)

    routine_order: Dict[str, List[RoutineOrderEntry]]  # am, pm
    weekly_schedule: List[WeeklyScheduleEntry]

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


# Canonical actives we care about for the duplicate-active detector
# (PR-AA).  The test is substring-based so e.g. ``salicylic acid`` will
# match ``salicylic acid (and) butylene glycol``; trace-isolated tokens
# like ``vitamin c`` deliberately appear as standalone keys so a product
# whose label only says "Vitamin C serum" still hits the detector.
_ACTIVE_INGREDIENTS: tuple[str, ...] = (
    "niacinamide",
    "retinol",
    "retinoid",
    "retinal",
    "retinaldehyde",
    "tretinoin",
    "adapalene",
    "bakuchiol",
    "salicylic acid",
    "glycolic acid",
    "lactic acid",
    "mandelic acid",
    "ascorbic acid",
    "vitamin c",
    "tetrahexyldecyl ascorbate",
    "ascorbyl glucoside",
    "azelaic acid",
    "benzoyl peroxide",
    "alpha arbutin",
    "arbutin",
    "kojic acid",
    "hydroquinone",
    "tranexamic acid",
)

_PCT_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*%")


def _parse_concentration_pct(raw: Any) -> Optional[float]:
    """Best-effort parse of a free-text concentration like ``5%`` /
    ``5,0%`` / ``up to 2%``.  Returns ``None`` when no percent token is
    present (the field is also ``None`` for trace amounts the parser
    couldn't quantify).
    """

    if raw is None:
        return None
    text = str(raw)
    match = _PCT_RE.search(text)
    if not match:
        return None
    try:
        return float(match.group(1).replace(",", "."))
    except ValueError:
        return None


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


def check_duplicate_actives(
    items: List[CosmeticBagItemInput],
) -> List[DuplicateActive]:
    """Flag products of the same category that share an active ingredient.

    Two serums both pushing niacinamide, or two creams both relying on
    retinol, are a classic over-application footgun — the user is
    doubling exposure to the same active without realising it.  We escalate
    a duplicate to ``warning`` only when at least two of the involved
    products carry an explicit ≥5% concentration label, otherwise we keep
    it ``info`` so trace-amount marketing claims don't generate noise.

    Pairing is per-category (lower-cased ``product_type``) so a serum +
    cream both containing niacinamide is *not* flagged — that's the
    intended layered routine, not a duplicate.
    """

    by_category: Dict[str, List[CosmeticBagItemInput]] = {}
    for item in items:
        by_category.setdefault(item.product_type.lower(), []).append(item)

    duplicates: List[DuplicateActive] = []

    for category, group in by_category.items():
        if len(group) < 2:
            continue

        # active -> [(item, parsed_pct_or_None), ...]
        active_to_hits: Dict[str, List[tuple[CosmeticBagItemInput, Optional[float]]]] = {}
        for it in group:
            seen_in_item: Dict[str, Optional[float]] = {}
            for ing in it.ingredients:
                name = (ing.get("name") or "").lower()
                eng = (ing.get("englishName") or "").lower()
                pct = _parse_concentration_pct(ing.get("concentration"))
                for canonical in _ACTIVE_INGREDIENTS:
                    if canonical in name or canonical in eng:
                        existing = seen_in_item.get(canonical)
                        if existing is None or (pct is not None and (existing is None or pct > existing)):
                            seen_in_item[canonical] = pct
            for canonical, pct in seen_in_item.items():
                active_to_hits.setdefault(canonical, []).append((it, pct))

        for active, hits in sorted(active_to_hits.items()):
            if len(hits) < 2:
                continue
            high_pct_count = sum(1 for _, p in hits if p is not None and p >= 5.0)
            severity: Literal["warning", "info"] = (
                "warning" if high_pct_count >= 2 else "info"
            )
            if severity == "warning":
                reason = (
                    f"«{active}» — {high_pct_count} продукта категории «{category}» "
                    f"с явной концентрацией ≥5% — возможна передозировка."
                )
            else:
                reason = (
                    f"«{active}» присутствует в {len(hits)} продуктах категории "
                    f"«{category}». Проверьте этикетки на предмет фактической "
                    "концентрации."
                )
            duplicates.append(
                DuplicateActive(
                    name=active,
                    category=category,
                    count=len(hits),
                    products=[it.name for it, _ in hits],
                    severity=severity,
                    reason=reason,
                )
            )

    return duplicates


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


def generate_weekly_schedule(
    items: List[CosmeticBagItemInput],
) -> List[WeeklyScheduleEntry]:
    """Generate recommended weekly usage schedule."""
    days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]
    schedule = []

    # Separate AM and PM products
    am_products = [i for i in items if i.time_of_day in ("am", "both")]
    pm_products = [i for i in items if i.time_of_day in ("pm", "both")]

    # Check for actives that need rotation
    has_acids = any(
        any("acid" in ing.get("name", "").lower() for ing in item.ingredients)
        for item in pm_products
    )
    has_retinol = any(
        any(
            r in ing.get("name", "").lower()
            for r in ["retinol", "retinoid", "tretinoin"]
        )
        for item in pm_products
    )

    for day_idx, day in enumerate(days):
        am_names = [p.name for p in am_products]
        pm_names = [p.name for p in pm_products]

        notes = None

        # Rotation logic for actives
        if has_acids and has_retinol:
            if day_idx % 2 == 0:  # Even days
                pm_names = [
                    p.name
                    for p in pm_products
                    if not any(
                        r in ing.get("name", "").lower()
                        for r in ["retinol", "retinoid", "tretinoin"]
                        for ing in p.ingredients
                    )
                ]
                notes = "Вечер: без ретинола (чередование)"
            else:
                pm_names = [
                    p.name
                    for p in pm_products
                    if not any(
                        "acid" in ing.get("name", "").lower() for ing in p.ingredients
                    )
                ]
                notes = "Вечер: без кислот (чередование)"

        schedule.append(
            WeeklyScheduleEntry(day=day, am=am_names, pm=pm_names, notes=notes)
        )

    return schedule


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

        # 3b. Detect duplicated actives across same-category products (PR-AA)
        duplicate_actives = check_duplicate_actives(request.items)

        # 4. Calculate routine order
        routine_order = calculate_routine_order(request.items)

        # 5. Generate weekly schedule
        weekly_schedule = generate_weekly_schedule(request.items)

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
            duplicate_actives=duplicate_actives,
            routine_order=routine_order,
            weekly_schedule=weekly_schedule,
            skin_type_match=skin_type_match,
            concerns_addressed=concerns_addressed,
            concerns_missed=concerns_missed,
            recommendations=recommendations[:8],  # Limit to top 8
            ai_conclusion=None,  # Can be populated with LLM analysis
        )

    except Exception as e:
        logger.error(f"Error analyzing cosmetic bag: {e}")
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")
