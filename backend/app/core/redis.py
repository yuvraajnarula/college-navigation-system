from app.core.config import settings
import redis.asyncio as redis

class RedisManager:
    def __init__(self):
        self.redis_client = None 
    
    async def init_redis(self):
        self.redis_client = redis.from_url(
            settings.REDIS_URL,
            password=settings.REDIS_PASSWORD,
            db=settings.REDIS_DB,
            decode_responses=True,
            socket_connect_timeout=5,
            socket_keepalive=True
        )
        # testing conn
        await self.redis_client.ping()
        return self.redis_client
    
    async def close_redis(self):
        if self.redis_client:
            await self.redis_client.aclose()

redis_manager = RedisManager()