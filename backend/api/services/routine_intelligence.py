"""
Routine Intelligence — extended analysis layer for the cosmetic-bag flow.

The original ``cosmetic_bag.py`` analysis already does a respectable job:
it detects pairwise conflicts, alternates retinoid / acid evenings, and
builds an intro-phase ramp for new actives. What it misses, and what
this module adds, is the **physical layering reality** of using the
products in a real bathroom:

* :func:`detect_active_overlap` — when two products in the routine
  contain the same active class (two BHAs, two vitamin Cs, two
  retinoids), so the user is unknowingly doubling the dose.
* :func:`compute_layering_order` — within a single AM/PM session, what
  order do the products go on (cleanser → toner → thin serum → thick
  serum → cream → SPF)? With recommended waiting times.
* :func:`detect_photostability_warnings` — actives that should NOT live
  on a morning shelf (retinoids, free-acid AHA at high %), or that
  benefit from morning use (vitamin C + SPF).
* :func:`assess_seasonal_fit` — sanity-check the routine against the
  current season (summer + heavy oils = sweat; winter + acids only =
  no barrier support).

Everything here is deterministic and unit-test-friendly. No DB calls;
all knowledge is encoded in literal tables that a non-engineer can read
and audit.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable, Literal, Optional


# ---------------------------------------------------------------------------
# Active classification — the same active can appear under many INCI names,
# so we work in active *classes* and key into them by substring matching.
# ---------------------------------------------------------------------------

ACTIVE_CLASSES: dict[str, tuple[str, ...]] = {
    "retinoid": (
        "retinol",
        "retinal",
        "retinaldehyde",
        "retinyl palmitate",
        "retinyl propionate",
        "retinyl acetate",
        "hydroxypinacolone retinoate",
        "granactive retinoid",
        "tretinoin",
        "tazarotene",
        "adapalene",
    ),
    "vitamin_c": (
        "ascorbic acid",
        "l-ascorbic acid",
        "ascorbyl glucoside",
        "ascorbyl palmitate",
        "ascorbyl tetraisopalmitate",
        "magnesium ascorbyl phosphate",
        "sodium ascorbyl phosphate",
        "3-o-ethyl ascorbic acid",
        "ethyl ascorbic acid",
    ),
    "aha": (
        "glycolic acid",
        "lactic acid",
        "mandelic acid",
        "malic acid",
        "tartaric acid",
        "citric acid",
    ),
    "bha": (
        "salicylic acid",
        "betaine salicylate",
    ),
    "pha": (
        "gluconolactone",
        "lactobionic acid",
        "galactose",
    ),
    "benzoyl_peroxide": ("benzoyl peroxide",),
    "azelaic": ("azelaic acid",),
    "tranexamic": ("tranexamic acid",),
    "niacinamide": ("niacinamide", "nicotinamide"),
    "copper_peptide": ("copper tripeptide", "ghk-cu", "copper peptide"),
    "ahia_arbutin": ("alpha arbutin", "arbutin"),
    "kojic": ("kojic acid",),
    "hyaluronic": ("hyaluronic acid", "sodium hyaluronate", "hydrolyzed hyaluronic"),
}


def _ingredient_blob(ingredient: dict) -> str:
    """Join name/inci_name/functions into one lowercase string for matching."""
    return " ".join(
        (
            str(ingredient.get("name", "") or "").lower(),
            str(ingredient.get("inci_name", "") or "").lower(),
            " ".join(ingredient.get("functions", []) or []).lower(),
        )
    )


def _detect_classes(item: dict) -> set[str]:
    """Return the set of active classes present in a single product's
    ingredient list.

    ``item`` is the dict-like produced by ``CosmeticBagItemInput`` (or any
    object that exposes an ``ingredients`` list of dicts with ``name`` /
    ``inci_name``). We accept both attribute access and key access so the
    function works with Pydantic models and plain dicts.
    """
    ingredients = item.ingredients if hasattr(item, "ingredients") else item.get(
        "ingredients", []
    )
    classes: set[str] = set()
    for ing in ingredients:
        ing_dict = ing if isinstance(ing, dict) else _model_to_dict(ing)
        blob = _ingredient_blob(ing_dict)
        for cls, keys in ACTIVE_CLASSES.items():
            if any(k in blob for k in keys):
                classes.add(cls)
    return classes


def _model_to_dict(obj) -> dict:
    """Best-effort convert a Pydantic ingredient model to a dict."""
    if hasattr(obj, "model_dump"):
        return obj.model_dump()
    return {
        "name": getattr(obj, "name", "") or "",
        "inci_name": getattr(obj, "inci_name", "") or "",
        "functions": getattr(obj, "functions", []) or [],
    }


# ---------------------------------------------------------------------------
# 1. Active overlap detector
# ---------------------------------------------------------------------------


@dataclass
class ActiveOverlap:
    """A single overlap finding — two or more products carry the same active class."""

    active_class: str
    label_ru: str
    products: list[str]  # product display names
    severity: Literal["low", "medium", "high"]
    advice_ru: str


_OVERLAP_LABELS: dict[str, str] = {
    "retinoid": "Ретиноиды",
    "vitamin_c": "Витамин C",
    "aha": "AHA-кислоты",
    "bha": "BHA-кислоты",
    "pha": "PHA-кислоты",
    "benzoyl_peroxide": "Бензоил пероксид",
    "azelaic": "Азелаиновая кислота",
    "tranexamic": "Транексамовая кислота",
    "niacinamide": "Ниацинамид",
    "copper_peptide": "Медные пептиды",
    "ahia_arbutin": "Арбутин",
    "kojic": "Койевая кислота",
    "hyaluronic": "Гиалуроновая кислота",
}

# Classes where doubling is genuinely risky (retinoid+retinoid → over-irritation)
# vs. classes where doubling is mostly wasted product (two HAs).
_OVERLAP_SEVERITY: dict[str, Literal["low", "medium", "high"]] = {
    "retinoid": "high",
    "benzoyl_peroxide": "high",
    "aha": "high",
    "bha": "medium",
    "pha": "low",
    "vitamin_c": "medium",
    "azelaic": "medium",
    "tranexamic": "low",
    "niacinamide": "low",
    "kojic": "medium",
    "ahia_arbutin": "low",
    "copper_peptide": "low",
    "hyaluronic": "low",
}

_OVERLAP_ADVICE: dict[str, str] = {
    "retinoid": "Два ретиноида в одной рутине — высокий риск раздражения. Оставить один, второй — на чередование 2-3×/нед.",
    "benzoyl_peroxide": "BPO в двух местах — пересушит и инактивирует другие активы. Оставить один источник.",
    "aha": "Несколько AHA-кислот — двойная эксфолиация. Использовать в разные дни или объединить в одно средство.",
    "bha": "Дублирование BHA — обычно избыточно. Один тоник или серум достаточно.",
    "pha": "Несколько PHA — мягко, но смысла мало. Можно объединить.",
    "vitamin_c": "Два источника витамина C — стек активов. Окей если форма разная (LAA + ascorbyl glucoside), но проверьте раздражение.",
    "azelaic": "Дублирование азелаиновой кислоты — повышенный риск раздражения, особенно при чувствительной коже.",
    "tranexamic": "Двойная транексамовая — обычно безопасно, но прогресс не ускоряется.",
    "niacinamide": "Несколько источников ниацинамида — обычно безопасно, но не нужно.",
    "copper_peptide": "Не сочетать медные пептиды с витамином C в одном слое (окисление). Если оба есть — разделить AM/PM.",
    "ahia_arbutin": "Двойной арбутин — без выгоды.",
    "kojic": "Дублирование койевой — повышенная фотосенсибилизация. Не пропускать SPF.",
    "hyaluronic": "Несколько HA — это нормально (разные молекулярные веса), но иногда просто маркетинг.",
}


def detect_active_overlap(items: Iterable) -> list[ActiveOverlap]:
    """Group items by active class and emit a finding for each class
    that appears in 2+ products."""
    by_class: dict[str, list[str]] = {}
    for item in items:
        classes = _detect_classes(item)
        name = item.name if hasattr(item, "name") else item.get("name", "?")
        for cls in classes:
            by_class.setdefault(cls, []).append(name)

    findings: list[ActiveOverlap] = []
    for cls, products in by_class.items():
        if len(products) < 2:
            continue
        findings.append(
            ActiveOverlap(
                active_class=cls,
                label_ru=_OVERLAP_LABELS.get(cls, cls),
                products=products,
                severity=_OVERLAP_SEVERITY.get(cls, "low"),
                advice_ru=_OVERLAP_ADVICE.get(cls, ""),
            )
        )

    # Stable order: high severity first, then alpha by class.
    severity_rank = {"high": 0, "medium": 1, "low": 2}
    findings.sort(key=lambda f: (severity_rank[f.severity], f.active_class))
    return findings


# ---------------------------------------------------------------------------
# 2. Layering order + waiting times
# ---------------------------------------------------------------------------


@dataclass
class LayeringStep:
    order: int
    product_name: str
    layer_label_ru: str  # "Очищение" / "Серум-кислота" / "Крем"
    wait_seconds: int  # recommended pause before applying the next layer
    note_ru: Optional[str] = None


# Layer keys ordered by application sequence.
_LAYER_KEYS = (
    "cleanser",
    "essence_toner",
    "acid_treatment",
    "vitamin_c",
    "thin_serum",
    "retinoid",
    "thick_serum",
    "eye_cream",
    "moisturizer",
    "occlusive_oil",
    "spf",
)

_LAYER_LABELS = {
    "cleanser": "Очищение",
    "essence_toner": "Эссенция / тонер",
    "acid_treatment": "Кислотный уход",
    "vitamin_c": "Витамин C",
    "thin_serum": "Лёгкий серум",
    "retinoid": "Ретиноид",
    "thick_serum": "Плотный серум / лечебный",
    "eye_cream": "Крем для глаз",
    "moisturizer": "Крем",
    "occlusive_oil": "Масло / окклюзив",
    "spf": "SPF",
}

# Default wait time after each layer before applying the next, in seconds.
# Wait times come from common dermatology guidance (Paula's Choice, K-Beauty
# layering guides) — they're not gospel but a reasonable default for an SPA
# UI. Acid + retinoid get longer waits because pH equilibration matters.
_LAYER_WAIT_SECONDS = {
    "cleanser": 0,
    "essence_toner": 30,
    "acid_treatment": 600,  # 10 min so subsequent products don't get pH-shifted
    "vitamin_c": 60,
    "thin_serum": 60,
    "retinoid": 600,  # 10 min for skin to dry — retinol on damp skin = irritation
    "thick_serum": 60,
    "eye_cream": 30,
    "moisturizer": 60,
    "occlusive_oil": 0,
    "spf": 0,
}

# Heuristic mapping from product input → layer key. Order matters —
# more specific rules first (e.g. acid serum before generic serum).
_LAYER_RULES: list[tuple[str, str]] = [
    # rule key (substring match against product type or ingredients), layer
    ("cleanser", "cleanser"),
    ("очищ", "cleanser"),
    ("умыв", "cleanser"),
    ("toner", "essence_toner"),
    ("тонер", "essence_toner"),
    ("essence", "essence_toner"),
    ("эссенц", "essence_toner"),
    ("retinol", "retinoid"),
    ("retinal", "retinoid"),
    ("retinoid", "retinoid"),
    ("ретиноид", "retinoid"),
    ("ascorbic acid", "vitamin_c"),
    ("vitamin c", "vitamin_c"),
    ("vit c", "vitamin_c"),
    ("витамин c", "vitamin_c"),
    ("glycolic acid", "acid_treatment"),
    ("salicylic acid", "acid_treatment"),
    ("lactic acid", "acid_treatment"),
    ("mandelic acid", "acid_treatment"),
    ("эксфо", "acid_treatment"),
    ("peel", "acid_treatment"),
    ("eye cream", "eye_cream"),
    ("крем для глаз", "eye_cream"),
    ("oil", "occlusive_oil"),
    ("масло", "occlusive_oil"),
    ("spf", "spf"),
    ("санскрин", "spf"),
    ("солнцезащ", "spf"),
    ("moisturizer", "moisturizer"),
    ("крем", "moisturizer"),
    ("cream", "moisturizer"),
    ("milk", "moisturizer"),
    ("молочко", "moisturizer"),
    ("serum", "thin_serum"),  # default serum bucket; overridden by specific rules above
    ("сыворот", "thin_serum"),
]


def _classify_layer(item) -> str:
    """Map a product to one of the layer buckets above using its declared
    type + ingredient blob."""
    pt = (
        getattr(item, "product_type", "")
        if hasattr(item, "product_type")
        else item.get("product_type", "")
    ) or ""
    name = (
        getattr(item, "name", "") if hasattr(item, "name") else item.get("name", "")
    ) or ""
    blob = " ".join(
        [
            pt.lower(),
            name.lower(),
            *(
                _ingredient_blob(_model_to_dict(ing))
                if not isinstance(ing, dict)
                else _ingredient_blob(ing)
                for ing in (
                    item.ingredients
                    if hasattr(item, "ingredients")
                    else item.get("ingredients", [])
                )
            ),
        ]
    )
    for key, layer in _LAYER_RULES:
        if key in blob:
            return layer
    return "thin_serum"


def compute_layering_order(
    items: Iterable, time_of_day: Literal["am", "pm"]
) -> list[LayeringStep]:
    """Return the recommended application order for an AM or PM session.

    Items whose ``time_of_day`` doesn't match (e.g. retinoid in the
    morning) are silently dropped. SPF is force-injected into AM as the
    final step — even if no SPF product was added, the user shouldn't be
    able to render an AM routine that ends with vitamin C and call it
    done.
    """
    relevant: list = []
    for item in items:
        tod = (
            getattr(item, "time_of_day", None)
            if hasattr(item, "time_of_day")
            else item.get("time_of_day")
        )
        if tod in (time_of_day, "both", None):
            relevant.append(item)

    layered: list[tuple[int, object, str]] = []
    for item in relevant:
        layer = _classify_layer(item)
        if time_of_day == "pm" and layer == "spf":
            continue  # ignore SPF at night
        if time_of_day == "am" and layer == "retinoid":
            # PM-only active leaked into the AM list — skip in AM order
            # (the user already gets a separate photostability warning
            # for this).
            continue
        order = _LAYER_KEYS.index(layer) if layer in _LAYER_KEYS else len(_LAYER_KEYS)
        layered.append((order, item, layer))

    layered.sort(key=lambda t: t[0])

    steps: list[LayeringStep] = []
    for idx, (_order, item, layer) in enumerate(layered, start=1):
        wait = _LAYER_WAIT_SECONDS.get(layer, 60)
        note = None
        if layer == "acid_treatment":
            note = "Дать pH восстановиться, иначе следующий слой нарушит активность кислоты"
        elif layer == "retinoid":
            note = "Кожа должна быть полностью сухой — иначе ретиноид действует агрессивнее"
        steps.append(
            LayeringStep(
                order=idx,
                product_name=getattr(item, "name", None)
                or (item.get("name") if isinstance(item, dict) else "?"),
                layer_label_ru=_LAYER_LABELS[layer],
                wait_seconds=wait,
                note_ru=note,
            )
        )

    if time_of_day == "am":
        # Inject SPF as a synthetic last step if user didn't include it.
        if not any(s.layer_label_ru == _LAYER_LABELS["spf"] for s in steps):
            steps.append(
                LayeringStep(
                    order=len(steps) + 1,
                    product_name="(SPF — обязательно)",
                    layer_label_ru=_LAYER_LABELS["spf"],
                    wait_seconds=0,
                    note_ru="Без SPF витамин C / кислоты / ретиноид усиливают фоточувствительность",
                )
            )

    return steps


# ---------------------------------------------------------------------------
# 3. Photostability + circadian sanity checks
# ---------------------------------------------------------------------------


@dataclass
class PhotostabilityWarning:
    product_name: str
    issue_ru: str
    severity: Literal["low", "medium", "high"]


# Actives that should NOT live on the AM shelf at all (or at most under a
# strict SPF). When found in an item with time_of_day != "pm", we emit a
# warning.
_PM_ONLY_ACTIVES: dict[str, str] = {
    "retinol": "Ретинол фотонестабилен и фотосенсибилизирует кожу — только PM",
    "retinal": "Ретиналь фотонестабилен — только PM",
    "retinaldehyde": "Ретинальдегид фотонестабилен — только PM",
    "tretinoin": "Третиноин — рецептурный фоточувствительный актив, только PM",
    "adapalene": "Адапален — только PM",
    "tazarotene": "Тазаротен — только PM",
    "glycolic acid": "Высокая % AHA в утре требует обязательного SPF; обычно PM",
    "lactic acid": "Часто используется в утре, но при > 5% — лучше PM",
}

# Actives that benefit from morning use because they boost SPF protection.
_AM_PREFERRED: dict[str, str] = {
    "ascorbic acid": "Витамин C синергично работает с SPF — лучше AM",
    "ferulic acid": "Усиливает витамин C / SPF — AM",
    "tocopherol": "Антиоксидантная защита от УФ — AM или твайс-дейли",
    "niacinamide": "Дневная регуляция себума и пор — отлично работает AM",
}


def detect_photostability_warnings(items: Iterable) -> list[PhotostabilityWarning]:
    """Walk the routine and surface PM-only actives placed in AM shelves
    (and optional positive notes for AM-preferred actives placed only in
    PM)."""
    warnings: list[PhotostabilityWarning] = []
    has_spf_in_am = False
    for item in items:
        tod = (
            getattr(item, "time_of_day", None)
            if hasattr(item, "time_of_day")
            else item.get("time_of_day")
        )
        if tod == "am" and _classify_layer(item) == "spf":
            has_spf_in_am = True

    for item in items:
        tod = (
            getattr(item, "time_of_day", None)
            if hasattr(item, "time_of_day")
            else item.get("time_of_day")
        )
        if tod == "pm":
            continue
        ingredients = (
            item.ingredients
            if hasattr(item, "ingredients")
            else item.get("ingredients", [])
        )
        blob = " ".join(
            _ingredient_blob(ing if isinstance(ing, dict) else _model_to_dict(ing))
            for ing in ingredients
        )
        for key, msg in _PM_ONLY_ACTIVES.items():
            if key in blob:
                warnings.append(
                    PhotostabilityWarning(
                        product_name=getattr(item, "name", None)
                        or (item.get("name") if isinstance(item, dict) else "?"),
                        issue_ru=msg,
                        severity="high"
                        if key
                        in ("retinol", "retinal", "retinaldehyde", "tretinoin", "tazarotene", "adapalene")
                        else "medium",
                    )
                )

    # Generic AM-without-SPF warning (the single most common real-world
    # mistake — user adds vitamin C, forgets sunscreen).
    has_am_actives = any(
        getattr(it, "time_of_day", None) == "am"
        or (isinstance(it, dict) and it.get("time_of_day") == "am")
        for it in items
    )
    if has_am_actives and not has_spf_in_am:
        warnings.append(
            PhotostabilityWarning(
                product_name="(вся рутина)",
                issue_ru="В утренней рутине нет SPF. Любой актив (vit C / ниацинамид / кислоты) без SPF — потеря смысла.",
                severity="high",
            )
        )

    return warnings


# ---------------------------------------------------------------------------
# 4. Seasonal fit (best-effort, optional)
# ---------------------------------------------------------------------------


@dataclass
class SeasonalAdvice:
    season: Literal["winter", "spring", "summer", "autumn"]
    notes: list[str]


def assess_seasonal_fit(
    items: Iterable,
    season: Literal["winter", "spring", "summer", "autumn"] = "spring",
) -> SeasonalAdvice:
    """Return ad-hoc seasonal recommendations based on the routine
    composition. Cheap and conservative — no medical claims, just
    common-sense pointers."""
    notes: list[str] = []

    blob_all = " ".join(
        _ingredient_blob(ing if isinstance(ing, dict) else _model_to_dict(ing))
        for it in items
        for ing in (
            it.ingredients if hasattr(it, "ingredients") else it.get("ingredients", [])
        )
    )

    has_acid = any(k in blob_all for k in ("glycolic acid", "salicylic acid", "lactic acid"))
    has_retinoid = any(k in blob_all for k in ("retinol", "retinal", "tretinoin"))
    has_oil_heavy = any(
        k in blob_all
        for k in ("petrolatum", "shea butter", "cocoa butter", "lanolin")
    )
    has_ceramide = "ceramide" in blob_all

    if season == "winter":
        if has_acid and not has_ceramide:
            notes.append("Зимой кислоты без церамидов сушат — добавьте барьерный крем.")
        if not has_oil_heavy and not has_ceramide:
            notes.append("Зимой полезны более плотные эмоленты — ши, сквалан, церамиды.")
    elif season == "summer":
        if has_oil_heavy:
            notes.append("Летом плотные масла могут забивать поры — переключитесь на лёгкие гели.")
        if has_retinoid:
            notes.append("Летом ретиноид только под обязательный SPF50 — иначе пигментация быстрее, чем эффект.")
    elif season == "autumn":
        if has_retinoid:
            notes.append("Осень — лучшее время для введения ретиноида: меньше УФ, кожа стабильнее.")
    elif season == "spring":
        if not has_acid:
            notes.append("Весной мягкая эксфолиация (PHA / лактик 5%) помогает обновлению после зимы.")

    return SeasonalAdvice(season=season, notes=notes)


# ---------------------------------------------------------------------------
# Aggregator — single call point for the HTTP route to consume.
# ---------------------------------------------------------------------------


@dataclass
class RoutineIntelligenceReport:
    overlaps: list[ActiveOverlap] = field(default_factory=list)
    am_layering: list[LayeringStep] = field(default_factory=list)
    pm_layering: list[LayeringStep] = field(default_factory=list)
    photostability_warnings: list[PhotostabilityWarning] = field(default_factory=list)
    seasonal: Optional[SeasonalAdvice] = None


def analyse_routine(
    items: Iterable,
    season: Literal["winter", "spring", "summer", "autumn"] = "spring",
) -> RoutineIntelligenceReport:
    items_list = list(items)
    return RoutineIntelligenceReport(
        overlaps=detect_active_overlap(items_list),
        am_layering=compute_layering_order(items_list, "am"),
        pm_layering=compute_layering_order(items_list, "pm"),
        photostability_warnings=detect_photostability_warnings(items_list),
        seasonal=assess_seasonal_fit(items_list, season=season),
    )
