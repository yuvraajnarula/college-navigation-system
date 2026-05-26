import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import MobileWrapper from "../components/MobileWrapper";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
// import "./theme.css";

const ROLES = [
  { value: "student",   label: "Student" },
  { value: "staff",     label: "Staff" },
  { value: "faculty",   label: "Faculty" },
  { value: "hosteller", label: "Hosteller" },
  { value: "visitor",   label: "Visitor" },
];

function RegisterForm() {
  const { register } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: "", email: "", role: "student", password: "", confirmPassword: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirmPassword) { setError("Passwords do not match."); return; }
    if (form.password.length < 6) { setError("Password must be at least 6 characters."); return; }
    setLoading(true);
    try {
      await register({ email: form.email, password: form.password, full_name: form.full_name, role: form.role });
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="cu-page" style={{ padding: "1.5rem 1.5rem 2rem" }}>

      {/* Top bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem" }}>
        <button
          onClick={() => navigate("/")}
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-2)", display: "flex", alignItems: "center", gap: "0.375rem", fontSize: "0.875rem", fontFamily: "var(--font-body)" }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          Back
        </button>
        <button className="theme-toggle" onClick={toggle} aria-label="Toggle theme">
          {theme === "light"
            ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
          }
        </button>
      </div>

      {/* Heading */}
      <div style={{ marginBottom: "1.75rem" }}>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "2rem", fontWeight: 800, letterSpacing: "-0.02em", color: "var(--text-1)", marginBottom: "0.375rem" }}>
          Create account
        </h1>
        <p style={{ fontSize: "0.9375rem", color: "var(--text-2)" }}>
          Join the campus navigation system
        </p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>

        <div>
          <label className="cu-label">Full name</label>
          <input className="cu-input" name="full_name" placeholder="Your full name" value={form.full_name} onChange={handleChange} required />
        </div>

        <div>
          <label className="cu-label">Email address</label>
          <input className="cu-input" name="email" type="email" placeholder="you@christuniversity.in" value={form.email} onChange={handleChange} required />
        </div>

        {/* Role picker — styled chips */}
        <div>
          <label className="cu-label">I am a</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {ROLES.map((r) => (
              <button
                type="button"
                key={r.value}
                onClick={() => setForm({ ...form, role: r.value })}
                style={{
                  padding: "0.4375rem 0.875rem",
                  borderRadius: "var(--r-full)",
                  border: `1px solid ${form.role === r.value ? "var(--accent)" : "var(--border)"}`,
                  background: form.role === r.value ? "var(--badge-bg)" : "var(--bg-subtle)",
                  color: form.role === r.value ? "var(--badge-text)" : "var(--text-2)",
                  fontSize: "0.8125rem",
                  fontWeight: form.role === r.value ? 600 : 400,
                  fontFamily: "var(--font-body)",
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="cu-label">Password</label>
          <input className="cu-input" name="password" type="password" placeholder="Minimum 6 characters" value={form.password} onChange={handleChange} required />
        </div>

        <div>
          <label className="cu-label">Confirm password</label>
          <input className="cu-input" name="confirmPassword" type="password" placeholder="Re-enter your password" value={form.confirmPassword} onChange={handleChange} required />
        </div>

        {error && <p className="cu-error">{error}</p>}

        <button
          className="cu-btn-primary"
          type="submit"
          disabled={loading}
          style={{ marginTop: "0.5rem", opacity: loading ? 0.7 : 1 }}
        >
          {loading ? "Creating account…" : "Create account"}
        </button>
      </form>

      <div style={{ textAlign: "center", paddingTop: "1.5rem" }}>
        <p style={{ fontSize: "0.875rem", color: "var(--text-2)" }}>
          Already have an account?{" "}
          <Link to="/login" style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>
            Sign in
          </Link>
        </p>
      </div>

    </div>
  );
}

export default function Register() {
  return (
    <MobileWrapper>
      <RegisterForm />
    </MobileWrapper>
  );
}