import { useEffect, useMemo, useState } from "react";
import { mySessions, startSession, stopSession, wsSessionUrl, sessionTelemetry } from "../api";
import type { Session } from "../types";

export default function SessionPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [qr, setQr] = useState("");
  const [active, setActive] = useState<Session | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [energy, setEnergy] = useState(12);
  const [cost, setCost] = useState(4.2);
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    try {
      setSessions(await mySessions());
    } catch {
      setSessions([]);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const wsUrl = useMemo(() => (active ? wsSessionUrl(active.id) : ""), [active]);

  useEffect(() => {
    if (!active || !wsUrl) return;
    const ws = new WebSocket(wsUrl);
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data as string);
        setLog((l) => [`${new Date().toISOString()} ${JSON.stringify(data)}`, ...l].slice(0, 30));
        if (data.type === "session_update" && data.session_id === active.id) {
          setActive((prev) =>
            prev
              ? {
                  ...prev,
                  status: data.status,
                  energy_kwh: data.energy_kwh,
                  cost_accrued: data.cost_accrued,
                }
              : prev
          );
        }
      } catch {
        /* ignore */
      }
    };
    ws.onopen = () => ws.send(JSON.stringify({ type: "ping" }));
    return () => ws.close();
  }, [active, wsUrl]);

  async function onStart(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const s = await startSession(qr.trim());
      setActive(s);
      setMsg(`Session #${s.id} started`);
      await refresh();
    } catch {
      setMsg("Start failed — check QR token, window, and driver login.");
    }
  }

  async function onStop() {
    if (!active) return;
    setMsg(null);
    try {
      const s = await stopSession(active.id);
      setActive(s);
      setMsg(`Session ended as ${s.status}`);
      await refresh();
    } catch {
      setMsg("Stop failed");
    }
  }

  async function pushTelemetry() {
    if (!active) return;
    try {
      const s = await sessionTelemetry(active.id, energy, cost);
      setActive(s);
    } catch {
      setMsg("Telemetry failed");
    }
  }

  return (
    <div className="page">
      <h1>Live session</h1>
      <p style={{ color: "#94a3b8" }}>
        Scan or paste the session QR token from your booking confirmation (host can print QR from
        dashboard data). WebSocket pushes live energy/cost updates.
      </p>
      {msg && <p style={{ color: "#a5f3fc" }}>{msg}</p>}
      <form className="card" onSubmit={onStart}>
        <div className="field">
          <label>QR token</label>
          <input value={qr} onChange={(e) => setQr(e.target.value)} placeholder="paste qr_token" />
        </div>
        <button className="btn" type="submit">
          Start charging (driver)
        </button>
      </form>

      {active && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Session #{active.id}</h2>
          <p>
            Status: <strong>{active.status}</strong>
          </p>
          <p>
            Energy: <strong>{active.energy_kwh.toFixed(2)} kWh</strong> · Cost:{" "}
            <strong>${active.cost_accrued.toFixed(2)}</strong>
          </p>
          <div className="field">
            <label>Simulate telemetry</label>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <input type="number" value={energy} onChange={(e) => setEnergy(Number(e.target.value))} />
              <input type="number" step="0.1" value={cost} onChange={(e) => setCost(Number(e.target.value))} />
              <button type="button" className="btn secondary" onClick={() => void pushTelemetry()}>
                Push update
              </button>
              <button type="button" className="btn" onClick={() => void onStop()}>
                Stop session
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Your sessions</h3>
        <button type="button" className="btn secondary" onClick={() => void refresh()}>
          Refresh list
        </button>
        <ul style={{ paddingLeft: "1.1rem" }}>
          {sessions.map((s) => (
            <li key={s.id}>
              #{s.id} · {s.status} · {s.energy_kwh} kWh · ${s.cost_accrued.toFixed(2)}
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>WebSocket log</h3>
        <pre style={{ maxHeight: 220, overflow: "auto", margin: 0, fontSize: 12 }}>
          {log.join("\n") || "Connect by starting a session."}
        </pre>
      </div>
    </div>
  );
}
