from datetime import datetime
from backend.app.api.depricated_path import create_graph_with_access_control, find_accessible_path, UserRole
from app.api.visualize import visualize_path
import re
import matplotlib.pyplot as plt
import networkx as nx


def clean_path(path):
    """Remove coordinate-only nodes from the displayed path."""
    cleaned = []
    coord_pattern = re.compile(r'^-?\d+\.\d+,-?\d+\.\d+$')

    for node in path:
        if not coord_pattern.match(node):
            cleaned.append(node)

    # Always keep start/end nodes 
    if path:
        if cleaned[0] != path[0]:
            cleaned.insert(0, path[0])
        if cleaned[-1] != path[-1]:
            cleaned.append(path[-1])

    return cleaned


def save_graph_image(G, filename="full_graph.png"):
    """Save the entire graph layout without any highlighted path."""
    plt.figure(figsize=(20, 15))

    pos = {n: G.nodes[n]["pos"] for n in G.nodes()}

    # Draw nodes
    nx = __import__("networkx")
    nx.draw_networkx_nodes(G, pos, node_size=40, node_color="skyblue")
    nx.draw_networkx_edges(G, pos, width=1, alpha=0.5)
    
    # Only label named nodes
    labels = {n: n for n in G.nodes() if not re.match(r'^-?\d+\.\d+,-?\d+\.\d+$', n)}
    nx.draw_networkx_labels(G, pos, labels, font_size=7)

    plt.title("Full Campus Graph", fontsize=18)
    plt.axis("off")
    plt.tight_layout()
    plt.savefig(filename, dpi=300)
    plt.close()
    print(f"Saved full graph image → {filename}")


def main():
    print("\nBuilding graph...")
    G, coords, access_controller = create_graph_with_access_control()

    # --------------------------
    #  CHANGE START / END HERE
    # --------------------------
    start = "Entry Gate 1"
    end = "Devadan Hall"
    user_role = UserRole.STUDENT
    # --------------------------

    print(f"\nFinding path from {start} → {end} as {user_role.value}...")

    # Save base graph BEFORE path
    save_graph_image(G, "full_graph.png")

    path, msg = find_accessible_path(
        G, access_controller,
        start=start,
        end=end,
        user_role=user_role,
        current_time=datetime.now()
    )

    print(msg)

    if not path:
        print("No path found.")
        return

    print("\nRaw Path:", " -> ".join(path))
    cleaned = clean_path(path)
    print("Clean Path:", " -> ".join(cleaned))

    # Visualize & save the highlighted path
    out_file = f"path_{start.replace(' ', '_')}_to_{end.replace(' ', '_')}.png"
    visualize_path(G, path, title=f"{start} → {end}")
    print(f"Saved path graph image → {out_file}")


if __name__ == "__main__":
    main()
