import { useNavigate } from "react-router-dom";
import { useRole } from "../context/RoleContext";

export default function Landing() {
  const { setRole } = useRole();
  const navigate = useNavigate();

  const chooseRole = (selectedRole) => {
    setRole(selectedRole);
    navigate("/login");
  };

  return (
    <div className="w-screen h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-6 flex flex-col justify-between">

      <div className="flex flex-col items-center mt-20">
        <h1 className="text-3xl font-extrabold text-center leading-tight">
          Welcome to<br />Christ University
        </h1>
        <p className="text-sm opacity-90 mt-2 text-center">Kengeri Campus</p>
      </div>

      <div className="flex flex-col gap-3 mb-16">
        <button
          onClick={() => chooseRole("visitor")}
          className="bg-white text-blue-700 font-semibold py-3 rounded-xl"
        >
          Are you a visitor?
        </button>

        <button
          onClick={() => chooseRole("student")}
          className="bg-blue-800 border border-blue-300 py-3 rounded-xl"
        >
          I am a student
        </button>

        <button
          onClick={() => chooseRole("faculty")}
          className="bg-transparent border border-white py-3 rounded-xl"
        >
          I am faculty/staff
        </button>
      </div>

    </div>
  );
}
