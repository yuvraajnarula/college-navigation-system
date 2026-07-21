import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.schemas.Event import EventCreate
from app.services.event import EventService
from app.services.search_service import LocationSearchService


class FakeEngine:
    def list_locations(self):
        return [
            {"id": "1", "name": "Block 1", "zone": "main", "access_level": "public", "is_restricted": False},
            {"id": "2", "name": "Block 2", "zone": "main", "access_level": "public", "is_restricted": False},
            {"id": "3", "name": "Administration Block", "zone": "main", "access_level": "public", "is_restricted": False},
        ]


class FakeConn:
    def __init__(self):
        self.executed = []

    def execute(self, query, params=None):
        self.executed.append((query, params))
        if "SELECT" in query.upper():
            return FakeResult([
                ("evt-1", "Demo Event", "Desc", "Block 1", "Cultural", "2026-07-21T09:00:00", "2026-07-21T10:00:00", 10, "2026-07-20T10:00:00", "Poc", "9999999999"),
            ])
        return FakeResult([])


class FakeResult:
    def __init__(self, rows):
        self._rows = rows

    def fetchall(self):
        return self._rows

    def fetchone(self):
        return self._rows[0] if self._rows else None


class FakeDb:
    def __init__(self):
        self.conn = FakeConn()

    def log_activity(self, *args, **kwargs):
        return None


def test_search_service_ranks_ambiguous_location_matches(monkeypatch):
    monkeypatch.setattr("app.services.search_service.get_routing_engine", lambda: FakeEngine())

    service = LocationSearchService()
    results = service.search_locations("bl 1", limit=5)

    assert results
    assert results[0].name == "Block 1"
    assert results[0].score >= 0.7


def test_event_create_accepts_and_persists_poc_fields(monkeypatch):
    fake_db = FakeDb()
    monkeypatch.setattr("app.services.event.get_db", lambda: fake_db)

    service = EventService()
    event_data = EventCreate(
        title="Demo Event",
        description="A demo",
        location="Block 1",
        category="Cultural",
        start_time="2026-07-21T09:00:00",
        end_time="2026-07-21T10:00:00",
        event_poc="Jane Doe",
        event_poc_contact="9999999999",
    )

    event_id = service.create_event(event_data)

    assert event_id
    assert any("event_poc" in str(query) for query, _ in fake_db.conn.executed)
    assert any("event_poc_contact" in str(query) for query, _ in fake_db.conn.executed)

    events = service.get_all_events()
    assert events[0]["event_poc"] == "Poc"
    assert events[0]["event_poc_contact"] == "9999999999"
