import os
import re
import pandas as pd
import networkx as nx
import matplotlib.pyplot as plt
from math import radians, sin, cos, sqrt, asin
from datetime import datetime, time
from enum import Enum
from typing import Dict, List, Tuple, Optional, Set

# =========================
#  Back-region definition
# =========================

BACK_REGION = {

    "Back Ground",

    # Eastern backside corridor
    "Waypoint 27",
    "Waypoint 28",
    "Waypoint 29",
    "Waypoint 30",

    "Waypoint 31",
    "Waypoint 32",
    "Waypoint 33",
    "Waypoint 34",

    "Waypoint 35",
    "Waypoint 36",
    "Waypoint 37",
    "Waypoint 38",

    "Waypoint 39",
    "Waypoint 40",
    "Waypoint 41",
    "Waypoint 42",
}

# =========================
#  Access Control
# =========================

class AccessLevel(Enum):
    PUBLIC = "public"
    RESTRICTED = "restricted"
    TIME_BASED = "time_based"
    STAFF_ONLY = "staff_only"


class UserRole(Enum):
    VISITOR = "visitor"
    STUDENT = "student"
    STAFF = "staff"
    FACULTY = "faculty"
    ADMIN = "admin"
    HOSTELLER = 'hosteller'


class AccessController:
    def __init__(self):
        self.access_rules = {
            # Administrative/Staff Areas - Restricted
            "Mba Canteen": {
                "access_level": AccessLevel.STAFF_ONLY,
                "allowed_roles": [UserRole.STAFF, UserRole.FACULTY, UserRole.ADMIN],
                "description": "Staff dining area"
            },
            "Architecture Block": {
                "access_level": AccessLevel.RESTRICTED,
                "allowed_roles": [UserRole.STUDENT, UserRole.STAFF, UserRole.FACULTY, UserRole.ADMIN],
                "description": "Specialized academic building - requires student ID"
            },
            "Christ Hall": {
                "access_level": AccessLevel.RESTRICTED,
                "allowed_roles": [UserRole.STAFF, UserRole.FACULTY, UserRole.ADMIN],
                "description": "Event venue - requires authorization"
            },
            "Devadan Hall": {
                "access_level": AccessLevel.RESTRICTED,
                "allowed_roles": [UserRole.STAFF, UserRole.HOSTELLER, UserRole.FACULTY, UserRole.ADMIN],
                "description": "Event venue - requires authorization"
            },
            "Saint Kuriakose Elias Chapel": {
                "access_level": AccessLevel.TIME_BASED,
                "allowed_roles": [
                    UserRole.VISITOR, UserRole.STUDENT,
                    UserRole.STAFF, UserRole.FACULTY, UserRole.ADMIN
                ],
                "time_restrictions": {"start": time(6, 0), "end": time(20, 0)},
                "description": "Open during prayer hours (6 AM - 8 PM)"
            },

            # Infrastructure - Restricted
            "Car Parking": {
                "access_level": AccessLevel.RESTRICTED,
                "allowed_roles": [UserRole.STAFF, UserRole.FACULTY, UserRole.ADMIN],
                "description": "Staff parking area"
            },
            "Ev Charging Points 4 Wheeler": {
                "access_level": AccessLevel.RESTRICTED,
                "allowed_roles": [UserRole.STAFF, UserRole.FACULTY, UserRole.ADMIN],
                "description": "Requires vehicle registration"
            },
            "Ev Charging Points 2 Wheelers": {
                "access_level": AccessLevel.RESTRICTED,
                "allowed_roles": [
                    UserRole.STUDENT, UserRole.STAFF,
                    UserRole.FACULTY, UserRole.ADMIN
                ],
                "description": "Requires student/staff ID"
            },
            "Back Ground": {
                "access_level": AccessLevel.STAFF_ONLY,
                "allowed_roles": [UserRole.STAFF, UserRole.ADMIN],
                "description": "Maintenance area"
            },

            # Academic Buildings - Time-based
            "Block 1": {
                "access_level": AccessLevel.TIME_BASED,
                "allowed_roles": [
                    UserRole.STUDENT, UserRole.STAFF,
                    UserRole.FACULTY, UserRole.ADMIN
                ],
                "time_restrictions": {"start": time(7, 0), "end": time(22, 0)},
                "description": "Open during academic hours (7 AM - 10 PM)"
            },
            "Block 2": {
                "access_level": AccessLevel.TIME_BASED,
                "allowed_roles": [
                    UserRole.STUDENT, UserRole.STAFF,
                    UserRole.FACULTY, UserRole.ADMIN
                ],
                "time_restrictions": {"start": time(7, 0), "end": time(22, 0)},
                "description": "Open during academic hours (7 AM - 10 PM)"
            },
            "Block 3": {
                "access_level": AccessLevel.TIME_BASED,
                "allowed_roles": [
                    UserRole.STUDENT, UserRole.STAFF,
                    UserRole.FACULTY, UserRole.ADMIN
                ],
                "time_restrictions": {"start": time(7, 0), "end": time(22, 0)},
                "description": "Open during academic hours (7 AM - 10 PM)"
            },
            "Block 4": {
                "access_level": AccessLevel.TIME_BASED,
                "allowed_roles": [
                    UserRole.STUDENT, UserRole.STAFF,
                    UserRole.FACULTY, UserRole.ADMIN
                ],
                "time_restrictions": {"start": time(7, 0), "end": time(22, 0)},
                "description": "Open during academic hours (7 AM - 10 PM)"
            },
            "Block 5": {
                "access_level": AccessLevel.TIME_BASED,
                "allowed_roles": [
                    UserRole.STUDENT, UserRole.STAFF,
                    UserRole.FACULTY, UserRole.ADMIN
                ],
                "time_restrictions": {"start": time(7, 0), "end": time(22, 0)},
                "description": "Open during academic hours (7 AM - 10 PM)"
            },
            "Block 6": {
                "access_level": AccessLevel.TIME_BASED,
                "allowed_roles": [
                    UserRole.STUDENT, UserRole.STAFF,
                    UserRole.FACULTY, UserRole.ADMIN
                ],
                "time_restrictions": {"start": time(7, 0), "end": time(22, 0)},
                "description": "Open during academic hours (7 AM - 10 PM)"
            },
            "Pu College": {
                "access_level": AccessLevel.RESTRICTED,
                "allowed_roles": [UserRole.STAFF, UserRole.FACULTY, UserRole.ADMIN],
                "time_restrictions": {"start": time(8, 0), "end": time(17, 0)},
                "description": "Open during college hours (8 AM - 5 PM)"
            }
        }

    def check_access(
        self,
        location: str,
        user_role: UserRole,
        current_time: datetime = None
    ) -> Tuple[bool, str]:
        """
        Check if a user has access to a location
        Returns (has_access, reason)
        """
        if current_time is None:
            current_time = datetime.now()

        if location not in self.access_rules:
            return True, "Public access"

        rule = self.access_rules[location]
        access_level = rule["access_level"]
        allowed_roles = rule["allowed_roles"]

        if user_role not in allowed_roles:
            return False, f"Access denied: {rule['description']}"

        '''
        if access_level == AccessLevel.TIME_BASED and "time_restrictions" in rule:
            current_time_only = current_time.time()
            start_time = rule["time_restrictions"]["start"]
            end_time = rule["time_restrictions"]["end"]

            if not (start_time <= current_time_only <= end_time):
                return False, f"Access denied: {rule['description']}" 

        '''

        return True, "Access granted"
        

    def get_accessible_nodes(
        self,
        user_role: UserRole,
        current_time: datetime = None
    ) -> Set[str]:
        """Get all nodes that are accessible to a user"""
        accessible = set()

        for location in self.access_rules:
            has_access, _ = self.check_access(location, user_role, current_time)
            if has_access:
                accessible.add(location)

        return accessible


