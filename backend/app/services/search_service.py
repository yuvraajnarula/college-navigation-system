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
    def __init__(self) -> None:
        self.engine = get_routing_engine()

    @staticmethod
    def _normalize(text: str) -> str:
        return " ".join(text.strip().lower().split())

    @staticmethod
    def _tokenize(text: str) -> List[str]:
        return [token for token in text.lower().split() if token]

    @staticmethod
    def _score_match(query: str, name: str) -> float:
        if not query:
            return 0.0

        normalized_query = LocationSearchService._normalize(query)
        normalized_name = LocationSearchService._normalize(name)

        if not normalized_name:
            return 0.0
        if normalized_name == normalized_query:
            return 1.0
        if normalized_name.startswith(normalized_query) or normalized_query.startswith(normalized_name):
            return 0.95
        if normalized_query in normalized_name or normalized_name in normalized_query:
            return 0.85

        query_tokens = LocationSearchService._tokenize(normalized_query)
        name_tokens = LocationSearchService._tokenize(normalized_name)

        if not query_tokens:
            return 0.0

        overlap = sum(
            1
            for token in query_tokens
            if any(token.startswith(other) or other.startswith(token) for other in name_tokens)
        )
        prefix_bonus = sum(
            1 for token in query_tokens if any(other.startswith(token) for other in name_tokens)
        )
        score = 0.3 + (0.2 * min(overlap, 3)) + (0.1 * min(prefix_bonus, 2))
        return round(min(score, 0.9), 3)

    def _iter_candidates(
        self,
        user_role: Optional[UserRole],
        when: Optional[datetime],
    ) -> List[Dict[str, Any]]:
        if user_role is None:
            return self.engine.list_locations()

        if when is None:
            when = datetime.now()

        return self.engine.get_accessible_locations(user_role=user_role, when=when)

    def search_locations(
        self,
        query: str,
        limit: int = 10,
        user_role: Optional[UserRole] = None,
        when: Optional[datetime] = None,
    ) -> List[SearchResult]:
        q = self._normalize(query)
        if not q:
            return []

        candidates = self._iter_candidates(user_role=user_role, when=when)
        results: List[SearchResult] = []

        for loc in candidates:
            name = loc["name"]
            score = self._score_match(q, name)
            if score <= 0.0:
                continue

            zone = loc.get("zone", "main")
            access_level = str(loc.get("access_level", "public"))
            is_restricted = bool(loc.get("is_restricted", False))

            results.append(
                SearchResult(
                    id=loc["id"],
                    name=name,
                    score=score,
                    zone=zone,
                    access_level=access_level,
                    is_restricted=is_restricted,
                )
            )

        results.sort(key=lambda r: (-r.score, r.name))
        return results[:limit]


search_service = LocationSearchService()


def get_search_service() -> LocationSearchService:
    return search_service

