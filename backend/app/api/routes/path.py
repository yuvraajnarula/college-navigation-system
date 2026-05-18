from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Optional
import csv
import os
from app.api.deps import get_current_user
from app.services.routing_engine import get_routing_engine
from app.api.graph import create_graph_with_access_control, find_accessible_path, UserRole as GraphUserRole
from app.schemas.User import UserRole
from pathlib import Path
import traceback
import math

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

class RouteInstruction(BaseModel):
    step: int
    instruction: str

class RouteResponse(BaseModel):
    success: bool
    path: Optional[List[str]] = None
    coordinates: Optional[List[RouteCoordinate]] = None
    distance_m: Optional[float] = None
    segments: Optional[List[RouteSegment]] = None
    instructions: Optional[List[RouteInstruction]] = None
    message: str
    error: Optional[str] = None

class NearestNodeRequest(BaseModel):
    latitude: float
    longitude: float

class NearestNodeResponse(BaseModel):
    nearest_node: str
    distance_m: float
    latitude: float
    longitude: float

class DeviationCheckRequest(BaseModel):
    latitude: float
    longitude: float
    route_coordinates: List[RouteCoordinate]

class DeviationCheckResponse(BaseModel):
    is_off_route: bool
    nearest_distance_m: float

class LiveLocationResponse(BaseModel):
    nearest_node: str
    snapped_latitude: float
    snapped_longitude: float
    is_off_route: bool
    distance_from_route_m: float

def is_actual_place(name: str) -> bool:
    """Check if the location name is an actual place (not waypoint or way)"""
    name_lower = name.lower()
    
    # Filter out waypoints and ways
    excluded_keywords = ['waypoint', 'way ', 'path']
    
    for keyword in excluded_keywords:
        if keyword in name_lower:
            return False
    
    # Also exclude if name is just "Waypoint X" or "Way X"
    if name_lower.startswith('waypoint') or name_lower.startswith('way '):
        return False
    
    return True

def parse_wkt_coordinates(wkt: str):
    """Parse coordinates from WKT string for points"""
    if wkt.startswith('POINT'):
        # Extract coordinates from POINT (lon lat) format
        import re
        match = re.match(r'POINT\s*\(\s*([\d.]+)\s+([\d.]+)\s*\)', wkt)
        if match:
            return float(match[1]), float(match[2])
    return None, None

def haversine_distance(lat1, lon1, lat2, lon2):
    R = 6371000  # Earth radius in meters

    lat1 = math.radians(lat1)
    lon1 = math.radians(lon1)
    lat2 = math.radians(lat2)
    lon2 = math.radians(lon2)

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(dlon / 2) ** 2
    )

    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return R * c

def is_internal_node(node_name):
    """
    Determine whether node is internal/helper node.
    """

    if node_name.startswith("Waypoint"):
        return True

    if "," in node_name:
        return True

    return False

def calculate_turn_direction(prev_coord, curr_coord, next_coord):
    """
    Determine turn direction using vector angles.
    """

    import math

    x1 = curr_coord[0] - prev_coord[0]
    y1 = curr_coord[1] - prev_coord[1]

    x2 = next_coord[0] - curr_coord[0]
    y2 = next_coord[1] - curr_coord[1]

    # Dot product
    dot = (x1 * x2) + (y1 * y2)

    # Magnitudes
    mag1 = math.sqrt((x1 ** 2) + (y1 ** 2))
    mag2 = math.sqrt((x2 ** 2) + (y2 ** 2))

    if mag1 == 0 or mag2 == 0:
        return None

    # Angle
    cos_angle = dot / (mag1 * mag2)

    # Clamp
    cos_angle = max(-1, min(1, cos_angle))

    angle = math.degrees(math.acos(cos_angle))

    # Cross product for left/right
    cross = (x1 * y2) - (y1 * x2)

    # Ignore tiny corrections / road smoothing
    if angle < 30:
        return "Continue straight"

    # Slight turns
    if angle < 45:
        if cross > 0:
            return "Slight left"
        return "Slight right"
       
    # Normal turns
    if angle < 100:
        if cross > 0:
            return "Turn left"
        return "Turn right"

    # Sharp turns
    if cross > 0:
        return "Sharp left"

    return "Sharp right"

