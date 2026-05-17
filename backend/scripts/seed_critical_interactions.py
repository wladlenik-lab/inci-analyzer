"""
Seed *critical* ingredient interactions into the database.

Why: ``generate_interactions.py`` uses Ollama / LLM to derive interactions
from candidate pairs; the output quality is good but probabilistic, and
several well-established interactions (the ones every dermatologist
mentions) deserve a deterministic, hand-curated source of truth so the
cosmetic-bag analyser never has to fall back to keyword matching for
the most consequential pairs.

This script is **idempotent** — running it twice does not double up
rows. Existing interactions are left alone; only new ones are inserted.

Usage:
    python -m backend.scripts.seed_critical_interactions
or via Make:
    make seed-critical-interactions

The data here was assembled from:
  * CosIng / EU SCCS opinions
  * Paula's Choice "What Not to Mix" guide
  * Korean Skincare Layering compendium
  * Routine-conflict notes published by Dr. Dray, Hyram, Cassandra Bankson
  * Common feedback from dermatologists on /r/SkincareAddiction wiki

Each entry is annotated with a short Russian description that the UI
surfaces directly to the user — keep them short (<= 140 chars) and
actionable.
"""

import asyncio
import logging
import os
import sys
from typing import Iterable, Optional

sys.path.insert(
    0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
)

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.db import AsyncSessionLocal
from backend.models.models import (
    Ingredient,
    IngredientAlias,
    IngredientInteraction,
    InteractionType,
    Severity,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)


# (ingredient_a_aliases, ingredient_b_aliases, type, severity, description_ru)
# Each ingredient is a tuple of accepted alias strings — we look up by
# any of them so a single row in the DB connects every concrete INCI
# variant of an active class.
CRITICAL_INTERACTIONS: list[
    tuple[tuple[str, ...], tuple[str, ...], str, str, str]
] = [
    # ── Conflicts (high signal, well-documented) ─────────────────────────
    (
        ("Retinol", "Retinal", "Retinaldehyde", "Tretinoin", "Adapalene"),
        ("Glycolic Acid", "Lactic Acid", "Mandelic Acid", "Salicylic Acid"),
        "conflict",
        "strong",
        "Ретиноид + кислота в один вечер: суммарное раздражение. Чередовать через день.",
    ),
    (
        ("Retinol", "Retinal", "Tretinoin"),
        ("Benzoyl Peroxide",),
        "conflict",
        "strong",
        "Бензоил пероксид окисляет ретиноиды. Использовать в разное время суток или дни.",
    ),
    (
        ("Ascorbic Acid", "L-Ascorbic Acid"),
        ("Niacinamide",),
        "synergy",
        "weak",
        "Современные формулы стабильны. Старая боязнь о флушинге — миф для штатных pH.",
    ),
    (
        ("Ascorbic Acid", "L-Ascorbic Acid"),
        ("Copper Tripeptide-1", "GHK-Cu"),
        "conflict",
        "moderate",
        "Витамин C окисляет медные пептиды. Разнести AM/PM или применять через день.",
    ),
    (
        ("Ascorbic Acid", "L-Ascorbic Acid"),
        ("Retinol", "Retinal"),
        "conflict",
        "moderate",
        "В одной формуле — нестабильно. В рутине: витамин C утром, ретиноид вечером.",
    ),
    (
        ("Salicylic Acid",),
        ("Glycolic Acid", "Lactic Acid"),
        "conflict",
        "moderate",
        "Двойная эксфолиация — повышенный риск барьерных нарушений. Не сочетать в один вечер.",
    ),
    (
        ("Benzoyl Peroxide",),
        ("Hydroquinone",),
        "conflict",
        "moderate",
        "BPO окисляет гидрохинон, делая его темнее на коже. Разнести по времени.",
    ),
    (
        ("Niacinamide",),
        ("Ascorbic Acid", "L-Ascorbic Acid"),
        "neutral",
        "weak",
        "Совместимы при нормальном pH. Старый миф о флушинге устарел.",
    ),
    (
        ("Hyaluronic Acid", "Sodium Hyaluronate"),
        ("Glycerin",),
        "synergy",
        "moderate",
        "Гиалуронка + глицерин: многоуровневая гидратация (поверхностная + глубокая).",
    ),
    # ── Synergies (well-supported) ───────────────────────────────────────
    (
        ("Ascorbic Acid", "L-Ascorbic Acid"),
        ("Tocopherol", "Vitamin E"),
        "synergy",
        "strong",
        "Витамин C + E взаимно регенерируются и удваивают антиоксидантную защиту.",
    ),
    (
        ("Ascorbic Acid", "L-Ascorbic Acid"),
        ("Ferulic Acid",),
        "synergy",
        "strong",
        "Феруловая стабилизирует L-AA и расширяет диапазон pH стабильности.",
    ),
    (
        ("Niacinamide",),
        ("Hyaluronic Acid", "Sodium Hyaluronate"),
        "synergy",
        "moderate",
        "Ниацинамид укрепляет барьер, гиалуронка увлажняет — классическая дневная база.",
    ),
    (
        ("Ceramide NP", "Ceramide AP", "Ceramide EOP"),
        ("Cholesterol",),
        "synergy",
        "strong",
        "Церамиды + холестерин — два из трёх ключевых липидов барьера, всегда в паре.",
    ),
    (
        ("Centella Asiatica Extract", "Centella Asiatica"),
        ("Madecassoside",),
        "synergy",
        "moderate",
        "Полный комплекс центеллы: успокоение + регенерация капилляров.",
    ),
    (
        ("Retinol",),
        ("Niacinamide",),
        "synergy",
        "moderate",
        "Ниацинамид смягчает ретиноидный дерматит, улучшает переносимость.",
    ),
    (
        ("Salicylic Acid",),
        ("Niacinamide",),
        "synergy",
        "moderate",
        "BHA + ниацинамид: контроль пор + регуляция себума без сушки.",
    ),
    (
        ("Tranexamic Acid",),
        ("Niacinamide",),
        "synergy",
        "moderate",
        "Транексамовая + ниацинамид: ускорение осветления постакне и пигмента.",
    ),
    (
        ("Azelaic Acid",),
        ("Niacinamide",),
        "synergy",
        "moderate",
        "Азелаиновая + ниацинамид: розацеа, постакне, чувствительная кожа.",
    ),
    (
        ("Bakuchiol",),
        ("Retinol", "Retinal"),
        "neutral",
        "weak",
        "Бакучиол как мягкая альтернатива — обычно не используют ВМЕСТЕ с ретиноидом.",
    ),
    (
        ("Alpha Arbutin", "Arbutin"),
        ("Tranexamic Acid",),
        "synergy",
        "moderate",
        "Арбутин + транексамовая работают на разных стадиях меланогенеза.",
    ),
    (
        ("Kojic Acid",),
        ("Ascorbic Acid", "L-Ascorbic Acid"),
        "synergy",
        "moderate",
        "Койевая + витамин C: сильный осветляющий стек, но осторожно с раздражением.",
    ),
    # ── Sun-related cautions ─────────────────────────────────────────────
    (
        ("Furocoumarin", "Bergamot Oil", "Citrus Bergamia Oil"),
        ("Sun exposure",),
        "conflict",
        "strong",
        "Бергаптен — фототоксин, в составе для дневного применения нельзя.",
    ),
    (
        ("Avobenzone",),
        ("Octinoxate", "Ethylhexyl Methoxycinnamate"),
        "conflict",
        "moderate",
        "Avobenzone деградирует с octinoxate. Современные формулы используют octocrylene/Tinosorb.",
    ),
    (
        ("Avobenzone",),
        ("Octocrylene",),
        "synergy",
        "strong",
        "Octocrylene стабилизирует avobenzone — стандартное сочетание UVA-фильтров.",
    ),
]


