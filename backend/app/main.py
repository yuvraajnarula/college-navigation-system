from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes import index, qr, session, path, event, graph, cache, beacons
from app.core.redis import redis_manager
from app.db.connection import get_db
from app.services.ratelimiter import rate_limiter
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
    allow_origins=[os.getenv("FRONTEND"), "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_origin_regex=r"https://college-navigation-system-.*\.vercel\.app",
    allow_headers=["*"],
)

# ---------------- STARTUP ----------------
@app.on_event("startup")
async def startup():
    # Hydrate the dynamic in-memory graph (Postgres -> CSV fallback).
    from app.services.graph_service import hydrate
    try:
        hydrate()
    except Exception as exc:  # pragma: no cover - startup resilience
        print(f"⚠️  Graph hydration deferred: {exc}")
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
app.include_router(graph.router)
app.include_router(cache.router)
app.include_router(beacons.router)
app.include_router(activity_router, prefix="/api/v1")
app.include_router(dashboard_router, prefix="/api/v1")
