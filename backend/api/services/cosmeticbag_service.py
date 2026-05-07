from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from backend.models.models import CosmeticProduct, Routine, RoutineProduct, RoutineTemplate
from typing import List, Optional

class CosmeticBagService:
    def __init__(self, db: AsyncSession):
        self.db = db

    # --- Cosmetic Products ---
    async def get_products(self, user_id: int) -> List[CosmeticProduct]:
        result = await self.db.execute(
            select(CosmeticProduct)
            .where(CosmeticProduct.user_id == user_id)
            .order_by(CosmeticProduct.created_at.desc())
        )
        return result.scalars().all()

    async def add_product(self, user_id: int, product_data: dict) -> CosmeticProduct:
        product = CosmeticProduct(user_id=user_id, **product_data)
        self.db.add(product)
        await self.db.commit()
        await self.db.refresh(product)
        return product

    async def delete_product(self, user_id: int, product_id: int) -> bool:
        result = await self.db.execute(
            select(CosmeticProduct).where(
                CosmeticProduct.id == product_id,
                CosmeticProduct.user_id == user_id
            )
        )
        product = result.scalar_one_or_none()
        if not product:
            return False
            
        await self.db.delete(product)
        await self.db.commit()
        return True

    # --- Routines ---
    async def get_routines(self, user_id: int) -> List[Routine]:
        result = await self.db.execute(
            select(Routine)
            .where(Routine.user_id == user_id)
            .options(
                selectinload(Routine.products).selectinload(RoutineProduct.product)
            )
            .order_by(Routine.created_at.desc())
        )
        return result.scalars().all()

    async def create_routine(self, user_id: int, routine_data: dict, product_ids: List[int]) -> Routine:
        routine = Routine(
            user_id=user_id,
            name=routine_data.get("name"),
            routine_type=routine_data.get("routine_type", "morning"),
            notes=routine_data.get("notes")
        )
        self.db.add(routine)
        await self.db.commit()
        await self.db.refresh(routine)
        
        # Add products
        for idx, p_id in enumerate(product_ids):
            rp = RoutineProduct(
                routine_id=routine.id,
                cosmetic_product_id=p_id,
                step_order=idx
            )
            self.db.add(rp)
            
        await self.db.commit()
        await self.db.refresh(routine)
        return routine
        
    async def update_routine(self, user_id: int, routine_id: int, routine_data: dict, product_ids: List[int]) -> Optional[Routine]:
        result = await self.db.execute(
            select(Routine).where(Routine.id == routine_id, Routine.user_id == user_id)
        )
        routine = result.scalar_one_or_none()
        if not routine:
            return None
            
        if "name" in routine_data:
            routine.name = routine_data["name"]
        if "routine_type" in routine_data:
            routine.routine_type = routine_data["routine_type"]
        if "notes" in routine_data:
            routine.notes = routine_data["notes"]
            
        # Update products (clear and recreate for simplicity)
        await self.db.execute(
            select(RoutineProduct).where(RoutineProduct.routine_id == routine.id)
        ) # this is wrong, should be delete
        
        # Delete old products
        from sqlalchemy import delete
        await self.db.execute(delete(RoutineProduct).where(RoutineProduct.routine_id == routine.id))
        
        # Add new products
        for idx, p_id in enumerate(product_ids):
            rp = RoutineProduct(
                routine_id=routine.id,
                cosmetic_product_id=p_id,
                step_order=idx
            )
            self.db.add(rp)
            
        await self.db.commit()
        
        # Refresh with relations
        result = await self.db.execute(
            select(Routine)
            .where(Routine.id == routine_id)
            .options(
                selectinload(Routine.products).selectinload(RoutineProduct.product)
            )
        )
        return result.scalar_one_or_none()

    async def delete_routine(self, user_id: int, routine_id: int) -> bool:
        result = await self.db.execute(
            select(Routine).where(
                Routine.id == routine_id,
                Routine.user_id == user_id
            )
        )
        routine = result.scalar_one_or_none()
        if not routine:
            return False
            
        await self.db.delete(routine)
        await self.db.commit()
        return True

    # --- Templates ---
    async def get_templates(self, skin_type: str = None) -> List[RoutineTemplate]:
        query = select(RoutineTemplate).where(RoutineTemplate.is_active == True)
        if skin_type:
            query = query.where(RoutineTemplate.target_skin_type == skin_type)
            
        result = await self.db.execute(query)
        return result.scalars().all()