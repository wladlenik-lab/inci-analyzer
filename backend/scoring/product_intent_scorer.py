"""
Product Intent Scorer — оценивает насколько формула соответствует заявленному типу продукта.

Для каждого типа продукта применяется своя специализированная логика:
- Cleanser: иерархия мягкости ПАВ
- Toner: алкоголь + гидратация
- Serum: концентрация активов
- Moisturizer: триада увлажнения (humectant + emollient + occlusive)
- Sunscreen: покрытие UVA + UVB
- Exfoliant: кислоты + буферизация
- Shampoo/Conditioner: специфика волосяного ухода
"""

from typing import Dict, List, Optional, Set, Tuple

from backend.parser.models import ParsedIngredient
from backend.scoring.models import TIER_WEIGHTS

# ─────────────────────────────────────────────────────────────────────────────
# SURFACTANT GENTLENESS DATABASE
# Чем выше score — тем мягче ПАВ.
# ─────────────────────────────────────────────────────────────────────────────
SURFACTANT_GENTLENESS: Dict[str, float] = {
    # Amino acid surfactants — самые мягкие (pH-совместимы с кожей)
    "sodium lauroyl sarcosinate": 10.0,
    "sodium cocoyl sarcosinate": 10.0,
    "sodium lauroyl glutamate": 10.0,
    "sodium cocoyl glutamate": 10.0,
    "sodium lauroyl aspartate": 10.0,
    "potassium cocoyl glycinate": 10.0,
    "sodium cocoyl glycinate": 10.0,
    # Glucosides — очень мягкие
    "decyl glucoside": 9.0,
    "coco glucoside": 9.0,
    "caprylyl/capryl glucoside": 9.0,
    "lauryl glucoside": 8.5,
    # Isethionates
    "sodium cocoyl isethionate": 8.5,
    "sodium lauroyl methyl isethionate": 8.0,
    "disodium cocoyl glutamate": 8.5,
    # Amphoterics / betaines — мягкие, хорошие вторичные ПАВ
    "cocamidopropyl betaine": 7.5,
    "cocamidopropyl hydroxysultaine": 7.5,
    "disodium cocoamphodiacetate": 8.0,
    "sodium cocoamphoacetate": 8.0,
    # SLES — умеренно мягкий (не SLS)
    "sodium laureth sulfate": 5.0,
    "sodium laureth-2 sulfate": 5.0,
    "ammonium laureth sulfate": 5.0,
    # Sulfosuccinates — мягкие вторичные
    "disodium laureth sulfosuccinate": 7.0,
    # SLS — агрессивный
    "sodium lauryl sulfate": 2.0,
    "ammonium lauryl sulfate": 2.5,
    # Прочие анионики
    "sodium c12-14 olefin sulfonate": 4.0,
    "tea-lauryl sulfate": 3.0,
}

UV_FILTERS_UVA: Set[str] = {
    "avobenzone",
    "butyl methoxydibenzoylmethane",
    "tinosorb m",
    "methylene bis-benzotriazolyl",
    "tinosorb s",
    "bis-ethylhexyloxyphenol methoxyphenyl triazine",
    "mexoryl sx",
    "terephthalylidene dicamphor sulfonic acid",
    "mexoryl xl",
    "drometrizole trisiloxane",
    "zinc oxide",  # broad spectrum
}

UV_FILTERS_UVB: Set[str] = {
    "octinoxate",
    "ethylhexyl methoxycinnamate",
    "octocrylene",
    "octyl salicylate",
    "ethylhexyl salicylate",
    "homosalate",
    "ensulizole",
    "phenylbenzimidazole sulfonic acid",
    "titanium dioxide",
    "zinc oxide",  # broad spectrum
}

# Гумектанты (притягивают воду)
HUMECTANTS: Set[str] = {
    "glycerin",
    "glycerol",
    "hyaluronic acid",
    "sodium hyaluronate",
    "urea",
    "betaine",
    "sodium pca",
    "panthenol",
    "propanediol",
    "butylene glycol",
    "sorbitol",
    "honey",
    "aloe vera",
    "sodium lactate",
}

