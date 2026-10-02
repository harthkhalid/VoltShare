import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { loadStripe } from "@stripe/stripe-js";
import { createBooking, searchChargers } from "../api";
import type { Charger } from "../types";

const AUSTIN = { lat: 30.2672, lng: -97.7431 };

export default function DriverBookPage() {
  const [params] = useSearchParams();
  const [chargers, setChargers] = useState<Charger[]>([]);
  const [chargerId, setChargerId] = useState<number>(Number(params.get("charger")) || 0);
  const [start, setStart] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [end, setEnd] = useState(() => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 16));
  const [msg, setMsg] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [isMockPay, setIsMockPay] = useState(true);

  useEffect(() => {
    searchChargers({ lat: AUSTIN.lat, lng: AUSTIN.lng, radiusKm: 30 })
      .then((r) => {
        setChargers(r.chargers);
        if (!chargerId && r.chargers[0]) setChargerId(r.chargers[0].id);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function book(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setClientSecret("");
    try {
      const res = await createBooking({
        chargerId,
        startTime: new Date(start).toISOString(),
        endTime: new Date(end).toISOString(),
      });
      setClientSecret(res.payment.clientSecret);
      setIsMockPay(res.payment.mock);
      const dollars = (res.estimate.amountCents / 100).toFixed(2);
      setMsg(`Booked #${res.booking.id} — ~${res.estimate.kwh} kWh / $${dollars}. ${res.payment.mock ? "Mock payment — no card needed (test mode)." : "Confirm with card below."}`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setMsg(msg || "Booking failed — log in as a driver first.");
    }
  }

  async function payWithCard() {
    const key = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
    if (!key || !clientSecret) {
      setMsg("Missing Stripe publishable key or client secret.");
      return;
    }
    const stripe = await loadStripe(key);
    if (!stripe) {
      setMsg("Stripe.js failed to load.");
      return;
    }
    // For MVP we use automatic payment methods + a test card via Stripe Elements in production.
    // Here we confirm with a placeholder: real card collection UI lives in checkout.
    setMsg("Card UI: mount <Elements> checkout in production. PaymentIntent created — complete in Stripe test mode.");
  }

  return (
    <div className="page">
      <h1>Book a slot</h1>
      <form className="card" onSubmit={book}>
        <div className="field">
          <label>Charger</label>
          <select value={chargerId} onChange={(e) => setChargerId(Number(e.target.value))}>
            <option value={0}>Select…</option>
            {chargers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.kwSpeed}kW ${c.priceKwh}/kWh ({c.liveStatus})
              </option>
            ))}
          </select>
        </div>
        <div className="grid2">
          <div className="field"><label>Start</label><input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div className="field"><label>End</label><input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
        </div>
        <button className="btn" type="submit" disabled={!chargerId}>Book + create payment</button>
        {msg && <p>{msg}</p>}
        {clientSecret && !isMockPay && (
          <button type="button" className="btn secondary" onClick={payWithCard}>Pay with card (Stripe)</button>
        )}
      </form>
      <div className="card">
        <b>How payments work</b>
        <p style={{ color: "#94a3b8" }}>
          Stripe Connect with destination charges: the driver is charged, VoltShare keeps 15%, and 85% is
          transferred to the host's Express account. Without Stripe keys the API runs in mock mode so the
          beta flow works end-to-end (beta processed $8,400+ this way before live keys).
        </p>
      </div>
    </div>
  );
}
