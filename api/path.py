from queue import PriorityQueue
from math import radians, cos, sin, asin, sqrt

def heuristic(graph, node, goal):
    # Haversine distance as heuristic
    lon1, lat1 = graph.nodes[node]['pos']
    lon2, lat2 = graph.nodes[goal]['pos']

    R = 6371000  # meters
    dlon = radians(lon2 - lon1)
    dlat = radians(lat2 - lat1)
    a = sin(dlat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
    c = 2 * asin(sqrt(a))
    return R * c

def reconstruct_path(came_from, current):
    path = [current]
    while current in came_from:
        current = came_from[current]
        path.insert(0, current)  # prepend
    return path

def get_path(graph, start, end):
    if start not in graph or end not in graph:
        return None  # caller can handle the message

    open_set = PriorityQueue()
    open_set.put((0, start))  # (f_score, node)

    came_from = {}
    g_score = {node: float("inf") for node in graph.nodes}
    f_score = {node: float("inf") for node in graph.nodes}

    g_score[start] = 0
    f_score[start] = heuristic(graph, start, end)

    closed = set()

    while not open_set.empty():
        _, current = open_set.get()

        if current in closed:
            continue
        closed.add(current)

        if current == end:
            return reconstruct_path(came_from, current)

        for neighbor in graph.neighbors(current):
            edge_cost = graph[current][neighbor]["weight"]
            tentative_g = g_score[current] + edge_cost

            if tentative_g < g_score[neighbor]:
                came_from[neighbor] = current
                g_score[neighbor] = tentative_g
                f_score[neighbor] = tentative_g + heuristic(graph, neighbor, end)
                open_set.put((f_score[neighbor], neighbor))

    return None  # No path found
