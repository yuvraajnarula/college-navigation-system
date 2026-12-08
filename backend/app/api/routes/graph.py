from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional

from app.services.graph_service import graph, hydrate, update_edge_weight, haversine, get_graph
from app.api.routes.path import resolve_location_name

router = APIRouter(prefix="/api/v1/graph", tags=["Graph"])


class EdgeUpdateRequest(BaseModel):
    edge_id: str
    weight_modifier: float


class EdgeSummary(BaseModel):
    id: str
    source: str
    target: str
    base_weight: float
    weight_modifier: float
    current_weight: float


class NodeSummary(BaseModel):
    id: str
    latitude: float
    longitude: float
    zone: Optional[str] = None
    access_level: Optional[str] = None
    is_restricted: bool = False


class RouteRequest(BaseModel):
    start: str
    end: str


class RerouteRequest(BaseModel):
    latitude: float
    longitude: float
    destination: str


@router.get("/nodes", response_model=List[NodeSummary])
def list_nodes():
    graph = get_graph()
    with graph._lock:
        nodes = [
            NodeSummary(
                id=nid,
                latitude=float(d["latitude"]),
                longitude=float(d["longitude"]),
                zone=d.get("zone"),
                access_level=d.get("access_level"),
                is_restricted=bool(d.get("is_restricted", False)),
            )
            for nid, d in graph.nodes.items()
        ]
    return nodes


@router.get("/edges", response_model=List[EdgeSummary])
def list_edges():
    graph = get_graph()
    with graph._lock:
        edges = [
            EdgeSummary(
                id=e["id"],
                source=e["source"],
                target=e["target"],
                base_weight=float(e["base_weight"]),
                weight_modifier=float(e["weight_modifier"]),
                current_weight=float(e["current_weight"]) if e["current_weight"] == e["current_weight"] else float("inf"),
            )
            for e in graph.edges.values()
        ]
    return edges


@router.post("/edge/update")
def update_edge(request: EdgeUpdateRequest):
    """Hot-swap an edge's weight modifier in Postgres and in memory.

    Setting weight_modifier to -1 or Infinity simulates a hard closure;
    subsequent routing requests will detour around it (or return
    "Route Not Found" if the endpoint is trapped).
    """
    graph = get_graph()
    ok = update_edge_weight(request.edge_id, request.weight_modifier)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Edge '{request.edge_id}' not found")
    return {
        "success": True,
        "edge_id": request.edge_id,
        "weight_modifier": request.weight_modifier,
    }


@router.get("/stats")
def graph_stats():
    graph = get_graph()
    return {
        "nodes": graph.node_count(),
        "edges": graph.edge_count(),
        "source": "postgres" if graph.edge_count() > 0 else "csv-fallback",
    }


@router.post("/route")
def find_graph_route(request: RouteRequest):
    """Compute an A* route between two named campus locations and return it
    as a GeoJSON Polyline."""
    graph = get_graph()
    resolved_start = resolve_location_name(request.start, graph.nodes)
    resolved_end = resolve_location_name(request.end, graph.nodes)
    if resolved_start is None:
        raise HTTPException(status_code=404, detail=f"Start location '{request.start}' not found")
    if resolved_end is None:
        raise HTTPException(status_code=404, detail=f"End location '{request.end}' not found")

    path = graph.route(resolved_start, resolved_end)
    if path is None:
        raise HTTPException(
            status_code=404,
            detail="Route Not Found: no traversable path between the given locations",
        )

    total = 0.0
    for u, v in zip(path[:-1], path[1:]):
        w = graph.edge_weight(u, v)
        if w is not None:
            total += w

    coordinates = []
    for nid in path:
        d = graph.nodes.get(nid)
        if d:
            coordinates.append({
                "id": nid,
                "latitude": float(d["latitude"]),
                "longitude": float(d["longitude"]),
            })

    return {
        "success": True,
        "start": resolved_start,
        "end": resolved_end,
        "path": path,
        "distance_m": round(total, 2),
        "coordinates": coordinates,
        "geojson": graph.to_geojson(path),
    }


@router.post("/reroute")
def reroute(request: RerouteRequest):
    """Mid-journey dynamic reroute: snap current position to the nearest graph
    node (O(log n) spatial grid) and recompute a fresh A* route using the
    current (possibly updated) edge weights."""
    graph = get_graph()
    result = graph.reroute(request.latitude, request.longitude, request.destination)
    if result is None:
        raise HTTPException(
            status_code=404,
            detail="Route Not Found: no traversable path from current position",
        )
    # Add coordinates for frontend compatibility
    result["coordinates"] = []
    for nid in result.get("path", []):
        d = graph.nodes.get(nid)
        if d:
            result["coordinates"].append({
                "id": nid,
                "latitude": float(d["latitude"]),
                "longitude": float(d["longitude"]),
            })
    return {"success": True, "source": "dynamic", **result}
