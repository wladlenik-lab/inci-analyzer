import logging
import redis.asyncio as redis
from backend.core.config import settings
from backend.models.models import Ingredient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

try:
    import chromadb
    from backend.vector_db.embedding_generator import EmbeddingGenerator
    CHROMADB_AVAILABLE = True
except ImportError:
    CHROMADB_AVAILABLE = False
    chromadb = None
    EmbeddingGenerator = None

logger = logging.getLogger(__name__)

class VectorIndexUpdater:
    """
    Adds newly discovered ingredients to ChromaDB directly after successful Database insertion.
    Uses local sentence-transformers for embeddings (free, no API key needed).
    """

    def __init__(self):
        if not CHROMADB_AVAILABLE:
            raise RuntimeError("ChromaDB not available. Please install chroma-hnswlib.")
        self.chroma_client = chromadb.PersistentClient(path=settings.CHROMA_PATH)
        self.collection = self.chroma_client.get_or_create_collection(
            name="ingredients",
            metadata={"hnsw:space": "cosine"}
        )
        self.redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
        
    async def update(self, session: AsyncSession, ingredient_id: int):
        logger.info(f"[VectorUpdater] Indexing new ingredient ID {ingredient_id} into ChromaDB")
        
        try:
            # 1. Fetch deep ingredient data
            stmt = select(Ingredient).options(
                selectinload(Ingredient.aliases),
                selectinload(Ingredient.functions)
            ).where(Ingredient.id == ingredient_id)
            
            res = await session.execute(stmt)
            ing = res.scalar_one_or_none()
            
            if not ing:
                logger.error(f"Ingredient ID {ingredient_id} not found during vector index update.")
                return
                
            # 2. Build index text
            aliases_str = ", ".join([a.alias for a in ing.aliases])
            funcs_str = ", ".join([f.function_name for f in ing.functions])
            
            embedding_text = f"INCI: {ing.inci_name}. "
            if aliases_str:
                embedding_text += f"Synonyms: {aliases_str}. "
            if funcs_str:
                embedding_text += f"Functions: {funcs_str}. "
            if ing.description:
                embedding_text += f"Description: {ing.description}"

            # 3. Generate Embedding using local sentence-transformers
            try:
                embeddings = await EmbeddingGenerator.generate_embeddings([embedding_text])
                embedding_vector = embeddings[0]
            except Exception as e:
                logger.error(f"Failed to generate embedding: {e}")
                return
            
            # 4. Insert into ChromaDB
            meta = {
                "inci_name": ing.inci_name,
                "ingredient_type": ing.ingredient_type.value if ing.ingredient_type else "",
                "safety_score": float(ing.safety_score) if ing.safety_score is not None else 5.0
            }
            
            self.collection.add(
                ids=[str(ing.id)],
                embeddings=[embedding_vector],
                metadatas=[meta],
                documents=[embedding_text]
            )
            
            # 5. Invalidate search cache
            # Any previously cached "Not found" or outdated searches in Redis should be wiped
            # so the parser finds the new ingredient immediately
            keys = await self.redis_client.keys("semsearch:*")
            if keys:
                await self.redis_client.delete(*keys)
                
            # Also clear normalization cache if needed
            norm_keys = await self.redis_client.keys("norm:*")
            if norm_keys:
                await self.redis_client.delete(*norm_keys)
                
            logger.info(f"[VectorUpdater] Successfully indexed ID {ingredient_id} and cleared cache.")
            
        except Exception as e:
            logger.error(f"[VectorUpdater] Failed to update vector database: {e}")
