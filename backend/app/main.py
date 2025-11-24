from fastapi import FastAPI, APIRouter

from app.api.routes import index, qr, session
from contextlib import asynccontextmanager
from fastapi.middleware.cors import CORSMiddleware
from app.core.redis import redis_manager
from app.core.config import settings
from app.db.connection import get_db

@asynccontextmanager 
async def lifespan(app: FastAPI):
    await redis_manager.init_redis()
    print("Redis connected...")
    print("DB init...")
    db = get_db()
    yield 
    await redis_manager.close_redis()
    db_service.close()
    print("resources closed...")


def create_app():
    app = FastAPI(
        title="College Navigation System",
        version="1.0.0",
        lifespan=lifespan

    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    api_router = APIRouter(prefix="/api/v1")

    api_router.include_router(index.router)
    api_router.include_router(qr.router)     
    api_router.include_router(session.router)
    app.include_router(api_router)

    print(api_router.routes)
    return app

app = create_app()
