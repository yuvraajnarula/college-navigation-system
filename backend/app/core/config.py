from pydantic_settings import BaseSettings
from typing import Optional
import os 
from dotenv import load_dotenv
load_dotenv()  
class Settings(BaseSettings):
    REDIS_DB: int = 0
    
    # Session
    SESSION_SECRET_KEY: str = f"{os.getenv('SESSION_SECRET_KEY')}"
    SESSION_EXPIRE_SECONDS: int = 3600  # 1 hour

    # Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 60
    RATE_LIMIT_PER_HOUR: int = 1000
    
    # Security
    ALGORITHM: str = "HS256"
    
    class Config:
        env_file = ".env"

settings = Settings()