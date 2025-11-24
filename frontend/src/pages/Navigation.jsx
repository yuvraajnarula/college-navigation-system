import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { findPath } from "../api";
import MobileWrapper from "../components/MobileWrapper";
import { useAuth } from "../context/AuthContext";

function NavigationC() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { user, role, loading } = useAuth();

  const [pathResult, setPathResult] = useState(null);
  const [error, setError] = useState(null);

  const from = state?.from;
  const to = state?.to;

  // Redirect if NOT logged in
  useEffect(() => {
    if (!loading && !user) {
      navigate("/login");
    }
  }, [loading, user, navigate]);

  // Automatically fetch path if locations exist
  useEffect(() => {
    async function fetchPath() {
      if (!from || !to) return;

      try {
        setError(null);
        const data = await findPath(from, to, role || "visitor");
        setPathResult(data);
      } catch (err) {
        setError("Path not available for your role or destination.");
      }
    }

    fetchPath();
  }, [from, to, role]);

  return (
    <div className="w-screen min-h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-5">
      
      <div className="bg-white/10 border border-white/20 backdrop-blur-lg rounded-2xl p-5 shadow-lg mb-6">
        <h1 className="text-2xl font-extrabold mb-1">Navigation</h1>
        <p className="text-white/60 text-sm">
          {from && to ? `Routing from ${from} → ${to}` : "Select your route"}
        </p>
      </div>

      {/* Route summary */}
      <div className="flex flex-col gap-4 mb-6">
        {from && (
          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h2 className="font-semibold text-lg">From</h2>
            <p className="text-white/70">{from}</p>
          </div>
        )}
        {to && (
          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h2 className="font-semibold text-lg">To</h2>
            <p className="text-white/70">{to}</p>
          </div>
        )}
      </div>

      {/* Map / path results */}
      <div
        id="nav-map"
        className="w-full h-72 bg-white/5 border border-white/20 rounded-2xl flex items-center justify-center text-white/50 text-sm shadow p-4"
      >
        {!from || !to
          ? "Select a route first."
          : error
          ? <span className="text-red-400">{error}</span>
          : pathResult
          ? JSON.stringify(pathResult, null, 2) // Placeholder until map integration
          : "Loading route..."}
      </div>

      <div className="h-8"></div>
    </div>
  );
}

export default function Navigation() {
  return <MobileWrapper><NavigationC /></MobileWrapper>;
}
