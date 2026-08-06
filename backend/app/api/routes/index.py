from fastapi import APIRouter
from app.core.redis import redis_manager
from app.db.connection import get_db
import asyncio
router = APIRouter()

@router.get("/")
async def root():
    return {"message": "Campus Navigation System API"}

@router.get("/health")
async def health():
    redis_status = "disconnected"
    db_status = "disconnected"

    # Check Redis with a timeout
    try:
        redis_client = redis_manager.get_redis()
        await asyncio.wait_for(redis_client.ping(), timeout=5.0)
        redis_status = "connected"
    except Exception as e:
        redis_status = f"error: {str(e)}"

    # Check MongoDB (fast, but keep it safe)
    try:
        db = get_db()
        # MongoClient has no simple "is open" flag — actually ping the server.
        if db and db.client is not None:
            db.client.admin.command("ping")
            db_status = "connected"
        else:
            db_status = "disconnected"
    except Exception as e:
        db_status = f"error: {str(e)}"

    overall = "healthy" if redis_status == "connected" and db_status == "connected" else "degraded"
    return {
        "status": overall,
        "redis": redis_status,
        "mongodb": db_status
    }