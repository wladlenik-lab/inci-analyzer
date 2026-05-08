import logging
import asyncio
import importlib.util
from backend.core.config import settings

logger = logging.getLogger(__name__)

MIN_WORDS_THRESHOLD = 5

class OCRExtractor:
    @classmethod
    async def extract(cls, image_bytes: bytes) -> str:
        return await cls._extract_tesseract(image_bytes)
    
    @classmethod
    def _quick_text_check(cls, text: str) -> bool:
        """Quick check if text contains enough words to be valid ingredient list."""
        if not text or not text.strip():
            return False
        words = text.split()
        return len(words) >= MIN_WORDS_THRESHOLD

    @classmethod
    def _clean_ocr_text(cls, raw_text: str) -> str:
        """
        Clean up OCR output without using OpenAI.
        Extracts likely ingredient lines and formats them properly.
        """
        import re

        lines = raw_text.split('\n')
        ingredients = []

        for line in lines:
            line = line.strip()
            if not line:
                continue

            # Skip lines that are clearly not ingredients (headers, percentages, etc.)
            if re.match(r'^(ingredients?|состав|ingredient list|inci|composition)', line, re.IGNORECASE):
                continue
            if re.match(r'^\d+\s*%', line):  # Percentage lines
                continue
            if len(line) < 2:  # Too short
                continue

            # Split by common separators (comma, semicolon, bullet)
            parts = re.split(r'[,;•·]|\band\b|\&', line)
            for part in parts:
                part = part.strip()
                # Clean up: remove extra spaces, normalize
                part = re.sub(r'\s+', ' ', part)
                if part and len(part) > 1:
                    ingredients.append(part)

        # Join with comma - standard INCI format
        return ', '.join(ingredients) if ingredients else raw_text.strip()

    @classmethod
    async def _extract_tesseract(cls, image_bytes: bytes) -> str:
        """
        Extracts text using local Tesseract - FREE, no API key needed.
        Requires pytesseract and tesseract-ocr installed.
        """
        if not importlib.util.find_spec("pytesseract") or not importlib.util.find_spec("PIL"):
            raise RuntimeError("pytesseract and Pillow are required for local Tesseract execution. Install: pip install pytesseract Pillow")

        import pytesseract
        import io
        from PIL import Image

        # Configure Tesseract path if provided
        if settings.TESSERACT_PATH:
            pytesseract.pytesseract.tesseract_cmd = settings.TESSERACT_PATH
            logger.info(f"Using Tesseract from: {settings.TESSERACT_PATH}")

        try:
            # 1. Tesseract pass - FREE local OCR
            image = Image.open(io.BytesIO(image_bytes))
            # Use English and Russian languages for cosmetics labels
            raw_text = await asyncio.to_thread(pytesseract.image_to_string, image, lang='eng+rus')

            if not raw_text.strip():
                return ""

            # Quick pre-filter: if not enough words, reject early
            if not cls._quick_text_check(raw_text):
                logger.warning(f"Image rejected: insufficient text detected ({len(raw_text.split())} words)")
                raise ValueError("No text detected in image. Please photograph the ingredient label in close-up.")

            # 2. Clean up the text locally (NO OpenAI needed - FREE!)
            cleaned_text = cls._clean_ocr_text(raw_text)

            logger.info(f"Tesseract OCR successful: extracted {len(cleaned_text)} characters")
            return cleaned_text

        except ValueError:
            raise  # Re-raise ValueError for proper error handling
        except Exception as e:
            logger.error(f"Tesseract OCR Failed: {e}")
            raise RuntimeError(f"Tesseract extraction failed: {e}")
