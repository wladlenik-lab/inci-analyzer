"""
spirit_context_builder.py
~~~~~~~~~~~~~~~~~~~~~~~~~
Builds a structured, multi-level context string for the Spirit AI assistant
from live user data stored in the PostgreSQL database.

Context levels
--------------
L1 — User profile   (skin type, premium status, concerns, allergies)
L2 — Cosmetic bag   (product count in the requested routine)
L3 — Current analysis (score, key ingredients of the product being discussed)
L4 — History        (last 5 analyses — summary names & scores)

Each level is wrapped in a clearly labelled section so the LLM can easily
locate the relevant piece of context.  Missing / unavailable data is skipped
gracefully so the endpoint never raises a DB error.
"""

from __future__ import annotations

import logging
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.models.models import (
    Analysis,
    AnalysisHistory,
    CosmeticProduct,
    Routine,
    RoutineProduct,
    User,
    UserProfile,
)

logger = logging.getLogger(__name__)

# Maximum number of top ingredients to list in the analysis section
_MAX_KEY_INGREDIENTS = 5
# Maximum number of past analyses to include in history
_MAX_HISTORY_ITEMS = 5


class SpiritContextBuilder:
    """Builds multi-level context for Spirit AI from live user data."""

    # ------------------------------------------------------------------
    # Public entry-point
    # ------------------------------------------------------------------

    async def build_context(
        self,
        user_id: int,
        db: AsyncSession,
        current_analysis_id: Optional[int] = None,
        cosmetic_bag_id: Optional[int] = None,
        include_history: bool = False,
    ) -> str:
        """
        Assemble a context string from available user data.

        Parameters
        ----------
        user_id:
            ID of the authenticated user.
        db:
            Active async SQLAlchemy session.
        current_analysis_id:
            If provided, fetch this analysis and include its summary (L3).
        cosmetic_bag_id:
            If provided, treat it as a ``Routine.id`` and report the product
            count for that routine (L2).  When omitted, the total number of
            ``CosmeticProduct`` rows for the user is used instead.
        include_history:
            When ``True``, append the last ``_MAX_HISTORY_ITEMS`` analyses
            from ``AnalysisHistory`` (L4).

        Returns
        -------
        str
            Multi-section context string ready to be injected into the LLM
            system prompt.  Returns an empty string when no data is available.
        """
        context_parts: list[str] = []

        # ── L1: User profile ──────────────────────────────────────────
        profile_section = await self._build_profile_section(user_id, db)
        if profile_section:
            context_parts.append(profile_section)

        # ── L3: Current analysis ──────────────────────────────────────
        # Intentionally placed before L2 in the output so the LLM sees the
        # most relevant context (the product being discussed) near the top.
        if current_analysis_id is not None:
            analysis_section = await self._build_analysis_section(
                current_analysis_id, db
            )
            if analysis_section:
                context_parts.append(analysis_section)

        # ── L2: Cosmetic bag / routine ────────────────────────────────
        bag_section = await self._build_bag_section(user_id, cosmetic_bag_id, db)
        if bag_section:
            context_parts.append(bag_section)

        # ── L4: Analysis history ──────────────────────────────────────
        if include_history:
            history_section = await self._build_history_section(user_id, db)
            if history_section:
                context_parts.append(history_section)

        return "\n\n".join(context_parts)

    # ------------------------------------------------------------------
    # Private section builders
    # ------------------------------------------------------------------

    async def _build_profile_section(
        self, user_id: int, db: AsyncSession
    ) -> Optional[str]:
        """
        L1 — Fetch User + UserProfile and format the profile block.
        Falls back to User.is_premium only when a full profile is missing.
        """
        try:
            # Fetch the base User row for premium status
            user_result = await db.execute(select(User).where(User.id == user_id))
            user: Optional[User] = user_result.scalar_one_or_none()
            if user is None:
                return None

            is_premium_str = "Да" if user.is_premium else "Нет"

            # Attempt to load the richer UserProfile row
            profile_result = await db.execute(
                select(UserProfile).where(UserProfile.user_id == user_id)
            )
            profile: Optional[UserProfile] = profile_result.scalar_one_or_none()

            lines: list[str] = ["=== ПРОФИЛЬ ПОЛЬЗОВАТЕЛЯ ==="]

            if profile is not None:
                skin_type_str = (
                    profile.skin_type.value
                    if profile.skin_type is not None
                    else "не указан"
                )
                lines.append(f"Тип кожи: {skin_type_str}")
                lines.append(f"Премиум: {is_premium_str}")

                if profile.sensitivity:
                    lines.append(f"Чувствительность: {profile.sensitivity}")

                if profile.pregnancy:
                    lines.append("Беременность: Да")

                if profile.concerns:
                    concerns_str = ", ".join(str(c) for c in profile.concerns[:6])
                    lines.append(f"Проблемы кожи: {concerns_str}")

                if profile.allergies:
                    allergies_str = ", ".join(str(a) for a in profile.allergies[:6])
                    lines.append(f"Аллергии: {allergies_str}")

                if profile.strict_mode:
                    lines.append("Строгий режим: Да")
            else:
                # Minimal profile — only premium flag available
                lines.append("Тип кожи: не указан")
                lines.append(f"Премиум: {is_premium_str}")

            return "\n".join(lines)

        except Exception as exc:
            logger.warning(
                "SpiritContextBuilder: could not load profile for user %d: %s",
                user_id,
                exc,
            )
            return None

    async def _build_analysis_section(
        self, analysis_id: int, db: AsyncSession
    ) -> Optional[str]:
        """
        L3 — Load one Analysis record and format its summary block.

        The product name is resolved in priority order:
        1. CosmeticProduct.name linked to this analysis
        2. Truncated raw_input (≤80 chars)
        """
        try:
            analysis_result = await db.execute(
                select(Analysis).where(Analysis.id == analysis_id)
            )
            analysis: Optional[Analysis] = analysis_result.scalar_one_or_none()
            if analysis is None:
                return None

            # Resolve product name ─────────────────────────────────────
            product_name: str = ""
            try:
                cp_result = await db.execute(
                    select(CosmeticProduct).where(
                        CosmeticProduct.analysis_id == analysis_id
                    )
                )
                cp = cp_result.scalar_one_or_none()
                if cp and cp.name:
                    product_name = cp.name
            except Exception:
                pass  # CosmeticProduct lookup is optional

            if not product_name:
                raw = (analysis.raw_input or "").strip()
                product_name = (raw[:80] + "…") if len(raw) > 80 else raw

            # Score ────────────────────────────────────────────────────
            score_str = (
                f"{analysis.final_score:.1f}"
                if analysis.final_score is not None
                else "—"
            )

            # Key ingredients ──────────────────────────────────────────
            key_ingredients: list[str] = []
            if analysis.parsed_ingredients and isinstance(
                analysis.parsed_ingredients, list
            ):
                for item in analysis.parsed_ingredients[:_MAX_KEY_INGREDIENTS]:
                    if isinstance(item, dict):
                        name = item.get("inci_name") or item.get("raw_text") or ""
                        if name:
                            key_ingredients.append(str(name))

            ingredients_str = (
                ", ".join(key_ingredients) if key_ingredients else "нет данных"
            )

            lines: list[str] = [
                "=== ТЕКУЩИЙ АНАЛИЗ ===",
                f"Продукт: {product_name}",
                f"Оценка: {score_str}/10",
                f"Ключевые ингредиенты: {ingredients_str}",
            ]

            # Include top-level LLM summary when present (condensed)
            if analysis.llm_output:
                summary = analysis.llm_output.strip()[:300]
                if summary:
                    lines.append(f"Резюме: {summary}")

            return "\n".join(lines)

        except Exception as exc:
            logger.warning(
                "SpiritContextBuilder: could not load analysis %d: %s",
                analysis_id,
                exc,
            )
            return None

    async def _build_bag_section(
        self,
        user_id: int,
        cosmetic_bag_id: Optional[int],
        db: AsyncSession,
    ) -> Optional[str]:
        """
        L2 — Report the number of products in the cosmetic bag / routine.

        When ``cosmetic_bag_id`` is provided it is treated as a ``Routine.id``
        and the count of ``RoutineProduct`` rows for that routine is returned.
        When omitted, the total count of ``CosmeticProduct`` rows owned by the
        user is used instead.
        """
        try:
            lines: list[str] = ["=== КОСМЕТИЧКА ==="]

            if cosmetic_bag_id is not None:
                # Try to find the routine and count its products
                routine_result = await db.execute(
                    select(Routine).where(
                        Routine.id == cosmetic_bag_id,
                        Routine.user_id == user_id,
                    )
                )
                routine: Optional[Routine] = routine_result.scalar_one_or_none()
                if routine is not None:
                    count_result = await db.execute(
                        select(func.count(RoutineProduct.id)).where(
                            RoutineProduct.routine_id == cosmetic_bag_id
                        )
                    )
                    product_count: int = count_result.scalar_one() or 0
                    lines.append(f"Рутина: {routine.name}")
                    lines.append(f"Продуктов в рутине: {product_count}")
                else:
                    # Routine not found — fall back to total products
                    logger.debug(
                        "SpiritContextBuilder: routine %d not found for user %d, "
                        "falling back to total product count",
                        cosmetic_bag_id,
                        user_id,
                    )
                    count_result = await db.execute(
                        select(func.count(CosmeticProduct.id)).where(
                            CosmeticProduct.user_id == user_id
                        )
                    )
                    total: int = count_result.scalar_one() or 0
                    lines.append(f"Продуктов в рутине: {total}")
            else:
                # No specific bag ID — count all products for the user
                count_result = await db.execute(
                    select(func.count(CosmeticProduct.id)).where(
                        CosmeticProduct.user_id == user_id
                    )
                )
                total = count_result.scalar_one() or 0
                lines.append(f"Продуктов в рутине: {total}")

            return "\n".join(lines)

        except Exception as exc:
            logger.warning(
                "SpiritContextBuilder: could not build bag section for user %d: %s",
                user_id,
                exc,
            )
            return None

    async def _build_history_section(
        self, user_id: int, db: AsyncSession
    ) -> Optional[str]:
        """
        L4 — Fetch the last ``_MAX_HISTORY_ITEMS`` analyses and format a
        compact history block listing product summaries and scores.
        """
        try:
            # Prefer AnalysisHistory (richer snapshot) over raw Analysis rows
            history_result = await db.execute(
                select(AnalysisHistory)
                .where(AnalysisHistory.user_id == user_id)
                .order_by(AnalysisHistory.created_at.desc())
                .limit(_MAX_HISTORY_ITEMS)
            )
            history_rows = history_result.scalars().all()

            if not history_rows:
                # No AnalysisHistory rows — fall back to raw Analysis table
                analysis_result = await db.execute(
                    select(Analysis)
                    .where(Analysis.user_id == user_id)
                    .order_by(Analysis.created_at.desc())
                    .limit(_MAX_HISTORY_ITEMS)
                )
                analyses = analysis_result.scalars().all()

                if not analyses:
                    return None

                lines: list[str] = ["=== ИСТОРИЯ АНАЛИЗОВ ==="]
                for idx, a in enumerate(analyses, start=1):
                    raw_short = (a.raw_input or "")[:60].strip()
                    score_str = (
                        f"{a.final_score:.1f}" if a.final_score is not None else "—"
                    )
                    lines.append(f"{idx}. {raw_short} — оценка {score_str}/10")
                return "\n".join(lines)

            lines = ["=== ИСТОРИЯ АНАЛИЗОВ ==="]
            for idx, h in enumerate(history_rows, start=1):
                data = h.analysis_data or {}
                # analysis_data is a snapshot dict — extract best available name
                product_name = (
                    data.get("product_name") or data.get("raw_input", "")[:60]
                )
                score = data.get("final_score")
                score_str = f"{float(score):.1f}" if score is not None else "—"
                lines.append(f"{idx}. {product_name} — оценка {score_str}/10")

            return "\n".join(lines)

        except Exception as exc:
            logger.warning(
                "SpiritContextBuilder: could not build history for user %d: %s",
                user_id,
                exc,
            )
            return None


# Module-level singleton
spirit_context_builder = SpiritContextBuilder()
