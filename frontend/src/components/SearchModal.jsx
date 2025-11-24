import { useState } from "react";

export default function SearchModal({ isOpen, onClose, onNavigate }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const locations = [
    "Main Gate",
    "Library",
    "Block 1",
    "Block 2",
    "Block 3",
    "Central Garden",
    "Auditorium",
    "Canteen",
  ];

  const handleSelectFrom = (loc) => {
    setFrom(loc);
  };

  const handleSelectTo = (loc) => {
    setTo(loc);
  };

  const filteredFrom = locations.filter((loc) =>
    loc.toLowerCase().includes(from.toLowerCase()) && loc !== from
  );
  const filteredTo = locations.filter((loc) =>
    loc.toLowerCase().includes(to.toLowerCase()) && loc !== to
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-5 z-50">
      <div className="bg-white/10 border border-white/20 backdrop-blur-2xl rounded-2xl p-6 w-full max-w-sm shadow-lg">
        <h2 className="text-xl font-semibold text-white mb-1">Search Route</h2>
        <p className="text-white/60 text-sm mb-4">
          Select starting point and destination
        </p>

        <div className="mb-4 relative">
          <label className="text-white/70 text-sm mb-1 block">From</label>
          <input
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            placeholder="Start typing..."
            className="w-full p-3 rounded-xl bg-white/10 text-white placeholder-white/50 focus:bg-white/20 focus:outline-none transition"
          />
          {from && filteredFrom.length > 0 && (
            <div className="absolute top-full left-0 mt-1 w-full max-h-40 overflow-y-auto bg-[#99bfde]/90 backdrop-blur-lg rounded-xl border border-white/20 shadow-lg z-50">
              {filteredFrom.map((loc) => (
                <div
                  key={loc}
                  onClick={() => handleSelectFrom(loc)}
                  className="p-3 text-white hover:bg-white/20 cursor-pointer transition"
                >
                  {loc}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* TO input */}
        <div className="mb-4 relative">
          <label className="text-white/70 text-sm mb-1 block">To</label>
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="Start typing..."
            className="w-full p-3 rounded-xl bg-white/10 text-white placeholder-white/50 focus:bg-white/20 focus:outline-none transition"
          />
          {to && filteredTo.length > 0 && (
            <div className="absolute top-full left-0 mt-1 w-full max-h-40 overflow-y-auto bg-[#99bfde]/90 backdrop-blur-lg rounded-xl border border-white/20 shadow-lg z-50">
              {filteredTo.map((loc) => (
                <div
                  key={loc}
                  onClick={() => handleSelectTo(loc)}
                  className="p-3 text-white hover:bg-white/20 cursor-pointer transition"
                >
                  {loc}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-between mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/20 text-white hover:bg-white/30 transition"
          >
            Cancel
          </button>
          <button
            onClick={() => onNavigate(from, to)}
            disabled={!from || !to}
            className="px-4 py-2 rounded-xl bg-blue-700 text-white disabled:bg-blue-400 hover:bg-blue-600 transition"
          >
            Start Navigation
          </button>
        </div>
      </div>
    </div>
  );
}
