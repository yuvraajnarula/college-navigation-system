from __future__ import annotations

from math import radians, cos, sin, sqrt, asin
from typing import Any, List, Tuple, Dict, Optional

from app.services.routing_engine import routing_engine, get_routing_engine

def _harvesine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    R = 6371000.0
    dlon = radians(lon2 - lon1)
    dlat = radians(lat2 - lat1)
    a = sin(dlaat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
    c = 2 * asin(sqrt(a))
    return R * c

class LocationService:

    def __init__(self) -> None:
        self.engine = get_routing_engine()

    def list_locations(self) -> List[Dict[str, Any]]:
        return self.engine.list_locations()
    
    def get_location(self, location_id : str) -> Optional[Dict[str, Any]]:
        return self.engine.get_location(location_id)

    def find_nearest_node (
            self, 
            longitude : float,
            latitude : float,
            include_coord_like : bool = False, 
    ) -> Optional[Dict[str, Any]]:
        G = self.engine.G
        node_coords = self.engine.node_coords

        best_node: Optional[str] = None
        best_dist: float = float("inf")

        for node_id, (lon, lat) in node_coords.items():
            if not include_coords_like and "," in node_id:
                continue

            d = haversine_m(longitude, latitude, lon, lat)
            if d < best_dist:
                best_dist = d
                best_node = node_id

        if best_node is None:
            return None
        
        meta = self.engine.get_location(best_node)
        if not meta:
            return None
        
        meta["distance_m"] = round(best_dist, 2)
        return meta
    
location_service = LocationService()

def get_location_service() -> LocationService:
    return location_service
