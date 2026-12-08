from __future__ import annotations

import heapq
import math
import threading
from typing import Dict, List, Optional, Tuple

from math import radians, sin, cos, sqrt, asin

from app.core.config import settings


def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance (meters) between two lat/lon points."""
    R = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    )
    return 2 * R * math.asin(min(1.0, math.sqrt(a)))


class DynamicGraph:
    """Thread-safe in-memory adjacency-list graph with hot-swappable edge weights.

    Edges with current_weight <= 0 or == inf are treated as closed and excluded
    from routing. Weight changes are applied in place under a re-entrant lock so
    the routing engine never observes a half-updated graph.

    Lookups:
      - edge_weight(u, v) is O(1) via an edge_index dict keyed by (u, v).
      - nearest_node(lat, lon) is O(1) amortized via a spatial grid of cell
        size ~50 m, scanning only the cell + 8 neighbours.
    """

    # Spatial grid cell size in degrees (~50 m at the equator).
    CELL_SIZE = 0.0005

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.nodes: Dict[str, dict] = {}
        # adjacency: node_id -> [[nbr_id, weight], ...] (mutable inner lists)
        self.adj: Dict[str, List[List]] = {}
        self.edges: Dict[str, dict] = {}
        # O(1) edge weight lookup: (u, v) -> weight
        self.edge_index: Dict[Tuple[str, str], float] = {}
        # Spatial grid: cell_key -> list of node_ids for O(1) nearest lookup
        self.spatial_grid: Dict[Tuple[int, int], List[str]] = {}

    # ------------------------------------------------------------------ #
    # Inspection
    # ------------------------------------------------------------------ #
    def node_count(self) -> int:
        with self._lock:
            return len(self.nodes)

    def edge_count(self) -> int:
        with self._lock:
            return len(self.edges)

    def edge_weight(self, u: str, v: str) -> Optional[float]:
        with self._lock:
            return self.edge_index.get((u, v))

    def nearest_node(self, lat: float, lon: float) -> Optional[str]:
        """Return the id of the graph node closest to (lat, lon).

        Uses a spatial grid (cell size ~50 m) to limit candidates to the
        cell + 8 neighbours, then resolves by haversine distance. O(1)
        amortized for campus-scale graphs.
        """
        with self._lock:
            if not self.nodes:
                return None
            cell = (int(lat / self.CELL_SIZE), int(lon / self.CELL_SIZE))
            candidates: List[str] = []
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    candidates.extend(self.spatial_grid.get((cell[0] + dx, cell[1] + dy), []))
            if not candidates:
                # Fallback: scan all nodes (rare; only when grid is empty)
                candidates = list(self.nodes.keys())
            best_id, best_d = None, float("inf")
            for nid in candidates:
                d = self.nodes[nid]
                dist = haversine(float(d["latitude"]), float(d["longitude"]), lat, lon)
                if dist < best_d:
                    best_d, best_id = dist, nid
            return best_id

    # ------------------------------------------------------------------ #
    # Load / replace graph contents
    # ------------------------------------------------------------------ #
    def load(self, nodes: Dict[str, dict], edges: Dict[str, dict]) -> None:
        with self._lock:
            self.nodes = {nid: dict(d) for nid, d in nodes.items()}
            self.edges = {eid: dict(e) for eid, e in edges.items()}
            self._rebuild_adj()

    def _rebuild_adj(self) -> None:
        self.adj = {nid: [] for nid in self.nodes}
        self.edge_index = {}
        self.spatial_grid = {}
        for nid, d in self.nodes.items():
            lat = float(d["latitude"])
            lon = float(d["longitude"])
            cell = (int(lat / self.CELL_SIZE), int(lon / self.CELL_SIZE))
            self.spatial_grid.setdefault(cell, []).append(nid)
        for e in self.edges.values():
            w = e["current_weight"]
            if w is None or w != w or w <= 0 or w == float("inf"):
                # NaN / closed / infinite weight -> excluded from routing
                continue
            src, tgt = e["source"], e["target"]
            if src in self.adj and tgt in self.adj:
                self.adj[src].append([tgt, w])
                self.adj[tgt].append([src, w])
                self.edge_index[(src, tgt)] = w
                self.edge_index[(tgt, src)] = w

    # ------------------------------------------------------------------ #
    # Hot-swap edge weight (DB + memory handled by caller)
    # ------------------------------------------------------------------ #
    def update_edge(self, edge_id: str, weight_modifier: float) -> bool:
        with self._lock:
            e = self.edges.get(edge_id)
            if e is None:
                return False
            try:
                modifier = float(weight_modifier)
            except (TypeError, ValueError):
                return False
            e["weight_modifier"] = modifier
            base = float(e["base_weight"])
            e["current_weight"] = base * modifier if modifier != float("inf") else float("inf")
            self._rebuild_adj()
            return True

    # ------------------------------------------------------------------ #
    # A* routing over the in-memory graph
    # ------------------------------------------------------------------ #
    def route(self, start: str, end: str) -> Optional[List[str]]:
        """Return the shortest node-id path from start to end, or None if trapped."""
        with self._lock:
            if start not in self.nodes or end not in self.nodes:
                return None
            adj = {nid: [list(pair) for pair in pairs] for nid, pairs in self.adj.items()}
            coords = {
                nid: (float(d["latitude"]), float(d["longitude"]))
                for nid, d in self.nodes.items()
            }

        if start == end:
            return [start]

        end_lat, end_lon = coords[end]
        open_set: List[Tuple[float, str]] = [(0.0, start)]
        g: Dict[str, float] = {start: 0.0}
        came: Dict[str, str] = {}
        closed: set = set()

        while open_set:
            _, cur = heapq.heappop(open_set)
            if cur in closed:
                continue
            if cur == end:
                path = [cur]
                while cur in came:
                    cur = came[cur]
                    path.append(cur)
                path.reverse()
                return path
            closed.add(cur)

            cur_lat, cur_lon = coords[cur]
            for pair in adj.get(cur, []):
                nbr, w = pair[0], pair[1]
                if w is None or w != w or w <= 0 or w == float("inf"):
                    continue
                ng = g[cur] + w
                if ng < g.get(nbr, float("inf")):
                    came[nbr] = cur
                    g[nbr] = ng
                    if nbr in coords:
                        nlat, nlon = coords[nbr]
                        h = haversine(nlat, nlon, end_lat, end_lon)
                    else:
                        h = 0.0
                    heapq.heappush(open_set, (ng + h, nbr))

        return None

    # ------------------------------------------------------------------ #
    # Mid-journey dynamic reroute (O((V+E) log V) A* over current weights)
    # ------------------------------------------------------------------ #
    def reroute(self, lat: float, lon: float, destination: str) -> Optional[dict]:
        """Compute a fresh route from the node nearest to (lat, lon) to
        destination, using the current (possibly updated) edge weights.

        Returns a dict with path, distance_m, geojson, or None if trapped.
        """
        start = self.nearest_node(lat, lon)
        if start is None:
            return None
        end = destination
        with self._lock:
            if end not in self.nodes:
                return None
        path = self.route(start, end)
        if path is None:
            return None
        total = 0.0
        for u, v in zip(path[:-1], path[1:]):
            w = self.edge_weight(u, v)
            if w is not None:
                total += w
        return {
            "start": start,
            "end": end,
            "path": path,
            "distance_m": round(total, 2),
            "geojson": self.to_geojson(path),
        }
    def to_geojson(self, path: Optional[List[str]]) -> dict:
        if not path:
            return {"type": "FeatureCollection", "features": []}
        coordinates: List[List[float]] = []
        for nid in path:
            d = self.nodes.get(nid)
            if d:
                coordinates.append([float(d["longitude"]), float(d["latitude"])])
        return {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "properties": {},
                    "geometry": {"type": "LineString", "coordinates": coordinates},
                }
            ],
        }


# SINGLETON
graph = DynamicGraph()

_graph_lock = threading.RLock()
_graph_hydrated = False


def get_graph() -> DynamicGraph:
    """Return the singleton graph, hydrating it lazily on first access.

    Hydration happens at most once and is guarded by a lock so concurrent
    first-requests do not double-load. Failures fall back to an empty graph
    rather than crashing the request (or the serverless cold start).
    """
    global _graph_hydrated
    if _graph_hydrated:
        return graph
    with _graph_lock:
        if _graph_hydrated:
            return graph
        try:
            hydrate()
        except Exception as exc:  # pragma: no cover - defensive
            print(f"Graph hydration deferred: {exc}")
        _graph_hydrated = True
    return graph


def hydrate_if_needed() -> DynamicGraph:
    return get_graph()


def _rows_from_postgres(pg_dsn: str):
    """Fetch nodes/edges from Postgres. Returns (nodes, edges) or None on failure."""
    import psycopg2

    conn = psycopg2.connect(pg_dsn)
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT id, latitude, longitude, zone, access_level, is_restricted "
            "FROM graph_nodes"
        )
        nodes: Dict[str, dict] = {}
        for row in cur.fetchall():
            nodes[row[0]] = {
                "latitude": row[1],
                "longitude": row[2],
                "zone": row[3],
                "access_level": row[4],
                "is_restricted": row[5],
            }

        cur.execute(
            "SELECT id, source_node_id, target_node_id, base_weight, "
            "weight_modifier, current_weight FROM graph_edges"
        )
        edges: Dict[str, dict] = {}
        for row in cur.fetchall():
            edges[row[0]] = {
                "id": row[0],
                "source": row[1],
                "target": row[2],
                "base_weight": row[3],
                "weight_modifier": row[4],
                "current_weight": row[5],
            }
        cur.close()
        return nodes, edges
    finally:
        conn.close()


def hydrate(pg_dsn: Optional[str] = None) -> DynamicGraph:
    """Hydrate the in-memory graph from Postgres, falling back to the
    CSV-built graph when Postgres is unavailable or empty."""
    nodes: Dict[str, dict] = {}
    edges: Dict[str, dict] = {}

    pg_dsn = pg_dsn or settings.pg_dsn
    loaded = False
    try:
        loaded_rows = _rows_from_postgres(pg_dsn)
        if loaded_rows:
            nodes, edges = loaded_rows
            loaded = len(nodes) > 0
    except Exception as exc:  # Postgres unavailable -> fall back to CSV
        print(f"Postgres graph load failed ({exc}); falling back to CSV graph")

    if not loaded:
        # Build from the existing CSV-backed access-controlled graph.
        from app.api.graph import create_graph_with_access_control

        G, node_coords, _ = create_graph_with_access_control()
        for nid, data in G.nodes(data=True):
            lon, lat = data["pos"]
            nodes[nid] = {
                "latitude": lat,
                "longitude": lon,
                "zone": data.get("zone"),
                "access_level": data.get("access_level"),
                "is_restricted": data.get("is_restricted"),
            }
        for u, v, data in G.edges(data=True):
            eid = f"{u}~{v}"
            w = float(data.get("weight", 0.0))
            edges[eid] = {
                "id": eid,
                "source": u,
                "target": v,
                "base_weight": w,
                "weight_modifier": 1.0,
                "current_weight": w,
            }
        print("Graph hydrated from campus CSV (fallback)")

    graph.load(nodes, edges)
    print(
        f"Dynamic graph hydrated: {graph.node_count()} nodes, "
        f"{graph.edge_count()} edges"
    )
    return graph


def update_edge_weight(edge_id: str, weight_modifier: float, pg_dsn: Optional[str] = None) -> bool:
    """Update an edge's weight modifier in Postgres (best effort) and hot-swap
    it in the in-memory graph so the next routing request sees it immediately."""
    ok = graph.update_edge(edge_id, weight_modifier)
    if not ok:
        return False
    pg_dsn = pg_dsn or settings.pg_dsn
    try:
        import psycopg2

        conn = psycopg2.connect(pg_dsn)
        try:
            cur = conn.cursor()
            cur.execute(
                "UPDATE graph_edges SET weight_modifier = %s WHERE id = %s",
                (float(weight_modifier), edge_id),
            )
            conn.commit()
            cur.close()
        finally:
            conn.close()
    except Exception as exc:
        print(f"⚠️  Could not persist edge weight to Postgres ({exc}); in-memory update applied")
    return True
