import matplotlib.pyplot as plt
import networkx as nx

def visualize_path(graph, path):
    pos = nx.get_node_attributes(graph, "pos")

    plt.figure(figsize=(8, 6))

    # Draw base graph
    nx.draw_networkx_edges(graph, pos, alpha=0.3)
    nx.draw_networkx_nodes(graph, pos, node_size=50, node_color="lightgray")

    # Highlight path edges
    path_edges = list(zip(path, path[1:]))
    nx.draw_networkx_edges(graph, pos, edgelist=path_edges, edge_color="red", width=2)

    # Highlight path nodes
    nx.draw_networkx_nodes(graph, pos, nodelist=path, node_color="blue", node_size=100)

    # Label only important/named nodes (skip raw coords)
    labels = {node: node for node in path if not node.replace(".", "").replace(",", "").replace("-", "").isdigit()}
    nx.draw_networkx_labels(graph, pos, labels, font_size=8, font_color="black")

    plt.axis("off")
    plt.show()
