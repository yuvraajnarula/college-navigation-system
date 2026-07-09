from app.core.config import settings
from upstash_redis import Redis

class RedisManager:
    def __init__(self):
        self.redis_client = None 
    
    async def init_redis(self):
        self.redis_client = Redis.from_env()
        # testing conn
        await self.redis_client.ping()
        return self.redis_client
    
    async def close_redis(self):
        if self.redis_client:
            await self.redis_client.aclose()

redis_manager = RedisManager()