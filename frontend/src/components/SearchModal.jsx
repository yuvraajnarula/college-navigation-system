import { useEffect, useRef, useState } from "react";


import api from "../api"; 
import "./theme.css";

const SpeechRecognitionAPI =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

export default function SearchModal({ isOpen, qrSource, onClose, onNavigate }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeField, setActiveField] = useState(null);
  const [listeningField, setListeningField] = useState(null); // "from" | "to" | null
  const overlayRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setFrom(qrSource || "");
      setTo("");
      setError("");
      setActiveField(qrSource ? "to" : "from");
      fetchLocations();
    }
    // Stop any in-flight recognition session when the modal closes.
    return () => {
      recognitionRef.current?.abort?.();
    };
  }, [isOpen, qrSource]);

  const fetchLocations = async () => {
    try {
      setLoading(true);
      setError("");
      
      // 👇 2. Removed '/api/v1' because api.js already includes it in the baseURL
      const res = await api.get("/locations/routing-points/");
      
      setLocations(res.data.points || []);
    } catch {
      setError("Couldn't load locations. Tap to retry.");
    } finally {
      setLoading(false);
    }
  };

  const normalizeSearchText = (value) => (value || "").trim().toLowerCase();

  const getRankedMatches = (query, list) => {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return [];

    return list
      .filter((item) => item.name && item.name !== query)
      .map((item) => {
        const name = normalizeSearchText(item.name);
        let score = 0;

        if (!name) return { ...item, score: 0 };
        if (name === normalizedQuery) score = 1;
        else if (name.startsWith(normalizedQuery) || normalizedQuery.startsWith(name)) score = 0.95;
        else if (normalizedQuery.includes(name) || name.includes(normalizedQuery)) score = 0.85;
        else {
          const queryTokens = normalizedQuery.split(/\s+/).filter(Boolean);
          const nameTokens = name.split(/\s+/).filter(Boolean);
          const overlap = queryTokens.filter((token) => nameTokens.some((nameToken) => nameToken.startsWith(token) || token.startsWith(nameToken))).length;
          const prefixBonus = queryTokens.filter((token) => nameTokens.some((nameToken) => nameToken.startsWith(token))).length;
          score = 0.3 + (0.2 * Math.min(overlap, 3)) + (0.1 * Math.min(prefixBonus, 2));
        }

        return { ...item, score };
      })
      .filter((item) => item.score > 0.25)
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      .slice(0, 6);
  };

  const filteredFrom = getRankedMatches(from, locations);
  const filteredTo = getRankedMatches(to, locations);

  // ── Voice input ──────────────────────────────────────────────
  // Runs entirely in the browser — the transcript is fed straight into the
  // same `from`/`to` state the typed inputs use, so it goes through the
  // exact same fuzzy matching above. No backend call involved.
  const startVoiceInput = (field) => {
    if (!SpeechRecognitionAPI || listeningField) return;

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListeningField(field);
      setError("");
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (!transcript) return;

      if (field === "from") {
        setFrom(transcript);
      } else {
        setTo(transcript);
      }
      setActiveField(field);
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("Microphone access was blocked. Check your browser permissions.");
      } else if (event.error !== "aborted") {
        setError("Didn't catch that — try again or type it in.");
      }
    };

    recognition.onend = () => {
      setListeningField(null);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopVoiceInput = () => {
    recognitionRef.current?.stop?.();
  };

  const MicButton = ({ field }) => {
    if (!SpeechRecognitionAPI) return null;
    const isListening = listeningField === field;

    return (
      <button
        type="button"
        onClick={() => (isListening ? stopVoiceInput() : startVoiceInput(field))}
        aria-label={isListening ? `Stop voice input for ${field}` : `Voice input for ${field}`}
        disabled={!!listeningField && !isListening}
        style={{
          background: isListening ? "#E24B4A" : "var(--bg-subtle)",
          border: "1px solid var(--border)",
          borderRadius: "50%",
          width: 34,
          height: 34,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: listeningField && !isListening ? "default" : "pointer",
          opacity: listeningField && !isListening ? 0.4 : 1,
          transition: "all 0.15s ease",
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke={isListening ? "#fff" : "var(--text-2)"}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
          <line x1="8" y1="23" x2="16" y2="23" />
        </svg>
      </button>
    );
  };

  const handleNavigate = () => {
    if (!from || !to) {
      setError("Please select both a starting point and destination.");
      return;
    }
    if (from.trim().toLowerCase() === to.trim().toLowerCase()) {
      setError("Starting point and destination can't be the same location.");
      return;
    }
    onNavigate(from, to);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      onClick={(e) => {
        if (e.target === overlayRef.current) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(10,22,40,0.5)",
        display: "flex",
        alignItems: "flex-end",
        padding: 0,
      }}
    >
      <div
        style={{
          width: "100%",
          background: "var(--bg)",
          borderRadius: "var(--r-xl) var(--r-xl) 0 0",
          padding: "1.5rem",
          border: "1px solid var(--border)",
          borderBottom: "none",
          maxHeight: "90dvh",
          overflowY: "auto",
        }}
      >
        {/* Handle */}
        <div
          style={{
            width: 36,
            height: 4,
            background: "var(--border-mid)",
            borderRadius: 99,
            margin: "0 auto 1.25rem",
          }}
        />

        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: "1.5rem",
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "1.375rem",
                fontWeight: 800,
                color: "var(--text-1)",
                letterSpacing: "-0.02em",
              }}
            >
              Find a route
            </h2>
            <p
              style={{
                fontSize: "0.875rem",
                color: "var(--text-3)",
                marginTop: "0.25rem",
              }}
            >
              {locations.length > 0
                ? `${locations.length} locations available`
                : "Loading…"}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "var(--text-3)",
              padding: "0.25rem",
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {listeningField && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.625rem 0.875rem",
              marginBottom: "1rem",
              background: "var(--bg-subtle)",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-md)",
              fontSize: "0.8125rem",
              color: "var(--text-2)",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "#E24B4A",
                display: "inline-block",
                animation: "pulse 1.2s infinite",
              }}
            />
            Listening for {listeningField === "from" ? "starting point" : "destination"}…
          </div>
        )}

        {/* Route visual connector */}
        <div style={{ position: "relative", marginBottom: "1rem" }}>
          {/* Vertical line */}
          <div
            style={{
              position: "absolute",
              left: "0.95rem",
              top: "2.75rem",
              width: 2,
              height: "calc(100% - 3.25rem)",
              background: "var(--border)",
              zIndex: 0,
            }}
          />

          {/* From */}
          <div style={{ position: "relative", marginBottom: "0.75rem" }}>
            <label className="cu-label" style={{ paddingLeft: "2rem" }}>
              {qrSource ? "Scanned Location" : "From"}
            </label>
            <div
              style={{ display: "flex", alignItems: "center", gap: "0.625rem" }}
            >
              <div
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: "50%",
                  background: "var(--accent)",
                  flexShrink: 0,
                  zIndex: 1,
                }}
              />
              <input
                className="cu-input"
                value={from}
                readOnly={!!qrSource}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setActiveField("from");
                  setError("");
                }}
                onFocus={() => setActiveField("from")}
                placeholder="Starting point"
                style={{ flex: 1 }}
              />
              {!qrSource && <MicButton field="from" />}
            </div>
            {activeField === "from" && from && filteredFrom.length > 0 && (
              <div
                style={{
                  marginLeft: "1.625rem",
                  marginTop: "0.375rem",
                  background: "var(--bg-card)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--r-md)",
                  overflow: "hidden",
                  zIndex: 10,
                }}
              >
                {filteredFrom.slice(0, 6).map((loc) => (
                  <button
                    key={loc.name}
                    type="button"
                    onClick={() => {
                      setFrom(loc.name);
                      setActiveField("to");
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "0.75rem 1rem",
                      background: "none",
                      border: "none",
                      borderBottom: "1px solid var(--border)",
                      cursor: "pointer",
                      fontFamily: "var(--font-body)",
                    }}
                  >
                    <p
                      style={{
                        fontSize: "0.875rem",
                        fontWeight: 500,
                        color: "var(--text-1)",
                      }}
                    >
                      {loc.name}
                    </p>
                    {loc.description && (
                      <p
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--text-3)",
                          marginTop: "0.125rem",
                        }}
                      >
                        {loc.description}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* To */}
          <div style={{ position: "relative" }}>
            <label className="cu-label" style={{ paddingLeft: "2rem" }}>
              To
            </label>
            <div
              style={{ display: "flex", alignItems: "center", gap: "0.625rem" }}
            >
              <div
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: "3px",
                  background: "#E24B4A",
                  flexShrink: 0,
                  zIndex: 1,
                }}
              />
              <input
                className="cu-input"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setActiveField("to");
                  setError("");
                }}
                onFocus={() => setActiveField("to")}
                placeholder="Destination"
                style={{ flex: 1 }}
              />
              <MicButton field="to" />
            </div>
            {activeField === "to" && to && filteredTo.length > 0 && (
              <div
                style={{
                  marginLeft: "1.625rem",
                  marginTop: "0.375rem",
                  background: "var(--bg-card)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--r-md)",
                  overflow: "hidden",
                  zIndex: 10,
                }}
              >
                {filteredTo.slice(0, 6).map((loc) => (
                  <button
                    key={loc.name}
                    type="button"
                    onClick={() => {
                      setTo(loc.name);
                      setActiveField(null);
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "0.75rem 1rem",
                      background: "none",
                      border: "none",
                      borderBottom: "1px solid var(--border)",
                      cursor: "pointer",
                      fontFamily: "var(--font-body)",
                    }}
                  >
                    <p
                      style={{
                        fontSize: "0.875rem",
                        fontWeight: 500,
                        color: "var(--text-1)",
                      }}
                    >
                      {loc.name}
                    </p>
                    {loc.description && (
                      <p
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--text-3)",
                          marginTop: "0.125rem",
                        }}
                      >
                        {loc.description}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {error && (
          <p className="cu-error" style={{ marginBottom: "1rem" }}>
            {error}{" "}
            {error.includes("load") && (
              <button
                onClick={fetchLocations}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--accent)",
                  cursor: "pointer",
                  fontFamily: "var(--font-body)",
                  fontSize: "0.8125rem",
                  textDecoration: "underline",
                }}
              >
                Retry
              </button>
            )}
          </p>
        )}

        {/* CTA */}
        <button
          className="cu-btn-primary"
          onClick={handleNavigate}
          disabled={!from || !to || loading}
          style={{
            marginTop: "0.5rem",
            opacity: !from || !to || loading ? 0.5 : 1,
          }}
        >
          {loading ? "Loading…" : "Start navigation →"}
        </button>
      </div>
    </div>
  );
}