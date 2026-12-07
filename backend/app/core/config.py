from pydantic_settings import BaseSettings, SettingsConfigDict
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

    # Postgres (dynamic graph + cache Tier 2)
    PG_HOST: str = os.getenv("PG_HOST", "localhost")
    PG_PORT: int = int(os.getenv("PG_PORT", "5432"))
    PG_DB: str = os.getenv("PG_DB", "campus_navigation")
    PG_USER: str = os.getenv("PG_USER", "postgres")
    PG_PASSWORD: str = os.getenv("PG_PASSWORD", "postgres")

    @property
    def pg_dsn(self) -> str:
        return (
            f"host={self.PG_HOST} port={self.PG_PORT} "
            f"dbname={self.PG_DB} user={self.PG_USER} password={self.PG_PASSWORD}"
        )

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
    )


settings = Settings()
