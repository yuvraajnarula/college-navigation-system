from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from typing import Any, Optional
import asyncio

from app.services import cache_service
from app.services.graph_service import graph, get_graph

router = APIRouter(prefix="/api/v1/cache", tags=["Cache"])


class InvalidateRequest(BaseModel):
    latitude: float
    longitude: float
    buffer_meters: float = 50.0


@router.get("/route")
async def get_cached_route(
    start_lat: float = Query(...),
    start_lon: float = Query(...),
    end_lat: float = Query(...),
    end_lon: float = Query(...),
    mode: str = Query("walk"),
):
    """Multi-tier cache read-through: Redis -> PostGIS -> compute -> store."""
    graph = get_graph()
    hit = await cache_service.get_cached_route(
        mode, start_lat, start_lon, end_lat, end_lon
    )
    if hit is not None:
        return {"source": "cache", "mode": mode, "route": hit}

    # Miss: compute dynamically over the in-memory graph.
    start_node = graph.nearest_node(start_lat, start_lon)
    end_node = graph.nearest_node(end_lat, end_lon)
    if start_node is None or end_node is None:
        raise HTTPException(status_code=404, detail="Could not snap to campus graph")

    path = graph.route(start_node, end_node)
    if path is None:
        raise HTTPException(
            status_code=404,
            detail="Route Not Found: no traversable path between the points",
        )

    total = 0.0
    for u, v in zip(path[:-1], path[1:]):
        w = graph.edge_weight(u, v)
        if w is not None:
            total += w

    route_data = {
        "path": path,
        "distance_m": round(total, 2),
        "geojson": graph.to_geojson(path),
    }

    # Asynchronously write through to both tiers; don't block the response.
    asyncio.create_task(
        cache_service.store_cached_route(
            mode, start_lat, start_lon, end_lat, end_lon, route_data
        )
    )

    return {"source": "computed", "mode": mode, "route": route_data}


@router.post("/invalidate")
async def invalidate_cache(request: InvalidateRequest):
    """Purge cache entries touching a campus sector (construction/event closure)."""
    result = await cache_service.invalidate_sector(
        request.latitude, request.longitude, request.buffer_meters
    )
    return {"success": True, "invalidated": result}
