from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional, Tuple, Any

from app.api.graph import (
    create_graph_with_access_control,
    find_accessible_path as graph_find_accessible_path,
    UserRole as GraphUserRole,
)

from app.schemas.User import UserRole


def is_coord_like(node_id: str) -> bool:
    try:
        lon, lat = node_id.split(",", 1)
        float(lon)
        float(lat)
        return True
    except:
        return False


class RoutingEngine:

    def __init__(self) -> None:
        self.G, self.node_coords, self.access_controller = create_graph_with_access_control()
        self.named_locations: List[str] = [
            node_id for node_id in self.G.nodes if not is_coord_like(node_id)
        ]

    @staticmethod
    def _to_graph_role(user_role: UserRole) -> GraphUserRole:
        return GraphUserRole[user_role.name]

    def list_locations(self) -> List[Dict[str, Any]]:
        locations = []

        for loc_id in self.named_locations:
            data = self.G.nodes[loc_id]
            lon, lat = data.get("pos", self.node_coords.get(loc_id, (None, None)))

            locations.append({
                "id": loc_id,
                "name": loc_id,
                "longitude": lon,
                "latitude": lat,
                "zone": data.get("zone", "main"),
                "access_level": data.get("access_level", "public"),
                "is_restricted": bool(data.get("is_restricted", False)),
            })

        locations.sort(key=lambda x: x["name"])
        return locations

    def get_location(self, location_id: str) -> Optional[Dict[str, Any]]:
        if location_id not in self.G.nodes:
            return None

        data = self.G.nodes[location_id]
        lon, lat = data.get("pos", self.node_coords.get(location_id, (None, None)))

        return {
            "id": location_id,
            "name": location_id,
            "longitude": lon,
            "latitude": lat,
            "zone": data.get("zone", "main"),
            "access_level": data.get("access_level", "public"),
            "is_restricted": bool(data.get("is_restricted", False)),
        }

    def get_accessible_locations(
        self, user_role: UserRole, when: Optional[datetime] = None
    ) -> List[Dict[str, Any]]:

        if when is None:
            when = datetime.now()

        graph_role = self._to_graph_role(user_role)

        accessible = []
        for loc_id in self.named_locations:
            allowed, _ = self.access_controller.check_access(loc_id, graph_role, when)
            if not allowed:
                continue

            data = self.G.nodes[loc_id]
            lon, lat = data.get("pos", self.node_coords.get(loc_id, (None, None)))

            accessible.append({
                "id": loc_id,
                "name": loc_id,
                "longitude": lon,
                "latitude": lat,
                "zone": data.get("zone", "main"),
                "access_level": data.get("access_level", "public"),
                "is_restricted": bool(data.get("is_restricted", False)),
            })

        accessible.sort(key=lambda x: x["name"])
        return accessible

    def compute_route(
        self,
        start_id: str,
        end_id: str,
        user_role: UserRole,
        when: Optional[datetime] = None,
    ) -> Tuple[Optional[Dict[str, Any]], str]:

        if when is None:
            when = datetime.now()

        graph_role = self._to_graph_role(user_role)

        # NOTE: nx.shortest_path inside graph_find_accessible_path uses the
        # "weight" attribute (back-zone-penalized) to pick the path, which is
        # intentional -- it steers routing away from the back region. What
        # changes below is only how we report the resulting distance.
        path, status_msg = graph_find_accessible_path(
            self.G,
            self.access_controller,
            start=start_id,
            end=end_id,
            user_role=graph_role,
            current_time=when,
        )

        if path is None:
            return None, status_msg

        total_distance = 0.0
        segments = []
        coords = []

        for i in range(len(path) - 1):
            u, v = path[i], path[i + 1]

            # FIX: report the true physical distance ("distance"), not the
            # back-zone-penalized "weight". "weight" is a routing preference
            # only and previously made every segment/edge (and therefore the
            # whole route) look longer than it actually is -- up to ~30%
            # longer on routes touching the back region. Falls back to
            # "weight" only if an older cached graph without "distance" is
            # loaded, for backward compatibility.
            seg_dist = float(self.G[u][v].get("distance", self.G[u][v].get("weight", 0.0)))
            total_distance += seg_dist

            segments.append({
                "from": u,
                "to": v,
                "distance_m": round(seg_dist, 2),
            })

        for node_id in path:
            lon, lat = self.node_coords.get(node_id, (None, None))
            coords.append({"id": node_id, "longitude": lon, "latitude": lat})

        return {
            "nodes": path,
            "coordinates": coords,
            "distance_m": round(total_distance, 2),
            "segments": segments,
        }, status_msg


# SINGLETON
routing_engine = RoutingEngine()


def get_routing_engine() -> RoutingEngine:
    return routing_engine