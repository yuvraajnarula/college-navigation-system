from redis.asyncio import Redis
import os

class RedisManager:
    def __init__(self):
        self._client: Redis | None = None

    def get_redis(self) -> Redis:
        if self._client is None:
            redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
            # For Upstash, ensure decode_responses=True to get strings
            self._client = Redis.from_url(redis_url, decode_responses=True)
        return self._client

    async def close_redis(self):
        if self._client:
            await self._client.close()
            self._client = None

redis_manager = RedisManager()