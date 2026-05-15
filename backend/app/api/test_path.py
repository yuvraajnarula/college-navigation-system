from app.api.graph import create_graph_with_access_control
from backend.app.api.depricated_path import get_path
import networkx as nx
import matplotlib.pyplot as plt

def visualize_path(G, path, save_name="path_debug.png"):
    pos = nx.get_node_attributes(G, 'pos')

    plt.figure(figsize=(20, 15))

    # Draw whole graph faint
    nx.draw_networkx_edges(G, pos, edge_color="lightgray", alpha=0.4)
    nx.draw_networkx_nodes(G, pos, node_size=30, node_color="lightgray", alpha=0.5)

    if path:
        # Edges of the path
        path_edges = list(zip(path, path[1:]))

        # Draw path nodes
        nx.draw_networkx_nodes(
            G, pos,
            nodelist=path,
            node_color="red",
            node_size=120
        )

        # Draw path edges
        nx.draw_networkx_edges(
            G, pos,
            edgelist=path_edges,
            edge_color="red",
            width=3
        )

        # Label named nodes only
        labels = {
            n: n
            for n in path
            if not n.replace('.', '').replace('-', '').replace(',', '').isdigit()
        }
        nx.draw_networkx_labels(G, pos, labels, font_size=8, font_weight='bold')

    plt.title("A* Path Visualization", fontsize=18)
    plt.grid(True)
    plt.axis("equal")
    plt.tight_layout()
    plt.savefig(save_name, dpi=300)
    plt.show()


# ========================= RUN TEST ========================= #

G, node_coords, ac = create_graph_with_access_control()

start = "Devadan Hall"
end = "Block 4"

print("\nFinding A* path...")
path = get_path(G, start, end)
print("A* Path:", path)

print("\nBroken edges suspected:")
for u, v in zip(path, path[1:]):
    dist = G[u][v]["weight"]
    print(f"{u} -> {v}: {dist} m")

print("Visualizing path...")
visualize_path(G, path)

path = get_path(G, start, end)
print("A* Path:", path)
