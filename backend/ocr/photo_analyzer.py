import logging
from typing import Optional
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from backend.ocr.ocr_extractor import OCRExtractor
from backend.ocr.ingredient_block_extractor import IngredientBlockExtractor
from backend.parser.inci_parser import INCIParser
from backend.scoring.scoring_engine import ScoringEngine
from backend.scoring.models import ScoringResult

logger = logging.getLogger(__name__)


class AnalysisSummary(BaseModel):
    raw_ocr_text: str
    extracted_ingredients_block: str
    parsed_ingredients_count: int
    parsed_ingredients: list
    scoring_result: ScoringResult


class PhotoAnalyzer:
    def __init__(self, session: AsyncSession, redis_client=None):
        """``redis_client`` is optional — when provided, OCR results are
        cached by SHA-256 of the raw image, eliminating duplicate work
        when the user retries with the same photo."""
        self.session = session
        self.parser = INCIParser(session)
        self.scoring_engine = ScoringEngine(session)
        self.redis_client = redis_client

    async def analyze_photo(
        self,
        image: bytes,
        product_type_id: int,
        skin_type: Optional[str] = None,
        is_pregnant: bool = False,
        strict_mode: bool = False,
        sensitivity: str = "low",
        concerns: list[str] | None = None,
        allergies: list[str] | None = None
    ) -> AnalysisSummary:
        """
        Orchestrates the photo-analysis pipeline.

        Image preprocessing (CLAHE, denoise, deskew, upscaling, adaptive
        threshold) lives inside :class:`OCRExtractor` so we get one cache
        key per *raw* image — preprocessing is deterministic, no need
        to cache it separately. Previously this method also called
        ``ImagePreprocessor.process``, which meant we paid for cv2 work
        twice on every photo.
        """
        logger.info("Starting photo analysis pipeline")

        # 1. OCR (preprocess + multi-PSM + cache, all wrapped in to_thread).
        raw_text = await OCRExtractor.extract(image, redis_client=self.redis_client)
        logger.info("OCR extracted text length=%d", len(raw_text))

        if not raw_text:
            raise ValueError("No text could be extracted from the image.")

        # 2. Cut out the ingredient block from any surrounding label copy.
        ingredients_block = IngredientBlockExtractor.extract(raw_text)
        logger.info("Ingredient block length=%d", len(ingredients_block))

        # 3. INCI parsing (DB-backed normaliser).
        parsed_ingredients = await self.parser.parse(ingredients_block)
        logger.info("INCI parse identified=%d", len(parsed_ingredients))

        if not parsed_ingredients:
            raise ValueError(
                "Could not parse any cosmetic ingredients from the extracted text."
            )

        # 4. Score.
        scoring_result = await self.scoring_engine.calculate(
            ingredients=parsed_ingredients,
            product_type_id=product_type_id,
            skin_type=skin_type,
            is_pregnant=is_pregnant,
            strict_mode=strict_mode,
            sensitivity=sensitivity,
            concerns=concerns or [],
            allergies=allergies or [],
        )
        logger.info("Scoring complete; final_score=%s", scoring_result.final_score)

        return AnalysisSummary(
            raw_ocr_text=raw_text,
            extracted_ingredients_block=ingredients_block,
            parsed_ingredients_count=len(parsed_ingredients),
            parsed_ingredients=[ping.model_dump() for ping in parsed_ingredients],
            scoring_result=scoring_result,
        )
