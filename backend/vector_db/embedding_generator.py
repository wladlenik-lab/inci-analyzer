import logging
import re
import asyncio
from typing import List
from backend.core.config import settings

logger = logging.getLogger(__name__)

class EmbeddingGenerator:
    _primary_model_instance = None  # For English/Latin text
    _multilingual_model_instance = None  # For Russian/multilingual text

    @staticmethod
    def _detect_language(text: str) -> str:
        """
        Detect if text is primarily Russian or English/Latin.
        Returns: 'ru' for Russian, 'en' for English/Latin
        """
        # Count Cyrillic characters
        cyrillic_chars = len(re.findall(r'[\u0400-\u04FF]', text))
        latin_chars = len(re.findall(r'[a-zA-Z]', text))
        
        # If more than 30% Cyrillic, consider it Russian text
        total_chars = cyrillic_chars + latin_chars
        if total_chars == 0:
            return 'en'  # Default to English for non-letter text
        
        cyrillic_ratio = cyrillic_chars / total_chars
        return 'ru' if cyrillic_ratio > 0.3 else 'en'

    @classmethod
    def _get_model_for_texts(cls, texts: List[str]) -> tuple:
        """
        Select appropriate model based on text language.
        Returns: (model_instance, model_name)
        """
        from sentence_transformers import SentenceTransformer
        
        # Detect language of first text as representative
        detected_lang = cls._detect_language(texts[0]) if texts else 'en'
        
        # Use multilingual model for Russian, primary for English/Latin
        if detected_lang == 'ru' and settings.EMBEDDING_LANGUAGE_DETECTION:
            if cls._multilingual_model_instance is None:
                logger.info(f"Loading multilingual embedding model {settings.EMBEDDING_MULTILINGUAL_MODEL}...")
                cls._multilingual_model_instance = SentenceTransformer(settings.EMBEDDING_MULTILINGUAL_MODEL)
            return cls._multilingual_model_instance, settings.EMBEDDING_MULTILINGUAL_MODEL
        else:
            if cls._primary_model_instance is None:
                logger.info(f"Loading primary embedding model {settings.EMBEDDING_MODEL}...")
                cls._primary_model_instance = SentenceTransformer(settings.EMBEDDING_MODEL)
            return cls._primary_model_instance, settings.EMBEDDING_MODEL

    @classmethod
    async def generate_embeddings(cls, texts: List[str]) -> List[List[float]]:
        """
        Generates embeddings for a batch of strings.
        Uses local sentence-transformers models with dual-model setup.
        Automatically selects best model based on text language.
        """
        if not texts:
            return []

        try:
            from sentence_transformers import SentenceTransformer
        except ImportError:
            raise RuntimeError("The 'sentence-transformers' package is not installed. Please install it: pip install sentence-transformers")

        # Get appropriate model based on language
        model, model_name = cls._get_model_for_texts(texts)
        logger.debug(f"Using model {model_name} for language: {cls._detect_language(texts[0])}")

        # encode locally is synchronous, but fast for CPU/GPU. Running in thread pool to prevent event loop blocking.
        embeddings = await asyncio.to_thread(model.encode, texts, convert_to_numpy=True)
        return embeddings.tolist()
