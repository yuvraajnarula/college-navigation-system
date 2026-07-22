from app.db.connection import get_db
from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from typing import List, Optional
import csv
import os
import re
import threading
from app.services.routing_engine import get_routing_engine
from app.api.graph import (
    get_cached_graph,
    find_accessible_path,
)
import traceback

from math import radians, sin, cos, sqrt, asin

OFF_ROUTE_THRESHOLD_METERS = 20


def normalize_location_name(name: str) -> str:
    return " ".join(name.lower().strip().split())


def _tokenize_location_name(name: str) -> List[str]:
    return [token for token in re.split(r"[^a-z0-9]+", normalize_location_name(name)) if token]


def _score_location_match(query: str, name: str) -> float:
    normalized_query = normalize_location_name(query)
    normalized_name = normalize_location_name(name)

    if not normalized_query or not normalized_name:
        return 0.0
    if normalized_name == normalized_query:
        return 1.0
    if normalized_name.startswith(normalized_query) or normalized_query.startswith(normalized_name):
        return 0.95
    if normalized_query in normalized_name or normalized_name in normalized_query:
        return 0.85

    query_tokens = _tokenize_location_name(normalized_query)
    name_tokens = _tokenize_location_name(normalized_name)
    if not query_tokens:
        return 0.0

    overlap = sum(
        1
        for token in query_tokens
        if any(token.startswith(other) or other.startswith(token) for other in name_tokens)
    )
    prefix_bonus = sum(1 for token in query_tokens if any(other.startswith(token) for other in name_tokens))
    score = 0.3 + (0.2 * min(overlap, 3)) + (0.1 * min(prefix_bonus, 2))
    return round(min(score, 0.9), 3)


def resolve_location_name(input_name: str, graph_nodes):
    normalized_input = normalize_location_name(input_name)

    normalized_lookup = {
        normalize_location_name(node): node
        for node in graph_nodes
    }

    return normalized_lookup.get(normalized_input)


router = APIRouter(prefix="/locations", tags=["Locations"])


class LocationPoint(BaseModel):
    wkt: str
    name: str
    description: Optional[str] = None
    type: str = "point"
    longitude: float
    latitude: float


class LocationLine(BaseModel):
    wkt: str
    name: str
    description: Optional[str] = None
    type: str = "line"


class LocationResponse(BaseModel):
    points: List[LocationPoint]
    lines: List[LocationLine]


class RouteRequest(BaseModel):
    start: str
    end: str


class RouteSegment(BaseModel):
    from_node: str
    to_node: str
    distance_m: float


class RouteCoordinate(BaseModel):
    id: str
    longitude: float
    latitude: float


class RouteResponse(BaseModel):
    success: bool
    path: Optional[List[str]] = None
    coordinates: Optional[List[RouteCoordinate]] = None
    distance_m: Optional[float] = None
    segments: Optional[List[RouteSegment]] = None
    destination_status: Optional[dict] = None
    message: str
    error: Optional[str] = None


def haversine_distance(lat1, lon1, lat2, lon2):
    R = 6371000

    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)

    a = (
        sin(dlat / 2) ** 2
        + cos(radians(lat1))
        * cos(radians(lat2))
        * sin(dlon / 2) ** 2
    )

    c = 2 * asin(sqrt(a))

    return R * c


class RouteCoordinateInput(BaseModel):
    latitude: float
    longitude: float


class DeviationCheckRequest(BaseModel):
    latitude: float
    longitude: float
    destination: str
    route_coordinates: List[RouteCoordinateInput]


class LiveLocationResponse(BaseModel):
    nearest_node: str
    snapped_latitude: float
    snapped_longitude: float
    is_off_route: bool
    distance_from_route_m: float

    rerouted: bool = False
    new_path: Optional[List[str]] = None
    new_coordinates: Optional[List[RouteCoordinate]] = None


def is_actual_place(name: str) -> bool:
    """Check if the location name is an actual place (not waypoint or way)"""

    name_lower = name.lower()

    excluded_keywords = ["waypoint", "way ", "path"]

    for keyword in excluded_keywords:
        if keyword in name_lower:
            return False

    if name_lower.startswith("waypoint") or name_lower.startswith("way "):
        return False

    return True


def parse_wkt_coordinates(wkt: str):
    """Parse coordinates from WKT string for points"""

    if wkt.startswith("POINT"):

        import re

        match = re.match(
            r"POINT\s*\(\s*([\d.]+)\s+([\d.]+)\s*\)",
            wkt
        )

        if match:
            return float(match[1]), float(match[2])

    return None, None


