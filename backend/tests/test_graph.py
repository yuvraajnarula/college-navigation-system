import math

from app.services.graph_service import DynamicGraph, haversine


def _build_tiny_graph():
    """A simple graph where node A connects to B to C (central), plus a
    detour A -> X -> C. Closing the B<->C edge forces the detour."""
    g = DynamicGraph()
    nodes = {
        "A": {"latitude": 12.8640, "longitude": 77.4350, "zone": "main", "access_level": "always_open", "is_restricted": False},
        "B": {"latitude": 12.8645, "longitude": 77.4355, "zone": "main", "access_level": "always_open", "is_restricted": False},
        "C": {"latitude": 12.8650, "longitude": 77.4360, "zone": "main", "access_level": "always_open", "is_restricted": False},
        "X": {"latitude": 12.8648, "longitude": 77.4358, "zone": "main", "access_level": "always_open", "is_restricted": False},
    }
    # edges: A-B (10m), B-C (10m central), A-X (12m), X-C (12m detour)
    edges = {
        "e1": {"id": "e1", "source": "A", "target": "B", "base_weight": 10.0, "weight_modifier": 1.0, "current_weight": 10.0},
        "e2": {"id": "e2", "source": "B", "target": "C", "base_weight": 10.0, "weight_modifier": 1.0, "current_weight": 10.0},
        "e3": {"id": "e3", "source": "A", "target": "X", "base_weight": 12.0, "weight_modifier": 1.0, "current_weight": 12.0},
        "e4": {"id": "e4", "source": "X", "target": "C", "base_weight": 12.0, "weight_modifier": 1.0, "current_weight": 12.0},
    }
    g.load(nodes, edges)
    return g


def test_a_star_routes_direct_when_open():
    g = _build_tiny_graph()
    path = g.route("A", "C")
    assert path == ["A", "B", "C"], path


def test_a_star_detours_when_central_edge_closed():
    g = _build_tiny_graph()
    # close the central B->C path (Infinity weight = hard closure)
    assert g.update_edge("e2", float("inf")) is True
    path = g.route("A", "C")
    assert path == ["A", "X", "C"], path


def test_a_star_returns_none_when_trapped():
    g = _build_tiny_graph()
    # close all edges into C
    g.update_edge("e2", float("inf"))
    g.update_edge("e4", float("inf"))
    path = g.route("A", "C")
    assert path is None


def test_haversine_admissible():
    # small distances near equator approx straight-line * 111320
    d = haversine(12.8640, 77.4350, 12.8650, 77.4360)
    assert d > 0
    # heuristic must not overestimate true path cost; true path via B = 20m
    assert d <= 20.0 + 1e-6
