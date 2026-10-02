import { useEffect, useState } from "react";
import { cancelBooking, completeBooking, myBookings, myPayments, postReview, startBooking } from "../api";
import { getSocket, joinBooking } from "../socket";
import type { Booking, Payment } from "../types";

export default function SessionsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [msg, setMsg] = useState("");
  const [reviewFor, setReviewFor] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  async function load() {
    try {
      setBookings(await myBookings("all"));
    } catch { setBookings([]); }
    try {
      setPayments(await myPayments());
    } catch { setPayments([]); }
  }

  useEffect(() => {
    load();
    const s = getSocket();
    const onBooking = (b: Booking) => {
      setBookings((prev) => prev.map((x) => (x.id === b.id ? { ...x, ...b } : x)));
    };
    s.on("booking:updated", onBooking);
    s.on("booking:telemetry", (t: { bookingId: number }) => joinBooking(t.bookingId));
    return () => { s.off("booking:updated", onBooking); };
  }, []);

  async function act(fn: () => Promise<unknown>, label: string) {
    setMsg("");
    try {
      await fn();
      await load();
      setMsg(`${label} ok — live update broadcast.`);
    } catch (e: unknown) {
      const m = (e as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setMsg(m || `${label} failed`);
    }
  }

  return (
    <div className="page">
      <h1>Sessions & bookings</h1>
      <button className="btn secondary" onClick={load}>Refresh</button>
      {msg && <p>{msg}</p>}

      <h2>My bookings (live via Socket.io)</h2>
      {bookings.map((b) => (
        <div key={b.id} className="card">
          <b>#{b.id}</b> {b.charger?.name ?? `Charger ${b.chargerId}`} ·{" "}
          <span className="badge">{b.status}</span>
          <div style={{ fontSize: "0.9rem", color: "#94a3b8" }}>
            {new Date(b.startTime).toLocaleString()} → {new Date(b.endTime).toLocaleString()}
            {b.totalCostCents ? ` · $${(b.totalCostCents / 100).toFixed(2)}` : ""}
          </div>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
            {(b.status === "confirmed" || b.status === "pending") && (
              <button className="btn" onClick={() => act(() => startBooking(b.id), "Session started")}>Start charging</button>
            )}
            {(b.status === "active" || b.status === "confirmed") && (
              <button className="btn" onClick={() => act(() => completeBooking(b.id), "Session completed")}>Complete + payout host</button>
            )}
            {!["completed", "cancelled"].includes(b.status) && (
              <button className="btn secondary" onClick={() => act(() => cancelBooking(b.id), "Booking cancelled")}>Cancel</button>
            )}
            {b.status === "completed" && (
              <button className="btn secondary" onClick={() => setReviewFor(reviewFor === b.id ? null : b.id)}>Review</button>
            )}
          </div>
          {reviewFor === b.id && (
            <form
              style={{ marginTop: "0.5rem" }}
              onSubmit={async (e) => {
                e.preventDefault();
                await act(() => postReview(b.id, rating, comment), "Review saved");
                setReviewFor(null);
              }}
            >
              <div className="field"><label>Rating (1-5)</label>
                <input type="number" min={1} max={5} value={rating} onChange={(e) => setRating(Number(e.target.value))} />
              </div>
              <div className="field"><label>Comment</label><input value={comment} onChange={(e) => setComment(e.target.value)} /></div>
              <button className="btn" type="submit">Submit review</button>
            </form>
          )}
        </div>
      ))}

      <h2>My charges (Stripe)</h2>
      {payments.map((p) => (
        <div key={p.id} className="card">
          Payment #{p.id} · Booking #{p.bookingId} · ${(p.amountCents / 100).toFixed(2)} {p.currency.toUpperCase()} ·{" "}
          <span className="badge">{p.status}</span>
        </div>
      ))}
    </div>
  );
}
