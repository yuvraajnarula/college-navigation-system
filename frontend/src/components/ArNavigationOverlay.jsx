import { useState, useEffect, useRef, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { XR, createXRStore } from "@react-three/xr";


const store = createXRStore();

// ---------- Geo helpers (same formulas as Navigation.jsx) ----------
function getDistanceFromLatLonInMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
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

// ---------- Device compass heading ----------
// iOS Safari requires an explicit permission prompt (must be triggered from a
// user gesture, e.g. a button click) before deviceorientation events fire.
async function requestOrientationPermission() {
  if (
    typeof DeviceOrientationEvent !== "undefined" &&
    typeof DeviceOrientationEvent.requestPermission === "function"
  ) {
    try {
      const res = await DeviceOrientationEvent.requestPermission();
      return res === "granted";
    } catch {
      return false;
    }
  }
  return true; // Android / browsers that don't gate this behind permission
}

function useDeviceHeading(enabled) {
  const [heading, setHeading] = useState(null);

  useEffect(() => {
    if (!enabled) return;

    function handleOrientation(e) {
      // iOS gives an absolute compass heading directly.
      // Android's `alpha` is relative to the device's start orientation and
      // increases counter-clockwise, so it needs inverting to match compass bearing.
      const h = e.webkitCompassHeading ?? (e.alpha != null ? (360 - e.alpha) % 360 : null);
      if (h != null) setHeading(h);
    }

    window.addEventListener("deviceorientationabsolute", handleOrientation, true);
    window.addEventListener("deviceorientation", handleOrientation, true);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handleOrientation, true);
      window.removeEventListener("deviceorientation", handleOrientation, true);
    };
  }, [enabled]);

  return heading;
}

// ---------- The floating 3D arrow ----------
function DirectionArrow({ bearingToTarget, deviceHeading }) {
  const relativeAngleRad = useMemo(() => {
    if (bearingToTarget == null || deviceHeading == null) return 0;
    // Angle of the target relative to where the phone is currently pointing.
    const diff = (bearingToTarget - deviceHeading + 360) % 360;
    return (diff * Math.PI) / 180;
  }, [bearingToTarget, deviceHeading]);

  return (
    <group position={[0, -0.3, -1.2]} rotation={[0, relativeAngleRad, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.08, 0.25, 16]} />
        <meshStandardMaterial color="#2563EB" />
      </mesh>
      <pointLight intensity={0.8} position={[0, 0.5, 0.5]} />
    </group>
  );
}

export function isARLikelySupported() {
  return typeof navigator !== "undefined" && !!navigator.xr;
}

/**
 * Drop this into Navigation.jsx alongside your existing "Start Navigation"
 * button. It reads the same `pathResult.coordinates` and `liveLocation`
 * state you're already tracking — no new data flow needed.
 *
 * <ARNavigationOverlay
 *   coordinates={pathResult?.coordinates}
 *   liveLocation={liveLocation}
 * />
 */
export default function ARNavigationOverlay({ coordinates, liveLocation, onExit }) {
  const [supported, setSupported] = useState(null);
  const [sessionActive, setSessionActive] = useState(false);
  const deviceHeading = useDeviceHeading(sessionActive);
  const sessionRef = useRef(null);

  useEffect(() => {
    if (!navigator.xr) {
      setSupported(false);
      return;
    }
    navigator.xr
      .isSessionSupported("immersive-ar")
      .then(setSupported)
      .catch(() => setSupported(false));
  }, []);

  // Next un-passed waypoint — same 15m threshold your voice guidance uses.
  const nextTarget = useMemo(() => {
    if (!coordinates?.length || !liveLocation) return null;
    for (const c of coordinates) {
      const d = getDistanceFromLatLonInMeters(
        liveLocation.snapped_latitude,
        liveLocation.snapped_longitude,
        c.latitude,
        c.longitude
      );
      if (d > 15) return c;
    }
    return coordinates[coordinates.length - 1];
  }, [coordinates, liveLocation]);

  const bearingToTarget = useMemo(() => {
    if (!nextTarget || !liveLocation) return null;
    return calculateBearing(
      liveLocation.snapped_latitude,
      liveLocation.snapped_longitude,
      nextTarget.latitude,
      nextTarget.longitude
    );
  }, [nextTarget, liveLocation]);

  const handleEnterAR = async () => {
    await requestOrientationPermission();
    const session = await store.enterAR();
    sessionRef.current = session;
    setSessionActive(true);
  };

  const handleExitAR = () => {
    store.getState()?.session?.end?.();
    setSessionActive(false);
    onExit?.();
  };

  if (supported === false) {
    return (
      <div
        style={{
          padding: "0.875rem",
          fontSize: "0.875rem",
          color: "var(--text-2)",
          background: "var(--bg-subtle)",
          borderRadius: "var(--r-md)",
        }}
      >
        AR navigation isn't supported on this browser/device yet — it currently
        works on Chrome for Android with WebXR. Use the map above instead.
      </div>
    );
  }

  return (
    <>
      <button
        onClick={handleEnterAR}
        disabled={supported == null || !nextTarget}
        style={{
          flex: 1,
          padding: "0.875rem 1rem",
          borderRadius: "var(--r-md)",
          border: "none",
          background: !nextTarget ? "var(--bg-subtle)" : "#2563EB",
          color: !nextTarget ? "var(--text-3)" : "#fff",
          fontSize: "0.9375rem",
          fontWeight: 600,
          cursor: !nextTarget ? "default" : "pointer",
        }}
      >
        Start AR Navigation
      </button>

      {sessionActive && (
        <div style={{ position: "fixed", inset: 0, zIndex: 5000, background: "#000" }}>
          <Canvas>
            <XR store={store}>
              <ambientLight intensity={0.8} />
              {bearingToTarget != null && (
                <DirectionArrow
                  bearingToTarget={bearingToTarget}
                  deviceHeading={deviceHeading}
                />
              )}
            </XR>
          </Canvas>
          <button
            onClick={handleExitAR}
            style={{
              position: "absolute",
              top: 20,
              right: 20,
              zIndex: 6000,
              padding: "0.6rem 1rem",
              borderRadius: "var(--r-full)",
              border: "none",
              background: "#E24B4A",
              color: "#fff",
              fontWeight: 600,
            }}
          >
            Exit AR
          </button>
        </div>
      )}
    </>
  );
}