from __future__ import annotations

import json
import threading
from typing import Any, Dict, Optional

from app.core.config import settings
from app.core.redis import redis_manager

H3_RESOLUTION = 11
REDIS_TTL_SECONDS = 2 * 60 * 60  # 2 hours
POSTGIS_BUFFER_METERS = 10.0


def snap_to_h3(lat: float, lon: float, resolution: int = H3_RESOLUTION) -> str:
    """Snap raw GPS to a discrete grid index (Uber H3, resolution 11 default).

    Falls back to a fixed 4-decimal grid key when the h3 package is unavailable.
    """
    try:
        import h3  # type: ignore

        return h3.geo_to_h3(float(lat), float(lon), resolution)
    except Exception:
        return f"{round(float(lat), 4):.4f}:{round(float(lon), 4):.4f}"


def route_cache_key(mode: str, start_lat: float, start_lon: float,
                    end_lat: float, end_lon: float) -> str:
    start_h3 = snap_to_h3(start_lat, start_lon)
    end_h3 = snap_to_h3(end_lat, end_lon)
    return f"route:{mode}:{start_h3}:{end_h3}"


# --------------------------------------------------------------------------- #
# Tier 1: Redis
# --------------------------------------------------------------------------- #
async def cache_get(key: str) -> Optional[Any]:
    try:
        client = redis_manager.get_redis()
        raw = await client.get(key)
        if raw is None:
            return None
        return json.loads(raw)
    except Exception:
        return None


async def cache_set(key: str, value: Any, ttl: int = REDIS_TTL_SECONDS) -> None:
    try:
        client = redis_manager.get_redis()
        await client.set(key, json.dumps(value), ex=ttl)
    except Exception:
        pass


async def cache_delete_pattern(pattern: str) -> int:
    deleted = 0
    try:
        client = redis_manager.get_redis()
        async for key in client.scan_iter(match=pattern, count=100):
            await client.delete(key)
            deleted += 1
    except Exception:
        pass
    return deleted


# --------------------------------------------------------------------------- #
# Tier 2: PostGIS (synchronous; callers run these in a threadpool)
# --------------------------------------------------------------------------- #
def _pg_conn():
    import psycopg2  # type: ignore
    return psycopg2.connect(settings.pg_dsn)


def postgis_lookup(start_lat: float, start_lon: float,
                   end_lat: float, end_lon: float,
                   buffer_meters: float = POSTGIS_BUFFER_METERS) -> Optional[Any]:
    """Return a cached route whose start/end lie within buffer_meters of the
    requested points (spatial buffer cache hit)."""
    conn = _pg_conn()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT route_data FROM cached_routes
            WHERE ST_DWithin(
                    start_point::geography,
                    ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography,
                    %s
                  )
              AND ST_DWithin(
                    end_point::geography,
                    ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography,
                    %s
                  )
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (start_lon, start_lat, buffer_meters,
             end_lon, end_lat, buffer_meters),
        )
        row = cur.fetchone()
        cur.close()
        if row is None:
            return None
        data = row[0]
        return json.loads(data) if isinstance(data, str) else data
    finally:
        conn.close()


def postgis_write(start_lat: float, start_lon: float,
                  end_lat: float, end_lon: float,
                  route_data: Any) -> None:
    conn = _pg_conn()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO cached_routes (start_point, end_point, route_data)
            VALUES (
              ST_SetSRID(ST_MakePoint(%s, %s), 4326),
              ST_SetSRID(ST_MakePoint(%s, %s), 4326),
              %s::jsonb
            )
            """,
            (start_lon, start_lat, end_lon, end_lat,
             json.dumps(route_data)),
        )
        conn.commit()
        cur.close()
    finally:
        conn.close()


def postgis_invalidate_cell(lat: float, lon: float,
                            buffer_meters: float = 50.0) -> int:
    """Purge cached routes whose start or end falls within a buffer around
    (lat, lon) — used to invalidate a campus sector after closures."""
    conn = _pg_conn()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            DELETE FROM cached_routes
            WHERE ST_DWithin(
                    start_point::geography,
                    ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography,
                    %s
                  )
               OR ST_DWithin(
                    end_point::geography,
                    ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography,
                    %s
                  )
            """,
            (lon, lat, buffer_meters, lon, lat, buffer_meters),
        )
        removed = cur.rowcount
        conn.commit()
        cur.close()
        return removed
    finally:
        conn.close()


# --------------------------------------------------------------------------- #
# Read-through helper
# --------------------------------------------------------------------------- #
async def get_cached_route(mode: str, start_lat: float, start_lon: float,
                           end_lat: float, end_lon: float) -> Optional[Any]:
    key = route_cache_key(mode, start_lat, start_lon, end_lat, end_lon)
    hit = await cache_get(key)
    if hit is not None:
        return hit
    import asyncio
    hit = await asyncio.to_thread(
        postgis_lookup, start_lat, start_lon, end_lat, end_lon
    )
    if hit is not None:
        await cache_set(key, hit)
    return hit


async def store_cached_route(mode: str, start_lat: float, start_lon: float,
                             end_lat: float, end_lon: float,
                             route_data: Any) -> None:
    key = route_cache_key(mode, start_lat, start_lon, end_lat, end_lon)
    await cache_set(key, route_data)
    import asyncio
    await asyncio.to_thread(
        postgis_write, start_lat, start_lon, end_lat, end_lon, route_data
    )


async def invalidate_sector(lat: float, lon: float,
                            buffer_meters: float = 50.0) -> Dict[str, int]:
    """Invalidate all cache entries touching a campus sector."""
    import asyncio
    removed_postgis = await asyncio.to_thread(
        postgis_invalidate_cell, lat, lon, buffer_meters
    )
    h3 = snap_to_h3(lat, lon)
    # Purge Redis keys where this cell is the start or end H3 index.
    deleted = await cache_delete_pattern(f"route:*:{h3}:*")
    deleted += await cache_delete_pattern(f"route:*:*:{h3}")
    return {"postgis_removed": removed_postgis, "redis_deleted": deleted}
