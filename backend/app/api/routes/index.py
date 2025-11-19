from fastapi import APIRouter
from core.redis import redis_manager
from db.connection import db_service

router = APIRouter()

@router.get("/")
async def root():
    return {"message": "Campus Navigation System API"}


@router.get('/health')
async def health():
    try:
        await redis_manager.redis_client.ping()
        db_status = "connected" if db_service.conn else "disconnected"
        return {
            "status": "healthy", 
            "redis": "connected", 
            "duckdb": db_status
        }
    except Exception as e:
        return {"status": "unhealthy", "error": str(e)}