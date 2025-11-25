import { useEffect, useState } from "react";
import api from "../utils/axios.config";

export default function SearchModal({ isOpen, onClose, onNavigate }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Fetch locations from backend when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchLocations();
    }
  }, [isOpen]);

  const fetchLocations = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await api.get("/api/v1/locations/routing-points/");
      setLocations(response.data.points || []);
    } catch (err) {
      setError("Failed to load locations");
      console.error("Error fetching locations:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectFrom = (loc) => {
    setFrom(loc);
  };

  const handleSelectTo = (loc) => {
    setTo(loc);
  };

  // Filter locations based on input
  const filteredFrom = locations.filter((loc) =>
    loc.name.toLowerCase().includes(from.toLowerCase()) && loc.name !== from
  );

  const filteredTo = locations.filter((loc) =>
    loc.name.toLowerCase().includes(to.toLowerCase()) && loc.name !== to
  );

  const handleNavigate = async () => {
    if (!from || !to) {
      setError("Please select both start and destination");
      return;
    }

    try {
      setLoading(true);
      setError("");
      
      // Pass from and to as strings (location names)
      onNavigate(from, to);
      onClose();
    } catch (err) {
      setError("Failed to start navigation");
      console.error("Error starting navigation:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-5 z-50">
      <div className="bg-white/10 border border-white/20 backdrop-blur-2xl rounded-2xl p-6 w-full max-w-sm shadow-lg">
        <h2 className="text-xl font-semibold text-white mb-1">Search Route</h2>
        <p className="text-white/60 text-sm mb-4">
          Select starting point and destination
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500/30 rounded-xl text-red-200 text-sm">
            {error}
            <button
              onClick={fetchLocations}
              className="ml-2 underline hover:text-red-100"
            >
              Retry
            </button>
          </div>
        )}

        {loading && (
          <div className="mb-4 p-3 bg-blue-500/20 border border-blue-500/30 rounded-xl text-blue-200 text-sm text-center">
            Loading locations...
          </div>
        )}

        <div className="mb-4 relative">
          <label className="text-white/70 text-sm mb-1 block">From</label>
          <input
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            placeholder="Start typing location..."
            className="w-full p-3 rounded-xl bg-white/10 text-white placeholder-white/50 focus:bg-white/20 focus:outline-none transition"
          />
          {from && filteredFrom.length > 0 && (
            <div className="absolute top-full left-0 mt-1 w-full max-h-40 overflow-y-auto bg-[#1e3a5f]/95 backdrop-blur-lg rounded-xl border border-white/20 shadow-lg z-50">
              {filteredFrom.map((location) => (
                <div
                  key={location.name}
                  onClick={() => handleSelectFrom(location.name)}
                  className="p-3 text-white hover:bg-white/20 cursor-pointer transition border-b border-white/10 last:border-b-0"
                >
                  <div className="font-medium">{location.name}</div>
                  {location.description && (
                    <div className="text-white/60 text-xs mt-1">
                      {location.description}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mb-4 relative">
          <label className="text-white/70 text-sm mb-1 block">To</label>
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="Start typing location..."
            className="w-full p-3 rounded-xl bg-white/10 text-white placeholder-white/50 focus:bg-white/20 focus:outline-none transition"
          />
          {to && filteredTo.length > 0 && (
            <div className="absolute top-full left-0 mt-1 w-full max-h-40 overflow-y-auto bg-[#1e3a5f]/95 backdrop-blur-lg rounded-xl border border-white/20 shadow-lg z-50">
              {filteredTo.map((location) => (
                <div
                  key={location.name}
                  onClick={() => handleSelectTo(location.name)}
                  className="p-3 text-white hover:bg-white/20 cursor-pointer transition border-b border-white/10 last:border-b-0"
                >
                  <div className="font-medium">{location.name}</div>
                  {location.description && (
                    <div className="text-white/60 text-xs mt-1">
                      {location.description}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="text-xs text-white/50 mb-4">
          {locations.length} locations available
        </div>

        <div className="flex justify-between mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/20 text-white hover:bg-white/30 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleNavigate}
            disabled={!from || !to || loading}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white disabled:bg-blue-400 disabled:cursor-not-allowed hover:bg-blue-500 transition"
          >
            {loading ? "Starting..." : "Start Navigation"}
          </button>
        </div>
      </div>
    </div>
  );
}