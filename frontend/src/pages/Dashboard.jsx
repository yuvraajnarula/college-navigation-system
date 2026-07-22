import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import MobileWrapper from "../components/MobileWrapper";
import QRScannerModal from "../components/QRScannerModal";
import SearchModal from "../components/SearchModal";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

import mapboxgl from "mapbox-gl/dist/mapbox-gl-csp";
import 'mapbox-gl/dist/mapbox-gl.css';

// 👇 ADD WORKER SETUP FOR CSP BUILD 👇
// This prevents the "s is not defined" Webpack transpilation error
mapboxgl.workerClass = class {
  constructor() {
    return new Worker(new URL('mapbox-gl/dist/mapbox-gl-csp-worker', import.meta.url));
  }
};
// Note: If you get an error about 'import.meta.url', comment out the above block 
// and use: mapboxgl.workerUrl = `${process.env.PUBLIC_URL}/mapbox-gl-csp-worker.js`;
// (You would need to copy node_modules/mapbox-gl/dist/mapbox-gl-csp-worker.js to your public/ folder)

const QUICK_LINKS = [
  {
    label: "Library",
    destination: "Block 4",
    icon: "M12 2L2 7v10l10 5 10-5V7L12 2z",
  },
  {
    label: "Boys Hostel",
    destination: "Devadan Hall",
    icon: "M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z",
  },
  {
    label: "Block 1",
    destination: "Block 1",
    icon: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  },
  {
    label: "Parking",
    destination: "Two Wheeler Parking",
    icon: "M5 17H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v3",
  },
];