def generate_route_instructions(path, node_coords):
    instructions = []

    if not path:
        return instructions

    instructions.append(
        RouteInstruction(
            step=1,
            instruction=f"Start at {path[0]}"
        )
    )

    step_counter = 2

    last_direction = None

    last_turn_index = -999

    for i in range(1, len(path) - 1):

        prev_node = path[i - 1]
        curr_node = path[i]
        next_node = path[i + 1]

        prev_coord = node_coords.get(prev_node)
        curr_coord = node_coords.get(curr_node)
        next_coord = node_coords.get(next_node)

        if not prev_coord or not curr_coord or not next_coord:
            continue

        direction = calculate_turn_direction(
            prev_coord,
            curr_coord,
            next_coord
        )

        if not direction:
            continue

        # Ignore tiny corrections
        if direction in ["Slight left", "Slight right"]:
            continue

        # Ignore repeated straights
        if direction == "Continue straight":
            continue

        # Prevent duplicate consecutive instructions
        if direction == last_direction:
            continue

        # Ignore nearby micro-corrections after a turn
        if i - last_turn_index < 3:
            continue

        last_turn_index = i

        last_direction = direction

        # Clean display label
        display_node = curr_node

        if is_internal_node(curr_node):
            display_node = "next junction"

        instructions.append(
            RouteInstruction(
                step=step_counter,
                instruction=f"{direction} near {display_node}"
            )
        )

        step_counter += 1

    instructions.append(
        RouteInstruction(
            step=step_counter,
            instruction=f"Destination reached at {path[-1]}"
        )
    )

    return instructions

def parse_csv_file():
    """Parse the CSV file and separate points and lines, filtering out waypoints"""
    current_dir = os.path.dirname(__file__)
    csv_file_path = os.path.join(current_dir, "..", "..", "..", "..", "Main_Map_csv.csv")
    csv_file_path = os.path.abspath(csv_file_path)
    print(csv_file_path)
    if not os.path.exists(csv_file_path):
        raise HTTPException(status_code=404, detail="CSV file not found")
    
    points = []
    lines = []
    
    try:
        with open(csv_file_path, 'r', encoding='utf-8') as file:
            csv_reader = csv.DictReader(file)
            
            for row in csv_reader:
                wkt = row.get('WKT', '').strip()
                name = row.get('name', '').strip()
                description = row.get('description', '').strip()
                
                if not wkt or not name:
                    continue
                
                # Skip if it's a waypoint or way
                if not is_actual_place(name):
                    continue
                
                # Determine if it's a point or line based on WKT format
                if wkt.startswith('POINT'):
                    lon, lat = parse_wkt_coordinates(wkt)
                    if lon is not None and lat is not None:
                        points.append(LocationPoint(
                            wkt=wkt,
                            name=name,
                            description=description if description else None,
                            longitude=lon,
                            latitude=lat
                        ))
                elif wkt.startswith('LINESTRING'):
                    # For now, we'll keep actual named paths if needed
                    # But typically we want to filter these out too for routing
                    if is_actual_place(name):  # Only keep if it's an actual named path
                        lines.append(LocationLine(
                            wkt=wkt,
                            name=name,
                            description=description if description else None
                        ))
        
        return points, lines
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error reading CSV file: {str(e)}")

