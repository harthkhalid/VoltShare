import { useEffect, useState } from "react";
import { adminDisputes, adminSessions } from "../api";
import type { Session } from "../types";

export default function AdminPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [disputes, setDisputes] = useState<Record<string, unknown>[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([adminSessions(), adminDisputes()])
      .then(([s, d]) => {
        setSessions(s);
        setDisputes(d as Record<string, unknown>[]);
      })
      .catch(() => setErr("Admin only — log in as admin@voltshare.local"));
  }, []);

  return (
    <div className="page">
      <h1>Admin</h1>
      <p style={{ color: "#94a3b8" }}>Sessions and disputes across the marketplace.</p>
      {err && <p style={{ color: "#fca5a5" }}>{err}</p>}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Sessions</h2>
        <ul style={{ paddingLeft: "1.1rem" }}>
          {sessions.map((s) => (
            <li key={s.id}>
              #{s.id} · {s.status} · {s.energy_kwh} kWh · ${s.cost_accrued.toFixed(2)}
            </li>
          ))}
        </ul>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Disputes / reports</h2>
        <ul style={{ paddingLeft: "1.1rem" }}>
          {disputes.map((d) => (
            <li key={String(d.id)}>
              #{String(d.id)} · {String(d.title)} · {String(d.status)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
