import { useEffect, useRef, useState } from "react";


import api from "../api"; 
import "./theme.css";

export default function SearchModal({ isOpen, qrSource, onClose, onNavigate }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeField, setActiveField] = useState(null);
  const overlayRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setFrom(qrSource || "");
      setTo("");
      setError("");
      setActiveField(qrSource ? "to" : "from");
      fetchLocations();
    }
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