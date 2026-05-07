"""
Efficacy Scorer — оценивает эффективность состава для конкретного типа продукта.

Ключевые принципы:
1. Активы в trace-тире (marketing doses) НЕ вносят вклад в эффективность
2. Чем выше концентрация рабочего актива — тем выше вклад
3. Для каждого типа продукта — свои ключевые активы
"""

from typing import Dict, List, Optional, Tuple

from backend.parser.models import ParsedIngredient
from backend.scoring.models import TIER_WEIGHTS

# ─────────────────────────────────────────────────────────────────────────────
# KEY ACTIVES per product type (product_type_id → dict[keyword → description])
# Trace-tier ингредиенты с этими ключевыми словами = маркетинг, не считаем
# ─────────────────────────────────────────────────────────────────────────────
_ACTIVES_BY_TYPE: Dict[int, Dict[str, str]] = {
    1: {  # Cleanser — эффективность = мягкость очищения + уход при смывании
        "glycerin": "увлажнение при очищении",
        "panthenol": "восстановление при очищении",
        "ceramide": "барьер при очищении",
        "allantoin": "успокоение после умывания",
        "niacinamide": "контроль жирности при очищении",
        "hyaluronic acid": "удержание влаги при очищении",
        "sodium hyaluronate": "удержание влаги при очищении",
    },
    2: {  # Toner
        "niacinamide": "поры, жирность, тон",
        "hyaluronic acid": "гидратация",
        "sodium hyaluronate": "гидратация",
        "glycerin": "базовое увлажнение",
        "centella asiatica": "успокоение, заживление",
        "glycolic acid": "мягкое обновление",
        "lactic acid": "гидратация + обновление",
        "salicylic acid": "очищение пор",
        "allantoin": "успокоение",
        "panthenol": "восстановление",
        "betaine": "осмопротектор, гидрация",
    },
    3: {  # Serum — самые высокие требования к концентрации
        "niacinamide": "поры, жирность, осветление",
        "retinol": "антивозрастной, обновление",
        "retinal": "антивозрастной (эффективнее ретинола)",
        "ascorbic acid": "яркость, антиоксидант",
        "sodium ascorbyl phosphate": "стабильный витамин C",
        "ascorbyl glucoside": "витамин C мягкий",
        "peptide": "упругость, антивозрастной",
        "salicylic acid": "антиакне, поры",
        "azelaic acid": "постакне, розацеа",
        "tranexamic acid": "депигментация",
        "glycolic acid": "обновление клеток",
        "lactic acid": "обновление + гидратация",
        "mandelic acid": "мягкий AHA, антиакне",
        "hyaluronic acid": "интенсивная гидратация",
        "ceramide": "барьер",
        "bakuchiol": "альтернатива ретинолу",
        "kojic acid": "депигментация",
        "arbutin": "депигментация",
        "centella asiatica": "заживление, успокоение",
    },
    4: {  # Moisturizer
        "ceramide": "восстановление барьера",
        "hyaluronic acid": "увлажнение",
        "sodium hyaluronate": "увлажнение",
        "squalane": "эмолент, антиоксидант",
        "glycerin": "гумектант",
        "urea": "интенсивное увлажнение",
        "panthenol": "восстановление",
        "niacinamide": "барьер, поры",
        "cholesterol": "компонент барьера",
        "beta glucan": "успокоение, увлажнение",
        "centella asiatica": "заживление",
        "allantoin": "успокоение, регенерация",
    },
    5: {  # Sunscreen — UV фильтры и антиоксиданты
        "zinc oxide": "широкий спектр UVA+UVB",
        "titanium dioxide": "UVB минеральный",
        "avobenzone": "UVA химический",
        "butyl methoxydibenzoylmethane": "UVA-фильтр",
        "octocrylene": "UVB + стабилизатор",
        "tinosorb": "широкий спектр",
        "mexoryl": "UVA фотостабильный",
        "octinoxate": "UVB",
        "ethylhexyl methoxycinnamate": "UVB-фильтр",
        "homosalate": "UVB-фильтр",
        "tocopherol": "антиоксидант усиливает защиту",
        "niacinamide": "антиоксидант + успокоение",
        "ascorbic acid": "антиоксидант, усиливает SPF",
    },
    6: {  # Mask
        "kaolin": "очищение пор",
        "bentonite": "глубокое очищение",
        "niacinamide": "поры, тон",
        "hyaluronic acid": "гидрация во время маски",
        "ceramide": "барьер",
        "salicylic acid": "антиакне маска",
        "glycolic acid": "обновление маска",
        "centella asiatica": "успокаивающая маска",
        "retinol": "антивозрастная маска",
        "panthenol": "восстановление после маски",
        "allantoin": "успокоение",
    },
    7: {  # Exfoliant
        "glycolic acid": "AHA обновление",
        "lactic acid": "AHA мягкое",
        "mandelic acid": "AHA антиакне",
        "salicylic acid": "BHA поры",
        "gluconolactone": "PHA мягкий",
        "lactobionic acid": "PHA",
        "panthenol": "буфер после кислот",
        "allantoin": "успокоение после кислот",
        "citric acid": "слабый AHA + pH-буфер",
    },
    8: {  # Shampoo
        "panthenol": "укрепление и блеск",
        "keratin": "восстановление структуры",
        "protein": "питание волоса",
        "biotin": "стимуляция роста",
        "zinc pyrithione": "антиперхотный",
        "piroctone olamine": "антиперхотный",
        "salicylic acid": "кожа головы, антиперхотный",
        "niacinamide": "кожа головы, укрепление",
        "amino acid": "питание на молекулярном уровне",
        "caffeine": "стимуляция роста",
    },
    9: {  # Conditioner
        "behentrimonium": "кондиционирование, расчёсываемость",
        "cetrimonium": "антистатик, кондиционирование",
        "panthenol": "восстановление, блеск",
        "protein": "питание",
        "keratin": "восстановление структуры",
        "ceramide": "барьер кутикулы",
        "argan": "питание, блеск",
        "amino acid": "питание на молекулярном уровне",
        "polyquaternium": "кондиционирование, антистатик",
        "dimethicone": "смягчение, блеск",
    },
    10: {  # Hair Treatment
        "keratin": "восстановление структуры",
        "protein": "питание",
        "hydrolyzed": "питание на молекулярном уровне",
        "ceramide": "запечатывание кутикулы",
        "maleic acid": "bond builder",
        "bis-aminopropyl": "bond builder",
        "panthenol": "укрепление",
        "biotin": "рост",
        "amino acid": "восстановление",
        "glutamic acid": "укрепление волоса",
    },
}