function DashboardContent() {
  const [openSearch, setOpenSearch] = useState(false);
  const [openQR, setOpenQR] = useState(false);
  const [events, setEvents] = useState([]);
  const [mapError, setMapError] = useState(null);
  const [mapLoading, setMapLoading] = useState(true);

  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState("all");
  const queryParams = new URLSearchParams(location.search);
  const qrSource = queryParams.get("source");
  const qrId = queryParams.get("qr_id");

  useEffect(() => {
    if (!qrId) return;
    fetch(`${process.env.REACT_APP_API_URL}/qr/${qrId}/scan`, {
      method: "POST",
    }).catch(console.error);
  }, [qrId]);

  useEffect(() => {
    if (qrSource) {
      setOpenSearch(true);
    }
  }, [qrSource]);

  useEffect(() => {
    loadEvents();
  }, []);

  const { user, logout, loading } = useAuth();
  const { theme, toggle } = useTheme();

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const userMarkerRef = useRef(null);

  const [currentLocation, setCurrentLocation] = useState(null);

  const loadEvents = async () => {
    try {
      const response = await fetch(`${process.env.REACT_APP_API_URL}/events`);
      const data = await response.json();
      setEvents(data || []);
    } catch (err) {
      console.error("Failed to load events:", err);
    }
  };

  const role = user?.role || "visitor";
  const initials = (user?.full_name || "U")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login", {
        state: { from: location },
      });
    }
  }, [loading, user, navigate, location]);

  // ─── Map initialisation (UPDATED) ──────────────────────────────────
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!process.env.REACT_APP_MAPBOX_TOKEN) {
      setMapError("Mapbox token is missing. Please check your environment variables.");
      return;
    }

    // 👇 1. ASSIGN TOKEN GLOBALLY 👇
    mapboxgl.accessToken = process.env.REACT_APP_MAPBOX_TOKEN;

    let map;
    try {
      map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: "mapbox://styles/mapbox/light-v11",
        center: [77.438, 12.8625],
        zoom: 16,
      });

      // 👇 2. ALL MAP METHODS INSIDE TRY BLOCK 👇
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
      setMapError("Failed to initialize map. Please check your token.");
      return; // 👈 3. RETURN EARLY TO PREVENT CRASHES
    }

    return () => {
      if (mapRef.current) {
        if (userMarkerRef.current) {
          userMarkerRef.current.remove();
          userMarkerRef.current = null;
        }
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [theme]);
  
  // ─── User location watch ─────────────────────────────────────────
  useEffect(() => {
    if (!navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lngLat = [pos.coords.longitude, pos.coords.latitude];
        setCurrentLocation(lngLat);

        if (!mapRef.current) return;

        if (!userMarkerRef.current) {
          const liveDot = document.createElement("div");
          liveDot.style.width = "18px";
          liveDot.style.height = "18px";
          liveDot.style.borderRadius = "50%";
          liveDot.style.background = "#2563EB";
          liveDot.style.border = "3px solid white";
          liveDot.style.boxShadow = "0 0 0 4px rgba(37,99,235,0.25)";

          userMarkerRef.current = new mapboxgl.Marker({
            element: liveDot,
          })
            .setLngLat(lngLat)
            .addTo(mapRef.current);
        } else {
          userMarkerRef.current.setLngLat(lngLat);
        }

        mapRef.current.easeTo({
          center: lngLat,
          duration: 1000,
        });
      },
      () => {},
      { enableHighAccuracy: true }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  if (loading) {
    return (
      <div
        className="cu-page"
        style={{ alignItems: "center", justifyContent: "center" }}
      >
        <p style={{ color: "var(--text-3)", fontSize: "0.875rem" }}>Loading…</p>
      </div>
    );
  }

  return (
    <div className="cu-page" style={{ padding: "1.5rem 1.5rem 3rem" }}>
      {/* ── Header ── */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "1.75rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: "var(--r-full)",
              background: "var(--navy)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "var(--font-display)",
              fontSize: "0.875rem",
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            {initials}
          </div>
          <div>
            <p
              style={{
                fontSize: "0.8125rem",
                color: "var(--text-3)",
                marginBottom: "0.125rem",
              }}
            >
              Good day,
            </p>
            <p
              style={{
                fontSize: "0.9375rem",
                fontWeight: 600,
                color: "var(--text-1)",
                lineHeight: 1.2,
              }}
            >
              {user?.full_name?.split(" ")[0] || "User"}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <button
            onClick={() => setOpenQR(true)}
            className="theme-toggle"
            title="Scan QR"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 9V5a2 2 0 0 1 2-2h4" />
              <path d="M15 3h4a2 2 0 0 1 2 2v4" />
              <path d="M21 15v4a2 2 0 0 1-2 2h-4" />
              <path d="M9 21H5a2 2 0 0 1-2-2v-4" />
            </svg>
          </button>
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
          <button
            className="theme-toggle"
            onClick={async () => {
              await logout();
              navigate("/login");
            }}
            aria-label="Log out"
            style={{ color: "#E24B4A", borderColor: "#F09595" }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        </div>
      </div>

      {/* ── Role badge ── */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.375rem",
          background: "var(--badge-bg)",
          color: "var(--badge-text)",
          fontSize: "0.75rem",
          fontWeight: 600,
          padding: "0.3125rem 0.75rem",
          borderRadius: "var(--r-full)",
          marginBottom: "1.5rem",
          textTransform: "capitalize",
        }}
      >
        {role}
      </div>

      {/* ── Search CTA ── */}
      <button
        onClick={() => setOpenSearch(true)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          padding: "0.875rem 1rem",
          background: "var(--bg-subtle)",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-lg)",
          cursor: "pointer",
          marginBottom: "1.5rem",
          transition: "border-color 0.15s",
          textAlign: "left",
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--text-3)"
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
        <span
          style={{
            fontSize: "0.9375rem",
            color: "var(--text-3)",
            fontFamily: "var(--font-body)",
          }}
        >
          Search a location or route…
        </span>
      </button>

      {/* ── Quick links ── */}
      <div style={{ marginBottom: "1.75rem" }}>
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
          Quick navigate
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "0.625rem",
          }}
        >
          {QUICK_LINKS.map(({ label, icon, destination }) => (
            <button
              key={label}
              onClick={() =>
                navigate(
                  `/navigation?destination=${encodeURIComponent(destination)}`
                )
              }
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.625rem",
                padding: "0.875rem",
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                borderRadius: "var(--r-lg)",
                cursor: "pointer",
                transition: "border-color 0.15s",
                textAlign: "left",
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--text-2)"
                strokeWidth="1.75"
              >
                <path d={icon} />
              </svg>
              <span
                style={{
                  fontSize: "0.875rem",
                  fontWeight: 500,
                  color: "var(--text-1)",
                  fontFamily: "var(--font-body)",
                }}
              >
                {label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Map ── */}
      <div style={{ marginBottom: "1.75rem" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "0.875rem",
          }}
        >
          <p
            style={{
              fontSize: "0.8125rem",
              fontWeight: 600,
              color: "var(--text-3)",
              letterSpacing: "0.05em",
              textTransform: "uppercase",
            }}
          >
            Your location
          </p>
          <button
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: "0.8125rem",
              color: "var(--accent)",
              fontFamily: "var(--font-body)",
              fontWeight: 500,
            }}
            onClick={() => {
              if (currentLocation && mapRef.current) {
                mapRef.current.easeTo({
                  center: currentLocation,
                  duration: 1000,
                });
              }
            }}
          >
            Refresh
          </button>
        </div>
        <div
          className="cu-card"
          style={{
            height: 200,
            overflow: "hidden",
            padding: 0,
            position: "relative",
          }}
        >
          <div
            ref={mapContainerRef}
            style={{
              width: "100%",
              height: "100%",
            }}
          />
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
        {mapError && (
          <div
            style={{
              marginTop: "0.75rem",
              padding: "0.75rem 1rem",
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
      </div>

      {/* ── Events ── */}
      <div>
  {/* Tab Controls */}
  <div
    style={{
      display: "flex",
      gap: "0.5rem",
      marginBottom: "1rem",
      borderBottom: "1px solid var(--border-color, #e5e7eb)",
      paddingBottom: "0.5rem",
    }}
  >
    {[
      { key: "all", label: "All" },
      { key: "live", label: "Live" },
      { key: "upcoming", label: "Upcoming" },
    ].map((tab) => (
      <button
        key={tab.key}
        onClick={() => setActiveTab(tab.key)}
        style={{
          padding: "0.4rem 0.85rem",
          fontSize: "0.8125rem",
          fontWeight: 600,
          borderRadius: "var(--r-full, 9999px)",
          border: "none",
          cursor: "pointer",
          transition: "all 0.2s ease",
          background:
            activeTab === tab.key
              ? "rgba(238, 238, 238, 0.5)"
              : "transparent",
          color:
            activeTab === tab.key
              ? "#1A1D23"
              : "var(--text-3, #666)",
        }}
      >
        {tab.label}
      </button>
    ))}
  </div>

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
    Happening today
  </p>

  <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem" }}>
    {events
      .filter((ev) => {
        if (ev.status === "ended") return false;
        if (activeTab === "live") return ev.status === "live";
        if (activeTab === "upcoming") return ev.status === "upcoming";
        return true; // "all" option
      })
      .map((ev) => (
        <div
          key={ev.id}
          className="cu-card"
          onClick={() => {
            navigate(
              `/navigation?destination=${encodeURIComponent(
                ev.location || ""
              )}&eventPoc=${encodeURIComponent(
                ev.event_poc || ""
              )}&eventPocNo=${encodeURIComponent(
                ev.event_poc_contact || ""
              )}`
            );
          }}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            cursor: "pointer",
          }}
        >
          <div>
            <p
              style={{
                fontWeight: 600,
                fontSize: "0.9375rem",
                color: "var(--text-1)",
                marginBottom: "0.25rem",
              }}
            >
              {ev.title}
            </p>
            <p style={{ fontSize: "0.8125rem", color: "var(--text-3)" }}>
              {ev.location} ·{" "}
              {new Date(ev.start_time).toLocaleDateString("en-IN")}
            </p>
          </div>
          <span
            style={{
              fontSize: "0.6875rem",
              fontWeight: 600,
              padding: "0.2rem 0.625rem",
              borderRadius: "var(--r-full)",
              background:
                ev.status === "live" ? "#EAFAF1" : "var(--badge-bg)",
              color:
                ev.status === "live" ? "#1A7A43" : "var(--badge-text)",
              flexShrink: 0,
              marginLeft: "0.5rem",
            }}
          >
            {ev.status === "live"
              ? "Live"
              : ev.status === "upcoming"
              ? "Upcoming"
              : "Ended"}
          </span>
        </div>
      ))}

    {/* Fallback when no events match the active filter */}
    {events.filter((ev) => {
      if (ev.status === "ended") return false;
      if (activeTab === "live") return ev.status === "live";
      if (activeTab === "upcoming") return ev.status === "upcoming";
      return true;
    }).length === 0 && (
      <p
        style={{
          fontSize: "0.8125rem",
          color: "var(--text-3)",
          textAlign: "center",
          padding: "1rem 0",
        }}
      >
        No {activeTab} events right now.
      </p>
    )}
  </div>
</div>

      <SearchModal
        isOpen={openSearch}
        qrSource={qrSource}
        onClose={() => setOpenSearch(false)}
        onNavigate={(from, to) =>
          navigate("/navigation", { state: { from, to } })
        }
      />

      <QRScannerModal isOpen={openQR} onClose={() => setOpenQR(false)} />
    </div>
  );
}

export default function Dashboard() {
  return (
    <MobileWrapper>
      <DashboardContent />
    </MobileWrapper>
  );
}