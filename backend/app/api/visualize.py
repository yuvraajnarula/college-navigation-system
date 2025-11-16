import matplotlib.pyplot as plt
import networkx as nx
import re

def visualize_path(G, path=None, title="Campus Navigation Map"):
    """
    Visualize the full graph and optionally highlight a path.
    Does NOT save anything.
    """

    pos = nx.get_node_attributes(G, "pos")

    plt.figure(figsize=(20, 15))

    # ---- Draw all edges ----
    nx.draw_networkx_edges(
        G, pos,
        edge_color="#888",
        width=1.2,
        alpha=0.6
    )

    # ---- Draw all nodes ----
    nx.draw_networkx_nodes(
        G,
        pos,
        node_size=45,
        node_color="#4aa4ff",
        alpha=0.8
    )

    # ---- Label only named nodes ----
    display_labels = {
        n: n for n in G.nodes()
        if not re.match(r'^-?\d+\.\d+,-?\d+\.\d+$', n)
    }

    nx.draw_networkx_labels(
        G,
        pos,
        labels=display_labels,
        font_size=8,
        font_weight="bold"
    )

    # ---- Highlight path ----
    if path:
        path_edges = list(zip(path, path[1:]))

        nx.draw_networkx_edges(
            G, pos,
            edgelist=path_edges,
            width=3,
            edge_color="red"
        )

        nx.draw_networkx_nodes(
            G,
            pos,
            nodelist=path,
            node_color="yellow",
            node_size=150,
            edgecolors="black"
        )

    plt.title(title, fontsize=20)
    plt.grid(True)
    plt.axis("equal")
    plt.tight_layout()
    plt.show()
