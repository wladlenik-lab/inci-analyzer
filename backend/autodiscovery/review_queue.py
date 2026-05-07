import json
import logging
from typing import List, Optional
from datetime import datetime
import redis.asyncio as redis
from backend.core.config import settings
from backend.autodiscovery.models import ReviewQueueItem

logger = logging.getLogger(__name__)

class ReviewQueue:
    QUEUE_KEY = "autodiscovery:review_queue"
    
    def __init__(self):
        self.redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)

    async def push(self, item: ReviewQueueItem):
        """Pushes an item onto the review queue."""
        try:
            payload = json.dumps(item.model_dump())
            await self.redis_client.lpush(self.QUEUE_KEY, payload)
            logger.info(f"Pushed to Review Queue: {item.raw_text}")
        except Exception as e:
            logger.error(f"Failed to push to Review Queue: {e}")

    async def pop(self) -> Optional[ReviewQueueItem]:
        """Pops an item from the review queue (FIFO)."""
        try:
            result = await self.redis_client.rpop(self.QUEUE_KEY)
            if result:
                return ReviewQueueItem(**json.loads(result))
            return None
        except Exception as e:
            logger.error(f"Failed to pop from Review Queue: {e}")
            return None

    async def get_all(self) -> List[ReviewQueueItem]:
        """Gets all items from the queue without popping."""
        try:
            items = await self.redis_client.lrange(self.QUEUE_KEY, 0, -1)
            return [ReviewQueueItem(**json.loads(item)) for item in items]
        except Exception as e:
            logger.error(f"Failed to range Review Queue: {e}")
            return []

    async def remove_item(self, raw_text: str):
        """Removes a specific item by its raw_text identifier."""
        try:
            items = await self.redis_client.lrange(self.QUEUE_KEY, 0, -1)
            for item_str in items:
                data = json.loads(item_str)
                if data.get("raw_text") == raw_text:
                    await self.redis_client.lrem(self.QUEUE_KEY, 1, item_str)
                    logger.info(f"Removed item from queue: {raw_text}")
                    break
        except Exception as e:
            logger.error(f"Failed to remove item from Review Queue: {e}")
