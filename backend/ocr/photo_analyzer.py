import asyncio
import logging
from typing import Optional
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from backend.ocr.image_preprocessor import ImagePreprocessor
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
    def __init__(self, session: AsyncSession):
        self.session = session
        self.parser = INCIParser(session)
        self.scoring_engine = ScoringEngine(session)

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
        Orchestrates the entire photo analysis process:
        1. Preprocess Image
        2. OCR Extraction
        3. Block Extraction
        4. INCI Parsing
        5. Scoring
        """
        logger.info("Starting Photo Analysis pipeline...")

        # 1. Preprocess — cv2 ops are synchronous and CPU-bound; running them
        # on the event loop would block all other requests on this worker.
        processed_image = await asyncio.to_thread(ImagePreprocessor.process, image)
        logger.info("Image preprocessed successfully.")

        # 2. Extract Text via OCR (Tesseract is already wrapped in
        # asyncio.to_thread inside OCRExtractor._extract_tesseract).
        raw_text = await OCRExtractor.extract(processed_image)
        logger.info(f"OCR extracted text length: {len(raw_text)}")
        
        if not raw_text:
            raise ValueError("No text could be extracted from the image.")
            
        # 3. Extract Ingredient Block
        ingredients_block = IngredientBlockExtractor.extract(raw_text)
        logger.info(f"Ingredient block extracted. Length: {len(ingredients_block)}")
        
        # 4. Parse INCI
        parsed_ingredients = await self.parser.parse(ingredients_block)
        logger.info(f"INCI Parse complete. Identified {len(parsed_ingredients)} ingredients.")
        
        if not parsed_ingredients:
            raise ValueError("Could not parse any cosmetic ingredients from the extracted text.")
            
        # 5. Score
        scoring_result = await self.scoring_engine.calculate(
            ingredients=parsed_ingredients,
            product_type_id=product_type_id,
            skin_type=skin_type,
            is_pregnant=is_pregnant,
            strict_mode=strict_mode,
            sensitivity=sensitivity,
            concerns=concerns or [],
            allergies=allergies or []
        )
        logger.info("Scoring complete.")
        
        return AnalysisSummary(
            raw_ocr_text=raw_text,
            extracted_ingredients_block=ingredients_block,
            parsed_ingredients_count=len(parsed_ingredients),
            parsed_ingredients=[ping.model_dump() for ping in parsed_ingredients],
            scoring_result=scoring_result
        )
