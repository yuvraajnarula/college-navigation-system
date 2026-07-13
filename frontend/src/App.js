import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import MobileWrapper from "./components/MobileWrapper";
import { AuthProvider } from "./context/AuthContext"; // ✔ correct now
import { ThemeProvider } from "./context/ThemeContext";
import AdminDashboard from "./pages/AdminDashboard";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Navigation from "./pages/Navigation";

function Home() {
  return (
    <MobileWrapper>
      <Landing />
    </MobileWrapper>
  );
}

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/register" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/navigation" element={<Navigation />} />
            <Route path="/admin" element={<AdminDashboard />} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
