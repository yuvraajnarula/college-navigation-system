import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import MobileWrapper from "../components/MobileWrapper";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
// import "./theme.css";

function LoginForm() {
  const { login } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await login(form);

      if (response.user.role === "admin") {
        navigate("/admin");
      } else {
        const redirectTo =
          (location.state?.from?.pathname || "/dashboard") +
          (location.state?.from?.search || "");

        navigate(redirectTo);
      }
    } catch (err) {
      setError(
        err.response?.data?.detail || "Invalid credentials. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="cu-page" style={{ padding: "1.5rem" }}>
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "2.5rem",
        }}
      >
        <button
          onClick={() => navigate("/")}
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

      <div style={{ marginBottom: "2rem" }}>
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "2rem",
            fontWeight: 800,
            letterSpacing: "-0.02em",
            color: "var(--text-1)",
            marginBottom: "0.375rem",
          }}
        >
          Welcome back
        </h1>
        <p style={{ fontSize: "0.9375rem", color: "var(--text-2)" }}>
          Sign in to your campus account
        </p>
      </div>

      {/* Form */}
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
      >
        <div>
          <label className="cu-label">Email address</label>
          <input
            className="cu-input"
            name="email"
            type="email"
            placeholder="you@christuniversity.in"
            value={form.email}
            onChange={handleChange}
            required
          />
        </div>

        <div>
          <label className="cu-label">Password</label>
          <input
            className="cu-input"
            name="password"
            type="password"
            placeholder="Enter your password"
            value={form.password}
            onChange={handleChange}
            required
          />
        </div>

        {error && <p className="cu-error">{error}</p>}

        <button
          className="cu-btn-primary"
          type="submit"
          disabled={loading}
          style={{ marginTop: "0.5rem", opacity: loading ? 0.7 : 1 }}
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div
        style={{ marginTop: "auto", paddingTop: "2rem", textAlign: "center" }}
      >
        <p style={{ fontSize: "0.875rem", color: "var(--text-2)" }}>
          Don't have an account?{" "}
          <Link
            to="/register"
            style={{
              color: "var(--accent)",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Register
          </Link>
        </p>
        <p
          style={{
            fontSize: "0.75rem",
            color: "var(--text-3)",
            marginTop: "1.5rem",
          }}
        >
          Christ University · Kengeri Campus
        </p>
      </div>
    </div>
  );
}

export default function Login() {
  return (
    <MobileWrapper>
      <LoginForm />
    </MobileWrapper>
  );
}
