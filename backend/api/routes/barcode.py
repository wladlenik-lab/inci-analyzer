import logging
import re
from datetime import datetime, timedelta
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.db import get_db
from backend.models.models import BarcodeCache

router = APIRouter()
logger = logging.getLogger(__name__)

# Basic EAN/UPC regex check
BARCODE_REGEX = re.compile(r"^\d{8,14}$")
CACHE_EXPIRATION_DAYS = 30


@router.get("/{barcode}")
async def get_product_by_barcode(barcode: str, db: AsyncSession = Depends(get_db)):
    # Basic validation
    if not BARCODE_REGEX.match(barcode):
        raise HTTPException(status_code=400, detail="Invalid barcode format")

    logger.info(f"Fetching barcode data for: {barcode}")

    # Check Cache First
    result = await db.execute(
        select(BarcodeCache).where(BarcodeCache.barcode == barcode)
    )
    cached_obj = result.scalar_one_or_none()

    if cached_obj:
        if datetime.utcnow() - cached_obj.updated_at < timedelta(
            days=CACHE_EXPIRATION_DAYS
        ):
            logger.info(f"Returning cached barcode data for: {barcode}")
            return cached_obj.data

    url = f"https://world.openbeautyfacts.org/api/v0/product/{barcode}.json"

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url)

            if response.status_code == 404:
                raise HTTPException(status_code=404, detail="Product not found")

            response.raise_for_status()
            data = response.json()

            if data.get("status") == 0:
                # OpenBeautyFacts returns status 0 if it doesn't know the product
                raise HTTPException(
                    status_code=404, detail="Product not found in OpenBeautyFacts"
                )

            product = data.get("product", {})
            result_data = {
                "barcode": barcode,
                "product_name": product.get("product_name", ""),
                "brand": product.get("brands", ""),
                "ingredients_text": product.get("ingredients_text_ru")
                or product.get("ingredients_text_en")
                or product.get("ingredients_text", ""),
                "image_url": product.get("image_front_url", ""),
            }

            # Save/Update Cache
            if cached_obj:
                cached_obj.data = result_data
                cached_obj.updated_at = datetime.utcnow()
            else:
                new_cache = BarcodeCache(barcode=barcode, data=result_data)
                db.add(new_cache)

            await db.commit()

            return result_data

    except httpx.HTTPStatusError as e:
        logger.error(f"HTTP error checking barcode {barcode}: {e}")
        raise HTTPException(
            status_code=e.response.status_code, detail="Error fetching product data"
        )
    except httpx.RequestError as e:
        logger.error(f"Network error checking barcode {barcode}: {e}")
        raise HTTPException(
            status_code=502, detail="Network error while contacting OpenBeautyFacts"
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Unexpected error checking barcode {barcode}")
        raise HTTPException(status_code=500, detail="Internal server error")
