import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { findPath, liveLocationUpdate } from "../api";
import MobileWrapper from "../components/MobileWrapper";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import mapboxgl from "mapbox-gl";
// import "./theme.css";


function NavigationPage() {
  const location = useLocation();
  const { state } = location;
  const navigate = useNavigate();
  const { user, role, isLoading } = useAuth();
  const { theme, toggle } = useTheme();

  const [pathResult, setPathResult] = useState(null);
  const [error, setError] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [liveLocation, setLiveLocation] = useState(null);
  const [rawLocation, setRawLocation] = useState(null);
  const userMarkerRef = useRef(null);
  const rawMarkerRef = useRef(null);

  const queryParams = new URLSearchParams(location.search);
  const qrSource = queryParams.get("source");
  const from = qrSource || state?.from;
  const to = state?.to;

  const MAPBOX_TOKEN = process.env.REACT_APP_MAPBOX_TOKEN;
  const mapContainer = useRef(null);
  const mapRef = useRef(null);

  const routeGeoJSON = pathResult?.coordinates
    ? {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: pathResult.coordinates.map((c) => [Number(c.longitude), Number(c.latitude)]),
        },
      }
    : null;

  useEffect(() => {
    if (!isLoading && !user) navigate("/login");
  }, [isLoading, user, navigate]);

  useEffect(() => {
    async function fetchPath() {
      if (!from || !to) return;
      try {
        setRouteLoading(true); setError(null);
        const data = await findPath(from, to, role || "visitor");
        setPathResult(data);
      } catch (err) {
        setError(err.message || "Unable to generate route.");
      } finally {
        setRouteLoading(false);
      }
    }
    fetchPath();
  }, [from, to, role]);

  useEffect(() => {
    if (!navigator.geolocation || !pathResult?.coordinates) return;
    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        try {
          setRawLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
          const data = await liveLocationUpdate({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            route_coordinates: pathResult.coordinates,
          });
          setLiveLocation(data);
        } catch {}
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 5000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [pathResult]);

  useEffect(() => {
    if (!mapContainer.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: theme === "dark" ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11",
      center: [77.438, 12.8625],
      zoom: 16,
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "bottom-right");
    mapRef.current = map;
    return () => map.remove();
  }, [MAPBOX_TOKEN, theme]);

  useEffect(() => {
    if (!mapRef.current || !routeGeoJSON) return;
    const map = mapRef.current;
    const drawRoute = () => {
      if (map.getLayer("route-line")) map.removeLayer("route-line");
      if (map.getSource("route"))    map.removeSource("route");
      map.addSource("route", { type: "geojson", data: routeGeoJSON });
      map.addLayer({
        id: "route-line", type: "line", source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#1A56DB", "line-width": 5, "line-opacity": 1 },
      });

      const startCoord = routeGeoJSON.geometry.coordinates[0];
      const endCoord   = routeGeoJSON.geometry.coordinates[routeGeoJSON.geometry.coordinates.length - 1];
      new mapboxgl.Marker({ color: "#1A56DB" }).setLngLat(startCoord).addTo(map);
      new mapboxgl.Marker({ color: "#E24B4A" }).setLngLat(endCoord).addTo(map);

      const bounds = new mapboxgl.LngLatBounds();
      routeGeoJSON.geometry.coordinates.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, { padding: { top: 80, bottom: 80, left: 40, right: 40 }, duration: 1800 });

      if (liveLocation) {
        if (userMarkerRef.current) userMarkerRef.current.remove();
        userMarkerRef.current = new mapboxgl.Marker({ color: "#0A1628" })
          .setLngLat([liveLocation.snapped_longitude, liveLocation.snapped_latitude])
          .addTo(map);
      }
      if (rawLocation) {
        if (rawMarkerRef.current) rawMarkerRef.current.remove();
        rawMarkerRef.current = new mapboxgl.Marker({ color: "#8896A7" })
          .setLngLat([rawLocation.longitude, rawLocation.latitude])
          .addTo(map);
      }
    };
    if (!map.isStyleLoaded()) { map.once("load", drawRoute); } else { drawRoute(); }
  }, [routeGeoJSON, liveLocation, rawLocation]);

  return (
    <div className="cu-page" style={{ padding: "1.5rem 1.5rem 3rem" }}>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
        <button
          onClick={() => navigate("/dashboard")}
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-2)", display: "flex", alignItems: "center", gap: "0.375rem", fontSize: "0.875rem", fontFamily: "var(--font-body)" }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          Back
        </button>
        <button className="theme-toggle" onClick={toggle} aria-label="Toggle theme">
          {theme === "light"
            ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
          }
        </button>
      </div>

      {/* Route summary strip */}
      {from && to && (
        <div className="cu-card" style={{ display: "flex", alignItems: "center", gap: "0.625rem", marginBottom: "1.25rem", padding: "0.875rem 1rem" }}>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: "0.75rem", color: "var(--text-3)", marginBottom: "0.25rem" }}>Route</p>
            <p style={{ fontSize: "0.9375rem", fontWeight: 600, color: "var(--text-1)" }}>
              {String(from)}
              <span style={{ color: "var(--text-3)", fontWeight: 400, margin: "0 0.5rem" }}>→</span>
              {String(to)}
            </p>
          </div>
          {pathResult?.success && (
            <div style={{
              background: "var(--badge-bg)", color: "var(--badge-text)",
              fontSize: "0.8125rem", fontWeight: 600,
              padding: "0.3125rem 0.75rem", borderRadius: "var(--r-full)",
              flexShrink: 0,
            }}>
              {Number(pathResult.distance_m).toFixed(0)}m
            </div>
          )}
        </div>
      )}

      {/* Status states */}
      {routeLoading && (
        <div style={{ padding: "0.875rem", marginBottom: "1rem", background: "var(--bg-subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", fontSize: "0.875rem", color: "var(--text-2)", textAlign: "center" }}>
          Calculating route…
        </div>
      )}
      {error && (
        <div style={{ padding: "0.875rem", marginBottom: "1rem", background: "#FCEBEB", border: "1px solid #F09595", borderRadius: "var(--r-md)", fontSize: "0.875rem", color: "#A32D2D" }}>
          {error}
        </div>
      )}

      {/* Map */}
      <div style={{ width: "100%", height: 420, borderRadius: "var(--r-lg)", overflow: "hidden", border: "1px solid var(--border)", marginBottom: "1.25rem" }}>
        <div ref={mapContainer} style={{ width: "100%", height: "100%" }} />
      </div>

      {/* Waypoints */}
      {pathResult?.success && pathResult.path?.length > 0 && (
        <div className="cu-card">
          <p style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--text-3)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.875rem" }}>
            Waypoints · {pathResult.path.length}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 0, maxHeight: 220, overflowY: "auto" }}>
            {pathResult.path.map((node, idx) => (
              <div
                key={idx}
                style={{
                  display: "flex", alignItems: "center", gap: "0.75rem",
                  padding: "0.625rem 0",
                  borderBottom: idx < pathResult.path.length - 1 ? "1px solid var(--border)" : "none",
                }}
              >
                <div style={{
                  width: 24, height: 24, borderRadius: "50%",
                  background: idx === 0 ? "var(--accent)" : idx === pathResult.path.length - 1 ? "#E24B4A" : "var(--bg-subtle)",
                  border: "1px solid var(--border)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "0.6875rem", fontWeight: 600,
                  color: idx === 0 || idx === pathResult.path.length - 1 ? "#fff" : "var(--text-3)",
                  flexShrink: 0,
                }}>
                  {idx + 1}
                </div>
                <span style={{ fontSize: "0.875rem", color: "var(--text-1)" }}>{String(node)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Navigation() {
  return (
    <MobileWrapper>
      <NavigationPage />
    </MobileWrapper>
  );
}