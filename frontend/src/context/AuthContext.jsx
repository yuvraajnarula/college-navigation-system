import { createContext, useContext, useEffect, useState } from "react";
import { login as apiLogin, logout as apiLogout, me } from "../api";

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchUser() {
      try {
        const data = await me();
        setUser(data);
      } catch {
        setUser(null);
      }
      setLoading(false);
    }

    fetchUser();
  }, []);

  async function login(credentials) {
    const response = await apiLogin(credentials);

    if (response?.user) {
      setUser(response.user);
    }
    console.log("Login response:", response);


    return response;
  }

  async function logout() {
    await apiLogout();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, role: user?.role, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
 