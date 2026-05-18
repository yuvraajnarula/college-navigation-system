import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { findPath, liveLocationUpdate } from "../api";
import MobileWrapper from "../components/MobileWrapper";
import { useAuth } from "../context/AuthContext";

import mapboxgl from "mapbox-gl";

function NavigationPage() {
  const location = useLocation();
  const { state } = location;
  const navigate = useNavigate();
  const { user, role, isLoading } = useAuth();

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

  // Convert backend coordinates to GeoJSON
  const routeGeoJSON = pathResult?.coordinates
    ? {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: pathResult.coordinates.map((coord) => [
            Number(coord.longitude),
            Number(coord.latitude),
          ]),
        },
      }
    : null;

  // Redirect if not logged in
  useEffect(() => {
    if (!isLoading && !user) {
      navigate("/login");
    }
  }, [isLoading, user, navigate]);

  // Fetch route
  useEffect(() => {
    async function fetchPath() {
      if (!from || !to) return;

      try {
        setRouteLoading(true);
        setError(null);

        const data = await findPath(from, to, role || "visitor");

        setPathResult(data);
      } catch (err) {
        console.error(err);

        setError(err.message || "Unable to generate route.");
      } finally {
        setRouteLoading(false);
      }
    }

    fetchPath();
  }, [from, to, role]);

  // Live location tracking
  useEffect(() => {
    if (!navigator.geolocation) {
      console.error("Geolocation not supported");
      return;
    }

    if (!pathResult?.coordinates) return;

    const watchId = navigator.geolocation.watchPosition(
      async (position) => {
        try {
          setRawLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
          const payload = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            route_coordinates: pathResult.coordinates,
          };

          const data = await liveLocationUpdate(payload);

          setLiveLocation(data);
        } catch (err) {
          console.error("Live location update failed:", err);
        }
      },

      (err) => {
        console.error("GPS error:", err);
      },

      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 5000,
      },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [pathResult]);

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current) return;

    mapboxgl.accessToken = MAPBOX_TOKEN;

    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/dark-v11",
      center: [77.438, 12.8625],
      zoom: 16,
    });

    map.addControl(new mapboxgl.NavigationControl());

    mapRef.current = map;

    return () => map.remove();
  }, [MAPBOX_TOKEN]);

  // Draw route
  useEffect(() => {
    if (!mapRef.current || !routeGeoJSON) return;

    const map = mapRef.current;

    const drawRoute = () => {
      // Remove old route
      if (map.getLayer("route-line")) {
        map.removeLayer("route-line");
      }

      if (map.getSource("route")) {
        map.removeSource("route");
      }

      // Add route source
      map.addSource("route", {
        type: "geojson",
        data: routeGeoJSON,
      });

      // Add glowing route line
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",

        layout: {
          "line-cap": "round",
          "line-join": "round",
        },

        paint: {
          "line-color": "#00d4ff",
          "line-width": 7,
          "line-opacity": 0.9,
          "line-blur": 0.6,
        },
      });

      // Subtle breathing glow animation
      let growing = true;
      let glow = 0.6;

      function animateGlow() {
        if (!map || !map.getLayer("route-line")) return;

        if (growing) {
          glow += 0.01;

          if (glow >= 1.2) {
            growing = false;
          }
        } else {
          glow -= 0.01;

          if (glow <= 0.6) {
            growing = true;
          }
        }

        map.setPaintProperty("route-line", "line-blur", glow);

        requestAnimationFrame(animateGlow);
      }

      animateGlow();

      // START MARKER
      const startCoord = routeGeoJSON.geometry.coordinates[0];

      new mapboxgl.Marker({
        color: "#00ff88",
      })
        .setLngLat(startCoord)
        .addTo(map);

      // END MARKER
      const endCoord =
        routeGeoJSON.geometry.coordinates[
          routeGeoJSON.geometry.coordinates.length - 1
        ];

      new mapboxgl.Marker({
        color: "#ff3b3b",
      })
        .setLngLat(endCoord)
        .addTo(map);

      // Fit bounds
      const bounds = new mapboxgl.LngLatBounds();

      routeGeoJSON.geometry.coordinates.forEach((coord) => {
        bounds.extend(coord);
      });

      map.fitBounds(bounds, {
        padding: {
          top: 100,
          bottom: 100,
          left: 50,
          right: 50,
        },
        duration: 2000,
      });
      // Live user marker
      if (liveLocation) {
        const userCoords = [
          liveLocation.snapped_longitude,
          liveLocation.snapped_latitude,
        ];

        // Remove old marker
        if (userMarkerRef.current) {
          userMarkerRef.current.remove();
        }

        // Create new marker
        userMarkerRef.current = new mapboxgl.Marker({
          color: "#3b82f6",
        })
          .setLngLat(userCoords)
          .addTo(map);
      }
      // Raw GPS marker
      if (rawLocation) {
        const rawCoords = [rawLocation.longitude, rawLocation.latitude];

        if (rawMarkerRef.current) {
          rawMarkerRef.current.remove();
        }

        rawMarkerRef.current = new mapboxgl.Marker({
          color: "#ff00ff",
        })
          .setLngLat(rawCoords)
          .addTo(map);
      }
    };

    if (!map.isStyleLoaded()) {
      map.once("load", drawRoute);
    } else {
      drawRoute();
    }
  }, [routeGeoJSON, liveLocation, rawLocation]);

  return (
    <div className="w-screen min-h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-5">
      {/* Header */}
      <div className="bg-white/10 border border-white/20 backdrop-blur-lg rounded-2xl p-5 shadow-lg mb-6">
        <h1 className="text-2xl font-extrabold mb-1">Campus Navigation</h1>

        <p className="text-white/60 text-sm">
          {from && to ? `Routing from ${from} → ${to}` : "Select your route"}
        </p>
      </div>

      {/* Route Summary */}
      <div className="flex flex-col gap-4 mb-6">
        {from && (
          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h2 className="font-semibold text-lg">From</h2>

            <p className="text-white/70">{String(from)}</p>
          </div>
        )}

        {to && (
          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h2 className="font-semibold text-lg">To</h2>

            <p className="text-white/70">{String(to)}</p>
          </div>
        )}
      </div>

      {/* Loading */}
      {routeLoading && (
        <div className="mb-4 text-center text-white/70">Loading route...</div>
      )}

      {/* Error */}
      {error && (
        <div className="mb-4 bg-red-500/20 border border-red-500/40 rounded-xl p-4 text-center">
          <p className="text-red-300">{error}</p>
        </div>
      )}

      {/* Map */}
      <div className="w-full h-[500px] rounded-2xl overflow-hidden border border-white/20 shadow-lg">
        <div ref={mapContainer} className="w-full h-full" />
      </div>

      {/* Route Details */}
      {pathResult?.success && (
        <div className="mt-6 bg-white/10 rounded-2xl p-5 border border-white/20">
          <h2 className="text-xl font-bold mb-3">Route Details</h2>

          <p className="text-white/80 mb-2">
            Distance:{" "}
            <strong>{Number(pathResult.distance_m).toFixed(2)}m</strong>
          </p>

          <p className="text-white/80 mb-4">
            Waypoints: <strong>{pathResult.path?.length || 0}</strong>
          </p>

          <div className="max-h-64 overflow-y-auto">
            <ol className="space-y-2 text-sm">
              {pathResult.path?.map((node, idx) => (
                <li key={idx} className="flex items-center gap-3">
                  <span className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs">
                    {idx + 1}
                  </span>

                  <span className="text-white/80">{String(node)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      <div className="h-8"></div>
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
