import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import MobileWrapper from "../components/MobileWrapper";
import { useAuth } from "../context/AuthContext";

function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [error, setError] = useState("");

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    try {
      await login(form);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Login failed");
    }
  }

  return (
    <div className="w-full h-full bg-gradient-to-b from-blue-900 to-blue-700 text-white p-6 flex flex-col justify-between">

      <div className="mt-12">
        <h1 className="text-3xl font-bold text-center">Login</h1>
        <p className="text-center mt-2 text-white/80">
          Access your campus navigation
        </p>
      </div>

      <form className="flex flex-col gap-4 mt-8" onSubmit={handleSubmit}>
        <input
          name="email"
          placeholder="Email"
          value={form.email}
          onChange={handleChange}
          className="p-3 rounded-lg bg-white/20 placeholder-white/70"
        />

        <input
          name="password"
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={handleChange}
          className="p-3 rounded-lg bg-white/20 placeholder-white/70"
        />

        {error && (
          <p className="text-red-300 text-center text-sm">{error}</p>
        )}

        <button className="bg-white text-blue-700 font-semibold py-3 rounded-xl">
          Login
        </button>
      </form>

      <div className="text-center mb-6">
        <p className="text-white/60 text-sm mb-2">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="text-white font-semibold hover:underline"
          >
            Register here
          </Link>
        </p>
        <div className="text-center text-xs text-white/40">
          Christ University • Kengeri Campus
        </div>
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
