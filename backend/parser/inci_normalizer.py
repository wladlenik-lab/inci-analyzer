import hashlib
import json
import logging
import os
import asyncio
from typing import Dict, Any, Tuple, Optional
from rapidfuzz import fuzz, process
import redis.asyncio as redis
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

from backend.models.models import Ingredient, IngredientAlias, UnknownIngredient
from backend.parser.models import IdentificationMethod

logger = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
redis_client = redis.from_url(REDIS_URL, decode_responses=True)

CHROMA_PATH = os.getenv("CHROMA_PATH", "./chroma_db")
try:
    import chromadb
    chroma_client = chromadb.PersistentClient(path=CHROMA_PATH)
    collection = chroma_client.get_or_create_collection(name="ingredients")
except Exception as e:
    logger.warning(f"ChromaDB not available: {e}")
    chromadb = None
    chroma_client = None
    collection = None

class INCINormalizer:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.db_ingredients = {}
        self.db_aliases = {}
        self.inci_list = []
        self._preloaded = False
        self._lock = asyncio.Lock()

    async def preload_db(self):
        logger.info("Preloading database for INCI Normalizer...")
        stmt = select(Ingredient).options(selectinload(Ingredient.functions), selectinload(Ingredient.skin_benefits))
        result = await self.session.execute(stmt)
        ingredients = result.scalars().all()
        for ing in ingredients:
            self.db_ingredients[ing.inci_name.lower()] = ing
            self.inci_list.append(ing.inci_name.lower())

        stmt_alias = select(IngredientAlias)
        result_alias = await self.session.execute(stmt_alias)
        aliases = result_alias.scalars().all()
        for alias in aliases:
            self.db_aliases[alias.alias.lower()] = alias.ingredient_id
        
        self._preloaded = True
        logger.info("Preload complete.")

    async def normalize(self, raw_str: str) -> Tuple[Optional[Ingredient], IdentificationMethod]:
        raw_clean = raw_str.strip().lower()
        if not raw_clean:
            return None, IdentificationMethod.unidentified

        md5 = hashlib.md5(raw_clean.encode('utf-8')).hexdigest()
        cache_key = f"inci_norm:{md5}"
        
        print(f"DEBUG REDIS: Checking cache key: {cache_key} for raw_clean: '{raw_clean}'")
        
        try:
            cached_result = await redis_client.get(cache_key)
            print(f"DEBUG REDIS: Cached result: {cached_result}")
            if cached_result:
                data = json.loads(cached_result)
                print(f"DEBUG REDIS: Parsed data: {data}")
                if data.get("is_identified"):
                    ing_id = data["ingredient_id"]
                    stmt = select(Ingredient).where(Ingredient.id == ing_id).options(
                        selectinload(Ingredient.functions),
                        selectinload(Ingredient.skin_benefits)
                    )
                    async with self._lock:
                        r = await self.session.execute(stmt)
                        ing = r.scalar_one_or_none()
                    if ing:
                        method = IdentificationMethod(data.get("identification_method", "exact_inci"))
                        print(f"DEBUG REDIS: Returning cached ingredient: {ing.inci_name}")
                        return ing, method
                else:
                    print(f"DEBUG REDIS: Returning cached unidentified")
                    return None, IdentificationMethod.unidentified
        except Exception as e:
            logger.warning(f"Redis cache read error: {e}")

        if not self._preloaded:
            await self.preload_db()

        # 1. Exact INCI match
        print(f"DEBUG: Looking for '{raw_clean}' in db_ingredients")
        print(f"DEBUG: db_ingredients keys: {list(self.db_ingredients.keys())[:5]}")
        print(f"DEBUG: 'aqua' in db_ingredients: {'aqua' in self.db_ingredients}")
        
        if raw_clean in self.db_ingredients:
            print(f"DEBUG: EXACT MATCH FOUND for {raw_clean}")
            ing = self.db_ingredients[raw_clean]
            print(f"DEBUG: Retrieved ingredient: ID={ing.id}, name={ing.inci_name}")
            # Временно отключаем кэширование для тестирования
            # await self._cache_result(cache_key, ing.id, IdentificationMethod.exact_inci, raw_clean)
            print(f"DEBUG: Returning ingredient via exact_inci")
            return ing, IdentificationMethod.exact_inci
        else:
            print(f"DEBUG: NO EXACT MATCH for {raw_clean}")

        # 2. Exact alias match
        if raw_clean in self.db_aliases:
            ing_id = self.db_aliases[raw_clean]
            stmt = select(Ingredient).where(Ingredient.id == ing_id).options(
                selectinload(Ingredient.functions),
                selectinload(Ingredient.skin_benefits)
            )
            async with self._lock:
                r = await self.session.execute(stmt)
                ing = r.scalar_one_or_none()
            if ing:
                await self._cache_result(cache_key, ing.id, IdentificationMethod.alias, raw_clean)
                return ing, IdentificationMethod.alias

        # 3. Fuzzy search
        if self.inci_list:
            match = process.extractOne(raw_clean, self.inci_list, scorer=fuzz.WRatio)
            if match and match[1] >= 85:
                ing = self.db_ingredients[match[0]]
                await self._cache_result(cache_key, ing.id, IdentificationMethod.fuzzy, raw_clean)
                return ing, IdentificationMethod.fuzzy

            list_of_aliases = list(self.db_aliases.keys())
            if list_of_aliases:
                match_alias = process.extractOne(raw_clean, list_of_aliases, scorer=fuzz.WRatio)
                if match_alias and match_alias[1] >= 85:
                    ing_id = self.db_aliases[match_alias[0]]
                    stmt = select(Ingredient).where(Ingredient.id == ing_id).options(
                        selectinload(Ingredient.functions), selectinload(Ingredient.skin_benefits)
                    )
                    async with self._lock:
                        r = await self.session.execute(stmt)
                        ing = r.scalar_one_or_none()
                    if ing:
                        await self._cache_result(cache_key, ing.id, IdentificationMethod.fuzzy, raw_clean)
                        return ing, IdentificationMethod.fuzzy

        # 4. Semantic search ChromiumDB
        if collection:
            try:
                results = collection.query(query_texts=[raw_clean], n_results=1)
                # Ensure structure is present and distance < threshold (e.g., 0.3 for cosine distance)
                if results and 'distances' in results and results['distances'] and results['distances'][0]:
                    distance = results['distances'][0][0]
                    if distance < 0.3:
                        ing_id_str = results['metadatas'][0][0].get('ingredient_id')
                        if ing_id_str:
                            ing_id = int(ing_id_str)
                            stmt = select(Ingredient).where(Ingredient.id == ing_id).options(
                                selectinload(Ingredient.functions), selectinload(Ingredient.skin_benefits)
                            )
                            async with self._lock:
                                r = await self.session.execute(stmt)
                                ing = r.scalar_one_or_none()
                            if ing:
                                await self._cache_result(cache_key, ing.id, IdentificationMethod.semantic, raw_clean)
                                return ing, IdentificationMethod.semantic
            except Exception as e:
                logger.error(f"ChromaDB Query Error: {e}")

        # 5. LLM Request
        try:
            llm_ing_data = await self._query_llm(raw_clean)
            if llm_ing_data and "inci_name" in llm_ing_data:
                llm_inci = llm_ing_data["inci_name"].lower()
                if llm_inci in self.db_ingredients:
                    ing = self.db_ingredients[llm_inci]
                    await self._cache_result(cache_key, ing.id, IdentificationMethod.llm, raw_clean)
                    return ing, IdentificationMethod.llm
                else:
                    # Trigger Auto-Discovery Pipeline in the background!
                    from backend.autodiscovery.discovery_orchestrator import IngredientDiscoveryOrchestrator
                    orchestrator = IngredientDiscoveryOrchestrator()
                    await orchestrator.discover_async(raw_str)
                    
                    unk = UnknownIngredient(raw_text=raw_str, llm_suggestion=llm_ing_data)
                    async with self._lock:
                        self.session.add(unk)
                        await self.session.commit()
                    
                    # Return a mock ingredient during background processing
                    from backend.models.models import Ingredient, IngredientType
                    mock_ing = Ingredient(
                        inci_name=llm_ing_data["inci_name"],
                        safety_score=5.0, # default average
                        ingredient_type=IngredientType(llm_ing_data.get("ingredient_type", "filler"))
                    )
                    return mock_ing, IdentificationMethod.llm
        except Exception as e:
            logger.error(f"LLM normalization error: {e}")

        # 6. Unidentified
        await self._cache_result(cache_key, None, IdentificationMethod.unidentified, raw_clean)
        return None, IdentificationMethod.unidentified

    async def _query_llm(self, raw_str: str) -> Optional[Dict]:
        """Use Ollama (local, free) to identify unknown ingredients"""
        from backend.core.ollama_client import OllamaClient
        
        try:
            client = OllamaClient()
            
            prompt = f'''Identify the cosmetic ingredient from this raw string: "{raw_str}".

Return ONLY valid JSON with these exact fields:
{{
    "inci_name": "Standard INCI name",
    "ingredient_type": "one of: active, emollient, humectant, preservative, surfactant, emulsifier, fragrance, colorant, filler, uv_filter, antioxidant, problematic",
    "functions": ["function1", "function2"]
}}

Respond with raw JSON only, no markdown, no code blocks.'''
            
            result = await client.generate(prompt, response_format="json")
            content = result.get("content", "")
            
            if content:
                return json.loads(content)
            return None
            
        except Exception as e:
            logger.warning(f"Ollama LLM query failed: {e}")
            return None

    async def _cache_result(self, cache_key: str, ingredient_id: Optional[int], method: IdentificationMethod, raw: str):
        data = {
            "raw_str": raw,
            "is_identified": ingredient_id is not None,
            "ingredient_id": ingredient_id,
            "identification_method": method.value
        }
        try:
            await redis_client.setex(cache_key, 7 * 24 * 60 * 60, json.dumps(data))
        except Exception as e:
            logger.warning(f"Redis write error: {e}")
