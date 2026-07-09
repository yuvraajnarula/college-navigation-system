from upstash_redis import Redis
import os

class RedisManager:
    def __init__(self):
        self.redis_client = None

    def init_redis(self):   
        """Initialise Redis connection (sync)"""
        self.redis_client = Redis.from_env()
        self.redis_client.ping()
        return self.redis_client

    def close_redis(self):   
        if self.redis_client:
            self.redis_client.close()

redis_manager = RedisManager()
