from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from typing import List, Optional

from app.core.config import settings

router = APIRouter(prefix="/api/v1/beacons", tags=["Beacons"])


class BeaconEntry(BaseModel):
    id: Optional[str] = None
    node_id: str
    beacon_uuid: str
    beacon_major: Optional[int] = None
    beacon_minor: Optional[int] = None
    rssi_threshold_dbm: int = -72
    announced_cooldown_seconds: int = 45
    description: Optional[str] = None


class BeaconResponse(BaseModel):
    id: str
    node_id: str
    beacon_uuid: str
    beacon_major: Optional[int]
    beacon_minor: Optional[int]
    rssi_threshold_dbm: int
    announced_cooldown_seconds: int
    description: Optional[str]


def _conn():
    import psycopg2  # type: ignore
    from psycopg2.extras import RealDictCursor

    conn = psycopg2.connect(settings.pg_dsn)
    return conn, RealDictCursor


@router.get("", response_model=List[BeaconResponse])
def list_beacons():
    conn, RealDictCursor = _conn()
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute(
            "SELECT id, node_id, beacon_uuid, beacon_major, beacon_minor, "
            "rssi_threshold_dbm, announced_cooldown_seconds, description "
            "FROM beacon_registry ORDER BY node_id"
        )
        rows = cur.fetchall()
        cur.close()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.post("", response_model=BeaconResponse, status_code=201)
def create_beacon(beacon: BeaconEntry):
    conn, RealDictCursor = _conn()
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute(
            "INSERT INTO beacon_registry (node_id, beacon_uuid, beacon_major, "
            "beacon_minor, rssi_threshold_dbm, announced_cooldown_seconds, description) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING *",
            (
                beacon.node_id, beacon.beacon_uuid, beacon.beacon_major,
                beacon.beacon_minor, beacon.rssi_threshold_dbm,
                beacon.announced_cooldown_seconds, beacon.description,
            ),
        )
        row = cur.fetchone()
        conn.commit()
        cur.close()
        return dict(row)
    except psycopg2.errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(status_code=409, detail="Beacon already registered")
    finally:
        conn.close()


@router.get("/nearby", response_model=List[BeaconResponse])
def nearby_beacons(
    lat: float = Query(..., description="Current latitude"),
    lon: float = Query(..., description="Current longitude"),
    radius_meters: float = Query(50.0, description="Search radius in meters"),
):
    """Return beacons whose POI node lies within radius_meters of (lat, lon)."""
    conn, RealDictCursor = _conn()
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute(
            """
            SELECT b.id, b.node_id, b.beacon_uuid, b.beacon_major, b.beacon_minor,
                   b.rssi_threshold_dbm, b.announced_cooldown_seconds, b.description
            FROM beacon_registry b
            JOIN graph_nodes n ON n.id = b.node_id
            WHERE ST_DWithin(
                      ST_SetSRID(ST_MakePoint(n.longitude, n.latitude), 4326)::geography,
                      ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography,
                      %s
                  )
            ORDER BY ST_SetSRID(ST_MakePoint(n.longitude, n.latitude), 4326) <-> 
                     ST_SetSRID(ST_MakePoint(%s, %s), 4326)
            """,
            (lon, lat, radius_meters, lon, lat),
        )
        rows = cur.fetchall()
        cur.close()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.delete("/{beacon_id}", status_code=204)
def delete_beacon(beacon_id: str):
    conn, RealDictCursor = _conn()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM beacon_registry WHERE id = %s", (beacon_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Beacon not found")
        conn.commit()
        cur.close()
    finally:
        conn.close()
