import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import MobileWrapper from "../components/MobileWrapper";
import SearchModal from "../components/SearchModal";
import { useAuth } from "../context/AuthContext";

function DashboardCon() {
  const [openSearch, setOpenSearch] = useState(false);
  const navigate = useNavigate();
  const { user, logout, loading } = useAuth();

  const role = user?.role || "visitor";

  // If not logged in → redirect to login
  useEffect(() => {
    if (!loading && !user) {
      navigate("/login");
    }
  }, [loading, user, navigate]);

  if (loading) {
    return (
      <div className="text-white text-center mt-20">
        Checking session...
      </div>
    );
  }

  return (
    <div className="w-screen min-h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-5">
      
      {/* Header */}
      <div className="bg-white/10 border border-white/20 backdrop-blur-lg rounded-2xl p-5 mt-3 shadow-lg flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-extrabold leading-tight capitalize">
            Welcome {user?.full_name || "User"} 👋
          </h1>
          <p className="text-white/50 text-xs mt-1">
            {role.toUpperCase()} • Christ University
          </p>
        </div>

        {/* Logout */}
        <button
          onClick={async () => {
            await logout();
            navigate("/login");
          }}
          className="bg-red-500 px-3 py-1 rounded-lg text-sm font-semibold active:scale-95"
        >
          Logout
        </button>
      </div>

      {/* Search button */}
      <button
        onClick={() => setOpenSearch(true)}
        className="mt-6 w-full bg-white text-blue-700 font-semibold py-3 rounded-xl shadow active:scale-95 transition"
      >
        Search Route
      </button>

      {/* Location section */}
      <div className="bg-white/10 border border-white/20 backdrop-blur-xl rounded-2xl p-4 mt-6 shadow-lg">
        <h2 className="text-lg font-semibold">Your Location</h2>
        <p className="text-white/60 text-sm mb-3">Finding places around campus...</p>

        <div className="w-full h-60 rounded-xl bg-white/5 border border-white/20 flex items-center justify-center text-white/50 text-sm">
          Map will load here
        </div>

        <button className="mt-4 w-full bg-white text-blue-700 font-semibold py-3 rounded-xl shadow active:scale-95 transition flex items-center justify-center gap-2">
          Refresh Location
        </button>
      </div>

      {/* Events */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold mb-3">Events happening now</h2>

        <div className="flex flex-col gap-4">

          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h3 className="text-lg font-semibold">Cultural Fest</h3>
            <p className="text-sm text-white/70">Main Auditorium • 2–6 PM</p>
          </div>

          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h3 className="text-lg font-semibold">Robotics Expo</h3>
            <p className="text-sm text-white/70">Block 3 • Ongoing</p>
          </div>

          <div className="bg-white/10 rounded-xl p-4 border border-white/20 backdrop-blur-md shadow">
            <h3 className="text-lg font-semibold">AI & Ethics Lecture</h3>
            <p className="text-sm text-white/70">Smart Room 102 • 5 PM</p>
          </div>

        </div>
      </div>

      <div className="h-8"></div>

      {/* Modal */}
      <SearchModal
        isOpen={openSearch}
        onClose={() => setOpenSearch(false)}
        onNavigate={(from, to) => navigate("/navigation", { state: { from, to } })}
      />

    </div>
  );
}

export default function Dashboard() {
  return (
    <MobileWrapper>
      <DashboardCon />
    </MobileWrapper>
  );
}