# Эмоленты (разглаживают и смягчают)
EMOLLIENTS: Set[str] = {
    "squalane",
    "jojoba",
    "simmondsia chinensis",
    "cetyl alcohol",
    "stearyl alcohol",
    "cetearyl alcohol",
    "dimethicone",
    "cyclomethicone",
    "caprylic",
    "capric triglyceride",
    "isopropyl myristate",
    "isopropyl palmitate",
    "c12-15 alkyl benzoate",
    "shea butter",
    "butyrospermum parkii",
    "mineral oil",
    "paraffinum liquidum",
    "meadowfoam",
    "limnanthes alba",
}

# Окклюзивы (запечатывают влагу)
OCCLUSIVES: Set[str] = {
    "petrolatum",
    "vaseline",
    "beeswax",
    "cera alba",
    "carnauba wax",
    "candelilla wax",
    "lanolin",
    "dimethicone",  # тоже окклюзив в высоких концентрациях
    "zinc oxide",
}

# Кислоты-эксфолианты AHA
AHA_ACIDS: Set[str] = {
    "glycolic acid",
    "lactic acid",
    "mandelic acid",
    "malic acid",
    "tartaric acid",
    "citric acid",  # pH-регулятор + слабый AHA
}
# BHA
BHA_ACIDS: Set[str] = {
    "salicylic acid",
    "betahydroxy acid",
    "beta-hydroxy acid",
}
# PHA — мягче AHA
PHA_ACIDS: Set[str] = {
    "gluconolactone",
    "lactobionic acid",
    "galactose",
}


