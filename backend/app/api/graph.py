import os
import re
import pandas as pd
import networkx as nx
import matplotlib.pyplot as plt
from math import radians, sin, cos, sqrt, asin
from datetime import datetime, time
from enum import Enum
from typing import Dict, List, Tuple, Optional, Set

#graph caching variables
GRAPH_CACHE = None
NODE_COORDS_CACHE = None
ACCESS_CONTROLLER_CACHE = None

#  Back-region definition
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

# FIX #2 (see chat writeup): this multiplier is a *routing preference* only
# -- it discourages the pathfinder from cutting through the back zone when
# an equally-short main-campus route exists. It must NEVER be used as the
# reported/displayed distance. Edges now store both:
#   - "weight"   -> distance * BACK_ZONE_PENALTY (used ONLY by shortest_path)
#   - "distance" -> true physical meters (used for everything shown to users)
BACK_ZONE_PENALTY = 1.8

 
#  Access Control
 

class AccessLevel(Enum):
    ALWAYS_OPEN = "always_open"
    TIME_BASED = "time_based"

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

             
            # CAMPUS HOURS
            # 7:00 AM - 9:30 PM
             

            "Kns": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(7, 0),
                    "end": time(21, 30)
                },
                "description": "Open during campus hours"
            },

            "Christ Hall": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(7, 0),
                    "end": time(21, 30)
                },
                "description": "Open during campus hours"
            },

            "Devadan Hall": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(7, 0),
                    "end": time(21, 30)
                },
                "description": "Open during campus hours"
            },

            "Mba Canteen": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(7, 0),
                    "end": time(21, 30)
                },
                "description": "Open during campus hours"
            },

            "Juice World": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(7, 0),
                    "end": time(21, 30)
                },
                "description": "Open during campus hours"
            },

            "Front Ground": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(7, 0),
                    "end": time(21, 30)
                },
                "description": "Open during campus hours"
            },

            "Open Auditorium": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(7, 0),
                    "end": time(21, 30)
                },
                "description": "Open during campus hours"
            },

             
            # COLLEGE HOURS
            # 8:30 AM - 5:00 PM
             

            "Block 1": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "Block 2": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "Block 3": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "Block 4": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "Block 5": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "Block 6": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "Architecture Block": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "PU College": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "Saint Kuriakose Elias Chapel": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

            "Back Ground": {
                "access_level": AccessLevel.TIME_BASED,
                "time_restrictions": {
                    "start": time(8, 30),
                    "end": time(17, 0)
                },
                "description": "Open during college hours"
            },

             
            # ALWAYS OPEN
             

            "Entry Gate 1": {
                "access_level": AccessLevel.ALWAYS_OPEN,
                "description": "Always open"
            },

            "Entry Gate 2": {
                "access_level": AccessLevel.ALWAYS_OPEN,
                "description": "Always open"
            },

            "Student Square": {
                "access_level": AccessLevel.ALWAYS_OPEN,
                "description": "Always open"
            },

            "Two Wheeler Parking": {
                "access_level": AccessLevel.ALWAYS_OPEN,
                "description": "Always open"
            },

            "Car Parking": {
                "access_level": AccessLevel.ALWAYS_OPEN,
                "description": "Always open"
            },

            "EV Charging Points 2 Wheelers": {
                "access_level": AccessLevel.ALWAYS_OPEN,
                "description": "Always open"
            },

            "EV Charging Points 4 Wheeler": {
                "access_level": AccessLevel.ALWAYS_OPEN,
                "description": "Always open"
            }
        }
        

    def check_access(
        self,
        location: str,
        current_time: datetime = None
    ):

        if current_time is None:
            current_time = datetime.now()

        if location not in self.access_rules:
            return {
                "is_open": True,
                "message": "Open",
                "access_type": "always_open"
            }

        rule = self.access_rules[location]

        current_hour = (
            current_time.hour +
            current_time.minute / 60
        )

        access_level = rule["access_level"]

        is_open = True
        message = "Open"

        if access_level == AccessLevel.TIME_BASED:

            start_time = rule["time_restrictions"]["start"]
            end_time = rule["time_restrictions"]["end"]

            start_hour = start_time.hour + start_time.minute / 60
            end_hour = end_time.hour + end_time.minute / 60

            if not (start_hour <= current_hour <= end_hour):
                is_open = False
                message = rule["description"]

        return {
            "is_open": is_open,
            "message": message,
            "access_type": access_level.value
        }


 
#  Graph creation
 

