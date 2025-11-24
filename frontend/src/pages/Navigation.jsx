import { useLocation } from "react-router-dom";
import MobileWrapper from "../components/MobileWrapper";

function NavigationC() {
  const { state } = useLocation();
  const { from, to } = state || {};

  return (
    <div className="w-screen min-h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-5">

      <div className="bg-white/10 border border-white/20 backdrop-blur-lg rounded-2xl p-5 shadow-lg mb-6">
        <h1 className="text-2xl font-extrabold mb-1">Navigation</h1>
        <p className="text-white/60 text-sm">
          {from && to ? `Routing from ${from} to ${to}` : "Select your route"}
        </p>
      </div>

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

      <div
        id="nav-map"
        className="w-full h-72 bg-white/5 border border-white/20 rounded-2xl flex items-center justify-center text-white/50 text-sm shadow"
      >
        Map + routes will be shown here
      </div>

      <div className="h-8"></div>
    </div>
  );
}

export default function Navigation() {
    return <MobileWrapper children={<NavigationC />} />;
}