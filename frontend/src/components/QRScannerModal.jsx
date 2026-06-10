import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

// ── Scan state machine ─────────────────────────────────────────────────────────
// idle → scanning → detected → success → navigating
//                            ↘ error → scanning
const STATUS = {
  idle: {
    label: "Ready to Scan",
    color: "rgba(255,255,255,0.55)",
    dot: "#4a5568",
  },
  scanning: {
    label: "Looking for QR code…",
    color: "rgba(255,255,255,0.65)",
    dot: "#63b3ed",
  },
  detected: { label: "QR Code Detected", color: "#90cdf4", dot: "#63b3ed" },
  success: { label: "Campus Location Found", color: "#68d391", dot: "#48c78e" },
  navigating: { label: "Calculating Route…", color: "#68d391", dot: "#48c78e" },
  error: { label: "Not a campus QR code", color: "#fc8181", dot: "#fc8181" },
  noqr: { label: "No QR found in image", color: "#fc8181", dot: "#fc8181" },
  nocamera: {
    label: "Unable to access camera",
    color: "#fc8181",
    dot: "#fc8181",
  },
};

export default function QRScannerModal({ isOpen, onClose }) {
  const navigate = useNavigate();

  // ── Refs ───────────────────────────────────────────────────────────────────
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const isHandlingRef = useRef(false);
  const fileInputRef = useRef(null);
  const statusTimerRef = useRef(null);
  const detectedSourceRef = useRef(""); // store source for label

  // ── State ──────────────────────────────────────────────────────────────────
  const [facingMode, setFacingMode] = useState("environment");
  const [torchOn, setTorchOn] = useState(false);
  const [torchAvail, setTorchAvail] = useState(false);
  const [scanStatus, setScanStatus] = useState("idle");
  const [sourceLabel, setSourceLabel] = useState("");
  const [frameColor, setFrameColor] = useState("blue");
  const [videoReady, setVideoReady] = useState(false);

  const setStatus = useCallback((key, delay = 0) => {
    clearTimeout(statusTimerRef.current);
    if (delay) {
      statusTimerRef.current = setTimeout(() => setScanStatus(key), delay);
    } else {
      setScanStatus(key);
    }
  }, []);

  // ── Handle decoded QR ──────────────────────────────────────────────────────
  const handleDecoded = useCallback(
    (text) => {
      if (isHandlingRef.current) return;
      isHandlingRef.current = true;

      const showError = (statusKey) => {
        setStatus(statusKey);
        setTimeout(() => {
          setStatus("scanning");
          isHandlingRef.current = false;
        }, 2800);
      };

      try {
        const url = new URL(text);
        const source = new URLSearchParams(url.search).get("source");

        if (!source) {
          showError("error");
          return;
        }

        // ── Success sequence ──────────────────────────────────────────
        // 1. detected (frame flashes, status updates)
        setStatus("detected");

        // 2. 300ms → frame turns green, show location label
        setTimeout(() => {
          setFrameColor("green");
          const label = decodeURIComponent(source).replace(/-/g, " ");
          setSourceLabel(label);
          setStatus("success");
        }, 300);

        // 3. 800ms → navigating
        setTimeout(() => setStatus("navigating"), 800);

        // 4. 1300ms → go
        setTimeout(() => {
          onClose();
          navigate(`/dashboard?source=${encodeURIComponent(source)}`);
        }, 1300);
      } catch {
        showError("error");
      }
    },
    [navigate, onClose, setStatus],
  );

  // ── Start camera ───────────────────────────────────────────────────────────
  const startCamera = useCallback(
    async (facing) => {
      if (streamRef.current)
        streamRef.current.getTracks().forEach((t) => t.stop());
      cancelAnimationFrame(rafRef.current);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facing,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const track = stream.getVideoTracks()[0];
        const caps = track.getCapabilities?.() ?? {};
        setTorchAvail(!!caps.torch);
        setStatus("scanning");
      } catch {
        setStatus("nocamera");
      }
    },
    [setStatus],
  );

  // ── Scan loop ──────────────────────────────────────────────────────────────
  const scanLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(scanLoop);
      return;
    }
    const w = video.videoWidth;
    const h = video.videoHeight;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    const code = jsQR(imageData.data, w, h, {
      inversionAttempts: "dontInvert",
    });
    if (code && !isHandlingRef.current) handleDecoded(code.data);
    rafRef.current = requestAnimationFrame(scanLoop);
  }, [handleDecoded]);

  // ── Lifecycle ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    // reset
    isHandlingRef.current = false;
    detectedSourceRef.current = "";
    setFrameColor("blue");
    setSourceLabel("");
    setVideoReady(false);
    setStatus("idle");
    startCamera(facingMode);
    return () => {
      cancelAnimationFrame(rafRef.current);
      clearTimeout(statusTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setTorchOn(false);
    };
  }, [isOpen]); // eslint-disable-line

  useEffect(() => {
    if (!isOpen) return;
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => {
      setVideoReady(true);
      rafRef.current = requestAnimationFrame(scanLoop);
    };
    video.addEventListener("canplay", onPlay);
    return () => video.removeEventListener("canplay", onPlay);
  }, [isOpen, scanLoop]);

  // ── Torch ──────────────────────────────────────────────────────────────────
  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    await track
      .applyConstraints({ advanced: [{ torch: next }] })
      .catch(() => {});
    setTorchOn(next);
  }, [torchOn]);

  // ── Flip ───────────────────────────────────────────────────────────────────
  const flipCamera = useCallback(async () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    setTorchOn(false);
    isHandlingRef.current = false;
    setFrameColor("blue");
    setVideoReady(false);
    await startCamera(next);
    rafRef.current = requestAnimationFrame(scanLoop);
  }, [facingMode, startCamera, scanLoop]);

  // ── Gallery ────────────────────────────────────────────────────────────────
  const onGalleryFile = useCallback(
    (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = "";
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const code = jsQR(imageData.data, img.width, img.height, {
          inversionAttempts: "dontInvert",
        });
        if (code) {
          handleDecoded(code.data);
        } else {
          setStatus("noqr");
          setTimeout(() => {
            setStatus("scanning");
            isHandlingRef.current = false;
          }, 2800);
        }
        URL.revokeObjectURL(img.src);
      };
      img.src = URL.createObjectURL(file);
    },
    [handleDecoded, setStatus],
  );

  if (!isOpen) return null;

  // ── Derived display values ─────────────────────────────────────────────────
  const isSuccess = scanStatus === "success" || scanStatus === "navigating";
  const isError =
    scanStatus === "error" ||
    scanStatus === "noqr" ||
    scanStatus === "nocamera";
  const isDetected = scanStatus === "detected";
  const frameBlue = frameColor === "blue";
  const cornerCol = frameBlue ? "#63b3ed" : "#48c78e";
  const cornerGlow = frameBlue
    ? "rgba(99,179,237,0.8)"
    : "rgba(72,199,142,0.8)";

  // Status pill label — override for success to show location name
  let pillLabel = STATUS[scanStatus]?.label ?? "";
  if (scanStatus === "success" && sourceLabel) {
    pillLabel = `✓ ${sourceLabel} Detected`;
  }

  return (
    <>
      <style>{`
        @keyframes beamFadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes scanBeam {
          0%   { top: 3%;  opacity: 0.4; }
          50%  { opacity: 0.9; }
          100% { top: 95%; opacity: 0.4; }
        }
        @keyframes ripple1 {
          0%   { transform: scale(1);   opacity: 0.55; }
          100% { transform: scale(3.2); opacity: 0; }
        }
        @keyframes ripple2 {
          0%   { transform: scale(1);   opacity: 0.35; }
          100% { transform: scale(2.4); opacity: 0; }
        }
        @keyframes ripple3 {
          0%   { transform: scale(1);   opacity: 0.2; }
          100% { transform: scale(1.7); opacity: 0; }
        }
        @keyframes checkPop {
          0%   { transform: scale(0.3); opacity: 0; }
          65%  { transform: scale(1.12); }
          100% { transform: scale(1);   opacity: 1; }
        }
        @keyframes toastIn {
          from { opacity: 0; transform: translateY(8px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)   scale(1); }
        }
        @keyframes errorShake {
          0%,100% { transform: translateX(0); }
          20%     { transform: translateX(-7px); }
          40%     { transform: translateX(7px); }
          60%     { transform: translateX(-4px); }
          80%     { transform: translateX(4px); }
        }
        @keyframes pillFade {
          from { opacity: 0; transform: translateY(4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes dotPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%       { opacity: 0.4; transform: scale(0.7); }
        }
        @keyframes frameFlash {
          0%   { opacity: 1; }
          40%  { opacity: 0.4; }
          100% { opacity: 1; }
        }
      `}</style>

      <canvas ref={canvasRef} style={{ display: "none" }} />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={onGalleryFile}
      />

      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 999999,
          background: "#000",
          display: "flex",
          flexDirection: "column",
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          userSelect: "none",
        }}
      >
        {/* ── Fullscreen video ── */}
        <video
          ref={videoRef}
          muted
          playsInline
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />

        {/* ── Subtle blue-tinted vignette — not a flashlight ── */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 1,
            background: `
            radial-gradient(
              ellipse 260px 260px at 50% 43%,
              rgba(99,179,237,0.04) 0%,
              transparent 55%,
              rgba(0,0,0,0.45) 100%
            )
          `,
          }}
        />

        {/* ── Header ── */}
        <div
          style={{
            position: "relative",
            zIndex: 3,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "14px 20px",
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, transparent 100%)",
          }}
        >
          <button
            onClick={onClose}
            aria-label="Close scanner"
            style={{
              position: "absolute",
              left: 16,
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: "transparent",
              border: "none",
              color: "rgba(255,255,255,0.8)",
              fontSize: "0.9rem",
              fontWeight: 500,
              cursor: "pointer",
              padding: "8px 4px",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 12H5M12 5l-7 7 7 7" />
            </svg>
            Back
          </button>

          <span
            style={{
              color: "white",
              fontWeight: 600,
              fontSize: "1rem",
              letterSpacing: "0.01em",
            }}
          >
            Campus QR Scanner
          </span>

          <button
            onClick={toggleTorch}
            aria-label={torchOn ? "Turn off flash" : "Turn on flash"}
            disabled={!torchAvail}
            style={{
              position: "absolute",
              right: 16,
              width: 38,
              height: 38,
              borderRadius: "50%",
              border: `1px solid ${torchOn ? "rgba(253,224,71,0.5)" : "rgba(255,255,255,0.15)"}`,
              background: torchOn
                ? "rgba(253,224,71,0.12)"
                : "rgba(255,255,255,0.07)",
              color: torchOn ? "#fde047" : "rgba(255,255,255,0.65)",
              cursor: torchAvail ? "pointer" : "default",
              fontSize: "1rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              opacity: torchAvail ? 1 : 0.3,
              transition: "all 0.2s ease",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            ⚡
          </button>
        </div>

        {/* ── Scan frame ── */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 2,
            pointerEvents: "none",
            marginTop: "-40px",
          }}
        >
          <div
            style={{
              width: 264,
              height: 264,
              position: "relative",
              animation: isDetected ? "frameFlash 0.35s ease-out" : "none",
            }}
          >
            {/* Corner brackets */}
            {[
              { top: -2, left: -2, bT: true, bL: true, br: "14px 0 0 0" },
              { top: -2, right: -2, bT: true, bR: true, br: "0 14px 0 0" },
              { bottom: -2, left: -2, bB: true, bL: true, br: "0 0 0 14px" },
              { bottom: -2, right: -2, bB: true, bR: true, br: "0 0 14px 0" },
            ].map((c, i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  width: 46,
                  height: 46,
                  top: c.top,
                  left: c.left,
                  right: c.right,
                  bottom: c.bottom,
                  borderTop: c.bT ? `3px solid ${cornerCol}` : "none",
                  borderLeft: c.bL ? `3px solid ${cornerCol}` : "none",
                  borderRight: c.bR ? `3px solid ${cornerCol}` : "none",
                  borderBottom: c.bB ? `3px solid ${cornerCol}` : "none",
                  borderRadius: c.br,
                  filter: `drop-shadow(0 0 7px ${cornerGlow})`,
                  transition: "border-color 0.35s ease, filter 0.35s ease",
                }}
              />
            ))}

            {/* Scan beam — only when video is live and actively scanning */}
            {videoReady &&
              (scanStatus === "scanning" || scanStatus === "idle") && (
                <div
                  style={{
                    position: "absolute",
                    left: 6,
                    right: 6,
                    height: 1.5,
                    background:
                      "linear-gradient(90deg, transparent 0%, #63b3ed 35%, #bfdbfe 50%, #63b3ed 65%, transparent 100%)",
                    boxShadow:
                      "0 0 6px 1px rgba(99,179,237,0.5), 0 0 14px 3px rgba(99,179,237,0.15)",
                    borderRadius: 2,
                    animation:
                      "scanBeam 2.4s cubic-bezier(0.45,0,0.55,1) infinite alternate, beamFadeIn 0.5s ease-out forwards",
                  }}
                />
              )}

            {/* Success: ripples + checkmark */}
            {isSuccess && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {[
                  {
                    anim: "ripple1 1s ease-out forwards",
                    border: "2px solid rgba(72,199,142,0.65)",
                  },
                  {
                    anim: "ripple2 1s ease-out 0.12s forwards",
                    border: "1.5px solid rgba(72,199,142,0.4)",
                  },
                  {
                    anim: "ripple3 1s ease-out 0.24s forwards",
                    border: "1px solid rgba(72,199,142,0.22)",
                  },
                ].map((r, i) => (
                  <div
                    key={i}
                    style={{
                      position: "absolute",
                      width: 76,
                      height: 76,
                      borderRadius: "50%",
                      border: r.border,
                      animation: r.anim,
                    }}
                  />
                ))}
                <div
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: "50%",
                    background: "rgba(72,199,142,0.12)",
                    border: "2px solid #48c78e",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    animation:
                      "checkPop 0.38s cubic-bezier(0.34,1.56,0.64,1) forwards",
                  }}
                >
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#48c78e"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Footer ── */}
        <div
          style={{
            position: "relative",
            zIndex: 3,
            marginTop: "auto",
            padding: "16px 20px 24px",
            background:
              "linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 100%)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 14,
          }}
        >
          {/* ── Dynamic status pill ── */}
          <div
            key={scanStatus} // remount on state change → re-triggers animation
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: isError
                ? "rgba(239,68,68,0.08)"
                : isSuccess
                  ? "rgba(72,199,142,0.08)"
                  : "rgba(99,179,237,0.07)",
              border: `1px solid ${
                isError
                  ? "rgba(239,68,68,0.25)"
                  : isSuccess
                    ? "rgba(72,199,142,0.25)"
                    : "rgba(99,179,237,0.18)"
              }`,
              borderRadius: 100,
              padding: "8px 16px",
              animation: "pillFade 0.22s ease-out",
              transition: "background 0.3s, border-color 0.3s",
            }}
          >
            {/* Status dot */}
            <div
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: STATUS[scanStatus]?.dot ?? "#4a5568",
                flexShrink: 0,
                animation:
                  scanStatus === "scanning"
                    ? "dotPulse 1.4s ease-in-out infinite"
                    : scanStatus === "navigating"
                      ? "dotPulse 0.8s ease-in-out infinite"
                      : "none",
              }}
            />
            <span
              style={{
                color: STATUS[scanStatus]?.color ?? "rgba(255,255,255,0.6)",
                fontSize: "0.82rem",
                fontWeight: 500,
                transition: "color 0.3s",
              }}
            >
              {pillLabel}
            </span>
          </div>

          {/* ── Action row ── */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 36,
            }}
          >
            {/* Gallery */}
            <button
              onClick={() => fileInputRef.current?.click()}
              aria-label="Pick QR from gallery"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
                background: "none",
                border: "none",
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.07)",
                  border: "1px solid rgba(255,255,255,0.11)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "rgba(255,255,255,0.6)",
                  transition: "background 0.15s",
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="M21 15l-5-5L5 21" />
                </svg>
              </div>
              <span
                style={{ color: "rgba(255,255,255,0.4)", fontSize: "0.72rem" }}
              >
                Gallery
              </span>
            </button>

            {/* Center indicator */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
              }}
            >
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  background: isSuccess
                    ? "linear-gradient(135deg, #276749, #48c78e)"
                    : isError
                      ? "linear-gradient(135deg, #742a2a, #e53e3e)"
                      : "linear-gradient(135deg, #2c5282, #63b3ed)",
                  boxShadow: isSuccess
                    ? "0 0 0 6px rgba(72,199,142,0.12), 0 4px 18px rgba(72,199,142,0.35)"
                    : isError
                      ? "0 0 0 6px rgba(239,68,68,0.12), 0 4px 18px rgba(239,68,68,0.3)"
                      : "0 0 0 6px rgba(99,179,237,0.12), 0 4px 18px rgba(49,130,206,0.35)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "background 0.35s ease, box-shadow 0.35s ease",
                }}
              >
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="white"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {isSuccess ? (
                    <polyline points="20 6 9 17 4 12" />
                  ) : isError ? (
                    <>
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </>
                  ) : (
                    <>
                      <rect x="3" y="3" width="7" height="7" rx="1" />
                      <rect x="14" y="3" width="7" height="7" rx="1" />
                      <rect x="3" y="14" width="7" height="7" rx="1" />
                      <rect x="14" y="14" width="7" height="7" rx="1" />
                    </>
                  )}
                </svg>
              </div>
              <span
                style={{ color: "rgba(255,255,255,0.38)", fontSize: "0.7rem" }}
              >
                {isSuccess ? "Detected ✓" : isError ? "Try again" : "Ready"}
              </span>
            </div>

            {/* Flip */}
            <button
              onClick={flipCamera}
              aria-label="Flip camera"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
                background: "none",
                border: "none",
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.07)",
                  border: "1px solid rgba(255,255,255,0.11)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "rgba(255,255,255,0.6)",
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 7h-3.3A4 4 0 0 0 13 4H11a4 4 0 0 0-3.7 3H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z" />
                  <circle cx="12" cy="13" r="3" />
                  <path d="M18 3l2 2-2 2" />
                </svg>
              </div>
              <span
                style={{ color: "rgba(255,255,255,0.4)", fontSize: "0.72rem" }}
              >
                Flip
              </span>
            </button>
          </div>

          {/* Security badge */}
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span
              style={{ color: "rgba(255,255,255,0.22)", fontSize: "0.68rem" }}
            >
              Your scan is secure and private
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