# ---------------- CSV CACHE ----------------
# The CSV never changes at runtime, so parse it once and reuse the result
# instead of hitting disk on every single request. Guarded by a lock so
# concurrent first-requests don't all parse it at once.
_csv_cache_lock = threading.Lock()
_csv_cache: Optional[tuple] = None  # (points, lines)


def _parse_csv_file_uncached():
    """Parse the CSV file and separate points and lines. Blocking/sync —
    only call this from inside run_in_threadpool or the cache loader below."""

    current_dir = os.path.dirname(__file__)

    csv_file_path = os.path.join(
        current_dir,
        "..",
        "..",
        "..",
        "Main_Map_csv.csv"
    )

    csv_file_path = os.path.abspath(csv_file_path)

    if not os.path.exists(csv_file_path):
        raise HTTPException(status_code=404, detail="CSV file not found")

    points = []
    lines = []

    try:

        with open(csv_file_path, "r", encoding="utf-8") as file:

            csv_reader = csv.DictReader(file)

            for row in csv_reader:

                wkt = row.get("WKT", "").strip()
                name = row.get("name", "").strip()
                description = row.get("description", "").strip()

                if not wkt or not name:
                    continue

                if not is_actual_place(name):
                    continue

                if wkt.startswith("POINT"):

                    lon, lat = parse_wkt_coordinates(wkt)

                    if lon is not None and lat is not None:

                        points.append(
                            LocationPoint(
                                wkt=wkt,
                                name=name,
                                description=description if description else None,
                                longitude=lon,
                                latitude=lat
                            )
                        )

                elif wkt.startswith("LINESTRING"):

                    if is_actual_place(name):

                        lines.append(
                            LocationLine(
                                wkt=wkt,
                                name=name,
                                description=description if description else None
                            )
                        )

        return points, lines

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error reading CSV file: {str(e)}"
        )


def _get_parsed_csv_sync():
    """Returns cached (points, lines), parsing once on first call."""
    global _csv_cache
    with _csv_cache_lock:
        if _csv_cache is None:
            _csv_cache = _parse_csv_file_uncached()
        return _csv_cache


async def parse_csv_file():
    """Async-safe accessor: runs the (cached, so usually instant) parse
    in a threadpool so it never blocks the event loop, even on the
    first cold call."""
    return await run_in_threadpool(_get_parsed_csv_sync)


@router.get("", response_model=LocationResponse)
async def get_locations():

    try:

        points, lines = await parse_csv_file()

        return LocationResponse(
            points=points,
            lines=lines
        )

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


@router.get("/points")
async def get_points():

    try:

        points, _ = await parse_csv_file()

        return {"points": points}

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


@router.get("/lines")
async def get_lines():

    try:

        _, lines = await parse_csv_file()

        return {"lines": lines}

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


