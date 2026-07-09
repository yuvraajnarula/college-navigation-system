from fastapi import APIRouter
from app.core.redis import redis_manager
from app.db.connection import get_db

router = APIRouter()

@router.get("/")
async def root():
    return {"message": "Campus Navigation System API"}

@router.get("/health")
async def health():
    try:
        redis_client = redis_manager.get_redis()
        await redis_client.ping()   
        redis_status = "connected"

        # Test DuckDB
        db = get_db()
        # If you don't have a `.conn` attribute, just check if `db` is truthy
        db_status = "connected" if db is not None else "disconnected"

        overall = "healthy" if redis_status == "connected" and db_status == "connected" else "degraded"

        return {
            "status": overall,
            "redis": redis_status,
            "duckdb": db_status
        }

    except Exception as e:
        return {"status": "unhealthy", "error": str(e)}