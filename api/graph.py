import networkx as nx
import matplotlib.pyplot as plt
from math import radians, cos, sin, asin, sqrt
import pandas as pd
import re
import os

def create_graph():
    csv_path = os.path.join(".", "Main_Map_csv.csv")  # match your file name exactly
    coord_tolerance = 0.00005  # ~5 meters

    def haversine(coord1, coord2):
        lon1, lat1 = coord1
        lon2, lat2 = coord2
        R = 6371000  # meters
        dlon = radians(lon2 - lon1)
        dlat = radians(lat2 - lat1)
        a = sin(dlat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
        c = 2 * asin(sqrt(a))
        return R * c

    # === Step 1: Load CSV and extract Named Nodes (Points) ===
    df = pd.read_csv(csv_path)

    named_nodes = {}  # (lon, lat) -> name
    point_df = df[df['WKT'].str.startswith('POINT')]

    for _, row in point_df.iterrows():
        wkt_point = row['WKT']
        # normalize: remove NBSP and trim
        name = (row['name'] or "").replace("\xa0", " ").strip()

        m = re.search(r'POINT \((\S+) (\S+)\)', wkt_point)
        if m:
            lon = round(float(m.group(1)), 8)
            lat = round(float(m.group(2)), 8)
            named_nodes[(lon, lat)] = name if name else f"{lon:.8f},{lat:.8f}"

    # === Step 2: Extract LineStrings and match to Named Nodes ===
    edges = []
    node_coords = {}  # id -> (lon, lat)

    # preload named nodes
    for (lon, lat), name in named_nodes.items():
        node_coords[name] = (lon, lat)

    linestring_df = df[df['WKT'].str.startswith('LINESTRING')]

    def get_node_id(coord, named_nodes_map, tolerance):
        for (n_lon, n_lat), nm in named_nodes_map.items():
            if abs(coord[0] - n_lon) < tolerance and abs(coord[1] - n_lat) < tolerance:
                return nm, (n_lon, n_lat)
        # fallback: coordinate string as id
        node_id = f"{coord[0]:.8f},{coord[1]:.8f}"
        return node_id, coord

    for _, row in linestring_df.iterrows():
        coords_str = row['WKT'].replace('LINESTRING (', '').replace(')', '').strip()
        coord_pairs = [p.strip() for p in coords_str.split(',') if p.strip()]
        coords = []
        for p in coord_pairs:
            lon, lat = map(float, p.split())
            coords.append((round(lon, 8), round(lat, 8)))

        for i in range(len(coords) - 1):
            src_id, src_coord = get_node_id(coords[i], named_nodes, coord_tolerance)
            tgt_id, tgt_coord = get_node_id(coords[i+1], named_nodes, coord_tolerance)

            node_coords[src_id] = src_coord
            node_coords[tgt_id] = tgt_coord
            edges.append((src_id, tgt_id))

    # === Step 3: Build Graph with Haversine weights ===
    G = nx.Graph()
    for u, v in edges:
        if u in node_coords and v in node_coords:
            dist = haversine(node_coords[u], node_coords[v])
            G.add_node(u, pos=node_coords[u])
            G.add_node(v, pos=node_coords[v])
            G.add_edge(u, v, weight=round(dist, 2))

    # === Step 4: (Optional) Visualize ===
    pos = nx.get_node_attributes(G, 'pos')
    display_labels = {n: n for n in G.nodes()
                      if not re.match(r'^-?\d+\.\d+,-?\d+\.\d+$', n)}

    plt.figure(figsize=(20, 15))
    nx.draw(G, pos, with_labels=True, labels=display_labels,
            font_size=8, node_size=70, node_color='skyblue',
            edge_color='gray', alpha=0.8, font_weight='bold')
    plt.title("Campus Navigation Graph (Named Nodes Only)", fontsize=18)
    plt.xlabel("Longitude")
    plt.ylabel("Latitude")
    plt.grid(True)
    plt.axis('equal')
    plt.tight_layout()
    plt.savefig(os.path.join(".", "campus_navigation_graph_named_only.png"))

    return G, node_coords
