import { useState, useEffect, useRef, useCallback } from "react";
import "./theme.css";

/**
 * AwarenessToggle
 *
 * Screen-reader first, persistent Pause / Mute awareness control for the
 * accessibility awareness feature (Issue #29). Provides:
 * - A high-contrast toggle button with aria-live status announcements
 * - A hardware volume-button shortcut listener to silence cues
 * - Clear labeling so screen readers (VoiceOver / TalkBack) convey state
 *
 * Does NOT claim safety or replace a cane / guide dog; documents limitations
 * via an accessible hint.
 */
export default function AwarenessToggle({
  service,
  announcer,
  className,
  style,
  label = "Campus Awareness",
}) {
  const [status, setStatus] = useState(service.getState());
  const liveRef = useRef(null);

  const announceStatus = useCallback(() => {
    if (!liveRef.current) return;
    const paused = status.paused ? "paused" : "active";
    const muted = status.muted ? "muted" : "unmuted";
    const tier = status.tier || "unknown";
    liveRef.current.textContent = `${label} awareness: ${paused}, ${muted}, tier ${tier}.`;
  }, [status, label]);

  useEffect(() => {
    const onChange = () => {
      setStatus(service.getState());
      announceStatus();
    };
    service.onStateChange = onChange;
    return () => {
      service.onStateChange = null;
    };
  }, [service, announceStatus]);

  useEffect(() => {
    // Hardware volume-button shortcut to silence cues immediately.
    const handleVolumeKeys = (e) => {
      if (e.key === "VolumeDown" || e.key === "VolumeUp") {
        e.preventDefault();
        if (status.muted) service.unmute();
        else service.mute();
        setStatus(service.getState());
        announceStatus();
      }
    };
    window.addEventListener("keydown", handleVolumeKeys);
    return () => window.removeEventListener("keydown", handleVolumeKeys);
  }, [status.muted, service, announceStatus]);

  const handlePauseResume = () => {
    if (status.paused) service.resume();
    else service.pause();
    setStatus(service.getState());
    announceStatus();
    if (announcer) {
      if (status.paused) announcer.announceResumed();
      else announcer.announcePaused();
    }
  };

  const handleMuteUnmute = () => {
    if (status.muted) service.unmute();
    else service.mute();
    setStatus(service.getState());
    announceStatus();
  };

  return (
    <div
      className={`cu-awareness-toggle ${className || ""}`}
      style={style}
      role="region"
      aria-label={`${label} awareness controls`}
      aria-live="polite"
    >
      {/* Visually hidden live region for screen-reader status announcements */}
      <span
        ref={liveRef}
        aria-live="polite"
        atomic="true"
        className="sr-only"
      >
        {announceStatus()}
      </span>

      <button
        type="button"
        onClick={handlePauseResume}
        aria-pressed={status.paused}
        aria-label={
          status.paused
            ? "Resume campus awareness announcements"
            : "Pause campus awareness announcements"
        }
        className="cu-btn-awareness"
        style={{
          background: status.paused ? "#E24B4A" : "#2563EB",
          color: "#fff",
          border: "none",
          borderRadius: "12px",
          padding: "0.875rem 1.25rem",
          fontSize: "0.9375rem",
          fontWeight: 600,
          cursor: "pointer",
          boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
          ...(style && { ...style }),
        }}
      >
        {status.paused ? "Resume Awareness" : "Pause Awareness"}
      </button>

      <button
        type="button"
        onClick={handleMuteUnmute}
        aria-pressed={status.muted}
        aria-label={
          status.muted
            ? "Unmute campus awareness audio and haptics"
            : "Mute campus awareness audio and haptics"
        }
        className="cu-btn-awareness cu-btn-awareness-muted"
        style={{
          background: status.muted ? "#E24B4A" : "var(--bg-subtle)",
          color: status.muted ? "#fff" : "var(--text-2)",
          border: "1px solid var(--border)",
          borderRadius: "12px",
          padding: "0.875rem 1.25rem",
          fontSize: "0.875rem",
          fontWeight: 600,
          cursor: "pointer",
          marginLeft: "0.5rem",
          boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
        }}
      >
        {status.muted ? "Unmute" : "Mute"}
      </button>

      {/* Accessible hint documenting limitations (not a safety replacement) */}
      <p
        className="cu-awareness-hint"
        aria-hidden="true"
        style={{
          fontSize: "0.75rem",
          color: "var(--text-3)",
          marginTop: "0.5rem",
          lineHeight: 1.4,
        }}
      >
        Campus awareness complements—never replaces—your cane, guide dog, or
        mobility training. Bluetooth beacons indicate nearby landmarks only;
        they do not detect obstacles. Use the volume buttons to silence cues
        at any time.
      </p>
    </div>
  );
}
