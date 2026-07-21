import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import MobileWrapper from "../components/MobileWrapper";
// import "./theme.css";

function LandingContent() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { theme, toggle } = useTheme();
  const { login } = useAuth();
  const [loading_, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleGuestLogin() {
    setLoading(true);
    setError("");

    try {
      const response = await login();

      if (response.user.role === "admin") {
        navigate("/admin");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to start guest session. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (!loading && user) navigate("/dashboard");
  }, [loading, user, navigate]);

  return (
    <div className="cu-page" style={{ padding: "1.5rem 1.5rem 2.5rem" }}>

      {/* Top bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{
          fontFamily: "var(--font-body)",
          fontSize: "0.75rem",
          fontWeight: 600,
          letterSpacing: "0.08em",
          color: "var(--text-3)",
          textTransform: "uppercase",
        }}>
          Christ University
        </span>
        <button className="theme-toggle" onClick={toggle} aria-label="Toggle theme">
          {theme === "light"
            ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
          }
        </button>
      </div>

      {/* Hero */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", paddingTop: "3rem" }}>
        {/* Campus badge */}
        <div style={{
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
          width: "fit-content",
        }}>
          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor"><circle cx="5" cy="5" r="5"/></svg>
          Kengeri Campus
        </div>

        <h1 style={{
          fontFamily: "var(--font-display)",
          fontSize: "2.625rem",
          fontWeight: 800,
          lineHeight: 1.1,
          color: "var(--text-1)",
          marginBottom: "1rem",
        }}>
          Navigate<br />campus with<br />ease.
        </h1>

        <p style={{
          fontSize: "1rem",
          color: "var(--text-2)",
          lineHeight: 1.6,
          marginBottom: "2.5rem",
          maxWidth: "26ch",
        }}>
          Find classrooms, facilities, and shortcuts instantly.
        </p>
        {error && <p className="cu-error">{error}</p>}

        {/* Stats row */}
        <div style={{ display: "flex", gap: "1.5rem", marginBottom: "3rem" }}>
          {[["50+", "Locations"], ["3", "Shortcuts"], ["Live", "GPS"]].map(([val, label]) => (
            <div key={label}>
              <div style={{ fontFamily: "var(--font-display)", fontSize: "1.375rem", fontWeight: 700, color: "var(--text-1)" }}>{val}</div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-3)", marginTop: "0.125rem" }}>{label}</div>
            </div>
          ))}
        </div>
      </div>
      
      {/* CTA */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <button className="cu-btn-primary" onClick={() => navigate("/login")}>
          Get started
        </button>
        <button
          className="cu-btn-ghost"
          style={{ width: "100%" }}
          onClick={handleGuestLogin}
          disabled={loading_}
        >
          Continue as guest
        </button>
      </div>

    </div>
  );
}

export default function Landing() {
  return (
    <MobileWrapper>
      <LandingContent />
    </MobileWrapper>
  );
}
