import os
import re
import pandas as pd
import networkx as nx
import matplotlib.pyplot as plt
from math import radians, sin, cos, sqrt, asin

def create_graph():
    csv_path = os.path.join(".", "Main_Map_csv.csv")  # match your file name exactly
    coord_tolerance = 0.00005  # ~5 meters
    snap_threshold = 15        # meters – max distance to snap POIs

    def haversine(coord1, coord2):
        lon1, lat1 = coord1
        lon2, lat2 = coord2
        R = 6371000  # meters
        dlon = radians(lon2 - lon1)
        dlat = radians(lat2 - lat1)
        a = sin(dlat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
        c = 2 * asin(sqrt(a))
        return R * c

    # === Step 1: Load CSV and extract Named Nodes ===
    df = pd.read_csv(csv_path)

    named_nodes = {}  # (lon, lat) -> name
    point_df = df[df['WKT'].str.startswith('POINT', na=False)]

    print("Extracting Named Nodes...")

    for _, row in point_df.iterrows():
        wkt_point = str(row['WKT']).strip()

        # normalize: remove NBSP, multiple spaces, NaNs
        raw_name = str(row.get('name', '')).replace("\xa0", " ").strip()
        raw_name = re.sub(r'\s+', ' ', raw_name)  # collapse multiple spaces
        if raw_name.lower() in ["", "nan", "none"]:
            name = None
        else:
            name = raw_name.title()

        m = re.search(r'POINT\s*\((\S+)\s+(\S+)\)', wkt_point)
        if m:
            lon = round(float(m.group(1)), 8)
            lat = round(float(m.group(2)), 8)
            node_id = name if name else f"{lon:.8f},{lat:.8f}"
            named_nodes[(lon, lat)] = node_id

            print(f"Found node: {node_id} at ({lon}, {lat})")

    # === Step 2: Extract LineStrings and match to Named Nodes ===
    edges = []
    node_coords = {name: coord for coord, name in named_nodes.items()}

    linestring_df = df[df['WKT'].str.startswith('LINESTRING', na=False)]

    def get_node_id(coord, named_nodes_map, tolerance):
        for (n_lon, n_lat), nm in named_nodes_map.items():
            if abs(coord[0] - n_lon) < tolerance and abs(coord[1] - n_lat) < tolerance:
                return nm, (n_lon, n_lat)
        return f"{coord[0]:.8f},{coord[1]:.8f}", coord

    for _, row in linestring_df.iterrows():
        coords_str = row['WKT'].replace('LINESTRING (', '').replace(')', '').strip()
        coord_pairs = [p.strip() for p in coords_str.split(',') if p.strip()]
        coords = [(round(float(p.split()[0]), 8), round(float(p.split()[1]), 8)) for p in coord_pairs]

        for i in range(len(coords) - 1):
            src_id, src_coord = get_node_id(coords[i], named_nodes, coord_tolerance)
            tgt_id, tgt_coord = get_node_id(coords[i+1], named_nodes, coord_tolerance)

            node_coords[src_id] = src_coord
            node_coords[tgt_id] = tgt_coord
            edges.append((src_id, tgt_id))

    # === Step 3: Build Graph ===
    G = nx.Graph()

    for name, coord in node_coords.items():
        G.add_node(name, pos=coord)

    for u, v in edges:
        if u in node_coords and v in node_coords:
            dist = haversine(node_coords[u], node_coords[v])
            G.add_edge(u, v, weight=round(dist, 2))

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
            print(f"⚠ {name} is too far from any path (min {min_dist:.2f} m), not snapped.")

    # === Step 5: Save visualization ===
    pos = nx.get_node_attributes(G, 'pos')
    display_labels = {
        n: n for n in G.nodes()
        if not re.match(r'^-?\d+\.\d+,-?\d+\.\d+$', n)
    }

    plt.figure(figsize=(20, 15))
    nx.draw(G, pos, with_labels=True, labels=display_labels,
            font_size=8, node_size=70, node_color='skyblue',
            edge_color='gray', alpha=0.8, font_weight='bold')
    plt.title("Campus Navigation Graph (with Snapped POIs)", fontsize=18)
    plt.xlabel("Longitude")
    plt.ylabel("Latitude")
    plt.grid(True)
    plt.axis('equal')
    plt.tight_layout()
    plt.savefig(os.path.join(".", "Campus Map Graph.png"))

    return G, node_coords
