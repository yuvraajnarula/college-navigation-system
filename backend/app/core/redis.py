from upstash_redis.asyncio import Redis


class RedisManager:
    def __init__(self):
        self.redis_client = None

    def get_redis(self):
        """Lazy init — connects on first real use, not at startup."""
        if self.redis_client is None:
            self.redis_client = Redis.from_env()
        return self.redis_client

    async def close_redis(self):
        if self.redis_client:
            await self.redis_client.close()
            self.redis_client = None


redis_manager = RedisManager()