@router.get("", response_model=LocationResponse)
async def get_locations(current_user = Depends(get_current_user)):
    """
    Fetch all actual locations from the CSV file (excluding waypoints and ways)
    Returns both points and lines separately
    """
    try:
        points, lines = parse_csv_file()
        
        return LocationResponse(
            points=points,
            lines=lines
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

@router.get("/points")
async def get_points(current_user = Depends(get_current_user)):
    """Get only actual point locations (excluding waypoints)"""
    try:
        points, _ = parse_csv_file()
        return {"points": points}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

@router.get("/lines")
async def get_lines(current_user = Depends(get_current_user)):
    """Get only line locations (paths) - filtered to actual named paths"""
    try:
        _, lines = parse_csv_file()
        return {"lines": lines}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

@router.get("/search/{name}")
async def search_location(name: str, current_user = Depends(get_current_user)):
    """Search actual locations by name (excluding waypoints)"""
    try:
        points, lines = parse_csv_file()
        
        # Search in points
        found_points = [point for point in points if name.lower() in point.name.lower()]
        
        # Search in lines
        found_lines = [line for line in lines if name.lower() in line.name.lower()]
        
        return {
            "points": found_points,
            "lines": found_lines
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

@router.get("/routing-points")
async def get_routing_points(current_user = Depends(get_current_user)):
    """
    Get only the actual places that can be used as start/end points for routing
    This excludes all waypoints and paths, keeping only meaningful destinations
    """
    try:
        points, _ = parse_csv_file()
        
        # Further filter to ensure we only return meaningful routing destinations
        routing_points = []
        for point in points:
            # You can add additional filtering logic here if needed
            routing_points.append(point)
        
        return {"points": routing_points}
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

@router.post("/findPath")
async def find_path_debug(
    route_request: RouteRequest,
    current_user = Depends(get_current_user)
):
    try:
        print(f"🔍 Received request: {route_request.start} -> {route_request.end}")
        
        # Test if graph creation works
        print("🔄 Creating graph...")
        G, node_coords, AC = create_graph_with_access_control()
        print(f"✅ Graph created with {len(G.nodes)} nodes")
        
        # Check if start and end exist
        if route_request.start not in G.nodes:
            return RouteResponse(
                success=False, 
                message="Location not found",
                error=f"Start location '{route_request.start}' not found"
            )
        
        if route_request.end not in G.nodes:
            return RouteResponse(
                success=False, 
                message="Location not found",
                error=f"End location '{route_request.end}' not found"
            )
        
        # Convert user role to graph role
        # Assuming current_user has a role attribute
        user_role = getattr(current_user, 'role', UserRole.VISITOR)
        graph_role = GraphUserRole[user_role.name]
        
        print(f"🔍 Finding path: {route_request.start} -> {route_request.end}")
        path, status_msg = find_accessible_path(
            G, 
            AC, 
            route_request.start, 
            route_request.end,
            graph_role
        )
        
        if path is None:
            return RouteResponse(
                success=False, 
                message=status_msg
            )
        
        print(f"✅ Path found with {len(path)} nodes")
        
        # Calculate total distance and create coordinates
        total_distance = 0
        coordinates = []
        segments = []

        instructions = generate_route_instructions(path, node_coords)
        
        for i, node in enumerate(path):
            coord = node_coords.get(node)
            if coord:
                coordinates.append(RouteCoordinate(
                    id=node,
                    longitude=coord[0],
                    latitude=coord[1]
                ))
            
            if i < len(path) - 1:
                next_node = path[i + 1]
                if G.has_edge(node, next_node):
                    distance = G[node][next_node]['weight']
                    total_distance += distance
                    segments.append(RouteSegment(
                        from_node=node,
                        to_node=next_node,
                        distance_m=round(distance, 2)
                    ))
        
        return RouteResponse(
            success=True,
            path=path,
            coordinates=coordinates,
            distance_m=round(total_distance, 2),
            segments=segments,
            instructions=instructions,
            message=f"Path found with {len(path)} nodes, total distance: {round(total_distance, 2)}m"
        )
        
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        traceback.print_exc()
        return RouteResponse(
            success=False,
            message="Internal server error",
            error=str(e)
        )
    
@router.post("/nearest-node", response_model=NearestNodeResponse)
async def nearest_node(
    request: NearestNodeRequest,
    current_user=Depends(get_current_user)
):
    try:
        G, node_coords, AC = create_graph_with_access_control()

        nearest = None
        min_distance = float("inf")

        for node, coords in node_coords.items():
            lon, lat = coords

            dist = haversine_distance(
                request.latitude,
                request.longitude,
                lat,
                lon
            )

            if dist < min_distance:
                min_distance = dist
                nearest = (node, lat, lon)

        if nearest is None:
            raise HTTPException(
                status_code=404,
                detail="No nearby node found"
            )

        return NearestNodeResponse(
            nearest_node=nearest[0],
            distance_m=round(min_distance, 2),
            latitude=nearest[1],
            longitude=nearest[2]
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
    
@router.post("/check-deviation", response_model=DeviationCheckResponse)
async def check_route_deviation(
    request: DeviationCheckRequest,
    current_user=Depends(get_current_user)
):
    try:

        min_distance = float("inf")

        for point in request.route_coordinates:

            dist = haversine_distance(
                request.latitude,
                request.longitude,
                point.latitude,
                point.longitude
            )

            if dist < min_distance:
                min_distance = dist

        # Distance threshold for rerouting
        OFF_ROUTE_THRESHOLD = 20

        return DeviationCheckResponse(
            is_off_route=min_distance > OFF_ROUTE_THRESHOLD,
            nearest_distance_m=round(min_distance, 2)
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@router.post("/live-location-update", response_model=LiveLocationResponse)
async def live_location_update(
    request: DeviationCheckRequest,
    current_user=Depends(get_current_user)
):
    try:

        G, node_coords, AC = create_graph_with_access_control()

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

        OFF_ROUTE_THRESHOLD = 20

        return LiveLocationResponse(
            nearest_node=nearest_node[0],
            snapped_latitude=nearest_node[1],
            snapped_longitude=nearest_node[2],
            is_off_route=min_route_distance > OFF_ROUTE_THRESHOLD,
            distance_from_route_m=round(min_route_distance, 2)
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