@router.get("/search/{name}")
async def search_location(name: str):

    try:

        points, lines = await parse_csv_file()
        normalized_query = normalize_location_name(name)

        if not normalized_query:
            return {"points": [], "lines": []}

        ranked_points = [
            (point, _score_location_match(normalized_query, point.name))
            for point in points
        ]
        ranked_lines = [
            (line, _score_location_match(normalized_query, line.name))
            for line in lines
        ]

        found_points = [
            point for point, score in ranked_points if score > 0.0
        ]
        found_lines = [
            line for line, score in ranked_lines if score > 0.0
        ]

        found_points.sort(key=lambda point: _score_location_match(normalized_query, point.name), reverse=True)
        found_lines.sort(key=lambda line: _score_location_match(normalized_query, line.name), reverse=True)

        return {
            "points": found_points[:8],
            "lines": found_lines[:8]
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


@router.get("/routing-points")
async def get_routing_points():

    try:

        points, _ = await parse_csv_file()

        routing_points = []

        for point in points:
            routing_points.append(point)

        return {"points": routing_points}

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


def _find_path_sync(start: str, end: str, user_uuid: str):
    """All the blocking work for findPath: graph load, pathfinding, and
    the MotherDuck log_navigation call. Runs inside a threadpool so it
    never blocks the event loop."""

    print(f"🔍 Received request: {start} -> {end}")

    print("🔄 Loading cached graph...")

    G, node_coords, AC = get_cached_graph()

    print(f"✅ Graph loaded with {len(G.nodes)} nodes")

    resolved_start = resolve_location_name(start, G.nodes)
    resolved_end = resolve_location_name(end, G.nodes)

    if resolved_start is None:
        return RouteResponse(
            success=False,
            message="Location not found",
            error=f"Start location '{start}' not found"
        )

    if resolved_end is None:
        return RouteResponse(
            success=False,
            message="Location not found",
            error=f"End location '{end}' not found"
        )

    print(f"🔍 Finding path: {resolved_start} -> {resolved_end}")

    result = find_accessible_path(G, AC, resolved_start, resolved_end)

    if result is None:
        return RouteResponse(success=False, message="No path found")

    path = result["path"]

    print(f"✅ Path found with {len(path)} nodes")

    total_distance = 0
    coordinates = []
    segments = []

    for i, node in enumerate(path):

        coord = node_coords.get(node)

        if coord:
            coordinates.append(
                RouteCoordinate(id=node, longitude=coord[0], latitude=coord[1])
            )

        if i < len(path) - 1:

            next_node = path[i + 1]

            if G.has_edge(node, next_node):

                # FIX: use the true, unpenalized physical distance
                # ("distance" attribute) instead of "weight". "weight"
                # includes a back-zone routing penalty (BACK_ZONE_PENALTY
                # in graph.py) meant only to steer pathfinding away from
                # the back region -- it is NOT a real distance and must
                # never be shown to the user or summed into distance_m.
                # Falls back to "weight" for backward compatibility if an
                # older cached graph without "distance" is ever loaded.
                distance = G[node][next_node].get(
                    "distance", G[node][next_node]["weight"]
                )
                total_distance += distance

                segments.append(
                    RouteSegment(
                        from_node=node,
                        to_node=next_node,
                        distance_m=round(distance, 2)
                    )
                )

    db = get_db()
    db.log_navigation(user_uuid, start, end)

    return RouteResponse(
        success=True,
        path=path,
        coordinates=coordinates,
        distance_m=round(total_distance, 2),
        segments=segments,
        destination_status=result["destination_status"],
        message=(
            f"Path found with {len(path)} nodes, "
            f"total distance: {round(total_distance, 2)}m"
        ),
        error=None
    )


@router.post("/findPath")
async def find_path_debug(route_request: RouteRequest):
    try:
        return await run_in_threadpool(
            _find_path_sync,
            route_request.start,
            route_request.end,
            "guest"
        )

    except Exception as e:
        print(f"❌ Error: {str(e)}")
        traceback.print_exc()

        return RouteResponse(
            success=False,
            message="Internal server error",
            error=str(e)
        )


def _live_location_update_sync(
    latitude: float,
    longitude: float,
    destination: str,
    route_coordinates: List[RouteCoordinateInput]
):
    """Blocking work for live_location_update: graph scan + optional
    reroute. Runs in a threadpool."""

    G, node_coords, AC = get_cached_graph()

    nearest_node = None
    min_graph_distance = float("inf")

    for node, coords in node_coords.items():

        lon, lat = coords

        dist = haversine_distance(latitude, longitude, lat, lon)

        if dist < min_graph_distance:
            min_graph_distance = dist
            nearest_node = (node, lat, lon)

    if nearest_node is None:
        raise HTTPException(status_code=500, detail="Could not snap to graph")

    min_route_distance = float("inf")

    for point in route_coordinates:

        dist = haversine_distance(latitude, longitude, point.latitude, point.longitude)

        if dist < min_route_distance:
            min_route_distance = dist

    if min_route_distance == float("inf"):
        min_route_distance = 0

    is_off_route = min_route_distance > OFF_ROUTE_THRESHOLD_METERS

    rerouted = False
    new_path = None
    new_coordinates = None

    if is_off_route:

        reroute_result = find_accessible_path(G, AC, nearest_node[0], destination)

        if reroute_result is not None:

            rerouted = True
            new_path = reroute_result["path"]
            new_coordinates = []

            for node in new_path:

                coord = node_coords.get(node)

                if coord:
                    new_coordinates.append(
                        RouteCoordinate(id=node, longitude=coord[0], latitude=coord[1])
                    )

    return LiveLocationResponse(
        nearest_node=nearest_node[0],
        snapped_latitude=nearest_node[1],
        snapped_longitude=nearest_node[2],
        is_off_route=is_off_route,
        distance_from_route_m=round(min_route_distance, 2),
        rerouted=rerouted,
        new_path=new_path,
        new_coordinates=new_coordinates
    )


@router.post("/live-location-update", response_model=LiveLocationResponse)
async def live_location_update(request: DeviationCheckRequest):
    try:
        return await run_in_threadpool(
            _live_location_update_sync,
            request.latitude,
            request.longitude,
            request.destination,
            request.route_coordinates
        )

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))