# Для типов без специфики (type_id не в словаре) — общие активы
_GENERAL_ACTIVES: Dict[str, str] = {
    "niacinamide": "многофункциональный актив",
    "hyaluronic acid": "гидратация",
    "sodium hyaluronate": "гидратация",
    "ceramide": "барьер",
    "panthenol": "восстановление",
    "glycerin": "увлажнение",
    "centella asiatica": "успокоение",
    "allantoin": "успокоение, регенерация",
    "retinol": "антивозрастной",
    "tocopherol": "антиоксидант",
}


class EfficacyScorer:
    """
    Оценивает эффективность состава для конкретного типа продукта.
    Trace-tier ингредиенты не засчитываются как рабочие.
    """

    @staticmethod
    def calculate(
        ingredients: List[ParsedIngredient],
        category_name: str,
        product_type_id: Optional[int] = None,
    ) -> Tuple[float, List[str], List[str]]:
        """
        Возвращает: (efficacy_score, actives_found, positive_highlights)

        Parameters
        ----------
        ingredients:
            Список разобранных ингредиентов с тирами концентрации.
        category_name:
            Название категории продукта (face_care, hair_care, body_care…).
            Используется как запасной вариант, если product_type_id не передан.
        product_type_id:
            ID типа продукта (1–10). Если передан — применяется
            специфическая для него таблица активов.
        """
        actives_dict = _ACTIVES_BY_TYPE.get(product_type_id or 0) or _GENERAL_ACTIVES

        score = 0.0
        actives_found: List[str] = []
        positive_highlights: List[str] = []
        marketing_actives: List[str] = []  # В trace-тире — не считаем

        for ping in ingredients:
            blob = (
                f"{ping.raw_text} {ping.inci_name or ''} "
                f"{' '.join(ping.functions or [])}".lower()
            )
            w = TIER_WEIGHTS.get(ping.concentration_tier.value, 0.02)
            is_trace = ping.concentration_tier.value == "trace"

            for active_key, active_desc in actives_dict.items():
                if active_key in blob:
                    if is_trace:
                        # Маркетинговая доза — не добавляем к score
                        if ping.raw_text not in marketing_actives:
                            marketing_actives.append(ping.raw_text)
                    else:
                        # Рабочая концентрация
                        contribution = 3.0 * w
                        score += contribution
                        if ping.raw_text not in actives_found:
                            actives_found.append(ping.raw_text)
                        # Только высококонцентрированные активы в highlights
                        if w >= 0.40 and ping.raw_text not in positive_highlights:
                            positive_highlights.append(ping.raw_text)
                    break  # Один ингредиент = одна категория

        # Базовый бонус — любой продукт имеет минимальную базу
        base_bonus = 2.0 if len(ingredients) > 0 else 0.0
        final_score = min(10.0, score + base_bonus)

        # Штраф если ВСЕ найденные активы в trace-тире (маркетинговая формула)
        if len(marketing_actives) > 0 and len(actives_found) == 0:
            final_score = max(0.0, final_score - 2.0)

        return round(final_score, 1), actives_found, positive_highlights
