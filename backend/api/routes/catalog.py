from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.core.db import get_db
from backend.models.models import ProductType
from backend.api.models.responses import ProductTypeResponse

router = APIRouter()

@router.get("/product-types", response_model=List[ProductTypeResponse])
async def get_product_types(db: AsyncSession = Depends(get_db)):
    stmt = select(ProductType)
    result = await db.execute(stmt)
    items = result.scalars().all()
    
    return [
        ProductTypeResponse(
            id=item.id,
            name=item.name,
            category=item.category.value,
            is_rinse_off=item.is_rinse_off
        ) for item in items
    ]
