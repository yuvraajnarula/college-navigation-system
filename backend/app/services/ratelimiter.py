from app.core.redis import redis_manager
from app.core.config import settings
from app.schemas.User import UserRole
from fastapi import HTTPException, status
import time
from typing import Optional

class RateLimiter:
    def __init__(self):
        self.redis = redis_manager.redis_client
    
    async def is_rate_limited(
        self, 
        identifier: str, 
        limit: int, 
        window: int = 60
    ) -> bool:
        key = f"rate_limit:{identifier}:{window}"
        
        current = await self.redis.get(key)
        if current and int(current) >= limit:
            return True
        
        pipeline = self.redis.pipeline()
        pipeline.incr(key, 1)
        pipeline.expire(key, window)
        await pipeline.execute()
        
        return False
    
    async def check_rate_limit(
        self, 
        identifier: str, 
        endpoint: str,
        user_role: UserRole = UserRole.VISITOR
    ):
        # Base limits for different endpoints
        base_limits = {
            "login": (5, 60),      
            "register": (3, 60), 
            "navigation": (100, 60),
            "location": (60, 60), 
            "public": (1000, 3600), 
        }
        
        # Role-based rate limit multipliers
        role_multipliers = {
            UserRole.ADMIN: 10.0,     # 10x base limit
            UserRole.STAFF: 5.0,      # 5x base limit  
            UserRole.FACULTY: 5.0,    # 5x base limit
            UserRole.HOSTELLER: 2.0,  # 2x base limit
            UserRole.STUDENT: 1.5,    # 1.5x base limit
            UserRole.VISITOR: 1.0,    # 1x base limit
        }
        
        base_limit, window = base_limits.get(endpoint, (60, 60))
        multiplier = role_multipliers.get(user_role, 1.0)
        limit = int(base_limit * multiplier)
        
        if await self.is_rate_limited(f"{endpoint}:{identifier}", limit, window):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Try again in {window} seconds."
            )

rate_limiter = RateLimiter()