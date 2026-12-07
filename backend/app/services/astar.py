import math
import heapq
from typing import Dict, List, Optional, Tuple


def haversine(lat1, lon1, lat2, lon2):
    R = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


class AStarGraph:
    def __init__(self, adjacency: Dict[str, List[Tuple[str, float]]], coords: Dict[str, Tuple[float, float]]):
        self.adj = adjacency
        self.coords = coords

    def update_edge(self, u: str, v: str, weight: float):
        for i, (nbr, _) in enumerate(self.adj.get(u, [])):
            if nbr == v:
                self.adj[u][i] = (v, weight)
        # undirected mirror
        for i, (nbr, _) in enumerate(self.adj.get(v, [])):
            if nbr == u:
                self.adj[v][i] = (u, weight)

    def route(self, start: str, end: str) -> Optional[List[str]]:
        if start not in self.adj or end not in self.adj:
            return None
        open_set = [(0.0, start)]
        g = {start: 0.0}
        came = {}
        closed = set()
        while open_set:
            _, cur = heapq.heappop(open_set)
            if cur in closed:
                continue
            if cur == end:
                path = [cur]
                while cur in came:
                    cur = came[cur]
                    path.append(cur)
                path.reverse()
                return path
            closed.add(cur)
            for nbr, w in self.adj.get(cur, []):
                if w == float("inf"):
                    continue
                ng = g[cur] + w
                if ng < g.get(nbr, float("inf")):
                    g[nbr] = ng
                    came[nbr] = cur
                    h = 0.0
                    if cur in self.coords and nbr in self.coords and end in self.coords:
                        lat1, lon1 = self.coords[nbr]
                        lat2, lon2 = self.coords[end]
                        h = haversine(lat1, lon1, lat2, lon2)
                    heapq.heappush(open_set, (ng + h, nbr))
        return None
""" 
filePath:
D:/code/github-projects/college-navigation-system/backend/app/services/astar.py