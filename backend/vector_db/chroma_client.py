try:
    import chromadb
    from chromadb.config import Settings
    CHROMADB_AVAILABLE = True
except ImportError:
    CHROMADB_AVAILABLE = False
    chromadb = None
    Settings = None

from backend.core.config import settings
import logging

logger = logging.getLogger(__name__)

def get_chroma_client():
    """
    Initializes and returns a persistent ChromaDB client.
    """
    if not CHROMADB_AVAILABLE:
        raise RuntimeError("ChromaDB is not available. Please install chroma-hnswlib.")
    return chromadb.PersistentClient(path=settings.CHROMA_PATH)

def get_ingredients_collection():
    """
    Retrieves or creates the 'ingredients' collection.
    We explicitly use 'cosine' space (Chroma defaults to L2 distance).
    With cosine space, the query returns cosine distance = 1 - cosine_similarity.
    """
    if not CHROMADB_AVAILABLE:
        logger.warning("ChromaDB not available, returning None for ingredients collection")
        return None
    client = get_chroma_client()
    collection = client.get_or_create_collection(
        name="ingredients",
        metadata={"hnsw:space": "cosine"}
    )
    return collection
