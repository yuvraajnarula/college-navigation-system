import { BrowserRouter, Route, Routes } from "react-router-dom";
import MobileWrapper from "./components/MobileWrapper";
import { AuthProvider } from "./context/AuthContext"; // ✔ correct now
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
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/navigation" element={<Navigation />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
