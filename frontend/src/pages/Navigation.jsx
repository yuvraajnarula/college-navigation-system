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
  const [isLoading, setIsLoading] = useState(false);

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
        setIsLoading(true);
        setError(null);
        setPathResult(null);
        
        const data = await findPath(from, to, role || "visitor");
        
        console.log("Received path data:", data);
        console.log("Data type:", typeof data);
        console.log("Data keys:", data ? Object.keys(data) : 'null');
        
        if (typeof data === 'object' && data !== null) {
          setPathResult(data);
        } else {
          console.error("Unexpected response format:", data);
          setError("Received invalid response from server");
        }
      } catch (err) {
        console.error("Error fetching path:", err);
        setError(err.message || "Path not available for your role or destination.");
        setPathResult(null);
      } finally {
        setIsLoading(false);
      }
    }

    fetchPath();
  }, [from, to, role]);

  // Render helper - completely safe version
  const renderPathResult = () => {
    // Extra safety check
    if (!pathResult) {
      console.log("renderPathResult: pathResult is null");
      return null;
    }

    console.log("renderPathResult called with:", pathResult);

    // Verify it's an object
    if (typeof pathResult !== 'object' || pathResult === null) {
      console.error("renderPathResult: pathResult is not an object", typeof pathResult);
      return (
        <div className="bg-red-500/20 border border-red-500/40 rounded-xl p-4 text-center">
          <p className="text-red-300 font-semibold mb-2">Invalid Response</p>
          <p className="text-white/70 text-sm">Received unexpected data format</p>
        </div>
      );
    }

    // Extract values safely
    const isSuccess = pathResult.success === true;
    const distance = Number(pathResult.distance_m) || 0;
    const pathNodes = Array.isArray(pathResult.path) ? pathResult.path : [];
    const segments = Array.isArray(pathResult.segments) ? pathResult.segments : [];
    const message = pathResult.message ? String(pathResult.message) : '';
    const errorText = pathResult.error ? String(pathResult.error) : '';

    console.log("Extracted values:", { isSuccess, distance, pathNodesLength: pathNodes.length, segmentsLength: segments.length });

    if (isSuccess) {
      return (
        <div className="space-y-4">
          {/* Route Info */}
          <div className="bg-green-500/20 border border-green-500/40 rounded-xl p-4">
            <h3 className="text-green-300 font-bold text-lg mb-2">
              ✓ Route Found
            </h3>
            <p className="text-white/90">
              Distance: <strong>{distance.toFixed(2)}m</strong>
            </p>
            <p className="text-white/90">
              Waypoints: <strong>{pathNodes.length}</strong>
            </p>
            {message && (
              <p className="text-white/70 text-sm mt-2">{message}</p>
            )}
          </div>

          {/* Path Details */}
          {pathNodes.length > 0 && (
            <div className="bg-white/10 rounded-xl p-4 max-h-64 overflow-y-auto">
              <h4 className="text-white font-semibold mb-2">Route Path:</h4>
              <ol className="space-y-2 text-sm">
                {pathNodes.map((node, idx) => {
                  const nodeStr = node ? String(node) : `Node ${idx + 1}`;
                  return (
                    <li key={`node-${idx}`} className="flex items-start gap-2">
                      <span className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs flex-shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-white/80">{nodeStr}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {/* Segments */}
          {segments.length > 0 && (
            <div className="bg-white/10 rounded-xl p-4 max-h-48 overflow-y-auto">
              <h4 className="text-white font-semibold mb-2">Segments:</h4>
              <div className="space-y-2 text-sm">
                {segments.map((seg, idx) => {
                  if (!seg || typeof seg !== 'object') {
                    return null;
                  }
                  
                  const fromNode = seg.from_node ? String(seg.from_node) : 'Unknown';
                  const toNode = seg.to_node ? String(seg.to_node) : 'Unknown';
                  const segDist = Number(seg.distance_m) || 0;
                  
                  return (
                    <div key={`seg-${idx}`} className="flex justify-between items-center border-b border-white/10 pb-2">
                      <span className="text-white/80 text-xs">
                        {fromNode} → {toNode}
                      </span>
                      <span className="text-blue-300 font-mono text-xs">
                        {segDist.toFixed(2)}m
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Debug JSON */}
          <details className="bg-white/5 rounded-xl p-4 cursor-pointer">
            <summary className="text-white/70 font-semibold cursor-pointer">
              View Raw Data
            </summary>
            <pre className="mt-2 text-xs text-white/60 overflow-auto max-h-64 whitespace-pre-wrap break-words">
              {JSON.stringify(pathResult, null, 2)}
            </pre>
          </details>
        </div>
      );
    } else {
      // Handle failure case
      const errorMsg = errorText || message || "Unable to find a path";
      
      return (
        <div className="bg-red-500/20 border border-red-500/40 rounded-xl p-4 text-center">
          <p className="text-red-300 font-semibold mb-2">
            ✗ No Route Found
          </p>
          <p className="text-white/70 text-sm">{errorMsg}</p>
        </div>
      );
    }
  };

  return (
    <div className="w-screen min-h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-5">
      
      <div className="bg-white/10 border border-white/20 backdrop-blur-lg rounded-2xl p-5 shadow-lg mb-6">
        <h1 className="text-2xl font-extrabold mb-1">Navigation</h1>
        <p className="text-white/60 text-sm">
          {(from && to) ? `Routing from ${from} → ${to}` : "Select your route"}
        </p>
      </div>

      {/* Route summary */}
      <div className="flex flex-col gap-4 mb-6">
        {from && (
          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h2 className="font-semibold text-lg">From</h2>
            <p className="text-white/70">{String(from)}</p>
          </div>
        )}
        {to && (
          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h2 className="font-semibold text-lg">To</h2>
            <p className="text-white/70">{String(to)}</p>
          </div>
        )}
      </div>

      {/* Map / path results */}
      <div
        id="nav-map"
        className="w-full min-h-72 bg-white/5 border border-white/20 rounded-2xl flex flex-col items-start justify-start text-white/50 text-sm shadow p-4"
      >
        {(!from || !to) ? (
          <div className="w-full h-full flex items-center justify-center">
            <span>Select a route first.</span>
          </div>
        ) : error ? (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-red-400">{String(error)}</span>
          </div>
        ) : isLoading ? (
          <div className="w-full h-full flex items-center justify-center">
            <span>Loading route...</span>
          </div>
        ) : pathResult ? (
          <div className="w-full">
            {renderPathResult()}
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span>No route data available.</span>
          </div>
        )}
      </div>

      <div className="h-8"></div>
    </div>
  );
}

export default function Navigation() {
  return <MobileWrapper><NavigationC /></MobileWrapper>;
}