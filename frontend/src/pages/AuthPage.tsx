import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchMe, login, register } from "../api";

export default function AuthPage() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [isHost, setIsHost] = useState(false);
  const [isDriver, setIsDriver] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await login(email, password);
      await fetchMe();
      nav("/");
    } catch {
      setMsg("Login failed");
    }
  }

  async function onRegister(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await register({
        email,
        password,
        full_name: name,
        is_host: isHost,
        is_driver: isDriver,
      });
      await login(email, password);
      nav("/");
    } catch {
      setMsg("Register failed (email taken?)");
    }
  }

  return (
    <div className="page" style={{ maxWidth: 480 }}>
      <h1>Account</h1>
      <p style={{ color: "#94a3b8" }}>Email login. OAuth Google callback lands on /oauth/callback.</p>
      {msg && <p style={{ color: "#fca5a5" }}>{msg}</p>}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Sign in</h2>
        <form onSubmit={onLogin}>
          <div className="field">
            <label>Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div className="field">
            <label>Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="btn" type="submit">
            Login
          </button>
        </form>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Register</h2>
        <form onSubmit={onRegister}>
          <div className="field">
            <label>Full name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label>Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label>Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <label style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <input type="checkbox" checked={isHost} onChange={(e) => setIsHost(e.target.checked)} />
            Host (list a charger)
          </label>
          <label style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <input type="checkbox" checked={isDriver} onChange={(e) => setIsDriver(e.target.checked)} />
            Driver (book chargers)
          </label>
          <button className="btn secondary" type="submit" style={{ marginTop: "0.75rem" }}>
            Create account
          </button>
        </form>
      </div>
    </div>
  );
}
