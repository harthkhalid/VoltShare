import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import AdminPage from "./pages/AdminPage";
import AuthPage from "./pages/AuthPage";
import DriverBookPage from "./pages/DriverBookPage";
import HostOnboardingPage from "./pages/HostOnboardingPage";
import MapExplorePage from "./pages/MapExplorePage";
import OAuthCallbackPage from "./pages/OAuthCallbackPage";
import SessionPage from "./pages/SessionPage";
import HostEarningsPage from "./pages/HostEarningsPage";

function Nav() {
  return (
    <header className="nav">
      <div style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
        <span className="brand">VoltShare</span>
        <NavLink to="/" className={({ isActive }) => (isActive ? "active" : "")} end>
          Map
        </NavLink>
        <NavLink to="/host" className={({ isActive }) => (isActive ? "active" : "")}>
          Host
        </NavLink>
        <NavLink to="/book" className={({ isActive }) => (isActive ? "active" : "")}>
          Book
        </NavLink>
        <NavLink to="/sessions" className={({ isActive }) => (isActive ? "active" : "")}>
          Sessions
        </NavLink>
        <NavLink to="/earnings" className={({ isActive }) => (isActive ? "active" : "")}>
          Earnings
        </NavLink>
        <NavLink to="/admin" className={({ isActive }) => (isActive ? "active" : "")}>
          Admin
        </NavLink>
      </div>
      <NavLink to="/login" className="btn secondary" style={{ color: "#e2e8f0" }}>
        Account
      </NavLink>
    </header>
  );
}

export default function App() {
  return (
    <>
      <Nav />
      <Routes>
        <Route path="/" element={<MapExplorePage />} />
        <Route path="/host" element={<HostOnboardingPage />} />
        <Route path="/book" element={<DriverBookPage />} />
        <Route path="/sessions" element={<SessionPage />} />
        <Route path="/earnings" element={<HostEarningsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