class ProductIntentScorer:
    """Оценивает соответствие формулы ожидаемому типу продукта."""

    # ── Helpers ───────────────────────────────────────────────────────────────

    @staticmethod
    def _blob(ping: ParsedIngredient) -> str:
        fn = " ".join(ping.functions or [])
        itype = str(getattr(ping.ingredient_type, "value", ping.ingredient_type) or "")
        return f"{ping.raw_text} {ping.inci_name or ''} {fn} {itype}".lower()

    @staticmethod
    def _in_blob(keywords: Set[str] | List[str], blob: str) -> bool:
        return any(k in blob for k in keywords)

    @staticmethod
    def _tier_weight(ping: ParsedIngredient) -> float:
        return TIER_WEIGHTS.get(ping.concentration_tier.value, 0.02)

    @staticmethod
    def _is_impactful(ping: ParsedIngredient) -> bool:
        return ping.concentration_tier.value in ("high", "medium_high", "medium")

    # ── Dispatcher ────────────────────────────────────────────────────────────

    @staticmethod
    def calculate(
        ingredients: List[ParsedIngredient],
        product_type_id: Optional[int],
        strict_mode: bool = False,
    ) -> Tuple[float, List[str], List[str]]:
        pid = product_type_id or 11
        dispatch = {
            1: ProductIntentScorer._cleanser,
            2: ProductIntentScorer._toner,
            3: ProductIntentScorer._serum,
            4: ProductIntentScorer._moisturizer,
            5: ProductIntentScorer._sunscreen,
            6: ProductIntentScorer._mask,
            7: ProductIntentScorer._exfoliant,
            8: ProductIntentScorer._shampoo,
            9: ProductIntentScorer._conditioner,
            10: ProductIntentScorer._hair_treatment,
        }
        fn = dispatch.get(pid, ProductIntentScorer._general)
        score, positives, concerns = fn(ingredients, strict_mode)
        return round(max(0.0, min(10.0, score)), 1), positives[:5], concerns[:5]

    # ── 1. Cleanser ───────────────────────────────────────────────────────────

    @staticmethod
    def _cleanser(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Оценка умывалки/клинсера.
        Главный критерий — мягкость ПАВ (surfactant gentleness hierarchy).
        """
        score = 5.0
        positives: List[str] = []
        concerns: List[str] = []
        has_surfactant = False
        gentleness_sum = 0.0
        surfactant_count = 0

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)

            # Ищем ПАВ по базе мягкости
            for surf_name, gentleness in SURFACTANT_GENTLENESS.items():
                if surf_name in blob:
                    has_surfactant = True
                    surfactant_count += 1
                    weighted_gentleness = gentleness * w
                    gentleness_sum += weighted_gentleness

                    if gentleness >= 8.0 and ProductIntentScorer._is_impactful(ping):
                        positives.append(
                            f"{ping.raw_text} — мягкий ПАВ ({gentleness:.0f}/10)"
                        )
                    elif gentleness <= 3.0 and ProductIntentScorer._is_impactful(ping):
                        penalty = 2.0 if strict_mode else 1.5
                        score -= penalty
                        concerns.append(
                            f"{ping.raw_text} — агрессивный ПАВ, может нарушить барьер"
                        )
                    break

            # Бонусные уходовые ингредиенты в умывалке
            if any(
                k in blob for k in ["glycerin", "panthenol", "ceramide", "allantoin"]
            ):
                if ProductIntentScorer._is_impactful(ping):
                    score += 0.4 * w
                    if len(positives) < 3:
                        positives.append(
                            f"{ping.raw_text} — сохраняет кожу при очищении"
                        )

            # Штраф за отдушку/спирт высоко в списке
            if any(k in blob for k in ["fragrance", "parfum", "alcohol denat"]):
                if ProductIntentScorer._is_impactful(ping):
                    score -= 0.8 * w
                    concerns.append(f"{ping.raw_text} — нежелателен в умывалке")

        if not has_surfactant:
            score -= 3.0
            concerns.insert(
                0, "В составе не найдены поверхностно-активные вещества (ПАВ)"
            )
        elif surfactant_count > 0:
            # Пересчитываем score на основе средней мягкости ПАВ
            avg_gentleness = gentleness_sum / surfactant_count
            score += (avg_gentleness - 5.0) * 0.35  # центрируем вокруг 5.0

        return score, positives, concerns

    # ── 2. Toner ──────────────────────────────────────────────────────────────

    @staticmethod
    def _toner(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Тонер: должен гидратировать и опционально доставлять активы.
        Denatured alcohol в топ-5 — красный флаг.
        """
        score = 6.0
        positives: List[str] = []
        concerns: List[str] = []
        has_hydrator = False

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            pos = ping.position

            # Denatured alcohol высоко в списке = денатурирует и сушит
            if "alcohol denat" in blob or "denatured alcohol" in blob:
                if pos <= 5:
                    score -= 2.5
                    concerns.insert(
                        0, "Denatured alcohol в топ-5 — тонер высушивает кожу"
                    )
                elif pos <= 10:
                    score -= 1.0
                    concerns.append(
                        "Denatured alcohol в средней позиции — умеренный риск сушки"
                    )

            # Гидраторы — обязательны для тонера
            if ProductIntentScorer._in_blob(HUMECTANTS, blob):
                if ProductIntentScorer._is_impactful(ping):
                    has_hydrator = True
                    score += 0.6 * w
                    if len(positives) < 2:
                        positives.append(f"{ping.raw_text} — гидрация")

            # Активы бонусом
            if any(
                k in blob
                for k in ["niacinamide", "centella", "allantoin", "peptide", "ceramide"]
            ):
                if ProductIntentScorer._is_impactful(ping):
                    score += 0.5 * w
                    positives.append(f"{ping.raw_text} — функциональный актив в тонере")

            # Кислоты в тонере (кислотный тонер) — нормально
            if ProductIntentScorer._in_blob(AHA_ACIDS | BHA_ACIDS, blob):
                if ProductIntentScorer._is_impactful(ping):
                    score += 0.4 * w
                    positives.append(f"{ping.raw_text} — эксфолиирующий тонер")

            # Отдушка/масла — штраф
            if any(k in blob for k in ["fragrance", "parfum", "essential oil"]):
                score -= 0.6 * w

        if not has_hydrator:
            score -= 2.0
            concerns.insert(
                0,
                "Тонер не содержит значимых гидраторов — базовое требование не выполнено",
            )

        return score, positives, concerns

    # ── 3. Serum ──────────────────────────────────────────────────────────────

    @staticmethod
    def _serum(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Сыворотка: КОНЦЕНТРАЦИЯ активов — главный критерий.
        Активы в trace-тире = маркетинг, штраф.
        """
        score = (
            4.0  # Начинаем ниже — сыворотка должна ЗАРАБОТАТЬ высокую оценку активами
        )
        positives: List[str] = []
        concerns: List[str] = []

        SERUM_ACTIVES: Dict[str, str] = {
            "niacinamide": "себоконтроль, поры, выравнивание тона",
            "retinol": "антивозрастной, обновление клеток",
            "retinal": "антивозрастной (сильнее ретинола)",
            "ascorbic acid": "витамин C, антиоксидант, яркость",
            "sodium ascorbyl phosphate": "стабильный витамин C",
            "ascorbyl glucoside": "мягкий витамин C",
            "peptide": "антивозрастной, упругость",
            "salicylic acid": "BHA, антиакне, поры",
            "azelaic acid": "постакне, розацеа, пигментация",
            "tranexamic acid": "депигментация",
            "glycolic acid": "AHA, обновление",
            "lactic acid": "мягкий AHA, гидратация",
            "mandelic acid": "мягкий AHA, антиакне",
            "hyaluronic acid": "интенсивная гидратация",
            "ceramide": "восстановление барьера",
            "centella asiatica": "заживление, успокоение",
            "bakuchiol": "натуральная альтернатива ретинолу",
            "kojic acid": "депигментация",
            "arbutin": "депигментация",
        }

        actives_found_impactful = 0
        actives_found_marketing = 0

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            for active_key, active_desc in SERUM_ACTIVES.items():
                if active_key in blob:
                    if is_impactful:
                        actives_found_impactful += 1
                        score += 1.5 * w
                        positives.append(
                            f"{ping.raw_text} — {active_desc} (рабочая концентрация)"
                        )
                    else:
                        actives_found_marketing += 1
                        # Не добавляем к score — маркетинг
                    break

            # Штраф за отдушку
            if any(k in blob for k in ["fragrance", "parfum"]):
                score -= 0.8 * w
                if is_impactful:
                    concerns.append(
                        f"{ping.raw_text} — нежелателен в концентрированной сыворотке"
                    )

        if actives_found_impactful == 0:
            score -= 3.0
            concerns.insert(
                0,
                "Сыворотка без активов в рабочих концентрациях — формально водный раствор",
            )
        elif actives_found_impactful >= 3:
            score += 1.0  # Бонус за multi-active формулу

        if actives_found_marketing > 2:
            concerns.append(
                f"{actives_found_marketing} активов присутствуют лишь в следовых количествах (маркетинг)"
            )

        return score, positives, concerns

    # ── 4. Moisturizer ────────────────────────────────────────────────────────

    @staticmethod
    def _moisturizer(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Крем/увлажнитель: ТРИАДА увлажнения.
        Humectant (тянет воду) + Emollient (смягчает) + Occlusive (запечатывает).
        """
        score = 5.0
        positives: List[str] = []
        concerns: List[str] = []
        has_humectant = False
        has_emollient = False
        has_occlusive = False
        has_ceramide = False

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            if ProductIntentScorer._in_blob(HUMECTANTS, blob) and is_impactful:
                if not has_humectant:
                    has_humectant = True
                    score += 1.5 * w
                    positives.append(f"{ping.raw_text} — гумектант (притягивает влагу)")
                else:
                    score += 0.5 * w

            if ProductIntentScorer._in_blob(EMOLLIENTS, blob) and is_impactful:
                if not has_emollient:
                    has_emollient = True
                    score += 1.2 * w
                    positives.append(f"{ping.raw_text} — эмолент (разглаживает)")
                else:
                    score += 0.3 * w

            if ProductIntentScorer._in_blob(OCCLUSIVES, blob) and is_impactful:
                if not has_occlusive:
                    has_occlusive = True
                    score += 1.0 * w
                    positives.append(f"{ping.raw_text} — окклюзив (запечатывает влагу)")

            if "ceramide" in blob and is_impactful:
                if not has_ceramide:
                    has_ceramide = True
                    score += 1.5 * w
                    positives.append(
                        f"{ping.raw_text} — церамид, восстановление барьера ✓"
                    )

            if (
                any(k in blob for k in ["fragrance", "parfum", "alcohol denat"])
                and is_impactful
            ):
                score -= 0.7 * w
                concerns.append(f"{ping.raw_text} — нежелателен в крем-основе")

        # Бонус за полную триаду
        triad_count = sum([has_humectant, has_emollient, has_occlusive])
        if triad_count == 3:
            score += 1.5
            positives.insert(
                0, "Полная триада увлажнения: гумектант + эмолент + окклюзив ✓"
            )
        elif triad_count == 2:
            score += 0.5
        elif triad_count <= 1:
            score -= 2.0
            concerns.insert(
                0, "Триада увлажнения неполная — крем не даёт комплексного увлажнения"
            )

        return score, positives, concerns

    # ── 5. Sunscreen ──────────────────────────────────────────────────────────

    @staticmethod
    def _sunscreen(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Санскрин: покрытие UVA + UVB критично.
        Без UVA — серьёзный недостаток (старение + риск рака).
        """
        score = 3.0  # Стартуем низко — нужно заработать защитой
        positives: List[str] = []
        concerns: List[str] = []
        uva_covered = False
        uvb_covered = False

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            if ProductIntentScorer._in_blob(UV_FILTERS_UVA, blob):
                if is_impactful and not uva_covered:
                    uva_covered = True
                    score += 3.0 * w
                    positives.append(f"{ping.raw_text} — UVA-фильтр ✓")

            if ProductIntentScorer._in_blob(UV_FILTERS_UVB, blob):
                if is_impactful and not uvb_covered:
                    uvb_covered = True
                    score += 2.5 * w
                    positives.append(f"{ping.raw_text} — UVB-фильтр ✓")

            # Zinc oxide / Titanium dioxide — широкий спектр
            if "zinc oxide" in blob and is_impactful:
                score += 1.0 * w  # доп. бонус
                if not any(
                    "Zinc oxide" in p or "zinc oxide" in p.lower() for p in positives
                ):
                    positives.append(
                        f"{ping.raw_text} — минеральный фильтр широкого спектра ✓"
                    )

            # Антиоксиданты в санскрине — реальный плюс
            if (
                any(k in blob for k in ["tocopherol", "niacinamide", "ascorb"])
                and is_impactful
            ):
                score += 0.4 * w
                if len(positives) < 4:
                    positives.append(f"{ping.raw_text} — антиоксидант усиливает защиту")

            if any(k in blob for k in ["fragrance", "parfum"]) and is_impactful:
                score -= 0.6 * w
                concerns.append(
                    f"{ping.raw_text} — отдушка в санскрине нежелательна (фотосенсибилизация)"
                )

        if not uva_covered and not uvb_covered:
            score = 0.0
            concerns.insert(0, "КРИТИЧНО: не найдены UV-фильтры — это не санскрин")
        elif not uva_covered:
            score -= 3.0
            concerns.insert(
                0,
                "Нет UVA-фильтра — не защищает от старения и глубокого повреждения ДНК",
            )
        elif not uvb_covered:
            score -= 2.0
            concerns.insert(0, "Нет UVB-фильтра — не защищает от солнечных ожогов")
        else:
            score += 2.0  # Бонус за полный широкий спектр
            positives.insert(0, "Широкий спектр UVA + UVB ✓")

        return score, positives, concerns

    # ── 6. Mask ───────────────────────────────────────────────────────────────

    @staticmethod
    def _mask(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Маска: глина/очищающие OR уходовые активы в значимых концентрациях.
        """
        score = 6.0
        positives: List[str] = []
        concerns: List[str] = []
        has_clay_or_active = False

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            if (
                any(
                    k in blob
                    for k in ["kaolin", "bentonite", "clay", "montmorillonite"]
                )
                and is_impactful
            ):
                has_clay_or_active = True
                score += 1.5 * w
                positives.append(f"{ping.raw_text} — очищающий компонент маски ✓")

            if (
                any(
                    k in blob
                    for k in ["hyaluron", "ceramide", "niacinamide", "centella"]
                )
                and is_impactful
            ):
                has_clay_or_active = True
                score += 0.8 * w
                positives.append(f"{ping.raw_text} — уходовый актив в маске")

            if (
                ProductIntentScorer._in_blob(AHA_ACIDS | BHA_ACIDS, blob)
                and is_impactful
            ):
                has_clay_or_active = True
                score += 1.0 * w
                positives.append(f"{ping.raw_text} — эксфолиирующая маска")

            if any(k in blob for k in ["fragrance", "parfum"]) and is_impactful:
                score -= 0.7 * w

        if not has_clay_or_active:
            score -= 2.5
            concerns.insert(
                0,
                "Маска не содержит функциональных активов — по сути обычный уход в другой форме",
            )

        return score, positives, concerns

    # ── 7. Exfoliant ──────────────────────────────────────────────────────────

    @staticmethod
    def _exfoliant(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Эксфолиант: тип кислоты + наличие буферных/успокаивающих компонентов.
        PHA мягче AHA мягче BHA (по потенциалу раздражения).
        """
        score = 4.0
        positives: List[str] = []
        concerns: List[str] = []
        has_acid = False

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            if ProductIntentScorer._in_blob(PHA_ACIDS, blob) and is_impactful:
                has_acid = True
                score += 2.5 * w
                positives.append(f"{ping.raw_text} — PHA, самый мягкий эксфолиант ✓")

            elif ProductIntentScorer._in_blob(AHA_ACIDS, blob) and is_impactful:
                has_acid = True
                score += 2.0 * w
                positives.append(f"{ping.raw_text} — AHA-эксфолиант, обновление кожи ✓")

            elif ProductIntentScorer._in_blob(BHA_ACIDS, blob) and is_impactful:
                has_acid = True
                score += 2.0 * w
                positives.append(f"{ping.raw_text} — BHA, работает внутри поры ✓")

            # Буферные/успокаивающие — бонус
            if (
                any(k in blob for k in ["panthenol", "allantoin", "centella", "aloe"])
                and is_impactful
            ):
                score += 0.5 * w
                positives.append(f"{ping.raw_text} — успокаивает после кислот ✓")

            if (
                any(k in blob for k in ["fragrance", "parfum", "essential oil"])
                and is_impactful
            ):
                score -= 1.2 * w
                concerns.append(
                    f"{ping.raw_text} — ОПАСНО с кислотами: риск раздражения и ожогов"
                )

        if not has_acid:
            score -= 4.0
            concerns.insert(
                0,
                "Эксфолиант без идентифицированных кислот — возможно только физический скраб",
            )

        return score, positives, concerns

    # ── 8. Shampoo ────────────────────────────────────────────────────────────

    @staticmethod
    def _shampoo(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Шампунь: очищение волос + здоровье кожи головы.
        SLES допустим для волос (в отличие от лица). SLS — спорно.
        """
        score = 5.0
        positives: List[str] = []
        concerns: List[str] = []
        has_surfactant = False

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            for surf_name, gentleness in SURFACTANT_GENTLENESS.items():
                if surf_name in blob:
                    has_surfactant = True
                    if gentleness >= 7.0 and is_impactful:
                        score += 1.0 * w
                        positives.append(f"{ping.raw_text} — мягкий ПАВ для волос ✓")
                    elif gentleness <= 2.5 and is_impactful:
                        score -= 0.8 * w if not strict_mode else 1.2 * w
                        concerns.append(
                            f"{ping.raw_text} — агрессивный ПАВ, пересушивает"
                        )
                    break

            # Специфика шампуня: польза для волос
            if (
                any(
                    k in blob
                    for k in ["panthenol", "keratin", "protein", "amino acid", "biotin"]
                )
                and is_impactful
            ):
                score += 0.6 * w
                positives.append(f"{ping.raw_text} — укрепляет волос")

            # Против перхоти / жирности кожи головы
            if (
                any(
                    k in blob
                    for k in [
                        "zinc pyrithione",
                        "piroctone",
                        "selenium",
                        "salicylic",
                        "climbazole",
                    ]
                )
                and is_impactful
            ):
                score += 1.0 * w
                positives.append(
                    f"{ping.raw_text} — антиперхотный/регулирующий компонент ✓"
                )

            if (
                any(
                    k in blob
                    for k in ["formaldehyde", "dmdm hydantoin", "quaternium-15"]
                )
                and is_impactful
            ):
                score -= 2.0
                concerns.insert(
                    0, f"{ping.raw_text} — формальдегид-донор, токсичный консервант"
                )

        if not has_surfactant:
            score -= 3.0
            concerns.insert(0, "Шампунь без ПАВ — не очищает")

        return score, positives, concerns

    # ── 9. Conditioner ───────────────────────────────────────────────────────

    @staticmethod
    def _conditioner(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Кондиционер: четвертичный аммоний + жирные спирты — основа.
        Анионные ПАВ (шампуньные) — большой штраф.
        """
        score = 5.0
        positives: List[str] = []
        concerns: List[str] = []
        has_conditioning_agent = False

        CATIONIC_AGENTS: Set[str] = {
            "behentrimonium chloride",
            "behentrimonium methosulfate",
            "cetrimonium chloride",
            "cetrimonium bromide",
            "guar hydroxypropyltrimonium chloride",
            "polyquaternium",
        }
        FATTY_ALCOHOLS: Set[str] = {
            "cetyl alcohol",
            "stearyl alcohol",
            "cetearyl alcohol",
            "behenyl alcohol",
        }
        ANIONIC_SURFACTANTS_BAD: Set[str] = {
            "sodium lauryl sulfate",
            "sodium laureth sulfate",
            "ammonium lauryl sulfate",
            "ammonium laureth sulfate",
        }

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            if ProductIntentScorer._in_blob(CATIONIC_AGENTS, blob) and is_impactful:
                has_conditioning_agent = True
                score += 2.0 * w
                positives.append(f"{ping.raw_text} — кондиционирующий агент ✓")

            if ProductIntentScorer._in_blob(FATTY_ALCOHOLS, blob) and is_impactful:
                has_conditioning_agent = True
                score += 1.0 * w
                positives.append(
                    f"{ping.raw_text} — жирный спирт, текстура и мягкость ✓"
                )

            if (
                any(
                    k in blob
                    for k in ["panthenol", "protein", "ceramide", "argan", "amino acid"]
                )
                and is_impactful
            ):
                score += 0.6 * w
                positives.append(f"{ping.raw_text} — ухаживающий компонент")

            if (
                ProductIntentScorer._in_blob(ANIONIC_SURFACTANTS_BAD, blob)
                and is_impactful
            ):
                score -= 2.5
                concerns.insert(
                    0,
                    f"{ping.raw_text} — анионный ПАВ в кондиционере: нейтрализует кондиционирующий эффект",
                )

        if not has_conditioning_agent:
            score -= 3.0
            concerns.insert(
                0,
                "Кондиционирующий агент не найден — продукт не обеспечивает расчёсываемость",
            )

        return score, positives, concerns

    # ── 10. Hair Treatment ────────────────────────────────────────────────────

    @staticmethod
    def _hair_treatment(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Маска для волос / бондинг-уход: протеины + восстановление структуры.
        """
        score = 5.0
        positives: List[str] = []
        concerns: List[str] = []
        has_treatment_active = False

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            if (
                any(
                    k in blob
                    for k in [
                        "keratin",
                        "protein",
                        "hydrolyzed",
                        "peptide",
                        "amino acid",
                    ]
                )
                and is_impactful
            ):
                has_treatment_active = True
                score += 1.5 * w
                positives.append(f"{ping.raw_text} — восстанавливающий протеин ✓")

            if (
                any(
                    k in blob
                    for k in ["ceramide", "bond", "maleic acid", "bis-aminopropyl"]
                )
                and is_impactful
            ):
                has_treatment_active = True
                score += 2.0 * w
                positives.append(f"{ping.raw_text} — восстановление структуры волоса ✓")

            if (
                any(k in blob for k in ["panthenol", "biotin", "niacinamide"])
                and is_impactful
            ):
                score += 0.5 * w
                positives.append(f"{ping.raw_text} — укрепляет и питает")

            if (
                any(k in blob for k in ["sulfate", "sodium lauryl", "sodium laureth"])
                and is_impactful
            ):
                score -= 1.5
                concerns.append(
                    f"{ping.raw_text} — агрессивный ПАВ мешает восстановлению"
                )

        if not has_treatment_active:
            score -= 3.0
            concerns.insert(
                0,
                "Лечебная маска без восстанавливающих протеинов/активов — по факту обычный кондиционер",
            )

        return score, positives, concerns

    # ── 11. General fallback ──────────────────────────────────────────────────

    @staticmethod
    def _general(
        ingredients: List[ParsedIngredient], strict_mode: bool
    ) -> Tuple[float, List[str], List[str]]:
        """
        Общая оценка для неопознанных или прочих типов продуктов.
        """
        score = 6.5
        positives: List[str] = []
        concerns: List[str] = []

        GENERAL_GOOD: Set[str] = {
            "glycerin",
            "panthenol",
            "ceramide",
            "hyaluron",
            "niacinamide",
            "allantoin",
        }
        GENERAL_BAD: Set[str] = {
            "formaldehyde",
            "dmdm hydantoin",
            "fragrance",
            "parfum",
        }

        for ping in ingredients:
            blob = ProductIntentScorer._blob(ping)
            w = ProductIntentScorer._tier_weight(ping)
            is_impactful = ProductIntentScorer._is_impactful(ping)

            if ProductIntentScorer._in_blob(GENERAL_GOOD, blob) and is_impactful:
                score += 0.5 * w
                positives.append(f"{ping.raw_text}")

            if ProductIntentScorer._in_blob(GENERAL_BAD, blob) and is_impactful:
                score -= 0.7 * w
                concerns.append(f"{ping.raw_text}")

        return score, positives, concerns