async def _resolve_ingredient(
    session: AsyncSession, aliases: Iterable[str]
) -> Optional[Ingredient]:
    """Try every alias until one resolves to an ``Ingredient`` row.

    Searches both ``Ingredient.inci_name`` and ``IngredientAlias.alias``
    case-insensitively so casing variants in the seed table don't have
    to match the canonical row exactly.
    """
    aliases = list(aliases)
    if not aliases:
        return None

    lower = [a.lower() for a in aliases]

    # Direct INCI name match (case-insensitive)
    res = await session.execute(
        select(Ingredient).where(
            or_(*[Ingredient.inci_name.ilike(a) for a in lower])
        )
    )
    ing = res.scalars().first()
    if ing:
        return ing

    # Fall back to the alias table.
    alias_res = await session.execute(
        select(IngredientAlias).where(
            or_(*[IngredientAlias.alias.ilike(a) for a in lower])
        )
    )
    alias_row = alias_res.scalars().first()
    if alias_row:
        ing_res = await session.execute(
            select(Ingredient).where(Ingredient.id == alias_row.ingredient_id)
        )
        return ing_res.scalar_one_or_none()

    return None


async def _seed_one(
    session: AsyncSession,
    a_aliases: tuple[str, ...],
    b_aliases: tuple[str, ...],
    interaction_type: str,
    severity: str,
    description_ru: str,
) -> Optional[bool]:
    """Insert a single critical interaction. Returns True if inserted, False
    if a matching row already exists, None if either ingredient is missing
    from the DB (operator should run :mod:`seed_database` first)."""
    a = await _resolve_ingredient(session, a_aliases)
    b = await _resolve_ingredient(session, b_aliases)
    if not a or not b:
        logger.warning(
            "Skipping interaction — could not resolve ingredient: %s ↔ %s",
            a_aliases[0],
            b_aliases[0],
        )
        return None

    # Ensure deterministic order (a.id < b.id) so we can reliably check
    # for existing rows regardless of seed-table direction.
    a_id, b_id = (a.id, b.id) if a.id < b.id else (b.id, a.id)

    existing = await session.execute(
        select(IngredientInteraction).where(
            IngredientInteraction.ingredient_a_id == a_id,
            IngredientInteraction.ingredient_b_id == b_id,
        )
    )
    if existing.scalar_one_or_none():
        return False

    row = IngredientInteraction(
        ingredient_a_id=a_id,
        ingredient_b_id=b_id,
        interaction_type=InteractionType(interaction_type),
        severity=Severity(severity),
        description=description_ru,
    )
    session.add(row)
    return True


async def seed_critical_interactions() -> dict[str, int]:
    inserted = skipped = missing = 0
    async with AsyncSessionLocal() as session:
        for entry in CRITICAL_INTERACTIONS:
            result = await _seed_one(session, *entry)
            if result is True:
                inserted += 1
            elif result is False:
                skipped += 1
            else:
                missing += 1
        await session.commit()

    logger.info(
        "Seed complete — inserted=%d, already-present=%d, missing-ingredient=%d",
        inserted,
        skipped,
        missing,
    )
    return {"inserted": inserted, "skipped": skipped, "missing": missing}


if __name__ == "__main__":
    asyncio.run(seed_critical_interactions())
