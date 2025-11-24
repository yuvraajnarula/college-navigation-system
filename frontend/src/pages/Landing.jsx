import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Landing() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  // If already logged in → skip landing and go to dashboard
  useEffect(() => {
    if (!loading && user) {
      navigate("/dashboard");
    }
  }, [loading, user, navigate]);

  const goToLogin = () => navigate("/login");

  return (
    <div className="w-screen h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-6 flex flex-col justify-between">

      <div className="flex flex-col items-center mt-20">
        <h1 className="text-3xl font-extrabold text-center leading-tight">
          Welcome to<br />Christ University
        </h1>
        <p className="text-sm opacity-90 mt-2 text-center">Kengeri Campus</p>
      </div>

      <div className="flex flex-col gap-4 mb-20">
        <button
          onClick={goToLogin}
          className="bg-white text-blue-700 font-semibold py-3 rounded-xl shadow active:scale-95 transition"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
