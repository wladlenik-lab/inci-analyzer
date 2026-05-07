"""
Data Source Manager

Coordinates multiple data sources with caching and fallback logic.
Implements the architecture:
1. Check ChromaDB cache first
2. Query external APIs in parallel
3. Fallback to local database if APIs unavailable
4. Cache results for future use
"""

import asyncio
import logging
from typing import Optional, Dict, Any, List
from datetime import datetime
from dataclasses import dataclass

from backend.vector_db.chroma_client import get_ingredients_collection
from backend.vector_db.embedding_generator import EmbeddingGenerator
from backend.core.config import settings

from .ewg_adapter import EWGAdapter
from .incidecoder_adapter import INCIDecoderAdapter
from .cosing_adapter import CosIngAdapter
from .pubmed_adapter import PubMedAdapter
from .paulas_choice_adapter import PaulasChoiceAdapter

logger = logging.getLogger(__name__)


@dataclass
class MergedIngredientData:
    """Consolidated data from multiple sources."""
    inci_name: str
    sources: List[str]
    safety_score: Optional[float]
    ewg_score: Optional[int]
    comedogenicity: Optional[int]
    functions: List[str]
    description: str
    eu_status: Optional[str]
    research_available: bool
    confidence: float
    cache_hit: bool
    merged_at: datetime


