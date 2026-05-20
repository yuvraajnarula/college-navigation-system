from queue import PriorityQueue
from math import dist, radians, cos, sin, asin, sqrt
import networkx as nx
import os
import re
import pandas as pd
from datetime import datetime

from backend.app.services import location


# =========================
#   Haversine helper
# =========================

def haversine(coord1, coord2):
    lon1, lat1 = coord1
    lon2, lat2 = coord2
    R = 6371000
    dlon = radians(lon2 - lon1)
    dlat = radians(lat2 - lat1)
    a = sin(dlat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
    c = 2 * asin(sqrt(a))
    return R * c


# =========================
#   REGION → BACK AREA
# =========================

BACK_REGION = {
    "Back Ground",
    "Waypoint 27", "Waypoint 28", "Waypoint 29", "Waypoint 30",
    "Waypoint 33", "Waypoint 34", "Waypoint 36", "Waypoint 37",
    "Waypoint 38", "Waypoint 39", "Waypoint 40", "Waypoint 41", "Waypoint 42",
}


# =========================
#  Access Controller
# =========================

from enum import Enum
from datetime import datetime, time


class AccessLevel(Enum):
    ALWAYS_OPEN = "always_open"
    COLLEGE_HOURS = "college_hours"
    CAMPUS_HOURS = "campus_hours"


class UserRole(Enum):
    VISITOR = "visitor"
    STUDENT = "student"
    STAFF = "staff"
    FACULTY = "faculty"
    ADMIN = "admin"
    HOSTELLER = "hosteller"


class AccessController:
    def __init__(self):
        self.access_rules = {

            "KNS": {
                "access_type": AccessLevel.CAMPUS_HOURS
            },

            "Block 1": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Block 2": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Block 3": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Block 4": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Block 5": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Block 6": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Architecture Block": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "PU College": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Saint Kuriakose Elias Chapel": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Christ Hall": {
                "access_type": AccessLevel.CAMPUS_HOURS
            },

            "Devadan Hall": {
                "access_type": AccessLevel.CAMPUS_HOURS
            },  

            "MBA Canteen": {
                "access_type": AccessLevel.CAMPUS_HOURS
            },

            "Juice World": {
                "access_type": AccessLevel.CAMPUS_HOURS
            },

            "Front Ground": {
                "access_type": AccessLevel.CAMPUS_HOURS
            },

            "Back Ground": {
                "access_type": AccessLevel.COLLEGE_HOURS
            },

            "Open Auditorium": {
                "access_type": AccessLevel.CAMPUS_HOURS
            }
        }

    def check_access(self, location, current_time=None):

        if current_time is None:
            current_time = datetime.now()

        if location not in self.access_rules:
            return {
                "is_open": True,
                "message": "Open",
                "access_type": "always_open"
            }

        rule = self.access_rules[location]

        access_type = rule["access_type"]

        current_hour = current_time.hour + (current_time.minute / 60)

        is_open = True
        message = "Open"

        if access_type == AccessLevel.COLLEGE_HOURS:
            if not (8.5 <= current_hour <= 17):
                is_open = False
                message = "Currently outside college hours"

        elif access_type == AccessLevel.CAMPUS_HOURS:
            if not (7 <= current_hour <= 21.5):
                is_open = False
                message = "Currently outside campus hours"

        return {
            "is_open": is_open,
            "message": message,
            "access_type": access_type.value
        }


# =========================
#   Build GRAPH
# =========================

def create_graph_with_access_control():
    csv_path = os.path.join("..", "Main_Map_csv.csv")
    df = pd.read_csv(csv_path)

    coord_tolerance = 0.00005
    snap_threshold = 15
    named_nodes = {}
    node_coords = {}
    edges = []

    print("Extracting Named Nodes...")

    point_df = df[df["WKT"].str.startswith("POINT", na=False)]
    for _, row in point_df.iterrows():
        w = row["WKT"]
        name_raw = str(row.get("name", "")).replace("\xa0", " ").strip()
        name = re.sub(r"\s+", " ", name_raw)
        name = name.title() if name and name.lower() != "nan" else None

        m = re.search(r"POINT \((\S+) (\S+)\)", w)
        if m:
            lon = round(float(m.group(1)), 7)
            lat = round(float(m.group(2)), 7)
            node_id = name if name else f"{lon},{lat}"

            named_nodes[(lon, lat)] = node_id
            node_coords[node_id] = (lon, lat)
            print(f"Found node: {node_id} at ({lon}, {lat})")

    # --- LineStrings ---
    line_df = df[df["WKT"].str.startswith("LINESTRING", na=False)]

    def get_node_id(coord):
        lon, lat = coord
        for (nlon, nlat), nm in named_nodes.items():
            if abs(lon - nlon) < coord_tolerance and abs(lat - nlat) < coord_tolerance:
                return nm
        return f"{lon},{lat}"

    for _, row in line_df.iterrows():
        coords = row["WKT"].replace("LINESTRING (", "").replace(")", "")
        pts = []
        for p in coords.split(","):
            parts = p.strip().split()
            lon = round(float(parts[0]), 7)
            lat = round(float(parts[1]), 7)
            pts.append((lon, lat))

        for i in range(len(pts) - 1):
            u = get_node_id(pts[i])
            v = get_node_id(pts[i + 1])
            node_coords[u] = pts[i]
            node_coords[v] = pts[i + 1]
            edges.append((u, v))

    # --- Build graph ---
    G = nx.Graph()
    AC = AccessController()

    for node, coord in node_coords.items():
        zone = "back" if node in BACK_REGION else "main"
        is_restricted = node in AC.access_rules
        access_level = AC.access_rules.get(node, {}).get("access_level", "public")

        G.add_node(
            node,
            pos=coord,
            zone=zone,
            is_restricted=is_restricted,
            access_level=str(access_level),
        )

    for u, v in edges:
        dist = haversine(node_coords[u], node_coords[v])

        penalty = 1.0

        if (
            G.nodes[u].get("zone") == "back"
            or G.nodes[v].get("zone") == "back"
        ):
            penalty = 1.8

        G.add_edge(
            u,
            v,
            weight=dist * penalty
        )

    # --- Snap isolated nodes ---
    print("\nSnapping isolated POIs...")
    for (lon, lat), nm in named_nodes.items():
        if G.degree(nm) > 0:
            continue

        best = None
        best_d = 99999
        for other in G.nodes:
            if other == nm:
                continue
            d = haversine((lon, lat), G.nodes[other]["pos"])
            if d < best_d:
                best_d = d
                best = other

        if best_d <= snap_threshold:
            G.add_edge(nm, best, weight=best_d)
            print(f"Snapped {nm} → {best} ({best_d:.2f}m)")

    return G, node_coords, AC


# =========================
#   A* BASIC PATHFINDING
# =========================

def heuristic(graph, node, goal):
    lon1, lat1 = graph.nodes[node]["pos"]
    lon2, lat2 = graph.nodes[goal]["pos"]
    R = 6371000
    dlon = radians(lon2 - lon1)
    dlat = radians(lat2 - lat1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    return 2 * R * asin(sqrt(a))


def reconstruct_path(came_from, cur):
    path = [cur]
    while cur in came_from:
        cur = came_from[cur]
        path.insert(0, cur)
    return path


def get_path(G, start, end):
    if start not in G or end not in G:
        return None
    
    WG = G.copy()

    open_set = PriorityQueue()
    open_set.put((0, start))

    came = {}
    g = {n: float("inf") for n in WG.nodes}
    f = {n: float("inf") for n in WG.nodes}

    g[start] = 0
    f[start] = heuristic(WG, start, end)

    closed = set()

    while not open_set.empty():
        _, cur = open_set.get()
        if cur in closed:
            continue
        closed.add(cur)

        if cur == end:
            return reconstruct_path(came, cur)

        for nb in WG.neighbors(cur):
            w = WG[cur][nb]["weight"]
            g2 = g[cur] + w
            if g2 < g[nb]:
                came[nb] = cur
                g[nb] = g2
                f[nb] = g2 + heuristic(WG, nb, end)
                open_set.put((f[nb], nb))

    return None


# =========================
#   ACCESS-AWARE PATH
# =========================

def find_accessible_path(G, AC, start, end, current_time=None):

    if current_time is None:
        current_time = datetime.now()

    try:
        path = nx.shortest_path(G, start, end, weight="weight")

        dist = nx.shortest_path_length(
            G,
            start,
            end,
            weight="weight"
        )

        destination_status = AC.check_access(
            end,
            current_time
        )

        return {
            "path": path,
            "distance": round(dist, 2),
            "destination_status": destination_status
        }

    except Exception:
        return None
    
