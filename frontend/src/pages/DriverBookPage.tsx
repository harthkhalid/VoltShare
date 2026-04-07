import { useEffect, useState } from "react";
import { createBooking, searchChargers } from "../api";
import type { Charger } from "../types";

export default function DriverBookPage() {
  const [chargers, setChargers] = useState<Charger[]>([]);
  const [chargerId, setChargerId] = useState<number | "">("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void searchChargers({ latitude: 30.2672, longitude: -97.7431, radius_km: 25 }).then(setChargers).catch(() => setChargers([]));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (chargerId === "") return;
    try {
      const b = await createBooking({
        charger_id: chargerId,
        start_time: new Date(start).toISOString(),
        end_time: new Date(end).toISOString(),
      });
      setMsg(`Booking #${b.id} confirmed.`);
    } catch {
      setMsg("Booking failed — overlap, availability, or auth.");
    }
  }

  return (
    <div className="page" style={{ maxWidth: 640 }}>
      <h1>Book a slot</h1>
      <p style={{ color: "#94a3b8" }}>Pick a nearby charger and a window; the API checks overlaps in real time.</p>
      {msg && <p style={{ color: "#a5f3fc" }}>{msg}</p>}
      <form className="card" onSubmit={submit}>
        <div className="field">
          <label>Charger</label>
          <select value={chargerId} onChange={(e) => setChargerId(e.target.value === "" ? "" : Number(e.target.value))}>
            <option value="">Select…</option>
            {chargers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.kw_speed} kW — ${c.base_price_kwh.toFixed(2)}/kWh
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Start (local)</label>
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
        </div>
        <div className="field">
          <label>End (local)</label>
          <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required />
        </div>
        <button className="btn" type="submit">
          Request booking
        </button>
      </form>
    </div>
  );
}
