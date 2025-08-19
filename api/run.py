from graph import create_graph
from path import get_path
from visualize import visualize_path
import re

def clean_path(path):
    """Keep only named nodes, drop raw coordinate nodes."""
    cleaned = []
    coord_pattern = re.compile(r'^-?\d+\.\d+,-?\d+\.\d+$')

    for node in path:
        if not coord_pattern.match(node):  # keep if not a pure coordinate
            cleaned.append(node)

    # Always keep start and end
    if path:
        if cleaned[0] != path[0]:
            cleaned.insert(0, path[0])
        if cleaned[-1] != path[-1]:
            cleaned.append(path[-1])

    return cleaned

def main():
    G, coords = create_graph()

    start = "Entry Gate 1"
    end = "Devadan Hall"

    if start not in G or end not in G:
        print("Start or end node not found in graph.")
        print("Available named nodes:", sorted(
            [n for n in G.nodes() if not ("," in n and n.replace(".", "").replace("-", "").replace(",", "").isdigit())]
        ))
        return

    path = get_path(G, start, end)

    if path:
        cleaned = clean_path(path)
        print("Raw path:", " -> ".join(path))
        print("Clean path:", " -> ".join(cleaned))

        # Show visualization of the path
        visualize_path(G, path)
    else:
        print(f"No path found between {start} and {end}")

if __name__ == "__main__":
    main()
