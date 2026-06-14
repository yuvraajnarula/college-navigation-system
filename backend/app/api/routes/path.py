from tracemalloc import start

from app.db.connection import get_db
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Optional
import csv
import os
from app.api.deps import get_current_user
from app.services.routing_engine import get_routing_engine
from app.api.graph import (
    get_cached_graph,
    find_accessible_path,
)
from pathlib import Path
import traceback
import math

from math import radians, sin, cos, sqrt, asin

OFF_ROUTE_THRESHOLD_METERS = 20

def normalize_location_name(name: str) -> str:
    return " ".join(name.lower().strip().split())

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


def parse_csv_file():
    """Parse the CSV file and separate points and lines"""

    current_dir = os.path.dirname(__file__)

    csv_file_path = os.path.join(
        current_dir,
        "..",
        "..",
        "..",
        "..",
        "Main_Map_csv.csv"
    )

    csv_file_path = os.path.abspath(csv_file_path)

    print(csv_file_path)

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


@router.get("", response_model=LocationResponse)
async def get_locations(current_user=Depends(get_current_user)):

    try:

        points, lines = parse_csv_file()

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
async def get_points(current_user=Depends(get_current_user)):

    try:

        points, _ = parse_csv_file()

        return {"points": points}

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


@router.get("/lines")
async def get_lines(current_user=Depends(get_current_user)):

    try:

        _, lines = parse_csv_file()

        return {"lines": lines}

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


@router.get("/search/{name}")
async def search_location(
    name: str,
    current_user=Depends(get_current_user)
):

    try:

        points, lines = parse_csv_file()

        found_points = [
            point for point in points
            if name.lower() in point.name.lower()
        ]

        found_lines = [
            line for line in lines
            if name.lower() in line.name.lower()
        ]

        return {
            "points": found_points,
            "lines": found_lines
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )


@router.get("/routing-points")
async def get_routing_points(
    current_user=Depends(get_current_user)
):

    try:

        points, _ = parse_csv_file()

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


@router.post("/findPath")
async def find_path_debug(
    route_request: RouteRequest,
    current_user=Depends(get_current_user)
):
    try:

        print(
            f"🔍 Received request: "
            f"{route_request.start} -> {route_request.end}"
        )

        print("🔄 Loading cached graph...")

        G, node_coords, AC = get_cached_graph()

        print(f"✅ Graph loaded with {len(G.nodes)} nodes")

        resolved_start = resolve_location_name(
            route_request.start,
            G.nodes
        )

        resolved_end = resolve_location_name(
            route_request.end,
            G.nodes
        )

        if resolved_start is None:

            return RouteResponse(
                success=False,
                message="Location not found",
                error=(
                    f"Start location "
                    f"'{route_request.start}' not found"
                )
            )

        if resolved_end is None:

            return RouteResponse(
                success=False,
                message="Location not found",
                error=(
                    f"End location "
                    f"'{route_request.end}' not found"
                )
            )

        print(
            f"🔍 Finding path: "
            f"{resolved_start} -> {resolved_end}"
        )

        result = find_accessible_path(
            G,
            AC,
            resolved_start,
            resolved_end
        )

        if result is None:
            return RouteResponse(
                success=False,
                message="No path found"
            )

        path = result["path"]

        print(f"✅ Path found with {len(path)} nodes")

        total_distance = 0
        coordinates = []
        segments = []

        for i, node in enumerate(path):

            coord = node_coords.get(node)

            if coord:

                coordinates.append(
                    RouteCoordinate(
                        id=node,
                        longitude=coord[0],
                        latitude=coord[1]
                    )
                )

            if i < len(path) - 1:

                next_node = path[i + 1]

                if G.has_edge(node, next_node):

                    distance = G[node][next_node]["weight"]

                    total_distance += distance

                    segments.append(
                        RouteSegment(
                            from_node=node,
                            to_node=next_node,
                            distance_m=round(distance, 2)
                        )
                    )
        from app.db.connection import get_db

        db = get_db()

        db.log_navigation(
            current_user.uuid,
            route_request.start,
            route_request.end
        )

        return RouteResponse(
            success=True,
            path=path,
            coordinates=coordinates,
            distance_m=round(total_distance, 2),
            segments=segments,
            destination_status=result["destination_status"],
            message=(
                f"Path found with {len(path)} nodes, "
                f"total distance: "
                f"{round(total_distance, 2)}m"
            ),
            error=None
        )

    except Exception as e:

        print(f"❌ Error: {str(e)}")

        traceback.print_exc()

        return RouteResponse(
            success=False,
            message="Internal server error",
            error=str(e)
        )    
@router.post("/live-location-update", response_model=LiveLocationResponse)
async def live_location_update(
    request: DeviationCheckRequest,
    current_user=Depends(get_current_user)
):
    try:

        G, node_coords, AC = get_cached_graph()

        nearest_node = None
        min_graph_distance = float("inf")

        # Find nearest graph node
        for node, coords in node_coords.items():

            lon, lat = coords

            dist = haversine_distance(
                request.latitude,
                request.longitude,
                lat,
                lon
            )

            if dist < min_graph_distance:
                min_graph_distance = dist
                nearest_node = (node, lat, lon)

        if nearest_node is None:
            raise HTTPException(
                status_code=500,
                detail="Could not snap to graph"
            )

        # Check route deviation
        min_route_distance = float("inf")

        for point in request.route_coordinates:

            dist = haversine_distance(
                request.latitude,
                request.longitude,
                point.latitude,
                point.longitude
            )

            if dist < min_route_distance:
                min_route_distance = dist

        if min_route_distance == float("inf"):
            min_route_distance = 0

        is_off_route = min_route_distance > OFF_ROUTE_THRESHOLD_METERS

        rerouted = False
        new_path = None
        new_coordinates = None

        if is_off_route:

            reroute_result = find_accessible_path(
                G,
                AC,
                nearest_node[0],
                request.destination
            )

            if reroute_result is not None:

                rerouted = True
                new_path = reroute_result["path"]

                new_coordinates = []

                for node in new_path:

                    coord = node_coords.get(node)

                    if coord:

                        new_coordinates.append(
                            RouteCoordinate(
                                id=node,
                                longitude=coord[0],
                                latitude=coord[1]
                            )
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
    