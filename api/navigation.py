import networkx as nx
import matplotlib.pyplot as plt
from math import radians, cos, sin, asin, sqrt
import pandas as pd
import re
import os # Import the os module

# === CONFIGURATION ===
# Use os.path.join for platform-independent file path construction
csv_path = os.path.join(".", "Main_Map_csv.csv")
coord_tolerance = 0.00005  # adjust if needed (approx ~5 meters)

# === Helper: Haversine Distance ===
def haversine(coord1, coord2):
    lon1, lat1 = coord1
    lon2, lat2 = coord2
    R = 6371000  # Earth radius in meters
    dlon = radians(lon2 - lon1)
    dlat = radians(lat2 - lat1)
    a = sin(dlat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
    c = 2 * asin(sqrt(a))
    return R * c

# === Step 1: Load CSV and extract Named Nodes (Points) ===
df = pd.read_csv(csv_path)

named_nodes = {}  # (lon, lat) -> name

# Filter for POINT WKT entries
point_df = df[df['WKT'].str.startswith('POINT')]

for index, row in point_df.iterrows():
    wkt_point = row['WKT']
    name = row['name'].strip()

    # Extract coordinates from POINT WKT: "POINT (lon lat)"
    match = re.search(r'POINT \((\S+) (\S+)\)', wkt_point)
    if match:
        lon = round(float(match.group(1)), 8)
        lat = round(float(match.group(2)), 8)
        named_nodes[(lon, lat)] = name

# === Step 2: Extract LineString Paths and match to Named Nodes ===
edges = []
node_coords = {} # Store actual coordinates for all nodes (named or unnamed)

# Add named nodes and their coordinates to node_coords
for (lon, lat), name in named_nodes.items():
    node_coords[name] = (lon, lat)

# Filter for LINESTRING WKT entries
linestring_df = df[df['WKT'].str.startswith('LINESTRING')]

# Helper to find a node by coordinate, prioritizing named nodes
def get_node_id(coord, existing_nodes, named_nodes_map, tolerance):
    for (n_lon, n_lat), name in named_nodes_map.items():
        if abs(coord[0] - n_lon) < tolerance and abs(coord[1] - n_lat) < tolerance:
            return name, (n_lon, n_lat)
    # If not a named node, use the coordinate string as the ID
    node_id = f"{coord[0]:.8f},{coord[1]:.8f}"
    return node_id, coord

for index, row in linestring_df.iterrows():
    wkt_linestring = row['WKT']

    # Correct parsing for LINESTRING WKT: "LINESTRING (lon1 lat1, lon2 lat2, ...)"
    # Remove "LINESTRING (" and ")" and then split by comma
    coords_str = wkt_linestring.replace('LINESTRING (', '').replace(')', '').strip()
    coords_pairs = coords_str.split(',')

    coords = []
    for c_text in coords_pairs:
        lon, lat = map(float, c_text.strip().split())
        coords.append((round(lon, 8), round(lat, 8)))

    for i in range(len(coords) - 1):
        src_coord = coords[i]
        tgt_coord = coords[i+1]

        # Get node IDs, prioritizing named nodes
        src_id, actual_src_coord = get_node_id(src_coord, node_coords, named_nodes, coord_tolerance)
        tgt_id, actual_tgt_coord = get_node_id(tgt_coord, node_coords, named_nodes, coord_tolerance)

        node_coords[src_id] = actual_src_coord
        node_coords[tgt_id] = actual_tgt_coord
        edges.append((src_id, tgt_id))

# === Step 3: Build Graph with Weights ===
G = nx.Graph()

for u, v in edges:
    if u in node_coords and v in node_coords:
        dist = haversine(node_coords[u], node_coords[v])
        G.add_node(u, pos=node_coords[u])
        G.add_node(v, pos=node_coords[v])
        G.add_edge(u, v, weight=round(dist, 2))

# === Step 4: Visualize with Matplotlib ===
pos = nx.get_node_attributes(G, 'pos')

# Create labels dictionary: only include actual names, exclude coordinate strings
display_labels = {}
for node_id in G.nodes():
    # Use regex to check if the node_id is a coordinate string (e.g., "77.12345678,12.12345678")
    if not re.match(r'^-?\d+\.\d+,-?\d+\.\d+$', node_id):
        display_labels[node_id] = node_id

plt.figure(figsize=(20, 15)) # Larger figure size
nx.draw(G, pos, with_labels=True, labels=display_labels,
        font_size=8, node_size=70, node_color='skyblue',
        edge_color='gray', alpha=0.8, font_weight='bold')
plt.title("Campus Navigation Graph (Named Nodes Only)", fontsize=18)
plt.xlabel("Longitude")
plt.ylabel("Latitude")
plt.grid(True)
plt.axis('equal')
plt.tight_layout() # Adjust layout to prevent labels overlapping
# Use os.path.join for platform-independent file path for saving the image
plt.savefig(os.path.join(".", "campus_navigation_graph_named_only.png"))

