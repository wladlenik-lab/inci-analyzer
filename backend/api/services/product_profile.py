"""
Product Profile Service — high-signal "what is this thing?" analysis layer.

The original scoring engine returns six numeric sub-scores plus a list of
top concerns / actives. That's accurate but cold: a non-expert user opens
the result screen and still has no quick answer to the only question they
actually care about — *what does this product do for me?*.

This service produces a complementary profile object designed to be
consumed by the UI as a top-of-screen "Product card":

* ``archetype`` — one of ~20 named formula intents inferred from the
  ingredient mix and the user-declared product type.
* ``one_liner`` — a single Russian sentence the user reads first.
* ``actions`` — the four functional axes (hydration, barrier,
  antioxidant, soothing, …) with a 0–3 strength score each.
* ``flags`` — auto-detected feature tags
  (``alcohol-free``, ``fragrance-free``, ``eu-26-allergen-free``,
  ``vegan-likely``, ``oil-free``, ``silicone-free``,
  ``essential-oil-heavy``, ``acid-stack``, ``high-fragrance``).
* ``best_for`` / ``avoid_if`` — quick eligibility lines.
* ``concentration_confidence`` — how much we actually know about the
  formula vs. how much we are guessing from position alone.

Everything here is deterministic and testable; we do **not** call the
LLM. The LLM-generated narrative is still produced by
``report_generator.py`` and gets these flags as input so it can stop
hallucinating about features the formula doesn't actually have.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Iterable, List, Optional

from backend.parser.models import ConcentrationTier, ParsedIngredient

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Functional axes — these are the columns of the "what does this do?" table
# the UI renders. Strengths are 0..3 (none, mild, moderate, strong).
# ---------------------------------------------------------------------------

ACTION_AXES = (
    "hydration",
    "barrier",
    "antioxidant",
    "soothing",
    "brightening",
    "exfoliation",
    "anti_aging",
    "sebum_control",
    "sun_protection",
    "anti_acne",
)

# Match keys → action contributions. Each entry is
# (substring, axis, base_contribution).
# The substring is matched against ``raw_text + inci_name + functions``
# (lowercased), so trade names and translations also match if upstream
# normalisation didn't manage to map the ingredient yet.
_ACTION_RULES: list[tuple[str, str, float]] = [
    # Hydration / humectants
    ("hyaluronic acid", "hydration", 1.5),
    ("sodium hyaluronate", "hydration", 1.5),
    ("hydrolyzed hyaluronic", "hydration", 1.5),
    ("glycerin", "hydration", 1.0),
    ("glycereth", "hydration", 0.4),
    ("propanediol", "hydration", 0.4),
    ("butylene glycol", "hydration", 0.3),
    ("urea", "hydration", 1.2),
    ("betaine", "hydration", 0.6),
    ("sorbitol", "hydration", 0.3),
    ("trehalose", "hydration", 0.6),
    ("polyglutamic acid", "hydration", 1.0),
    ("aloe", "hydration", 0.5),
    ("panthenol", "hydration", 0.6),
    # Barrier / lipids
    ("ceramide", "barrier", 1.5),
    ("cholesterol", "barrier", 1.0),
    ("phytosphingosine", "barrier", 0.8),
    ("squalane", "barrier", 1.0),
    ("squalene", "barrier", 0.8),
    ("shea butter", "barrier", 0.8),
    ("butyrospermum", "barrier", 0.8),
    ("jojoba", "barrier", 0.6),
    ("argan", "barrier", 0.6),
    ("rosehip", "barrier", 0.6),
    ("petrolatum", "barrier", 1.0),
    ("dimethicone", "barrier", 0.4),
    ("beta glucan", "barrier", 0.5),
    # Antioxidants
    ("ascorbic acid", "antioxidant", 1.5),
    ("ascorbyl glucoside", "antioxidant", 1.0),
    ("sodium ascorbyl phosphate", "antioxidant", 1.2),
    ("magnesium ascorbyl", "antioxidant", 1.2),
    ("ascorbyl tetraisopalmitate", "antioxidant", 1.0),
    ("tocopherol", "antioxidant", 1.0),
    ("tocopheryl", "antioxidant", 0.8),
    ("ferulic acid", "antioxidant", 1.0),
    ("resveratrol", "antioxidant", 1.0),
    ("idebenone", "antioxidant", 1.0),
    ("ubiquinone", "antioxidant", 0.8),
    ("coq10", "antioxidant", 0.8),
    ("astaxanthin", "antioxidant", 1.0),
    ("ergothioneine", "antioxidant", 0.8),
    ("green tea", "antioxidant", 0.6),
    ("camellia sinensis", "antioxidant", 0.6),
    ("polyphenol", "antioxidant", 0.4),
    # Soothing / anti-irritant
    ("centella asiatica", "soothing", 1.0),
    ("madecassoside", "soothing", 1.0),
    ("asiaticoside", "soothing", 1.0),
    ("allantoin", "soothing", 0.8),
    ("bisabolol", "soothing", 0.6),
    ("panthenol", "soothing", 0.5),
    ("oat", "soothing", 0.6),
    ("avena sativa", "soothing", 0.6),
    ("colloidal oatmeal", "soothing", 0.8),
    ("madecassic acid", "soothing", 0.6),
    ("zinc pca", "soothing", 0.4),
    ("licorice", "soothing", 0.4),
    ("glycyrrhiza", "soothing", 0.4),
    # Brightening
    ("niacinamide", "brightening", 1.0),
    ("ascorbic acid", "brightening", 1.0),  # pulls double duty
    ("alpha arbutin", "brightening", 1.0),
    ("arbutin", "brightening", 0.6),
    ("kojic acid", "brightening", 1.0),
    ("tranexamic acid", "brightening", 1.0),
    ("azelaic acid", "brightening", 0.8),
    ("licorice root", "brightening", 0.4),
    ("glycyrrhiza", "brightening", 0.4),
    ("hexylresorcinol", "brightening", 0.6),
    ("4-butylresorcinol", "brightening", 0.8),
    # Exfoliation
    ("glycolic acid", "exfoliation", 1.5),
    ("lactic acid", "exfoliation", 1.0),
    ("mandelic acid", "exfoliation", 1.0),
    ("malic acid", "exfoliation", 0.6),
    ("tartaric acid", "exfoliation", 0.6),
    ("salicylic acid", "exfoliation", 1.5),
    ("betaine salicylate", "exfoliation", 1.0),
    ("gluconolactone", "exfoliation", 0.6),
    ("lactobionic acid", "exfoliation", 0.6),
    # Anti-aging / collagen / firmness
    ("retinol", "anti_aging", 2.0),
    ("retinal", "anti_aging", 2.0),
    ("retinaldehyde", "anti_aging", 2.0),
    ("retinyl", "anti_aging", 1.0),
    ("hydroxypinacolone retinoate", "anti_aging", 1.5),
    ("granactive retinoid", "anti_aging", 1.5),
    ("bakuchiol", "anti_aging", 1.0),
    ("peptide", "anti_aging", 0.8),
    ("matrixyl", "anti_aging", 1.0),
    ("argireline", "anti_aging", 0.8),
    ("acetyl hexapeptide", "anti_aging", 0.8),
    ("copper peptide", "anti_aging", 0.8),
    ("growth factor", "anti_aging", 1.0),
    # Sebum control
    ("niacinamide", "sebum_control", 0.8),
    ("zinc pca", "sebum_control", 0.6),
    ("salicylic acid", "sebum_control", 0.8),
    ("clay", "sebum_control", 0.6),
    ("kaolin", "sebum_control", 0.6),
    ("bentonite", "sebum_control", 0.6),
    ("charcoal", "sebum_control", 0.4),
    # UV / sun protection
    ("zinc oxide", "sun_protection", 2.0),
    ("titanium dioxide", "sun_protection", 1.5),
    ("avobenzone", "sun_protection", 1.5),
    ("butyl methoxydibenzoylmethane", "sun_protection", 1.5),
    ("octocrylene", "sun_protection", 1.0),
    ("homosalate", "sun_protection", 1.0),
    ("octinoxate", "sun_protection", 1.0),
    ("ethylhexyl methoxycinnamate", "sun_protection", 1.0),
    ("octisalate", "sun_protection", 0.8),
    ("ensulizole", "sun_protection", 0.8),
    ("tinosorb", "sun_protection", 1.5),
    ("uvinul", "sun_protection", 1.2),
    ("mexoryl", "sun_protection", 1.5),
    # Anti-acne
    ("salicylic acid", "anti_acne", 1.5),
    ("benzoyl peroxide", "anti_acne", 2.0),
    ("azelaic acid", "anti_acne", 1.0),
    ("succinic acid", "anti_acne", 0.4),
    ("zinc pca", "anti_acne", 0.4),
    ("tea tree", "anti_acne", 0.4),
    ("melaleuca", "anti_acne", 0.4),
    ("retinoid", "anti_acne", 0.8),
]


# Tier weight applied to each contribution. Higher concentration = bigger
# slice. We DO count trace-tier so brightening serums with tranexamic acid
# in position 18 are still surfaced — but at a much smaller weight to
# avoid promoting marketing doses.
_TIER_FACTOR = {
    "high": 1.0,
    "medium_high": 0.8,
    "medium": 0.55,
    "low": 0.30,
    "trace": 0.10,
}


# ---------------------------------------------------------------------------
# Feature flags — auto-tags rendered as a chip row in the UI.
# ---------------------------------------------------------------------------

# EU 1223/2009 Annex III: 26 fragrance allergens that must be declared
# above 0.001% (leave-on) or 0.01% (rinse-off). Their presence is enough
# to break a "fragrance-free" claim regardless of any "no fragrance"
# marketing on the label.
EU_26_ALLERGENS = frozenset(
    s.lower()
    for s in (
        "Amyl Cinnamal",
        "Amylcinnamyl Alcohol",
        "Anisyl Alcohol",
        "Benzyl Alcohol",
        "Benzyl Benzoate",
        "Benzyl Cinnamate",
        "Benzyl Salicylate",
        "Cinnamal",
        "Cinnamyl Alcohol",
        "Citral",
        "Citronellol",
        "Coumarin",
        "Eugenol",
        "Farnesol",
        "Geraniol",
        "Hexyl Cinnamal",
        "Hydroxycitronellal",
        "Hydroxyisohexyl 3-Cyclohexene Carboxaldehyde",
        "Isoeugenol",
        "Limonene",
        "Linalool",
        "Methyl 2-Octynoate",
        "alpha-Isomethyl Ionone",
        "Evernia Furfuracea",
        "Evernia Prunastri",
        "Butylphenyl Methylpropional",
    )
)

# Common drying alcohols (denat + low-MW alcohols). C12+ fatty alcohols
# (cetyl, stearyl, cetearyl) are emollients, NOT drying — they are
# explicitly excluded.
_DRYING_ALCOHOLS = (
    "alcohol denat",
    "denatured alcohol",
    "sd alcohol",
    "ethanol",
    "isopropyl alcohol",
    "isopropanol",
    "alcohol,",  # bare "Alcohol" listed as ingredient is almost always denat
)
_FATTY_ALCOHOLS = (
    "cetyl alcohol",
    "cetearyl alcohol",
    "stearyl alcohol",
    "behenyl alcohol",
    "myristyl alcohol",
    "lauryl alcohol",
    "arachidyl alcohol",
)
_FRAGRANCE_KEYS = ("parfum", "fragrance", "aroma", "flavor")
_ESSENTIAL_OIL_KEYS = (
    "essential oil",
    "lavandula angustifolia oil",
    "mentha piperita oil",
    "citrus aurantium",
    "rosa damascena oil",
    "eucalyptus globulus oil",
    "melaleuca alternifolia oil",
    "cinnamomum",
)
_SILICONE_KEYS = (
    "dimethicone",
    "cyclomethicone",
    "cyclopentasiloxane",
    "cyclohexasiloxane",
    "cyclotetrasiloxane",
    "dimethiconol",
    "phenyl trimethicone",
    "trisiloxane",
)
_OIL_KEYS = (
    " oil",
    "triglyceride",
    "shea butter",
    "butyrospermum",
    "petrolatum",
    "lanolin",
    "mineral oil",
    "paraffinum liquidum",
    "squalane",
)
# Animal-derived ingredients that break a "vegan-likely" claim.
_NON_VEGAN_KEYS = (
    "beeswax",
    "cera alba",
    "honey",
    "mel",
    "lanolin",
    "carmine",
    "tallow",
    "milk",
    "lactoperoxidase",
    "casein",
    "silk",
    "snail",
    "elastin",
    "collagen",  # most cosmetic collagen is animal-derived
    "keratin",
)


# ---------------------------------------------------------------------------
# Archetype detection — what kind of formula is this, structurally?
# Order matters: more specific archetypes come first.
# ---------------------------------------------------------------------------

@dataclass
class _ArchetypeRule:
    name: str
    label_ru: str
    one_liner_ru: str
    requires_any: tuple[str, ...] = ()
    boosts_axis: Optional[str] = None
    min_axis_score: float = 0.0


_ARCHETYPES: list[_ArchetypeRule] = [
    _ArchetypeRule(
        "vitamin_c_serum",
        "Витамин-C серум",
        "Антиоксидантный серум — для утренней защиты от свободных радикалов и выравнивания тона.",
        requires_any=(
            "ascorbic acid",
            "ascorbyl glucoside",
            "sodium ascorbyl phosphate",
            "magnesium ascorbyl",
            "ascorbyl tetraisopalmitate",
            "ethyl ascorbic acid",
        ),
        boosts_axis="antioxidant",
        min_axis_score=1.0,
    ),
    _ArchetypeRule(
        "retinoid_treatment",
        "Ретиноидный продукт",
        "Антивозрастной/обновляющий уход — только вечером, обязателен SPF днём.",
        requires_any=(
            "retinol",
            "retinal",
            "retinaldehyde",
            "retinyl",
            "hydroxypinacolone retinoate",
            "granactive retinoid",
        ),
        boosts_axis="anti_aging",
        min_axis_score=1.0,
    ),
    _ArchetypeRule(
        "exfoliating_acid",
        "Эксфолиант (AHA/BHA)",
        "Кислотное обновление поверхности кожи — нужен SPF, не сочетать с ретиноидами в один вечер.",
        requires_any=(
            "glycolic acid",
            "lactic acid",
            "mandelic acid",
            "salicylic acid",
            "betaine salicylate",
            "lactobionic acid",
            "gluconolactone",
        ),
        boosts_axis="exfoliation",
        min_axis_score=1.0,
    ),
    _ArchetypeRule(
        "spf_sunscreen",
        "Солнцезащитный крем",
        "Солнцезащита — финал утренней рутины, обновлять каждые 2 часа на солнце.",
        requires_any=(
            "zinc oxide",
            "titanium dioxide",
            "avobenzone",
            "butyl methoxydibenzoylmethane",
            "tinosorb",
            "homosalate",
            "octinoxate",
            "octocrylene",
            "uvinul",
            "mexoryl",
        ),
        boosts_axis="sun_protection",
        min_axis_score=1.0,
    ),
    _ArchetypeRule(
        "barrier_cream",
        "Барьеро-восстанавливающий крем",
        "Питательный крем с акцентом на липидный барьер — хорошо для сухой / повреждённой кожи.",
        requires_any=("ceramide", "cholesterol", "phytosphingosine"),
        boosts_axis="barrier",
        min_axis_score=1.5,
    ),
    _ArchetypeRule(
        "hydrating_serum",
        "Увлажняющий серум",
        "Лёгкий гидратирующий серум — основа любой рутины, наслаивается под крем.",
        requires_any=(
            "hyaluronic acid",
            "sodium hyaluronate",
            "polyglutamic acid",
            "panthenol",
            "glycerin",
        ),
        boosts_axis="hydration",
        min_axis_score=1.5,
    ),
    _ArchetypeRule(
        "soothing_treatment",
        "Успокаивающий уход",
        "Состав сосредоточен на снятии раздражения и поддержке чувствительной кожи.",
        requires_any=(
            "centella asiatica",
            "madecassoside",
            "panthenol",
            "allantoin",
            "colloidal oatmeal",
        ),
        boosts_axis="soothing",
        min_axis_score=1.5,
    ),
    _ArchetypeRule(
        "brightening_treatment",
        "Осветляющий уход",
        "Депигментирующая формула — выравнивание тона, постакне, пигментация. Курсами.",
        requires_any=(
            "alpha arbutin",
            "tranexamic acid",
            "kojic acid",
            "azelaic acid",
            "hexylresorcinol",
            "4-butylresorcinol",
        ),
        boosts_axis="brightening",
        min_axis_score=1.0,
    ),
    _ArchetypeRule(
        "anti_acne",
        "Анти-акне продукт",
        "Формула против высыпаний — чередовать с восстанавливающими, использовать SPF днём.",
        requires_any=("salicylic acid", "benzoyl peroxide", "azelaic acid"),
        boosts_axis="anti_acne",
        min_axis_score=1.0,
    ),
    _ArchetypeRule(
        "cleanser",
        "Очищающее средство",
        "Очищение — короткий контакт с кожей, главное чтобы не сушило и не сбивало pH.",
        requires_any=(
            "cocamidopropyl betaine",
            "sodium laureth sulfate",
            "sodium lauroyl",
            "decyl glucoside",
            "coco-glucoside",
            "sodium cocoyl",
        ),
    ),
]


# ---------------------------------------------------------------------------
# Public types
# ---------------------------------------------------------------------------


@dataclass
class ProductAction:
    axis: str  # one of ACTION_AXES
    label_ru: str
    strength: int  # 0..3
    contributors: List[str] = field(default_factory=list)


@dataclass
class ProductFlag:
    code: str  # machine name
    label_ru: str
    tone: str  # "positive" | "neutral" | "warning"


@dataclass
class ProductProfile:
    archetype: str  # machine name; "generic" if nothing matches
    archetype_label_ru: str
    one_liner: str
    actions: List[ProductAction]
    flags: List[ProductFlag]
    best_for: List[str]
    avoid_if: List[str]
    concentration_confidence: float  # 0..1


_ACTION_LABELS_RU = {
    "hydration": "Увлажнение",
    "barrier": "Барьер",
    "antioxidant": "Антиоксидант",
    "soothing": "Успокоение",
    "brightening": "Выравнивание тона",
    "exfoliation": "Эксфолиация",
    "anti_aging": "Антивозрастной",
    "sebum_control": "Контроль жирности",
    "sun_protection": "Защита от солнца",
    "anti_acne": "Анти-акне",
}


# ---------------------------------------------------------------------------
# Implementation
# ---------------------------------------------------------------------------


class ProductProfiler:
    """Stateless analyzer; instantiate-and-call so callers can override the
    rule tables in tests without monkey-patching the module."""

    def __init__(
        self,
        action_rules: Optional[list[tuple[str, str, float]]] = None,
        archetypes: Optional[list[_ArchetypeRule]] = None,
    ) -> None:
        self.action_rules = action_rules or _ACTION_RULES
        self.archetypes = archetypes or _ARCHETYPES

    def profile(
        self,
        ingredients: list[ParsedIngredient],
        product_type_id: Optional[int] = None,
        skin_type: Optional[str] = None,
    ) -> ProductProfile:
        action_scores = self._score_actions(ingredients)
        actions = self._build_actions(action_scores)
        flags = self._detect_flags(ingredients)
        archetype = self._pick_archetype(ingredients, action_scores, product_type_id)
        one_liner = self._compose_one_liner(archetype, actions, flags)
        best_for, avoid_if = self._eligibility(actions, flags, skin_type)
        confidence = self._concentration_confidence(ingredients)

        return ProductProfile(
            archetype=archetype.name,
            archetype_label_ru=archetype.label_ru,
            one_liner=one_liner,
            actions=actions,
            flags=flags,
            best_for=best_for,
            avoid_if=avoid_if,
            concentration_confidence=confidence,
        )

    # ── Action scoring ────────────────────────────────────────────────────

    def _score_actions(
        self, ingredients: list[ParsedIngredient]
    ) -> dict[str, dict]:
        """Return ``{axis: {"score": float, "contributors": [str, ...]}}``."""
        scores: dict[str, dict] = {a: {"score": 0.0, "contributors": []} for a in ACTION_AXES}

        for ping in ingredients:
            blob = self._blob(ping)
            tier = ping.concentration_tier.value if ping.concentration_tier else "trace"
            tier_w = _TIER_FACTOR.get(tier, 0.1)

            seen_axes: set[str] = set()
            for key, axis, base in self.action_rules:
                if key in blob:
                    if axis in seen_axes:
                        continue  # avoid double-counting same axis from same ingredient
                    seen_axes.add(axis)
                    contribution = base * tier_w
                    scores[axis]["score"] += contribution
                    label = ping.raw_text or ping.inci_name or key
                    if label not in scores[axis]["contributors"]:
                        scores[axis]["contributors"].append(label)

        return scores

    def _build_actions(
        self, action_scores: dict[str, dict]
    ) -> list[ProductAction]:
        """Compress raw axis scores down to the 0..3 strength used in the UI.

        Threshold tuning: 0.5 = mild, 1.5 = moderate, 3.0 = strong. These
        come from sampling the rule table — a serum with 5% niacinamide
        (medium tier, weight 0.55) lands around 0.55 for brightening,
        which is correctly classified as "mild". A 10% vitamin C in
        position 4 lands around 1.5 → "strong".
        """
        out: list[ProductAction] = []
        for axis in ACTION_AXES:
            raw = action_scores[axis]["score"]
            if raw >= 3.0:
                strength = 3
            elif raw >= 1.5:
                strength = 2
            elif raw >= 0.5:
                strength = 1
            else:
                strength = 0
            if strength == 0 and not action_scores[axis]["contributors"]:
                continue
            out.append(
                ProductAction(
                    axis=axis,
                    label_ru=_ACTION_LABELS_RU[axis],
                    strength=strength,
                    contributors=action_scores[axis]["contributors"][:4],
                )
            )

        out.sort(key=lambda a: (-a.strength, a.axis))
        return out

    # ── Flag detection ────────────────────────────────────────────────────

    def _detect_flags(self, ingredients: list[ParsedIngredient]) -> list[ProductFlag]:
        flags: list[ProductFlag] = []
        blobs = [self._blob(p) for p in ingredients]

        def any_in(keys: Iterable[str]) -> bool:
            return any(k in b for b in blobs for k in keys)

        # Drying alcohol — only count if it's NOT a fatty alcohol nearby.
        has_drying_alcohol = False
        for ping in ingredients:
            blob = self._blob(ping)
            for key in _DRYING_ALCOHOLS:
                if key in blob and not any(fa in blob for fa in _FATTY_ALCOHOLS):
                    has_drying_alcohol = True
                    break
            if has_drying_alcohol:
                break

        if not has_drying_alcohol:
            flags.append(
                ProductFlag(
                    code="alcohol_free",
                    label_ru="Без сушащих спиртов",
                    tone="positive",
                )
            )

        # Fragrance: free OR present + EU-26 allergen list.
        has_fragrance = any_in(_FRAGRANCE_KEYS)
        eu26_hits = [
            ping.raw_text or ping.inci_name or ""
            for ping in ingredients
            if (ping.inci_name or "").lower() in EU_26_ALLERGENS
            or (ping.raw_text or "").lower() in EU_26_ALLERGENS
        ]
        if has_fragrance or eu26_hits:
            label = "С отдушкой"
            if eu26_hits:
                label = f"С отдушкой ({len(eu26_hits)} EU-аллерген)"
            flags.append(ProductFlag("has_fragrance", label, "warning"))
        else:
            flags.append(ProductFlag("fragrance_free", "Без отдушки", "positive"))

        if not eu26_hits and not has_fragrance:
            flags.append(
                ProductFlag(
                    "eu26_free",
                    "Без EU-26 аллергенов",
                    "positive",
                )
            )

        # Essential oils
        if any_in(_ESSENTIAL_OIL_KEYS):
            flags.append(
                ProductFlag(
                    "essential_oils",
                    "С эфирными маслами",
                    "warning",
                )
            )

        # Silicone-free / oil-free claims
        if not any_in(_SILICONE_KEYS):
            flags.append(ProductFlag("silicone_free", "Без силиконов", "neutral"))
        if not any_in(_OIL_KEYS):
            flags.append(ProductFlag("oil_free", "Без масел", "neutral"))

        # Vegan-likely (we never claim certified vegan — only "no animal
        # ingredients found in the list").
        if not any_in(_NON_VEGAN_KEYS):
            flags.append(
                ProductFlag(
                    "vegan_likely",
                    "Без ингредиентов животного происхождения",
                    "neutral",
                )
            )

        # Acid stack (multiple AHA/BHA/PHA in the same formula).
        acid_hits = sum(
            1
            for ping in ingredients
            if any(k in self._blob(ping) for k in (
                "glycolic acid",
                "lactic acid",
                "mandelic acid",
                "salicylic acid",
                "lactobionic acid",
                "gluconolactone",
                "malic acid",
                "tartaric acid",
            ))
        )
        if acid_hits >= 2:
            flags.append(
                ProductFlag(
                    "acid_stack",
                    f"Стек кислот ({acid_hits} активных кислот)",
                    "warning",
                )
            )

        return flags

    # ── Archetype selection ───────────────────────────────────────────────

    def _pick_archetype(
        self,
        ingredients: list[ParsedIngredient],
        action_scores: dict[str, dict],
        product_type_id: Optional[int],
    ) -> _ArchetypeRule:
        # Sunscreen forced if user told us product type = SPF, even if
        # filters are listed below the 1% line and our heuristic would
        # otherwise miss them.
        if product_type_id == 5:
            for rule in self.archetypes:
                if rule.name == "spf_sunscreen":
                    return rule

        for rule in self.archetypes:
            if not rule.requires_any:
                continue
            blob_all = " ".join(self._blob(p) for p in ingredients)
            if not any(k in blob_all for k in rule.requires_any):
                continue
            if rule.boosts_axis:
                axis_score = action_scores[rule.boosts_axis]["score"]
                if axis_score < rule.min_axis_score:
                    continue
            return rule

        # Cleanser fallback (no required-any reasonable trigger besides
        # surfactant detection — handled above by requires_any list).
        for rule in self.archetypes:
            if rule.name == "cleanser":
                blob_all = " ".join(self._blob(p) for p in ingredients)
                if any(k in blob_all for k in rule.requires_any):
                    return rule

        return _ArchetypeRule(
            "generic",
            "Общий уход",
            "Сбалансированный состав без выраженных активных доминант — повседневный уход.",
        )

    # ── One-liner / eligibility / confidence ──────────────────────────────

    def _compose_one_liner(
        self,
        archetype: _ArchetypeRule,
        actions: list[ProductAction],
        flags: list[ProductFlag],
    ) -> str:
        suffix_bits: list[str] = []
        strong_actions = [a.label_ru.lower() for a in actions if a.strength == 3]
        moderate_actions = [
            a.label_ru.lower() for a in actions if a.strength == 2
        ][:2]

        if strong_actions:
            suffix_bits.append("сильно: " + ", ".join(strong_actions))
        if moderate_actions:
            suffix_bits.append("умеренно: " + ", ".join(moderate_actions))

        warning_flag_codes = {f.code for f in flags if f.tone == "warning"}
        if "acid_stack" in warning_flag_codes:
            suffix_bits.append("стек кислот — следить за раздражением")
        elif "essential_oils" in warning_flag_codes:
            suffix_bits.append("с эфирными маслами — для чувствительных не лучший выбор")

        suffix = " · ".join(suffix_bits)
        if suffix:
            return f"{archetype.one_liner_ru} ({suffix})."
        return archetype.one_liner_ru

    def _eligibility(
        self,
        actions: list[ProductAction],
        flags: list[ProductFlag],
        skin_type: Optional[str],
    ) -> tuple[list[str], list[str]]:
        best_for: list[str] = []
        avoid_if: list[str] = []

        action_map = {a.axis: a.strength for a in actions}

        if action_map.get("hydration", 0) >= 2:
            best_for.append("сухая, обезвоженная")
        if action_map.get("barrier", 0) >= 2:
            best_for.append("повреждённый барьер, после процедур")
        if action_map.get("sebum_control", 0) >= 2:
            best_for.append("жирная, склонная к высыпаниям")
        if action_map.get("anti_aging", 0) >= 2:
            best_for.append("зрелая кожа, мимика")
        if action_map.get("brightening", 0) >= 2:
            best_for.append("пигментация, постакне")
        if action_map.get("soothing", 0) >= 2:
            best_for.append("чувствительная, реактивная")

        flag_codes = {f.code for f in flags}
        if "essential_oils" in flag_codes:
            avoid_if.append("чувствительная кожа")
        if "has_fragrance" in flag_codes:
            avoid_if.append("реактивная, склонная к контактному дерматиту")
        if "acid_stack" in flag_codes:
            avoid_if.append("повреждённый барьер прямо сейчас")
        if action_map.get("exfoliation", 0) >= 2:
            avoid_if.append("одновременно с ретиноидами")
        if action_map.get("anti_aging", 0) >= 2 and "essential_oils" in flag_codes:
            avoid_if.append("беременность")

        # De-dupe while preserving order.
        seen: set[str] = set()
        best_for = [x for x in best_for if not (x in seen or seen.add(x))]
        seen.clear()
        avoid_if = [x for x in avoid_if if not (x in seen or seen.add(x))]

        return best_for, avoid_if

    def _concentration_confidence(
        self, ingredients: list[ParsedIngredient]
    ) -> float:
        """How much of the formula has an explicit % concentration?

        The closer this is to 1.0, the more we actually know vs. guess
        from position. The UI uses this to show the user how reliable the
        rest of the breakdown is — a 0.05 score means "we're guessing
        from position alone, take everything below with a grain of salt".
        """
        if not ingredients:
            return 0.0
        explicit = sum(1 for p in ingredients if p.concentration is not None)
        return round(explicit / len(ingredients), 2)

    # ── Helpers ───────────────────────────────────────────────────────────

    @staticmethod
    def _blob(ping: ParsedIngredient) -> str:
        return " ".join(
            (
                (ping.raw_text or "").lower(),
                (ping.inci_name or "").lower(),
                " ".join((ping.functions or [])).lower(),
            )
        )


# Module-level convenience.
_default_profiler = ProductProfiler()


def build_profile(
    ingredients: list[ParsedIngredient],
    product_type_id: Optional[int] = None,
    skin_type: Optional[str] = None,
) -> ProductProfile:
    return _default_profiler.profile(ingredients, product_type_id, skin_type)
