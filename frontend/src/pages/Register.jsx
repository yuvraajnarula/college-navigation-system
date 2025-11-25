import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import MobileWrapper from "../components/MobileWrapper";
import { useAuth } from "../context/AuthContext";

function RegisterForm() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    full_name: "",
    role: "student"
  });

  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    // Validation
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match");
      setIsLoading(false);
      return;
    }

    if (form.password.length < 6) {
      setError("Password must be at least 6 characters long");
      setIsLoading(false);
      return;
    }

    try {
      await register({
        email: form.email,
        password: form.password,
        full_name: form.full_name,
        role: form.role
      });
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Registration failed");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="w-full h-full bg-gradient-to-b from-blue-900 to-blue-700 text-white p-6 flex flex-col justify-between">

      <div className="mt-8">
        <h1 className="text-3xl font-bold text-center">Create Account</h1>
        <p className="text-center mt-2 text-white/80">
          Join campus navigation system
        </p>
      </div>

      <form className="flex flex-col gap-4 mt-6" onSubmit={handleSubmit}>
        <input
          name="full_name"
          placeholder="Full Name"
          value={form.full_name}
          onChange={handleChange}
          className="p-3 rounded-lg bg-white/20 placeholder-white/70"
          required
        />

        <input
          name="email"
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={handleChange}
          className="p-3 rounded-lg bg-white/20 placeholder-white/70"
          required
        />

        <select
          name="role"
          value={form.role}
          onChange={handleChange}
          className="p-3 rounded-lg bg-white/20 placeholder-white/70"
        >
          <option value="student">Student</option>
          <option value="staff">Staff</option>
          <option value="faculty">Faculty</option>
          <option value="hosteller">Hosteller</option>
          <option value="visitor">Visitor</option>
        </select>

        <input
          name="password"
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={handleChange}
          className="p-3 rounded-lg bg-white/20 placeholder-white/70"
          required
        />

        <input
          name="confirmPassword"
          type="password"
          placeholder="Confirm Password"
          value={form.confirmPassword}
          onChange={handleChange}
          className="p-3 rounded-lg bg-white/20 placeholder-white/70"
          required
        />

        {error && (
          <p className="text-red-300 text-center text-sm">{error}</p>
        )}

        <button 
          type="submit"
          disabled={isLoading}
          className={`bg-white text-blue-700 font-semibold py-3 rounded-xl ${
            isLoading ? "opacity-50 cursor-not-allowed" : ""
          }`}
        >
          {isLoading ? "Creating Account..." : "Create Account"}
        </button>
      </form>

      <div className="text-center mb-6">
        <p className="text-white/60 text-sm mb-2">
          Already have an account?{" "}
          <Link 
            to="/login" 
            className="text-white font-semibold hover:underline"
          >
            Login here
          </Link>
        </p>
        <div className="text-center text-xs text-white/40">
          Christ University • Kengeri Campus
        </div>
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