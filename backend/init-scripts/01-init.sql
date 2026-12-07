-- Campus navigation dynamic graph schema.
-- Loaded automatically by the Postgres container on first init.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Nodes: intersections / points of interest on campus.
CREATE TABLE IF NOT EXISTS graph_nodes (
    id TEXT PRIMARY KEY,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    zone TEXT,
    access_level TEXT,
    is_restricted BOOLEAN DEFAULT FALSE
);

-- Edges: path segments between nodes.
-- current_weight = base_weight * weight_modifier (generated, stored).
-- weight_modifier < 0 or Infinity => closed edge (excluded from routing).
CREATE TABLE IF NOT EXISTS graph_edges (
    id TEXT PRIMARY KEY,
    source_node_id TEXT NOT NULL REFERENCES graph_nodes(id) ON DELETE CASCADE,
    target_node_id TEXT NOT NULL REFERENCES graph_nodes(id) ON DELETE CASCADE,
    base_weight DOUBLE PRECISION NOT NULL,
    weight_modifier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    current_weight DOUBLE PRECISION GENERATED ALWAYS AS (base_weight * weight_modifier) STORED
);

CREATE INDEX IF NOT EXISTS idx_graph_edges_source ON graph_edges(source_node_id);
CREATE INDEX IF NOT EXISTS idx_graph_edges_target ON graph_edges(target_node_id);
CREATE INDEX IF NOT EXISTS idx_graph_edges_current_weight ON graph_edges(current_weight);
CREATE INDEX IF NOT EXISTS idx_graph_nodes_zone ON graph_nodes(zone);

-- Cached routes (multi-tier cache Tier 2: persistent spatial store).
CREATE TABLE IF NOT EXISTS cached_routes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    start_point GEOMETRY(Point, 4326) NOT NULL,
    end_point GEOMETRY(Point, 4326) NOT NULL,
    route_data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cached_routes_start ON cached_routes USING GIST (start_point);
CREATE INDEX IF NOT EXISTS idx_cached_routes_end ON cached_routes USING GIST (end_point);
