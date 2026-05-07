from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from backend.models.models import UserProfile, User

class ProfileService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_or_create_profile(self, user_id: int) -> UserProfile:
        result = await self.db.execute(
            select(UserProfile).where(UserProfile.user_id == user_id)
        )
        profile = result.scalar_one_or_none()
        
        if not profile:
            profile = UserProfile(user_id=user_id)
            self.db.add(profile)
            await self.db.commit()
            await self.db.refresh(profile)
            
        return profile

    async def update_profile(self, user_id: int, updates: dict) -> UserProfile:
        profile = await self.get_or_create_profile(user_id)
        
        for field, value in updates.items():
            if hasattr(profile, field):
                setattr(profile, field, value)
                
        await self.db.commit()
        await self.db.refresh(profile)
        return profile