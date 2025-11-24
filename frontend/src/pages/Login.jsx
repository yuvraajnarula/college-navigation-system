import MobileWrapper from "../components/MobileWrapper";
import { useRole } from "../context/RoleContext";

function LoginForm() {
  const { role } = useRole();

  return (
    <div className="w-screen h-screen bg-gradient-to-b from-blue-900 to-blue-700 text-white p-6 flex flex-col justify-between">

      <div className="mt-12">
        <h1 className="text-3xl font-bold text-center">Login</h1>
        <p className="text-center mt-2 text-white/80 capitalize">
          {role || "Choose a role first"}
        </p>
      </div>

      <form className="flex flex-col gap-4 mt-8">

        {(role === "student" || role === "faculty") && (
          <>
            <input placeholder="Full Name"
              className="p-3 rounded-lg bg-white/20 placeholder-white/70" />
            <input placeholder={`${role === "student" ? "Student" : "Faculty"} ID Number`}
              className="p-3 rounded-lg bg-white/20 placeholder-white/70" />
          </>
        )}

        <input placeholder="Email"
          className="p-3 rounded-lg bg-white/20 placeholder-white/70" />

        <input placeholder="Phone Number"
          className="p-3 rounded-lg bg-white/20 placeholder-white/70" />

        {/* {(role === "student" || role === "faculty") && (
          <input type="password" placeholder="Password"
            className="p-3 rounded-lg bg-white/20 placeholder-white/70" />
        )} */}

        <button className="bg-white text-blue-700 font-semibold py-3 rounded-xl">
          Login
        </button>
      </form>

      <div className="text-center text-sm text-white/60 mb-6">
        Christ University • Kengeri Campus
      </div>
    </div>
  );
}

export default function Login() {
    return (
        <>
            <MobileWrapper children={<LoginForm />} />
        </>
    )
}