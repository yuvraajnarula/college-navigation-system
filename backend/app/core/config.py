from pydantic_settings import BaseSettings
from typing import Optional

class Settings(BaseSettings):
    # Redis
    REDIS_URL: str = "redis://localhost:6379"
    REDIS_PASSWORD: Optional[str] = None
    REDIS_DB: int = 0
    
    # Session
    SESSION_SECRET_KEY: str = "your-session-secret-key-change-in-production"
    SESSION_EXPIRE_SECONDS: int = 3600  # 1 hour

    # Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 60
    RATE_LIMIT_PER_HOUR: int = 1000
    
    # Security
    ALGORITHM: str = "HS256"
    
    class Config:
        env_file = ".env"

settings = Settings()