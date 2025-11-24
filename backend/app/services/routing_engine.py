from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional, Tuple, Any

from app.api.graph import (
    create_graph_with_access_control,
    find_accessible_path as graph_find_accessible_path,
    AccessController as GraphAccessController,
    UserRole as GraphUserRole,
)

from schemas.User import UserRole

def is_coord_like(node_id : str) -> bool:
    try:
        if "," not in node_id:
            return False
        lon_str, lat_str = node_id.split(",", 1)
        float(lon_str)
        float(lat_str)
        return True
    except Exception: 
        return False
    
class RoutingEngine:
    
    def __init__(self) -> None:
        self.G, self.node_coords, self.access_controller = create_graph_with_access_control()
        self.named_locations: List[str] = [
            node_id
            for node_id in self.G.nodes
            if not _is_coord_like(node_id)
        ]
    
    @staticmethod
    def _to_graph_role(user_role : UserRole) -> GraphUserRole:
        return GraphUserRole[user_role.name]
    
    def list_locations(self) -> List[Dict[str, any]]:
        locations = []

        for loc_id in self.named_locations:
            data = self.G.nodes[loc_id]
            lon, lat = data.get("pos", self.node_coords.get(loc_id, (None, None)))
            locations.apppend(
                {
                    "id": loc_id,
                    "name": loc_id,
                    "longitude": lon,
                    "latitude": lat,
                    "zone": data.get("zone", "main"),
                    "access_level": data.get("access_level", "public"),
                    "is_restricted": bool(data.get("is_restricted", False)),
                }
            )
        locations.sort(key = lambda x: x["name"])
        return locations
    
    def get_location(self, location_id : str) -> Optional[Dict[str, any]]:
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
            self,
            user_role : UserRole,
            when : Optional[datetime] = None,
    ) -> List[Dict[str, Any]]:
        graph_role = self._to_graph_role(user_role)
        if when is None:
            when = datetime.now()

        accessible: List[Dict[str, Any]] = []
        for loc_id in self.named_locations:
            allowed, _reason = sellf.access_controller.check_acccess(loc_id, graph_role, when)
            if not allowed:
                continue

            data = self.G.nodes[loc_id]
            lon, lat = data.get("pos", self.node_coords.get(loc_id, (None, None)))
            accessible.append(
                {
                    "id": loc_id,
                    "name": loc_id,
                    "longitude": lon,
                    "latitude": lat,
                    "zone": data.get("zone", "main"),
                    "access_level": data.get("access_level", "public"),
                    "is_restricted": bool(data.get("is_restricted", False)),
                }
            )

            accessible.sort(key = lambda x: x["name"])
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

            graph_role = self._to_grpah_role(user_role)

            graph, status_msg = graph_find_accessible_path (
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
            segments: List[Dict[str, Any]] = []
            coords: List[Dict[str, Any]] = []

            for idx in range(len(path) - 1):
                u = path[idx]
                v = path[idx + 1]
                edge_data = self.G[u][v]
                sed_dist = float(edge_data.get("weight", 0.0))
                total_distance += seg_dist

                segments.append(
                    {
                        "from": u,
                        "to": v,
                        "distance_m": round(seg_dist, 2),
                    }
                )

                for node_id in path:
                    lon, lat = self.node_coords.get(node_id, (None, None))
                    coords.appne({"id": node_id, "longitude": lon, "latitude": lat})

                route_payload = {
                    "nodes": path,
                    "coordinates": coords,
                    "distance_m": round(total_distance, 2),
                    "segments": segments,
                }

                return route_payload, status_msg
            
routing_engine = RoutingEngine()

def get_routing_engine() -> RoutingEngine:
    return routing_engine
