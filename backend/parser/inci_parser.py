import asyncio
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from backend.parser.text_cleaner import TextCleaner
from backend.parser.ingredient_splitter import IngredientSplitter
from backend.parser.inci_normalizer import INCINormalizer
from backend.parser.position_analyzer import PositionAnalyzer
from backend.parser.concentration_extractor import ConcentrationExtractor
from backend.parser.models import ParsedIngredient, ConcentrationTier

logger = logging.getLogger(__name__)

# Bound concurrent INCI normalisation tasks to avoid exhausting the database
# connection pool / triggering deadlocks on long ingredient lists.
_NORMALIZE_CONCURRENCY = 8


class INCIParser:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.normalizer = INCINormalizer(session)

    async def parse(self, raw_text: str) -> list[ParsedIngredient]:
        logger.info(
            "Starting INCI parsing for text structure (length: %d)", len(raw_text)
        )

        # Phase 1: Text Cleaning
        cleaned_text = TextCleaner.clean(raw_text)

        # Phase 2: Splitting
        raw_ingredients = IngredientSplitter.split(cleaned_text)

        parsed_ingredients = []
        stats = {
            "exact_inci": 0, "alias": 0, "fuzzy": 0, "semantic": 0, "llm": 0, "unidentified": 0
        }

        # Phase 3: Normalization (INCI mapping)
        if not self.normalizer._preloaded:
            await self.normalizer.preload_db()

        semaphore = asyncio.Semaphore(_NORMALIZE_CONCURRENCY)

        async def normalize_task(idx, raw_ing):
            async with semaphore:
                logger.debug("Normalizing ingredient %d: '%s'", idx, raw_ing)
                ing, method = await self.normalizer.normalize(raw_ing)
                logger.debug(
                    "Normalized '%s' -> method=%s ingredient=%s",
                    raw_ing,
                    method.value,
                    ing.inci_name if ing else None,
                )
                return idx, raw_ing, ing, method

        tasks = [normalize_task(idx, raw_ing) for idx, raw_ing in enumerate(raw_ingredients)]
        logger.debug(
            "Created %d normalize tasks (concurrency=%d)",
            len(tasks),
            _NORMALIZE_CONCURRENCY,
        )
        results = await asyncio.gather(*tasks)
        logger.debug("Gathered %d normalize results", len(results))

        for idx, raw_ing, ing, method in results:
            stats[method.value] += 1
            
            # Извлекаем концентрацию из сырого текста
            clean_name, concentration, unit = ConcentrationExtractor.extract(raw_ing)
            
            # Рассчитываем tier на основе концентрации или используем trace
            if concentration is not None:
                tier_str = ConcentrationExtractor.calculate_tier(concentration)
                concentration_tier = ConcentrationTier(tier_str)
            else:
                concentration_tier = ConcentrationTier.trace
            
            p_ing = ParsedIngredient(
                position=idx + 1,
                raw_text=clean_name,  # Используем чистое имя без концентрации
                inci_name=ing.inci_name if ing else None,
                ingredient_id=ing.id if ing else None,
                ingredient_type=ing.ingredient_type.value if getattr(ing, 'ingredient_type', None) else None,
                safety_score=ing.safety_score if ing else None,
                ewg_score=ing.ewg_score if ing else None,
                functions=[f.function_name for f in ing.functions] if ing and hasattr(ing, 'functions') else [],
                concentration_tier=concentration_tier,
                concentration=concentration,
                concentration_unit=unit,
                is_identified=ing is not None,
                identification_method=method,
                skin_benefits={sb.skin_type.value: sb.benefit_level.value for sb in getattr(ing, 'skin_benefits', [])} if ing else {}
            )
            parsed_ingredients.append(p_ing)
        
        # Sort by position to ensure original order is maintained
        parsed_ingredients.sort(key=lambda x: x.position)
            
        # Phase 4: Position Logic
        parsed_ingredients = PositionAnalyzer.analyze(parsed_ingredients)
        
        logger.info(f"Parsing complete. Stats: {stats}")
        return parsed_ingredients
