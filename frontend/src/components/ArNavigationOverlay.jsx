import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { XR, createXRStore } from "@react-three/xr";
import * as THREE from "three";

const xrStore = createXRStore();

// ──────────────────────────────────────────────────────────────
// Geo helpers (same formulas as Navigation.jsx)
// ──────────────────────────────────────────────────────────────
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

function shortestAngleDiff(a, b) {
  // Signed smallest difference a−b in degrees, in (−180, 180]
  return ((a - b + 540) % 360) - 180;
}

// ──────────────────────────────────────────────────────────────
// Platform detection
// ──────────────────────────────────────────────────────────────
export function isIOS() {
  if (typeof navigator === "undefined") return false;
  return (
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/**
 * True when *some* AR experience is available:
 *  - Android Chrome → WebXR immersive-ar
 *  - iOS Safari     → camera-based pseudo-AR
 */
export function isARLikelySupported() {
  if (typeof navigator === "undefined") return false;
  if (isIOS()) return true;
  return !!navigator.xr;
}

// ──────────────────────────────────────────────────────────────
// iOS motion permission (must be called from a user gesture)
// ──────────────────────────────────────────────────────────────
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
  return true;
}

// ──────────────────────────────────────────────────────────────
// Smoothed device compass heading
//   - iOS: webkitCompassHeading (absolute, clockwise from north)
//   - Android: 360 − alpha  (alpha grows counter-clockwise)
// Low-pass filtered so the arrow doesn't jitter.
// ──────────────────────────────────────────────────────────────
function useDeviceHeading(enabled) {
  const [heading, setHeading] = useState(null);
  const [accuracy, setAccuracy] = useState(null); // iOS only (degrees)
  const smoothedRef = useRef(null);

  useEffect(() => {
    if (!enabled) {
      smoothedRef.current = null;
      setHeading(null);
      return;
    }

    function handleOrientation(e) {
      let h = null;
      if (
        typeof e.webkitCompassHeading === "number" &&
        !isNaN(e.webkitCompassHeading)
      ) {
        h = e.webkitCompassHeading;
        if (typeof e.webkitCompassAccuracy === "number") {
          setAccuracy(Math.abs(e.webkitCompassAccuracy));
        }
      } else if (e.alpha != null) {
        // alpha is relative to the device's boot orientation on Android and
        // increases counter-clockwise, so invert it to a compass bearing.
        h = (360 - e.alpha) % 360;
      }
      if (h == null) return;

      if (smoothedRef.current == null) {
        smoothedRef.current = h;
      } else {
        const k = 0.12; // low-pass factor (lower = smoother, laggier)
        smoothedRef.current =
          (smoothedRef.current +
            k * shortestAngleDiff(h, smoothedRef.current) +
            360) %
          360;
      }
      setHeading(smoothedRef.current);
    }

    window.addEventListener("deviceorientationabsolute", handleOrientation, true);
    window.addEventListener("deviceorientation", handleOrientation, true);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handleOrientation, true);
      window.removeEventListener("deviceorientation", handleOrientation, true);
    };
  }, [enabled]);

  return { heading, accuracy };
}

// ──────────────────────────────────────────────────────────────
// The floating 3D arrow
//   - Points toward the target relative to the phone's heading
//   - Gentle bob animation so it reads as "alive"
//   - Turns green when you're pointing the right way
// ──────────────────────────────────────────────────────────────
function DirectionArrow({ bearingToTarget, deviceHeading }) {
  const groupRef = useRef(null);
  const coneMatRef = useRef(null);
  const shaftMatRef = useRef(null);
  const wasAlignedRef = useRef(false);

  const relativeRad = useMemo(() => {
    if (bearingToTarget == null || deviceHeading == null) return 0;
    // Positive = target is to your right (compass bearings grow clockwise)
    const diff = shortestAngleDiff(bearingToTarget, deviceHeading);
    return (diff * Math.PI) / 180;
  }, [bearingToTarget, deviceHeading]);

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    g.rotation.y = relativeRad;
    g.position.y = -0.25 + Math.sin(t * 2) * 0.03;

    const aligned = Math.abs(relativeRad) < (10 * Math.PI) / 180;
    const targetColor = aligned ? "#22C55E" : "#2563EB";
    coneMatRef.current?.color.lerp(new THREE.Color(targetColor), 0.12);
    shaftMatRef.current?.color.lerp(new THREE.Color(targetColor), 0.12);

    // Small haptic "lock" when you first line up with the target
    if (aligned && !wasAlignedRef.current && typeof navigator !== "undefined") {
      try { navigator.vibrate?.(50); } catch { /* unsupported */ }
    }
    wasAlignedRef.current = aligned;
  });

  return (
    <group ref={groupRef} position={[0, -0.25, -1.2]}>
      {/* Cone tip — points away from the viewer (−Z) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.08]}>
        <coneGeometry args={[0.08, 0.22, 24]} />
        <meshStandardMaterial ref={coneMatRef} color="#2563EB" />
      </mesh>
      {/* Shaft */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.12]}>
        <cylinderGeometry args={[0.035, 0.035, 0.25, 16]} />
        <meshStandardMaterial ref={shaftMatRef} color="#2563EB" />
      </mesh>
      <pointLight intensity={0.8} position={[0, 0.4, 0.3]} />
    </group>
  );
}

