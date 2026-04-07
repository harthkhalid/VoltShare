import { useEffect, useState } from "react";
import { payoutsMine } from "../api";

type Payout = {
  id: number;
  amount: number;
  currency: string;
  status: string;
  period_label: string | null;
  created_at: string;
};

export default function HostEarningsPage() {
  const [rows, setRows] = useState<Payout[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    payoutsMine()
      .then((d) => setRows(d as Payout[]))
      .catch(() => setErr("Could not load payouts (host login required)."));
  }, []);

  return (
    <div className="page">
      <h1>Earnings (mock Stripe Connect)</h1>
      <p style={{ color: "#94a3b8" }}>
        Payout rows mirror a Connect-style transfer id; no real money moves without Stripe keys.
      </p>
      {err && <p style={{ color: "#fca5a5" }}>{err}</p>}
      <div className="card">
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", color: "#94a3b8" }}>
              <th>ID</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Period</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} style={{ borderTop: "1px solid #334155" }}>
                <td>{p.id}</td>
                <td>
                  {p.amount} {p.currency}
                </td>
                <td>{p.status}</td>
                <td>{p.period_label}</td>
                <td>{new Date(p.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && !err && <p>No payouts yet.</p>}
      </div>
    </div>
  );
}
