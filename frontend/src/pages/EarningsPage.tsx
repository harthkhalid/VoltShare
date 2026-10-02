import { useEffect, useState } from "react";
import { connectOnboard, connectStatus, myPayouts } from "../api";

export default function EarningsPage() {
  const [status, setStatus] = useState<{ onboarded: boolean; accountId: string | null; mock: boolean } | null>(null);
  const [payouts, setPayouts] = useState<{ payouts: { id: number; amountCents: number; status: string; createdAt: string; bookingId: number | null }[]; totalCents: number; totalDollars: number } | null>(null);
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      setStatus(await connectStatus());
    } catch { setStatus(null); }
    try {
      setPayouts(await myPayouts());
    } catch { setPayouts(null); }
  }

  useEffect(() => { load(); }, []);

  async function onboard() {
    setMsg("");
    try {
      const r = await connectOnboard();
      if (r.mock) {
        setMsg("Mock Connect onboarding (no Stripe keys) — account linked for demo payouts.");
        load();
      } else if (r.onboardingUrl) {
        window.location.href = r.onboardingUrl;
      }
    } catch {
      setMsg("Onboarding failed — log in as a host first.");
    }
  }

  return (
    <div className="page">
      <h1>Host earnings (Stripe Connect)</h1>
      <div className="stats-row">
        <div className="stat"><b>${payouts?.totalDollars.toFixed(2) ?? "0.00"}</b><span>Total paid out (85% share)</span></div>
        <div className="stat"><b>{payouts?.payouts.length ?? 0}</b><span>Payouts</span></div>
        <div className="stat"><b>{status?.onboarded ? "Linked" : "Not linked"}</b><span>Connect {status?.mock ? "(mock)" : ""}</span></div>
      </div>
      <div className="card">
        <p style={{ color: "#94a3b8" }}>
          Hosts keep 85% of every session. Connect your Stripe Express account to receive real payouts;
          without keys the app runs in mock mode so the full flow is testable.
        </p>
        <button className="btn" onClick={onboard}>
          {status?.onboarded ? "Refresh Connect link" : "Connect with Stripe"}
        </button>
        {msg && <p>{msg}</p>}
        {status?.accountId && <p style={{ fontSize: "0.85rem" }}>Account: {status.accountId}</p>}
      </div>
      <h2>Payouts</h2>
      {payouts?.payouts.map((p) => (
        <div key={p.id} className="card">
          Payout #{p.id} · Booking #{p.bookingId ?? "—"} · ${(p.amountCents / 100).toFixed(2)} ·{" "}
          <span className="badge">{p.status}</span>{" "}
          <span style={{ color: "#94a3b8", fontSize: "0.85rem" }}>{new Date(p.createdAt).toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}