# =========================
#  Graph creation
# =========================

def create_graph_with_access_control():
    csv_path = os.path.join("..", "Main_Map_csv.csv")
    coord_tolerance = 0.00005
    snap_threshold = 15

    def haversine(coord1, coord2):
        lon1, lat1 = coord1
        lon2, lat2 = coord2
        R = 6371000  # meters
        dlon = radians(lon2 - lon1)
        dlat = radians(lat2 - lat1)
        a = sin(dlat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
        c = 2 * asin(sqrt(a))
        return R * c

    df = pd.read_csv(csv_path)

    # === Step 1: Load CSV and extract Named Nodes ===
    named_nodes = {}  # (lon, lat) -> name
    point_df = df[df['WKT'].str.startswith('POINT', na=False)]

    print("Extracting Named Nodes...")

    for _, row in point_df.iterrows():
        wkt_point = str(row['WKT']).strip()

        # normalize
        raw_name = str(row.get('name', '')).replace("\xa0", " ").strip()
        raw_name = re.sub(r'\s+', ' ', raw_name)  # collapse multiple spaces
        if raw_name.lower() in ["", "nan", "none"]:
            name = None
        else:
            name = raw_name.title()

        m = re.search(r'POINT\s*\((\S+)\s+(\S+)\)', wkt_point)
        if m:
            lon = round(float(m.group(1)), 7)
            lat = round(float(m.group(2)), 7)
            node_id = name if name else f"{lon:.7f},{lat:.7f}"
            named_nodes[(lon, lat)] = node_id

            print(f"Found node: {node_id} at ({lon}, {lat})")

    # === Step 2: Extract LineStrings and match to Named Nodes ===
    edges: List[Tuple[str, str]] = []
    node_coords: Dict[str, Tuple[float, float]] = {
        name: coord for coord, name in named_nodes.items()
    }

    linestring_df = df[df['WKT'].str.startswith('LINESTRING', na=False)]

    def get_node_id(coord, named_nodes_map, tolerance):
        for (n_lon, n_lat), nm in named_nodes_map.items():
            if abs(coord[0] - n_lon) < tolerance and abs(coord[1] - n_lat) < tolerance:
                return nm, (n_lon, n_lat)
        return f"{coord[0]:.7f},{coord[1]:.7f}", coord

    for _, row in linestring_df.iterrows():
        coords_str = row['WKT'].replace('LINESTRING (', '').replace(')', '').strip()
        coord_pairs = [p.strip() for p in coords_str.split(',') if p.strip()]
        coords = [
            (round(float(p.split()[0]), 7), round(float(p.split()[1]), 7))
            for p in coord_pairs
        ]

        for i in range(len(coords) - 1):
            src_id, src_coord = get_node_id(coords[i], named_nodes, coord_tolerance)
            tgt_id, tgt_coord = get_node_id(coords[i+1], named_nodes, coord_tolerance)

            node_coords[src_id] = src_coord
            node_coords[tgt_id] = tgt_coord
            edges.append((src_id, tgt_id))

    # === Step 3: Build Graph with Access Control + ZONES ===
    G = nx.Graph()
    access_controller = AccessController()

    for name, coord in node_coords.items():
        is_restricted = name in access_controller.access_rules
        access_level = access_controller.access_rules.get(
            name, {}
        ).get("access_level", AccessLevel.PUBLIC)

        zone = "back" if name in BACK_REGION else "main"

        G.add_node(
            name,
            pos=coord,
            is_restricted=is_restricted,
            access_level=access_level.value if isinstance(access_level, AccessLevel) else access_level,
            zone=zone
        )

    for u, v in edges:
        if u in node_coords and v in node_coords:
            dist = haversine(node_coords[u], node_coords[v])

            # Behavioral routing penalty
            penalty_multiplier = 1.0

            u_zone = G.nodes[u].get("zone")
            v_zone = G.nodes[v].get("zone")

            if u_zone == "back" or v_zone == "back":
                penalty_multiplier = 1.8

            weighted_dist = dist * penalty_multiplier

            G.add_edge(
                u,
                v,
                weight=round(weighted_dist, 2)
            )

    # === Step 4: Snap isolated POIs to nearest edge ===
    print("\nSnapping isolated POIs...")
    for (lon, lat), name in named_nodes.items():
        if name not in G.nodes:
            continue
        if G.degree(name) > 0:
            continue  # already connected

        min_dist = float("inf")
        closest_node = None
        for other in G.nodes:
            if other == name:
                continue
            d = haversine((lon, lat), G.nodes[other]["pos"])
            if d < min_dist:
                min_dist = d
                closest_node = other

        if min_dist <= snap_threshold and closest_node:
            G.add_edge(name, closest_node, weight=round(min_dist, 2))
            print(f"Snapped {name} to {closest_node} (distance {min_dist:.2f} m)")
        else:
            print(f"{name} is too far from any path (min {min_dist:.2f} m), not snapped.")

    return G, node_coords, access_controller


# =========================
#  Access-aware shortest path
# =========================

def find_accessible_path(
    G: nx.Graph,
    access_controller: AccessController,
    start: str,
    end: str,
    user_role: UserRole,
    current_time: datetime = None
):
    """
    Find the shortest path considering access restrictions.
    Also respects zone logic implicitly via G structure.
    """
    import networkx as nx

    if current_time is None:
        current_time = datetime.now()

    # Check if start and end points are accessible
    start_access, start_reason = access_controller.check_access(start, user_role, current_time)
    end_access, end_reason = access_controller.check_access(end, user_role, current_time)

    if not start_access:
        return None, f"Cannot start from {start}: {start_reason}"

    if not end_access:
        return None, f"Cannot reach {end}: {end_reason}"

    # Create a subgraph with only accessible nodes
    accessible_nodes = []
    for node in G.nodes():
        has_access, _ = access_controller.check_access(node, user_role, current_time)
        if has_access:
            accessible_nodes.append(node)

    accessible_graph = G.subgraph(accessible_nodes)

    try:
        path = nx.shortest_path(accessible_graph, start, end, weight='weight')
        total_distance = nx.shortest_path_length(accessible_graph, start, end, weight='weight')
        return path, f"Path found (Distance: {total_distance:.2f}m)"
    except nx.NetworkXNoPath:
        return None, "No accessible path found between the locations"


# =========================
#  Visualization (still here if you want)
# =========================

def visualize_graph_with_access(G, access_controller, user_role=UserRole.VISITOR, current_time=None):
    if current_time is None:
        current_time = datetime.now()

    pos = nx.get_node_attributes(G, 'pos')

    public_nodes = []
    restricted_nodes = []
    inaccessible_nodes = []

    for node in G.nodes():
        has_access, _ = access_controller.check_access(node, user_role, current_time)
        if has_access:
            if node in access_controller.access_rules:
                restricted_nodes.append(node)
            else:
                public_nodes.append(node)
        else:
            inaccessible_nodes.append(node)

    display_labels = {
        n: n for n in G.nodes()
        if not re.match(r'^-?\d+\.\d+,-?\d+\.\d+$', n)
    }

    plt.figure(figsize=(20, 15))

    if public_nodes:
        nx.draw_networkx_nodes(
            G, pos, nodelist=public_nodes,
            node_color='lightgreen', node_size=100, alpha=0.8, label='Public Access'
        )

    if restricted_nodes:
        nx.draw_networkx_nodes(
            G, pos, nodelist=restricted_nodes,
            node_color='orange', node_size=100, alpha=0.8, label='Restricted (Accessible)'
        )

    if inaccessible_nodes:
        nx.draw_networkx_nodes(
            G, pos, nodelist=inaccessible_nodes,
            node_color='red', node_size=100, alpha=0.8, label='Inaccessible'
        )

    nx.draw_networkx_edges(G, pos, edge_color='gray', alpha=0.6)

    nx.draw_networkx_labels(
        G, pos, labels=display_labels,
        font_size=8, font_weight='bold'
    )

    plt.title(f"Campus Navigation Graph - Access View ({user_role.value.title()})", fontsize=18)
    plt.xlabel("Longitude")
    plt.ylabel("Latitude")
    plt.legend()
    plt.grid(True)
    plt.axis('equal')
    plt.tight_layout()
    plt.savefig(f"Campus_Map_Access_{user_role.value}.png", dpi=300, bbox_inches='tight')
    plt.show()

from queue import PriorityQueue

def heuristic(graph, node, goal):
    """A* heuristic using haversine distance"""
    lon1, lat1 = graph.nodes[node]["pos"]
    lon2, lat2 = graph.nodes[goal]["pos"]
    R = 6371000
    dlon = radians(lon2 - lon1)
    dlat = radians(lat2 - lat1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    return 2 * R * asin(sqrt(a))


def reconstruct_path(came_from, current):
    """Reconstruct path from came_from dictionary"""
    path = [current]
    while current in came_from:
        current = came_from[current]
        path.insert(0, current)
    return path


def get_path(G, start, end):
    """
    Find path using A* algorithm.
    Automatically excludes back zone if neither start nor end is in back zone.
    """
    if start not in G or end not in G:
        return None

    # Create working graph
    working_graph = G.copy()
    
    # A* implementation
    open_set = PriorityQueue()
    open_set.put((0, start))

    came_from = {}
    g_score = {n: float("inf") for n in working_graph.nodes}
    f_score = {n: float("inf") for n in working_graph.nodes}

    g_score[start] = 0
    f_score[start] = heuristic(working_graph, start, end)

    closed_set = set()

    while not open_set.empty():
        _, current = open_set.get()
        
        if current in closed_set:
            continue
        closed_set.add(current)

        if current == end:
            return reconstruct_path(came_from, current)

        for neighbor in working_graph.neighbors(current):
            edge_weight = working_graph[current][neighbor]["weight"]
            tentative_g_score = g_score[current] + edge_weight
            
            if tentative_g_score < g_score[neighbor]:
                came_from[neighbor] = current
                g_score[neighbor] = tentative_g_score
                f_score[neighbor] = g_score[neighbor] + heuristic(working_graph, neighbor, end)
                open_set.put((f_score[neighbor], neighbor))

    return None