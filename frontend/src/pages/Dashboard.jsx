import { useState } from "react";
import { useNavigate } from "react-router-dom";
import MobileWrapper from "../components/MobileWrapper";
import SearchModal from "../components/SearchModal";
import { useRole } from "../context/RoleContext";
function DashboardCon() {
    const [openSearch, setOpenSearch] = useState(false);
    const navigate  = useNavigate();
    const { role } = useRole();
    const handleNavigate = (from, to) => {
        navigate("/navigation", { state: { from, to } });
    };

    return (
        <div className="w-screen min-h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-5">
            <div className="bg-white/10 border border-white/20 backdrop-blur-lg rounded-2xl p-5 mt-3 shadow-lg">

                <h1 className="text-2xl font-extrabold leading-tight capitalize">
                    {role === "visitor"
                        ? "Welcome Visitor 👋"
                        : role === "student"
                            ? "Welcome Student 👋"
                            : "Welcome Faculty 👋"}
                </h1>

                <p className="text-white/50 text-xs mt-1">
                    Christ University • Kengeri Campus
                </p>
            </div>
            <button
                onClick={() => setOpenSearch(true)}
                className="mt-6 w-full bg-white text-blue-700 font-semibold py-3 rounded-xl shadow active:scale-95 transition"
            >
                Search Route
            </button>

            <div className="bg-white/10 border border-white/20 backdrop-blur-xl rounded-2xl p-4 mt-6 shadow-lg">
                <h2 className="text-lg font-semibold">Your Location</h2>
                <p className="text-white/60 text-sm mb-3">
                    Finding places around campus
                </p>

                <div
                    id="map"
                    className="w-full h-60 rounded-xl bg-white/5 border border-white/20 flex items-center justify-center text-white/50 text-sm"
                >
                    MapMyIndia will load here
                </div>

                <button className="mt-4 w-full bg-white text-blue-700 font-semibold py-3 rounded-xl shadow active:scale-95 transition flex items-center justify-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Refresh Location
                </button>
            </div>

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

            {/* BOTTOM SPACER */}
            <div className="h-8"></div>

            <SearchModal
                isOpen={openSearch}
                onClose={() => setOpenSearch(false)}
                onNavigate={handleNavigate}
            />
        </div>
    );
}

export default function Dashboard() {
    return (
        <>  <MobileWrapper children={
            <DashboardCon />
        } />
        </>
    )
}