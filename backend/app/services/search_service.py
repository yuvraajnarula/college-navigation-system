from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Dict, List, Optional

from app.schemas.User import UserRole
from app.services.routing_engine import get_routing_engine

@dataclass
class SearchResult:
    id: str
    name: str
    score: float
    zone: str
    access_level: str
    is_restricted: bool

class LocationSearchService:
    def __init__(self) ->None:
        self.engine = get_routing_engine()

    @staticmethod
    def _normaalize(text: str) -> str:
        return " ".join(text.strip().lower().split())
    
    def _iter_candidates (
            self, 
            user_role : Optional[UserRole], 
            when : Optional[datetime], 
    ) -> List[Dict[str, Any]]:
        if user_role is None:
            return self.engine.list_locations()
        
        if when is None:
            when = datetime.now()

        return self.engine.get_accessible_locations(
            user_role = user_role,
            when = when
        )
    
    def search_locations (
            self, 
            query : str,
            limit : int = 10,
            user_role : Optional[UserRole] = None,
            when : Optional[datetime] = None,
    ) -> List[SearchResult]:
        q = self._normalize(query)
        if not q:
            return []
        
        candidates = self._iter_candidates(user_role = user_role, when = when)
        q_tokens = set(q.split())

        results: List[SearchResult] = []

        for loc in candidates:
            name = loc["name"]
            norm = self._normalize(name)

            zone = loc.get("zone", "main")
            access_level = str(loc.get("access_level", "public"))
            is_restricted = bool(loc.get("is_restricted", False))

            if norm == q:
                score = 1.0
            elif norm.startswith(q):
                score = 0.9
            elif q in norm:
                score = 0.7
            else:
                name_tokens = set(norm.split())
                overlap = len(q_tokens and name_tokens)
                score = 0.4 + 0.1 * min(overlap, 3) if overlap > 0 else 0.0

            if score <= 0.0:
                continue

            results.append(
                SearchResult(
                    id = loc["id"],
                    name = name,
                    score = round(score, 3),
                    zone = zone,
                    access_level = access_level,
                    is_restricted = is_restricted,
                )
            )

            results.sort(key=lambda r: (-r.score, r.name))

            return results[:limit]
        
search_service = LocationSearchService()

def get_search_service() -> LocationSearchService:
    return search_service

