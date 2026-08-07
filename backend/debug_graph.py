import networkx as nx
from app.api.graph import create_graph_with_access_control

G, node_coords, AC = create_graph_with_access_control()

print("=" * 80)
print("GRAPH REPORT")
print("=" * 80)

print(f"Nodes : {G.number_of_nodes()}")
print(f"Edges : {G.number_of_edges()}")

print()

# ---------------------------------------------------------------------
# Connected Components
# ---------------------------------------------------------------------

components = list(nx.connected_components(G))

print(f"Connected Components : {len(components)}")

for i, comp in enumerate(components):
    print(f"\nComponent {i+1} ({len(comp)} nodes)")
    print(sorted(list(comp))[:15])

print()

# ---------------------------------------------------------------------
# Degree Report
# ---------------------------------------------------------------------

print("=" * 80)
print("ISOLATED / DEAD END NODES")
print("=" * 80)

for node in sorted(G.nodes()):
    d = G.degree(node)

    if d <= 1:
        print(f"{node:40} degree={d}")

print()

# ---------------------------------------------------------------------
# Suspicious edges
# ---------------------------------------------------------------------

print("=" * 80)
print("LONG EDGES (>40m)")
print("=" * 80)

for u, v, data in G.edges(data=True):
    if data["weight"] > 40:
        print(f"{u:35} <-> {v:35} {data['weight']:.2f} m")

print()

# ---------------------------------------------------------------------
# Route Quality
# ---------------------------------------------------------------------

print("=" * 80)
print("ROUTE QUALITY")
print("=" * 80)

bad_routes = []

for start in G.nodes():

    lengths = nx.single_source_dijkstra_path_length(
        G,
        start,
        weight="weight"
    )

    for end, dist in lengths.items():

        if start == end:
            continue

        x1, y1 = G.nodes[start]["pos"]
        x2, y2 = G.nodes[end]["pos"]

        straight = (
            ((x1-x2)**2 + (y1-y2)**2) ** 0.5
        ) * 111000

        if straight < 5:
            continue

        ratio = dist / straight

        if ratio > 2.2:
            bad_routes.append(
                (
                    ratio,
                    start,
                    end,
                    dist,
                    straight
                )
            )

bad_routes.sort(reverse=True)

print(f"Found {len(bad_routes)} suspicious routes\n")

for r in bad_routes[:100]:

    ratio, s, e, actual, straight = r

    path = nx.shortest_path(
        G,
        s,
        e,
        weight="weight"
    )

    print("=" * 70)
    print(f"{s}  --->  {e}")
    print(f"Actual   : {actual:.1f} m")
    print(f"Straight : {straight:.1f} m")
    print(f"Ratio    : {ratio:.2f}")
    print("Path:")
    print(" -> ".join(path))

print()

# ---------------------------------------------------------------------
# Visualise graph
# ---------------------------------------------------------------------

try:
    import matplotlib.pyplot as plt

    pos = nx.get_node_attributes(G, "pos")

    plt.figure(figsize=(18,18))

    nx.draw_networkx_edges(
        G,
        pos,
        alpha=0.35,
        width=1
    )

    nx.draw_networkx_nodes(
        G,
        pos,
        node_size=25
    )

    labels = {
        n:n
        for n in G.nodes()
        if not n.replace(".","").replace(",","").replace("-","").isdigit()
    }

    nx.draw_networkx_labels(
        G,
        pos,
        labels,
        font_size=7
    )

    plt.axis("equal")
    plt.tight_layout()

    plt.savefig("graph_debug.png", dpi=300)

    print("\nSaved graph_debug.png")

except Exception as e:
    print(e)
    