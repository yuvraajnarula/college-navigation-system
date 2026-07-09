from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes import index, qr, session, path
from app.core.redis import redis_manager
from app.db.connection import get_db
from app.services.ratelimiter import rate_limiter
from app.api.routes import event
from app.api.routes.activity import router as activity_router
from app.api.routes.dashboard import router as dashboard_router
import os
from dotenv import load_dotenv
load_dotenv()
app = FastAPI(
    title="College Navigation System",
    version="1.0.0",
)

# ---------------- CORS FIX ----------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------- STARTUP ----------------
@app.on_event("startup")
async def startup():
    print("Initializing Redis...")
    await redis_manager.init_redis()
    rate_limiter.redis = redis_manager.redis_client

    # Initialise database (now safe)
    from app.db.connection import get_db
    get_db()
    print("Backend ready.")


@app.on_event("shutdown")
async def shutdown():
    await redis_manager.close_redis()
    print("Redis closed.")


# ---------------- ROUTES ----------------
app.include_router(index.router, prefix="/api/v1")
app.include_router(qr.router, prefix="/api/v1")
app.include_router(session.router, prefix="/api/v1")
app.include_router(path.router, prefix="/api/v1")
app.include_router(event.router, prefix="/api/v1")
app.include_router(activity_router, prefix="/api/v1")
app.include_router(dashboard_router, prefix="/api/v1")