// ──────────────────────────────────────────────────────────────
// 3D scene shared by WebXR mode and camera (pseudo-AR) mode
// ──────────────────────────────────────────────────────────────
function ARScene({ bearingToTarget, deviceHeading }) {
  return (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[0, 2, 1]} intensity={0.6} />
      {bearingToTarget != null && (
        <DirectionArrow
          bearingToTarget={bearingToTarget}
          deviceHeading={deviceHeading}
        />
      )}
    </>
  );
}

// ──────────────────────────────────────────────────────────────
// Main component
//   Props unchanged — drop-in replacement for your old version:
//   <ARNavigationOverlay
//     coordinates={pathResult?.coordinates}
//     liveLocation={liveLocation}
//   />
// ──────────────────────────────────────────────────────────────
export default function ARNavigationOverlay({ coordinates, liveLocation, onExit }) {
  const [supported, setSupported] = useState(null); // null | boolean
  const [mode, setMode] = useState(null);           // null | "webxr" | "camera"
  const [cameraError, setCameraError] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const { heading, accuracy } = useDeviceHeading(mode != null);

  // ── Capability check ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (isIOS()) {
        // No WebXR on iOS — we use the camera + compass pseudo-AR instead.
        if (!cancelled) setSupported(true);
        return;
      }
      if (!navigator.xr) {
        if (!cancelled) setSupported(false);
        return;
      }
      try {
        const ok = await navigator.xr.isSessionSupported("immersive-ar");
        if (!cancelled) setSupported(ok);
      } catch {
        if (!cancelled) setSupported(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Next un-passed waypoint (same 15 m threshold as voice guidance) ──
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

  const distanceToTarget = useMemo(() => {
    if (!nextTarget || !liveLocation) return null;
    return getDistanceFromLatLonInMeters(
      liveLocation.snapped_latitude,
      liveLocation.snapped_longitude,
      nextTarget.latitude,
      nextTarget.longitude
    );
  }, [nextTarget, liveLocation]);

  const bearingToTarget = useMemo(() => {
    if (!nextTarget || !liveLocation) return null;
    return calculateBearing(
      liveLocation.snapped_latitude,
      liveLocation.snapped_longitude,
      nextTarget.latitude,
      nextTarget.longitude
    );
  }, [nextTarget, liveLocation]);

  // ── Human-readable steering hint ──
  const steerHint = useMemo(() => {
    if (heading == null || bearingToTarget == null) return null;
    const rel = shortestAngleDiff(bearingToTarget, heading);
    if (Math.abs(rel) < 12) return "Straight ahead";
    return rel > 0 ? "Turn right" : "Turn left";
  }, [heading, bearingToTarget]);

  // ── Full teardown (XR session + camera tracks) ──
  const teardown = useCallback(() => {
    try { xrStore.getState()?.session?.end?.(); } catch { /* already ended */ }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // Stop camera/XR if the component unmounts (e.g. "Stop Navigation")
  useEffect(() => () => teardown(), [teardown]);

  // Attach the camera stream once the video element exists
  useEffect(() => {
    if (mode === "camera" && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [mode]);

  // ── Start AR (user gesture → iOS motion permission lives here) ──
  const handleStart = async () => {
    setCameraError(null);
    await requestOrientationPermission();

    // Prefer real WebXR when available (Android Chrome).
    let xrOK = false;
    if (!isIOS() && navigator.xr) {
      try {
        xrOK = await navigator.xr.isSessionSupported("immersive-ar");
      } catch { xrOK = false; }
    }

    if (xrOK) {
      try {
        await xrStore.enterAR();
        setMode("webxr");
        return;
      } catch { /* fall through to camera mode */ }
    }

    // Camera-based pseudo-AR (iOS + unsupported browsers with a camera).
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setMode("camera");
    } catch {
      setCameraError(
        "AR needs camera and motion access. Please allow both in your browser settings and try again."
      );
    }
  };

  const handleExit = () => {
    teardown();
    setMode(null);
    onExit?.();
  };

  // ── Not supported anywhere ──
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
        AR navigation isn't supported on this browser — use the map above instead.
      </div>
    );
  }

  const arrived = distanceToTarget != null && distanceToTarget <= 15;
  const targetName =
    nextTarget?.id && !/^\d+\.\d+,\d+\.\d+$/.test(nextTarget.id)
      ? nextTarget.id
      : null;

  return (
    <>
      <button
        onClick={handleStart}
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
        {supported == null ? "Checking AR support…" : "Start AR Navigation"}
      </button>

      {cameraError && (
        <div
          style={{
            padding: "0.875rem",
            fontSize: "0.8125rem",
            color: "#A32D2D",
            background: "#FCEBEB",
            border: "1px solid #F09595",
            borderRadius: "var(--r-md)",
          }}
        >
          {cameraError}
        </div>
      )}

      {mode && (
        <div style={{ position: "fixed", inset: 0, zIndex: 5000, background: "#000" }}>
          {/* ── Camera feed (pseudo-AR mode only) ── */}
          {mode === "camera" && (
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          )}

          {/* ── 3D layer ── */}
          {mode === "webxr" ? (
            <Canvas>
              <XR store={xrStore}>
                <ARScene
                  bearingToTarget={bearingToTarget}
                  deviceHeading={heading}
                />
              </XR>
            </Canvas>
          ) : (
            <Canvas
              style={{ position: "absolute", inset: 0 }}
              gl={{ alpha: true, antialias: true }}
              camera={{ fov: 60 }}
            >
              <ARScene
                bearingToTarget={bearingToTarget}
                deviceHeading={heading}
              />
            </Canvas>
          )}

          {/* ── HUD ── */}
          <div
            style={{
              position: "absolute",
              top: 20,
              left: 16,
              right: 16,
              zIndex: 6000,
              display: "flex",
              flexDirection: "column",
              gap: 8,
              pointerEvents: "none",
            }}
          >
            {/* Distance + steering chip */}
            <div
              style={{
                alignSelf: "center",
                display: "flex",
                alignItems: "center",
                gap: "0.625rem",
                padding: "0.625rem 1rem",
                borderRadius: "var(--r-full)",
                background: "rgba(0,0,0,0.55)",
                backdropFilter: "blur(8px)",
                color: "#fff",
                fontSize: "0.9375rem",
                fontWeight: 600,
              }}
            >
              {arrived ? (
                <span>You've arrived 🎉</span>
              ) : (
                <>
                  <span style={{ color: "#93C5FD" }}>
                    {distanceToTarget != null
                      ? distanceToTarget >= 1000
                        ? `${(distanceToTarget / 1000).toFixed(2)} km`
                        : `${distanceToTarget.toFixed(0)} m`
                      : "—"}
                  </span>
                  <span style={{ opacity: 0.5 }}>·</span>
                  <span>{steerHint ?? "Finding direction…"}</span>
                </>
              )}
            </div>

            {/* Target name */}
            {targetName && !arrived && (
              <div
                style={{
                  alignSelf: "center",
                  padding: "0.375rem 0.875rem",
                  borderRadius: "var(--r-full)",
                  background: "rgba(0,0,0,0.4)",
                  color: "rgba(255,255,255,0.85)",
                  fontSize: "0.8125rem",
                }}
              >
                toward {targetName}
              </div>
            )}

            {/* Compass status hints */}
            {heading == null && (
              <div
                style={{
                  alignSelf: "center",
                  padding: "0.5rem 1rem",
                  borderRadius: "var(--r-md)",
                  background: "rgba(0,0,0,0.55)",
                  color: "#FDE68A",
                  fontSize: "0.8125rem",
                  textAlign: "center",
                }}
              >
                {isIOS()
                  ? "Point your phone forward and move it in a figure-8 to calibrate the compass. If this persists, enable Motion & Orientation Access in Settings → Safari."
                  : "Waiting for compass… move your phone in a figure-8 to calibrate."}
              </div>
            )}
            {heading != null && accuracy != null && accuracy > 20 && (
              <div
                style={{
                  alignSelf: "center",
                  padding: "0.5rem 1rem",
                  borderRadius: "var(--r-md)",
                  background: "rgba(0,0,0,0.55)",
                  color: "#FDE68A",
                  fontSize: "0.8125rem",
                }}
              >
                Compass accuracy is low — move away from metal and calibrate.
              </div>
            )}
          </div>

          {/* ── Exit button ── */}
          <button
            onClick={handleExit}
            style={{
              position: "absolute",
              bottom: 32,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 6000,
              padding: "0.75rem 1.75rem",
              borderRadius: "var(--r-full)",
              border: "none",
              background: "#E24B4A",
              color: "#fff",
              fontWeight: 600,
              fontSize: "0.9375rem",
              cursor: "pointer",
              boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
            }}
          >
            Exit AR
          </button>
        </div>
      )}
    </>
  );
}
