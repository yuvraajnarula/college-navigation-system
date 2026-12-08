import { useEffect, useRef, useState, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { liveLocationUpdate, listBeacons, nearbyBeacons, rerouteGraph, graphRoute } from "../api";
import AwarenessService from "../services/awarenessService";
import Announcer from "../services/announcer";
import AwarenessToggle from "../components/AwarenessToggle";
import MobileWrapper from "../components/MobileWrapper";
import ARNavigationOverlay from "../components/ArNavigationOverlay";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

import mapboxgl from "mapbox-gl/dist/mapbox-gl-csp";
import 'mapbox-gl/dist/mapbox-gl.css';

mapboxgl.workerClass = class {
  constructor() {
    return new Worker(new URL('mapbox-gl/dist/mapbox-gl-csp-worker', import.meta.url));
  }
};
// Note: If you get an error about 'import.meta.url', comment out the above block 
// and use: mapboxgl.workerUrl = `${process.env.PUBLIC_URL}/mapbox-gl-csp-worker.js`;
// (You would need to copy node_modules/mapbox-gl/dist/mapbox-gl-csp-worker.js to your public/ folder)

// Helper (unchanged)
function calculateBearing(lat1, lon1, lat2, lon2) {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function getDistanceFromLatLonInMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Radius of the earth in m
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
// ──────────────────────────────────────────────────────────────

function NavigationPage() {
  const location = useLocation();
  const { state } = location;
  const navigate = useNavigate();
  const { user, role, isLoading } = useAuth();
  const { theme, toggle } = useTheme();

  const [pathResult, setPathResult] = useState(null);
  const [originalPathResult, setOriginalPathResult] = useState(null);
  const [error, setError] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [liveLocation, setLiveLocation] = useState(null);
  const [navigationStarted, setNavigationStarted] = useState(false);
  const [showArrivalModal, setShowArrivalModal] = useState(false);
  const [mapError, setMapError] = useState(null);
  const [mapLoading, setMapLoading] = useState(true);

  // Accessibility awareness state (Issue #29)
  const [awarenessReady, setAwarenessReady] = useState(false);
  const [awarenessConsent, setAwarenessConsent] = useState(false);
  const awarenessServiceRef = useRef(null);
  const announcerRef = useRef(null);
  
  // Voice Navigation State
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(true);
  const [isSpeechSupported] = useState(typeof window !== "undefined" && 'speechSynthesis' in window);
  const spokenInstructionsRef = useRef(new Set());

  const userMarkerRef = useRef(null);
  const startMarkerRef = useRef(null);
  const endMarkerRef = useRef(null);
  const lastCameraUpdateRef = useRef(0);
  const initialFitDoneRef = useRef(false);
  const latestPathRef = useRef(null);
  
  const queryParams = new URLSearchParams(location.search);
  const qrSource = queryParams.get("source");
  const quickDestination = queryParams.get("destination");
  const eventPoc = queryParams.get("eventPoc") || "";
  const eventPocNo = queryParams.get("eventPocNo") || "";
  const [from, setFrom] = useState(qrSource || state?.from || null);
  const to = quickDestination || state?.to;

  const mapContainer = useRef(null);
  const mapRef = useRef(null);

  const triggerHaptics = (pattern = [100, 50, 100]) => {
    if (typeof window === "undefined" || typeof navigator === "undefined") return;

    const vibrateFn =
      navigator.vibrate ||
      navigator.webkitVibrate ||
      navigator.mozVibrate ||
      navigator.msVibrate;

    if (typeof vibrateFn === "function") {
      try {
        vibrateFn.call(navigator, Array.isArray(pattern) ? pattern : [pattern]);
      } catch (e) {
        // Ignore errors silently; many iOS browsers do not support Vibration API.
      }
    }
  };

  // ── Instructions & Voice Setup ──────────────────────────────
  const { displayInstructions, voiceInstructions } = useMemo(() => {
    if (!pathResult?.coordinates || pathResult.coordinates.length < 3) {
      return { displayInstructions: [], voiceInstructions: [] };
    }

    const display = [];
    const voice = [];

    const startText =
      typeof from === "string" && from.includes(",")
        ? "Start at your current location"
        : `Start at ${from}`;

    display.push(startText);
    voice.push({
      text: `Navigation started. ${startText}`,
      coord: pathResult.coordinates[0],
      type: "start",
    });

    pathResult.coordinates.slice(1, -1).forEach((_, i) => {
      const prev = pathResult.coordinates[i];
      const curr = pathResult.coordinates[i + 1];
      const next = pathResult.coordinates[i + 2];
      const nodeName = curr.id || "";
      const b1 = calculateBearing(
        prev.latitude,
        prev.longitude,
        curr.latitude,
        curr.longitude
      );
      const b2 = calculateBearing(
        curr.latitude,
        curr.longitude,
        next.latitude,
        next.longitude
      );
      let diff = b2 - b1;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      const absAngle = Math.abs(diff);
      const isMeaningfulLocation =
        !nodeName.startsWith("Waypoint") &&
        !/^\d+\.\d+,\d+\.\d+$/.test(nodeName);

      let text = null;
      if (absAngle < 35) {
        text = null;
      } else if (absAngle < 70) {
        text = isMeaningfulLocation
          ? diff > 0
            ? `Slight right near ${nodeName}`
            : `Slight left near ${nodeName}`
          : diff > 0
          ? "Slight right"
          : "Slight left";
      } else if (absAngle < 135) {
        text = isMeaningfulLocation
          ? diff > 0
            ? `Turn right near ${nodeName}`
            : `Turn left near ${nodeName}`
          : diff > 0
          ? "Turn right"
          : "Turn left";
      } else {
        text = isMeaningfulLocation
          ? diff > 0
            ? `Sharp right near ${nodeName}`
            : `Sharp left near ${nodeName}`
          : diff > 0
          ? "Sharp right"
          : "Sharp left";
      }

      if (text) {
        display.push(text);
        voice.push({ text, coord: curr, type: "turn" });
      }
    });

    const arriveText = `Arrive at ${pathResult.path[pathResult.path.length - 1]}`;
    display.push(arriveText);
    voice.push({
      text: arriveText,
      coord: pathResult.coordinates[pathResult.coordinates.length - 1],
      type: "arrive",
    });

    return { displayInstructions: display, voiceInstructions: voice };
  }, [pathResult, from]);

  // Reset spoken instructions queue when route updates
  useEffect(() => {
    spokenInstructionsRef.current.clear();
  }, [pathResult]);

  // ── Auth guard ──────────────────────────────────────────────
  useEffect(() => {
    if (!isLoading && !user) navigate("/login");
  }, [isLoading, user, navigate]);

  // ── Initialize accessibility awareness (Issue #29) ──────────
  useEffect(() => {
    if (awarenessServiceRef.current) return;

    const announcer = new Announcer({ volume: 1.0, rate: 1.0 });
    announcerRef.current = announcer;

    const service = new AwarenessService({
      tier: "tier2",
      announcer,
      onBeaconDetected: (det) => {
        console.log("Beacon detected:", det.beacon.node_id, "rssi", det.rssi);
      },
      onStateChange: (state) => {
        console.log("Awareness state:", state);
      },
      onUncertainty: (unc) => {
        console.log("Awareness uncertainty:", unc);
        if (announcer) announcer.announceUncertainty(unc.message);
      },
    });
    awarenessServiceRef.current = service;

    // Fetch beacon registry from backend (locally cached POI-to-beacon map).
    listBeacons()
      .then((registry) => {
        service.setBeaconRegistry(registry);
        setAwarenessReady(true);
      })
      .catch((err) => {
        console.warn("Could not load beacon registry:", err);
        setAwarenessReady(true);
      });

    return () => {
      service.stop();
      awarenessServiceRef.current = null;
      announcerRef.current = null;
    };
  }, []);

  // ── Consent / privacy for awareness (Issue #29) ─────────────
  useEffect(() => {
    const stored = localStorage.getItem("awareness_consent");
    if (stored !== null) setAwarenessConsent(stored === "true");
  }, []);

  const handleAwarenessConsent = (grant) => {
    setAwarenessConsent(grant);
    localStorage.setItem("awareness_consent", String(grant));
    if (grant && awarenessServiceRef.current) {
      awarenessServiceRef.current.start();
      if (announcerRef.current) announcerRef.current.announceResumed();
    } else if (!grant && awarenessServiceRef.current) {
      awarenessServiceRef.current.pause();
    }
  };


  // ── Auto‑set `from` from quick destination ────────────────
  useEffect(() => {
    if (!quickDestination || from) return;
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const data = await liveLocationUpdate({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            destination: quickDestination,
            route_coordinates: [],
          });
          setFrom(data.nearest_node);
        } catch (err) {
          console.error("Failed to determine nearest node", err);
        }
      },
      (err) => {
        console.error("GPS error", err);
      },
      { enableHighAccuracy: true }
    );
  }, [quickDestination, from]);

  // ── Fetch route ─────────────────────────────────────────────
  useEffect(() => {
    async function fetchPath() {
      if (!from || !to) return;
      try {
        setRouteLoading(true);
        setError(null);
        const data = await graphRoute(from, to);
        if (!data.success) {
          setError(data.error || data.message || "Unable to generate route.");
          return;
        }
        setPathResult(data);
        setOriginalPathResult(data);
      } catch (err) {
        setError(err.message || "Unable to generate route.");
      } finally {
        setRouteLoading(false);
      }
    }
    fetchPath();
  }, [from, to, role]);

  // ── Start navigation ────────────────────────────────────────
  const handleStartNavigation = async () => {
    // Optional: Tap haptic on button press
    triggerHaptics(50);

    if (isVoiceEnabled && isSpeechSupported && window.speechSynthesis) {
      const dummy = new SpeechSynthesisUtterance(" ");
      dummy.volume = 0;
      window.speechSynthesis.speak(dummy);
    }

    if (!navigator.geolocation || !to) {
      setNavigationStarted(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const liveData = await liveLocationUpdate({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            destination: to,
            route_coordinates: [],
          });
          const route = await graphRoute(
            liveData.nearest_node,
            to
          );
          //console.log(route);
          if (!route.success) {
            setError(route.error || route.message);
            return;
          }
          setPathResult(route);
          setNavigationStarted(true);
        } catch (err) {
          console.error(err);
          setNavigationStarted(true);
        }
      },
      () => setNavigationStarted(true),
      { enableHighAccuracy: true }
    );
  };

  // ─── Watch position for live navigation ──────────────────────
  useEffect(() => {
    if (
      !navigationStarted ||
      !navigator.geolocation ||
      !pathResult?.coordinates
    )
      return;

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        try {
          const data = await liveLocationUpdate({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            destination: to,
            route_coordinates: latestPathRef.current?.coordinates || [],
          });
          setLiveLocation(data);

          // Mid-journey dynamic reroute using the live campus graph.
          // Only recompute when the backend detects deviation from the
          // planned path, so A* runs only when needed. nearest_node lookup
          // is O(log n) via the spatial grid; edge_weight is O(1).
          if (data.rerouted) {
            try {
              const rerouted = await rerouteGraph(
                pos.coords.latitude,
                pos.coords.longitude,
                to
              );
              if (rerouted && rerouted.success && rerouted.geojson) {
                const coords = rerouted.geojson?.features?.[0]?.geometry?.coordinates?.map(
                  ([lon, lat]) => ({ longitude: lon, latitude: lat })
                );
                setPathResult((prev) => ({
                  ...prev,
                  path: rerouted.path,
                  distance_m: rerouted.distance_m,
                  coordinates: coords || prev?.coordinates,
                }));
              }
            } catch (err) {
              console.warn("Dynamic reroute failed:", err);
            }
          }


          // Feed nearby beacons to the accessibility awareness service.
          if (awarenessReady && awarenessServiceRef.current && awarenessConsent) {
            try {
              const nearby = await nearbyBeacons(
                pos.coords.latitude,
                pos.coords.longitude,
                50
              );
              const detections = nearby.map((b) => ({
                uuid: b.beacon_uuid,
                major: b.beacon_major,
                minor: b.beacon_minor,
                rssi: -65, // proxy; replaced by real BLE RSSI when available
                name: b.node_id,
              }));
              awarenessServiceRef.current.feedDetections(detections);
            } catch (err) {
              console.warn("Awareness beacon lookup failed:", err);
            }
          }

          if (
            data.nearest_node &&
            to &&
            data.nearest_node.toLowerCase() === to.toLowerCase()
          ) {
            setShowArrivalModal(true);
            setNavigationStarted(false);
            
            if (isVoiceEnabled && window.speechSynthesis) {
              window.speechSynthesis.cancel();
              const utterance = new SpeechSynthesisUtterance(`You have arrived at ${to}`);
              utterance.rate = 1.0;
              window.speechSynthesis.speak(utterance);
              
              triggerHaptics([200, 100, 200, 100, 200]);
            }
            return;
          }

          if (data.rerouted && data.new_coordinates) {
            setPathResult((prev) => ({
              ...prev,
              path: data.new_path,
              coordinates: data.new_coordinates,
            }));
          }
        } catch (err) {
          console.error(err);
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 5000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [navigationStarted, to, pathResult, isVoiceEnabled, awarenessConsent, awarenessReady]);

  // ─── Map initialisation (UPDATED) ──────────────────────────────
  useEffect(() => {
    if (!mapContainer.current) return;

    if (!process.env.REACT_APP_MAPBOX_TOKEN) {
      setMapError("Mapbox token is missing. Please check your environment variables.");
      return;
    }

    mapboxgl.accessToken = process.env.REACT_APP_MAPBOX_TOKEN;

    let map;
    try {
      map = new mapboxgl.Map({
        container: mapContainer.current,
        style: "mapbox://styles/mapbox/light-v11",
        center: [77.438, 12.8625],
        zoom: 16,
      });

      map.addControl(
        new mapboxgl.NavigationControl({ showCompass: false }),
        "bottom-right"
      );

      mapRef.current = map;
      setMapLoading(true);

      map.once("load", () => {
        setMapLoading(false);
        setMapError(null);

        const desiredStyle =
          theme === "dark"
            ? "mapbox://styles/mapbox/dark-v11"
            : "mapbox://styles/mapbox/light-v11";

        if (desiredStyle !== "mapbox://styles/mapbox/streets-v12") {
          map.setStyle(desiredStyle, { diff: false });
        }
      });

      map.on("error", (e) => {
        console.error("Mapbox error:", e);
        if (e.error?.status === 401 || e.error?.status === 403) {
          setMapError("Style access denied. Using fallback style.");
        } else {
          setMapError("Failed to load map. Please refresh.");
        }
        setMapLoading(false);
      });

      map.on("styleerror", () => {
        setMapError("Map style could not be loaded.");
        setMapLoading(false);
      });

    } catch (e) {
      console.error("Map constructor crashed:", e);
      setMapError("Failed to initialize Map. Please check your token.");
      return; 
    }

    return () => {
      if (mapRef.current) {
        if (userMarkerRef.current) userMarkerRef.current.remove();
        if (startMarkerRef.current) startMarkerRef.current.remove();
        if (endMarkerRef.current) endMarkerRef.current.remove();
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [theme]); 

  // ─── Draw route ──────────────────────────────────────────────
  useEffect(() => {
    if (!mapRef.current || !pathResult?.coordinates) return;

    const validCoords = pathResult.coordinates.every(
      (c) =>
        typeof c.longitude === "number" &&
        typeof c.latitude === "number" &&
        !isNaN(c.longitude) &&
        !isNaN(c.latitude)
    );
    if (!validCoords || pathResult.coordinates.length < 2) {
      setError("Invalid route data received.");
      return;
    }

    const routeGeoJSON = {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: pathResult.coordinates.map((c) => [
          Number(c.longitude),
          Number(c.latitude),
        ]),
      },
    };

    const map = mapRef.current;

    const drawRoute = () => {
      if (!map.isStyleLoaded()) {
        map.once("load", drawRoute);
        return;
      }

      if (map.getSource("route")) {
        map.getSource("route").setData(routeGeoJSON);
      } else {
        map.addSource("route", {
          type: "geojson",
          data: routeGeoJSON,
        });
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": "#1A56DB",
            "line-width": 5,
            "line-opacity": 1,
          },
        });
      }

      const startCoord = routeGeoJSON.geometry.coordinates[0];
      const endCoord =
        routeGeoJSON.geometry.coordinates[
          routeGeoJSON.geometry.coordinates.length - 1
        ];

      if (startMarkerRef.current) startMarkerRef.current.remove();
      if (endMarkerRef.current) endMarkerRef.current.remove();

      startMarkerRef.current = new mapboxgl.Marker({ color: "#1A56DB" })
        .setLngLat(startCoord)
        .addTo(map);

      endMarkerRef.current = new mapboxgl.Marker({ color: "#E24B4A" })
        .setLngLat(endCoord)
        .addTo(map);

      if (!initialFitDoneRef.current) {
        const bounds = new mapboxgl.LngLatBounds();
        routeGeoJSON.geometry.coordinates.forEach((c) => bounds.extend(c));
        map.fitBounds(bounds, {
          padding: { top: 80, bottom: 80, left: 40, right: 40 },
          duration: 1800,
        });
        initialFitDoneRef.current = true;
      }
    };

    drawRoute();
  }, [pathResult]);

  // ─── Update user marker with live location ──────────────────
  useEffect(() => {
    if (!mapRef.current || !liveLocation) return;
    const map = mapRef.current;
    const lngLat = [
      liveLocation.snapped_longitude,
      liveLocation.snapped_latitude,
    ];

    if (!userMarkerRef.current) {
      const liveDot = document.createElement("div");
      liveDot.style.width = "18px";
      liveDot.style.height = "18px";
      liveDot.style.borderRadius = "50%";
      liveDot.style.background = "#2563EB";
      liveDot.style.border = "3px solid white";
      liveDot.style.boxShadow = "0 0 0 4px rgba(37, 99, 235, 0.25)";
      liveDot.style.transition = "all 0.3s ease";
      userMarkerRef.current = new mapboxgl.Marker({ element: liveDot })
        .setLngLat(lngLat)
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat(lngLat);
    }

    const now = Date.now();
    if (now - lastCameraUpdateRef.current > 4000) {
      map.easeTo({ center: lngLat, duration: 1200 });
      lastCameraUpdateRef.current = now;
    }
  }, [liveLocation]);

  // ─── Voice Navigation Logic ─────────────────────────────────
  useEffect(() => {
    if (!navigationStarted || !liveLocation || !isVoiceEnabled || voiceInstructions.length === 0) return;
    if (!window.speechSynthesis) return;

    const userLat = liveLocation.snapped_latitude;
    const userLng = liveLocation.snapped_longitude;

    voiceInstructions.forEach((instr, index) => {
      if (spokenInstructionsRef.current.has(index)) return;

      const dist = getDistanceFromLatLonInMeters(
        userLat,
        userLng,
        instr.coord.latitude,
        instr.coord.longitude
      );

      // Announce instruction when user is within 15 meters
      if (dist <= 15) {
        spokenInstructionsRef.current.add(index);
        
        // Cancel ongoing speech so new instruction is heard immediately
        window.speechSynthesis.cancel();
        
        const utterance = new SpeechSynthesisUtterance(instr.text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
        window.speechSynthesis.speak(utterance);
        
        triggerHaptics([100, 50, 100]);
      }
    });
  }, [liveLocation, voiceInstructions, navigationStarted, isVoiceEnabled]);

  // ─── Render ──────────────────────────────────────────────────
  return (
    <div className="cu-page" style={{ padding: "1.5rem 1.5rem 3rem" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "1.25rem",
        }}
      >
        <button
          onClick={() => navigate("/dashboard")}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            color: "var(--text-2)",
            display: "flex",
            alignItems: "center",
            gap: "0.375rem",
            fontSize: "0.875rem",
            fontFamily: "var(--font-body)",
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
          Back
        </button>

        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          {isSpeechSupported && (
            <button
              onClick={() => setIsVoiceEnabled(!isVoiceEnabled)}
              aria-label="Toggle voice navigation"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: isVoiceEnabled ? "#2563EB" : "var(--text-3)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "4px",
              }}
            >
              {isVoiceEnabled ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <line x1="23" y1="9" x2="17" y2="15"></line>
                  <line x1="17" y1="9" x2="23" y2="15"></line>
                </svg>
              )}
            </button>
          )}

          <button
            className="theme-toggle"
            onClick={toggle}
            aria-label="Toggle theme"
          >
            {theme === "light" ? (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            ) : (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Accessibility awareness consent banner (Issue #29) */}
      {!awarenessConsent && awarenessReady && (
        <div
          style={{
            background: "var(--badge-bg)",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-md)",
            padding: "0.875rem 1rem",
            marginBottom: "1rem",
            fontSize: "0.875rem",
            color: "var(--text-1)",
          }}
          role="alert"
          aria-label="Campus awareness permission"
        >
          <p style={{ fontWeight: 600, marginBottom: "0.5rem" }}>
            Campus Awareness (accessibility)
          </p>
          <p style={{ marginBottom: "0.75rem", lineHeight: 1.4 }}>
            Enable nearby landmark announcements using Bluetooth beacons. This
            complements—never replaces—your cane, guide dog, or mobility
            training. Beacons indicate landmarks only; they do not detect
            obstacles. No location data is logged on a server.
          </p>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={() => handleAwarenessConsent(true)}
              style={{
                background: "#2563EB",
                color: "#fff",
                border: "none",
                borderRadius: "8px",
                padding: "0.625rem 1rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Enable Awareness
            </button>
            <button
              type="button"
              onClick={() => handleAwarenessConsent(false)}
              style={{
                background: "var(--bg-subtle)",
                color: "var(--text-2)",
                border: "1px solid var(--border)",
                borderRadius: "8px",
                padding: "0.625rem 1rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Not Now
            </button>
          </div>
        </div>
      )}

      {/* Awareness toggle control (screen-reader accessible) */}
      {awarenessConsent && awarenessReady && (
        <AwarenessToggle
          service={awarenessServiceRef.current}
          announcer={announcerRef.current}
          label="Campus"
          style={{
            marginBottom: "1rem",
            display: "flex",
            gap: "0.5rem",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        />
      )}

      {/* Route summary strip */}
      {from && to && (
        <div
          className="cu-card"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.625rem",
            marginBottom: "1.25rem",
            padding: "0.875rem 1rem",
          }}
        >
          <div style={{ flex: 1 }}>
            <p
              style={{
                fontSize: "0.75rem",
                color: "var(--text-3)",
                marginBottom: "0.25rem",
              }}
            >
              Route
            </p>
            <p
              style={{
                fontSize: "0.9375rem",
                fontWeight: 600,
                color: "var(--text-1)",
              }}
            >
              {typeof from === "string" && from.includes(",")
                ? "Your Location"
                : from}
              <span
                style={{
                  color: "var(--text-3)",
                  fontWeight: 400,
                  margin: "0 0.5rem",
                }}
              >
                →
              </span>
              {pathResult?.path?.[pathResult.path.length - 1] || String(to)}
            </p>
          </div>
          {pathResult?.success && (
            <div
              style={{
                background: "var(--badge-bg)",
                color: "var(--badge-text)",
                fontSize: "0.8125rem",
                fontWeight: 600,
                padding: "0.3125rem 0.75rem",
                borderRadius: "var(--r-full)",
                flexShrink: 0,
              }}
            >
              {Number(pathResult.distance_m).toFixed(0)}m
            </div>
          )}
        </div>
      )}

      {/* Status states */}
      {routeLoading && (
        <div
          style={{
            padding: "0.875rem",
            marginBottom: "1rem",
            background: "var(--bg-subtle)",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-md)",
            fontSize: "0.875rem",
            color: "var(--text-2)",
            textAlign: "center",
          }}
        >
          Calculating route…
        </div>
      )}
      {error && (
        <div
          style={{
            padding: "0.875rem",
            marginBottom: "1rem",
            background: "#FCEBEB",
            border: "1px solid #F09595",
            borderRadius: "var(--r-md)",
            fontSize: "0.875rem",
            color: "#A32D2D",
          }}
        >
          {error}
        </div>
      )}
      {mapError && (
        <div
          style={{
            padding: "0.875rem",
            marginBottom: "1rem",
            background: "#FCEBEB",
            border: "1px solid #F09595",
            borderRadius: "var(--r-md)",
            fontSize: "0.875rem",
            color: "#A32D2D",
          }}
        >
          {mapError}
        </div>
      )}

      {/* Map */}
      <div
        style={{
          width: "100%",
          height: 420,
          borderRadius: "var(--r-lg)",
          overflow: "hidden",
          border: "1px solid var(--border)",
          marginBottom: "1.25rem",
          position: "relative",
        }}
      >
        <div ref={mapContainer} style={{ width: "100%", height: "100%" }} />
        {mapLoading && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(255,255,255,0.6)",
              fontSize: "0.875rem",
              color: "var(--text-3)",
            }}
          >
            Loading map…
          </div>
        )}
      </div>

      {/* Navigation Control */}
      {pathResult?.success && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.75rem",
            marginBottom: "1.25rem",
          }}
        >
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <button
              onClick={handleStartNavigation}
              disabled={navigationStarted}
              style={{
                flex: 1,
                padding: "0.875rem 1rem",
                borderRadius: "var(--r-md)",
                border: "none",
                background: navigationStarted ? "var(--bg-subtle)" : "#2563EB",
                color: navigationStarted ? "var(--text-3)" : "#fff",
                fontSize: "0.9375rem",
                fontWeight: 600,
                cursor: navigationStarted ? "default" : "pointer",
                transition: "all 0.2s ease",
              }}
            >
              Start Navigation
            </button>

            <button
              onClick={() => {
                setNavigationStarted(false);
                if (originalPathResult) setPathResult(originalPathResult);
                setLiveLocation(null);
                if (userMarkerRef.current) {
                  userMarkerRef.current.remove();
                  userMarkerRef.current = null;
                }
                initialFitDoneRef.current = false;

                // Stop speaking and clear queue
                spokenInstructionsRef.current.clear();
                if (window.speechSynthesis) window.speechSynthesis.cancel();
              }}
              disabled={!navigationStarted}
              style={{
                flex: 1,
                padding: "0.875rem 1rem",
                borderRadius: "var(--r-md)",
                border: "none",
                background: !navigationStarted ? "var(--bg-subtle)" : "#E24B4A",
                color: !navigationStarted ? "var(--text-3)" : "#fff",
                fontSize: "0.9375rem",
                fontWeight: 600,
                cursor: !navigationStarted ? "default" : "pointer",
                transition: "all 0.2s ease",
              }}
            >
              Stop Navigation
            </button>
          </div>

          {/* AR navigation — only meaningful once we're actively tracking live position */}
          {navigationStarted && (
            <ARNavigationOverlay
              coordinates={pathResult?.coordinates}
              liveLocation={liveLocation}
            />
          )}
        </div>
      )}

      {/* Waypoints */}
      {pathResult?.success && displayInstructions.length > 0 && (
        <div className="cu-card">
          <p
            style={{
              fontSize: "0.8125rem",
              fontWeight: 600,
              color: "var(--text-3)",
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              marginBottom: "0.875rem",
            }}
          >
            Route Instructions
          </p>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 0,
              maxHeight: 220,
              overflowY: "auto",
            }}
          >
            {displayInstructions.map((instruction, idx) => (
              <div
                key={idx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                  padding: "0.625rem 0",
                  borderBottom:
                    idx < displayInstructions.length - 1
                      ? "1px solid var(--border)"
                      : "none",
                }}
              >
                <div
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    background:
                      idx === 0
                        ? "var(--accent)"
                        : idx === displayInstructions.length - 1
                        ? "#E24B4A"
                        : "var(--bg-subtle)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.6875rem",
                    fontWeight: 600,
                    color:
                      idx === 0 || idx === displayInstructions.length - 1
                        ? "#fff"
                        : "var(--text-3)",
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}
                </div>

                <span
                  style={{
                    fontSize: "0.875rem",
                    color: "var(--text-1)",
                  }}
                >
                  {instruction}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error Modal for route failure */}
      {error && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            backdropFilter: "blur(6px)",
          }}
        >
          <div
            style={{
              width: "90%",
              maxWidth: "340px",
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "20px",
              padding: "2rem",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: "3rem",
                marginBottom: "1rem",
              }}
            >
              ⚠️
            </div>

            <h2
              style={{
                color: "var(--text-1)",
                marginBottom: "0.75rem",
              }}
            >
              Route Not Available
            </h2>

            <p
              style={{
                color: "var(--text-2)",
                marginBottom: "1.5rem",
                lineHeight: 1.5,
              }}
            >
              {error}
            </p>

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                marginTop: "1.5rem",
              }}
            >
              <button
                onClick={() => {
                  setError(null);
                  navigate("/dashboard");
                }}
                style={{
                  padding: "0.9rem 1.5rem",
                  borderRadius: "12px",
                  border: "none",
                  background: "var(--accent)",
                  color: "#fff",
                  fontWeight: 600,
                  cursor: "pointer",
                  minWidth: "180px",
                }}
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Arrival Modal */}
      {showArrivalModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            backdropFilter: "blur(6px)",
          }}
        >
          <div
            style={{
              width: "90%",
              maxWidth: "340px",
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "20px",
              padding: "2rem",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: "3rem",
                marginBottom: "1rem",
              }}
            >
              🎉
            </div>

            <h2
              style={{
                color: "var(--text-1)",
                marginBottom: "0.75rem",
              }}
            >
              Destination Reached
            </h2>

            <p
              style={{
                color: "var(--text-2)",
                marginBottom: "1.5rem",
              }}
            >
              You have arrived at <b>{to}</b>
            </p>
            {eventPoc.length > 0 && eventPocNo.length >= 10 && (
              <>
                <p
                  style={{
                    color: "var(--text-2)",
                    marginBottom: "1.5rem",
                  }}
                >
                  You can contact <b>{eventPoc}</b>
                </p>
                <a
                  href={`tel:${eventPocNo}`}
                  style={{
                    display: "block",
                    width: "100%",
                    padding: "0.9rem",
                    borderRadius: "12px",
                    border: "none",
                    background: "var(--accent)",
                    color: "#fff",
                    fontWeight: 600,
                    cursor: "pointer",
                    textDecoration: "none",
                    marginBottom: "0.75rem",
                    boxSizing: "border-box",
                  }}
                >
                  Call {eventPocNo}
                </a>
              </>
            )}
            <button
              onClick={() => {
                setShowArrivalModal(false);
                navigate("/dashboard");
              }}
              style={{
                width: "100%",
                padding: "0.9rem",
                borderRadius: "12px",
                border: "none",
                background: "var(--accent)",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Return To Dashboard
            </button>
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