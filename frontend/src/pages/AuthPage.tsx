import { useEffect, useState } from "react";
import { fetchMe, login, register } from "../api";
import type { User } from "../types";

export default function AuthPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [isHost, setIsHost] = useState(true);
  const [me, setMe] = useState<User | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetchMe().then(setMe).catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      if (mode === "login") {
        const r = await login(email, password);
        setMe(r.user);
        setMsg(`Welcome back, ${r.user.fullName || r.user.email}`);
      } else {
        const r = await register({ email, password, fullName, isHost });
        setMe(r.user);
        setMsg(`Account created — ${r.user.isHost ? "host + driver" : "driver"}`);
      }
    } catch (err: unknown) {
      const m = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setMsg(m || "Auth failed");
    }
  }

  function logout() {
    localStorage.removeItem("voltshare_token");
    setMe(null);
  }

  return (
    <div className="page">
      <h1>Account</h1>
      {me ? (
        <div className="card">
          <p><b>{me.fullName}</b> · {me.email}</p>
          <p style={{ color: "#94a3b8" }}>
            {me.isHost ? "Host" : ""} {me.isHost && me.isDriver ? "+ " : ""} {me.isDriver ? "Driver" : ""}
            {me.isAdmin ? " · Admin" : ""}
          </p>
          <button className="btn secondary" onClick={logout}>Log out</button>
        </div>
      ) : (
        <form className="card" onSubmit={submit}>
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
            <button type="button" className={`btn ${mode === "login" ? "" : "secondary"}`} onClick={() => setMode("login")}>Log in</button>
            <button type="button" className={`btn ${mode === "register" ? "" : "secondary"}`} onClick={() => setMode("register")}>Register</button>
          </div>
          {mode === "register" && (
            <div className="field"><label>Full name</label><input value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
          )}
          <div className="field"><label>Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div className="field"><label>Password (8+ chars)</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} /></div>
          {mode === "register" && (
            <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.75rem" }}>
              <input type="checkbox" checked={isHost} onChange={(e) => setIsHost(e.target.checked)} /> I want to host my charger
            </label>
          )}
          <button className="btn" type="submit">{mode === "login" ? "Log in" : "Create account"}</button>
          {msg && <p>{msg}</p>}
          <p style={{ color: "#94a3b8", fontSize: "0.85rem" }}>
            Demo: <code>admin@voltshare.local / admin123</code> · <code>host1@demo.voltshare / demo12345</code> ·{" "}
            <code>driver1@demo.voltshare / demo12345</code> (after seed)
          </p>
        </form>
      )}
    </div>
  );
}