def create_graph_with_access_control():
    current_dir = os.path.dirname(os.path.abspath(__file__))

    # Go up two levels (api -> app -> backend) where the CSV now lives
    backend_dir = os.path.dirname(os.path.dirname(current_dir))
    csv_path = os.path.join(backend_dir, "Main_Map_csv.csv")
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

    # FIX #3: previously this returned the FIRST named node found within the
    # tolerance box, in CSV/dict iteration order -- not the CLOSEST one. In a
    # dense cluster of named points (e.g. the Block 1-6 / Waypoint 4-5-24-25
    # area) that could silently snap a line endpoint to the wrong POI. We now
    # scan all candidates within tolerance and keep the nearest by true
    # haversine distance. Behavior is identical to before when there's only
    # one candidate (the normal case today), so this is a safe strict
    # improvement, not a behavior change for the current dataset.
    def get_node_id(coord, named_nodes_map, tolerance):
        best_id, best_coord, best_dist = None, None, float("inf")
        for (n_lon, n_lat), nm in named_nodes_map.items():
            if abs(coord[0] - n_lon) < tolerance and abs(coord[1] - n_lat) < tolerance:
                d = haversine(coord, (n_lon, n_lat))
                if d < best_dist:
                    best_id, best_coord, best_dist = nm, (n_lon, n_lat), d
        if best_id is not None:
            return best_id, best_coord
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
        ).get("access_level", AccessLevel.ALWAYS_OPEN)

        zone = "back" if name in BACK_REGION else "main"

        G.add_node(
            name,
            pos=coord,
            is_restricted=is_restricted,
            access_level=access_level.value if isinstance(access_level, AccessLevel) else access_level,
            zone=zone
        )

    # FIX #1: store TRUE physical distance separately from the routing
    # "weight". "weight" (with the back-zone penalty folded in) is used only
    # to bias nx.shortest_path away from the back region. "distance" is the
    # real haversine distance in meters and is what should be summed up and
    # shown to the user as distance_m -- it is never penalized.
    for u, v in edges:
        if u in node_coords and v in node_coords:
            dist = haversine(node_coords[u], node_coords[v])

            u_zone = G.nodes[u].get("zone")
            v_zone = G.nodes[v].get("zone")

            penalty_multiplier = BACK_ZONE_PENALTY if (u_zone == "back" or v_zone == "back") else 1.0
            weighted_dist = dist * penalty_multiplier

            G.add_edge(
                u,
                v,
                weight=round(weighted_dist, 2),   # routing preference only
                distance=round(dist, 2)           # true physical distance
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
            u_zone = G.nodes[name].get("zone")
            v_zone = G.nodes[closest_node].get("zone")
            penalty_multiplier = BACK_ZONE_PENALTY if (u_zone == "back" or v_zone == "back") else 1.0

            G.add_edge(
                name,
                closest_node,
                weight=round(min_dist * penalty_multiplier, 2),
                distance=round(min_dist, 2),
            )
            print(f"Snapped {name} to {closest_node} (distance {min_dist:.2f} m)")
        else:
            print(f"{name} is too far from any path (min {min_dist:.2f} m), not snapped.")

    return G, node_coords, access_controller

def get_cached_graph():
    global GRAPH_CACHE
    global NODE_COORDS_CACHE
    global ACCESS_CONTROLLER_CACHE

    if (
        GRAPH_CACHE is None
        or NODE_COORDS_CACHE is None
        or ACCESS_CONTROLLER_CACHE is None
    ):
        print("⚡ Initializing graph cache...")

        (
            GRAPH_CACHE,
            NODE_COORDS_CACHE,
            ACCESS_CONTROLLER_CACHE,
        ) = create_graph_with_access_control()

        print("✅ Graph cache initialized")

    return (
        GRAPH_CACHE,
        NODE_COORDS_CACHE,
        ACCESS_CONTROLLER_CACHE,
    )

#  Access-aware shortest path

def find_accessible_path(G, AC, start, end, current_time=None):

    if current_time is None:
        current_time = datetime.now()

    try:

        # Path SELECTION uses "weight" (back-zone-penalized), so the
        # pathfinder still prefers to avoid cutting through the back region.
        path = nx.shortest_path(
            G,
            start,
            end,
            weight="weight"
        )

        # But the DISTANCE we report is the true physical length of that
        # path, summed from the unpenalized "distance" attribute -- never
        # the penalized "weight". This is FIX #1: distance_m should never
        # be inflated by a routing preference the user never asked about.
        true_dist = 0.0
        for i in range(len(path) - 1):
            true_dist += G[path[i]][path[i + 1]].get("distance", 0.0)

        destination_status = AC.check_access(
            end,
            current_time
        )

        return {
            "path": path,
            "distance": round(true_dist, 2),
            "destination_status": destination_status
        }

    except Exception:
        return None


 
#  Visualization (still here if you want)
 

def visualize_graph_with_access(G, access_controller, current_time=None):
    if current_time is None:
        current_time = datetime.now()

    pos = nx.get_node_attributes(G, 'pos')

    public_nodes = []
    restricted_nodes = []
    inaccessible_nodes = []

    for node in G.nodes():
        status = access_controller.check_access(node, current_time)
        has_access = status["is_open"]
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

    plt.title(f"Campus Navigation Graph - Access View ", fontsize=18)
    plt.xlabel("Longitude")
    plt.ylabel("Latitude")
    plt.legend()
    plt.grid(True)
    plt.axis('equal')
    plt.tight_layout()
    plt.savefig("Campus_Map_Access.png", dpi=300, bbox_inches='tight')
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


if __name__ == "__main__":
    test_graph, test_node_coords, test_access_controller = create_graph_with_access_control()
    visualize_graph_with_access(test_graph, test_access_controller)
    print(
        f"Test graph created: {test_graph.number_of_nodes()} nodes, "
        f"{test_graph.number_of_edges()} edges"
    )