class DataSourceManager:
    """
    Manages all external data sources with caching and fallback.
    """

    def __init__(self):
        self.adapters = {
            "ewg": EWGAdapter(),
            "incidecoder": INCIDecoderAdapter(),
            "cosing": CosIngAdapter(),
            "pubmed": PubMedAdapter(),
            "paulas_choice": PaulasChoiceAdapter(),
        }
        self._cache_collection = None
        self._embeddings = None

    def _get_cache_collection(self):
        """Lazy load ChromaDB collection."""
        if self._cache_collection is None:
            self._cache_collection = get_ingredients_collection()
        return self._cache_collection

    async def get_ingredient_data(
        self,
        inci_name: str,
        use_cache: bool = True,
        use_apis: bool = True,
        force_refresh: bool = False
    ) -> Optional[MergedIngredientData]:
        """
        Get comprehensive ingredient data from all sources.

        Args:
            inci_name: Standardized INCI name
            use_cache: Whether to check ChromaDB cache first
            use_apis: Whether to query external APIs
            force_refresh: Whether to bypass cache and re-fetch

        Returns:
            Merged ingredient data from all available sources
        """
        cache_key = inci_name.lower().strip()

        # 1. Check cache first (unless force_refresh)
        if use_cache and not force_refresh:
            cached = await self._check_cache(cache_key)
            if cached:
                cached["cache_hit"] = True
                return MergedIngredientData(**cached)

        # 2. Query external APIs in parallel
        api_data = {}
        if use_apis:
            api_data = await self._fetch_from_apis(inci_name)

        # 3. Merge data from all sources
        merged = self._merge_data(inci_name, api_data)

        # 4. Cache results for future
        if use_apis and api_data and use_cache:
            await self._cache_result(cache_key, merged)

        return merged

    async def _check_cache(self, cache_key: str) -> Optional[Dict]:
        """
        Check ChromaDB for cached ingredient data.
        """
        try:
            collection = self._get_cache_collection()

            # Query by exact ID match
            result = collection.get(
                ids=[f"ds_{cache_key}"],
                include=["metadatas"]
            )

            if result and result["ids"] and len(result["ids"]) > 0:
                metadata = result["metadatas"][0]

                # Check if cache is still valid
                cached_at = datetime.fromisoformat(metadata.get("cached_at", "2000-01-01"))
                age_hours = (datetime.now() - cached_at).total_seconds() / 3600

                # Cache TTL varies by source
                if age_hours < metadata.get("cache_ttl_hours", 168):  # 7 days default
                    logger.debug(f"Cache hit for {cache_key}")
                    return {
                        "inci_name": metadata.get("inci_name"),
                        "sources": metadata.get("sources", []),
                        "safety_score": metadata.get("safety_score"),
                        "ewg_score": metadata.get("ewg_score"),
                        "comedogenicity": metadata.get("comedogenicity"),
                        "functions": metadata.get("functions", []),
                        "description": metadata.get("description", ""),
                        "eu_status": metadata.get("eu_status"),
                        "research_available": metadata.get("research_available", False),
                        "confidence": metadata.get("confidence", 0.0),
                        "cache_hit": True,
                        "merged_at": cached_at,
                    }

            return None

        except Exception as e:
            logger.error(f"Error checking cache: {e}")
            return None

    async def _fetch_from_apis(self, inci_name: str) -> Dict[str, Any]:
        """
        Fetch data from all external APIs in parallel.
        """
        tasks = {
            name: asyncio.create_task(adapter.search_ingredient(inci_name))
            for name, adapter in self.adapters.items()
        }

        results = {}
        for name, task in tasks.items():
            try:
                result = await asyncio.wait_for(task, timeout=10)
                if result:
                    results[name] = result
            except asyncio.TimeoutError:
                logger.warning(f"Timeout fetching from {name}")
            except Exception as e:
                logger.error(f"Error from {name}: {e}")

        return results

    def _merge_data(self, inci_name: str, api_data: Dict[str, Any]) -> MergedIngredientData:
        """
        Merge data from multiple sources into unified format.
        Implements weighted averaging for scores.
        """
        sources_used = list(api_data.keys())

        # Collect scores from all sources
        safety_scores = []
        ewg_scores = []
        comedogenicity_scores = []
        functions = set()
        descriptions = []
        eu_status = None
        research_available = False

        # Source weights for averaging
        weights = {
            "ewg": 0.3,
            "incidecoder": 0.25,
            "cosing": 0.25,
            "paulas_choice": 0.2,
        }

        for source, data in api_data.items():
            weight = weights.get(source, 0.1)

            # Safety scores
            if "safety_score" in data and data["safety_score"] is not None:
                safety_scores.append((data["safety_score"], weight))

            # EWG scores
            if "ewg_score" in data and data["ewg_score"] is not None:
                ewg_scores.append(data["ewg_score"])

            # Comedogenicity
            if "comedogenicity" in data and data["comedogenicity"] is not None:
                comedogenicity_scores.append(data["comedogenicity"])

            # Functions
            if "functions" in data:
                functions.update(data["functions"])

            # Descriptions
            if "description" in data and data["description"]:
                descriptions.append(f"[{source}] {data['description']}")

            # EU status (from CosIng only - authoritative)
            if source == "cosing" and "eu_status" in data:
                eu_status = data["eu_status"]

            # Research availability
            if source == "pubmed" and data.get("research_available"):
                research_available = True

        # Calculate weighted averages
        merged_safety = None
        if safety_scores:
            total_weight = sum(w for _, w in safety_scores)
            if total_weight > 0:
                merged_safety = sum(s * w for s, w in safety_scores) / total_weight

        # Calculate confidence based on number of sources
        confidence = min(len(sources_used) / 4, 1.0)  # Max confidence with 4+ sources

        return MergedIngredientData(
            inci_name=inci_name,
            sources=sources_used,
            safety_score=merged_safety,
            ewg_score=min(ewg_scores) if ewg_scores else None,
            comedogenicity=max(comedogenicity_scores) if comedogenicity_scores else None,
            functions=list(functions),
            description="\n\n".join(descriptions) if descriptions else "",
            eu_status=eu_status,
            research_available=research_available,
            confidence=confidence,
            cache_hit=False,
            merged_at=datetime.now(),
        )

    async def _cache_result(self, cache_key: str, data: MergedIngredientData):
        """
        Store merged result in ChromaDB cache.
        """
        try:
            collection = self._get_cache_collection()

            # Generate embedding for the INCI name for semantic search
            embeddings = await EmbeddingGenerator.generate_embeddings([cache_key])
            embedding = embeddings[0] if embeddings else None

            metadata = {
                "inci_name": data.inci_name,
                "sources": data.sources,
                "safety_score": data.safety_score,
                "ewg_score": data.ewg_score,
                "comedogenicity": data.comedogenicity,
                "functions": data.functions,
                "description": data.description[:1000],  # Limit size
                "eu_status": data.eu_status,
                "research_available": data.research_available,
                "confidence": data.confidence,
                "cached_at": datetime.now().isoformat(),
                "cache_ttl_hours": 168,  # 7 days
            }

            collection.add(
                ids=[f"ds_{cache_key}"],
                embeddings=[embedding] if embedding else None,
                metadatas=[metadata],
                documents=[cache_key]
            )

            logger.debug(f"Cached data for {cache_key}")

        except Exception as e:
            logger.error(f"Error caching result: {e}")

    async def close(self):
        """Close all adapter connections."""
        for adapter in self.adapters.values():
            await adapter.close()


# Singleton instance
_manager: Optional[DataSourceManager] = None


async def get_ingredient_data(inci_name: str, use_cache: bool = True) -> Optional[MergedIngredientData]:
    """
    Convenience function to get ingredient data.
    Uses singleton pattern for manager instance.
    """
    global _manager
    if _manager is None:
        _manager = DataSourceManager()

    return await _manager.get_ingredient_data(inci_name, use_cache=use_cache)
