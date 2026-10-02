import { useEffect, useState } from "react";
import { createCharger, myChargers, setAvailability } from "../api";
import type { Charger } from "../types";

export default function HostOnboardingPage() {
  const [form, setForm] = useState({
    name: "",
    kwSpeed: 11.5,
    priceKwh: 0.32,
    priceHour: 0,
    latitude: 30.2672,
    longitude: -97.7431,
    address: "",
    city: "Austin",
    connectorType: "J1772",
    chargerType: "level2",
    description: "",
  });
  const [mine, setMine] = useState<Charger[]>([]);
  const [msg, setMsg] = useState("");

  function set(k: string, v: string | number) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      const c = await createCharger(form);
      setMsg(`Listed: ${c.name} (#${c.id}) — live on the map now.`);
      loadMine();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Create failed — are you logged in as a host?");
    }
  }

  async function loadMine() {
    try {
      setMine(await myChargers());
    } catch {
      setMine([]);
    }
  }

  useEffect(() => { loadMine(); }, []);

  return (
    <div className="page">
      <h1>Host onboarding</h1>
      <p style={{ color: "#94a3b8" }}>
        List your home charger. Tip: pick the pin on the Map page, copy lat/lng here — or paste from Google Maps.
      </p>
      <form className="card" onSubmit={submit}>
        <div className="grid2">
          <div className="field"><label>Name</label><input value={form.name} onChange={(e) => set("name", e.target.value)} required minLength={2} /></div>
          <div className="field"><label>Connector</label>
            <select value={form.connectorType} onChange={(e) => set("connectorType", e.target.value)}>
              <option>J1772</option><option>CCS</option><option>NACS</option><option>Tesla</option><option>Type2</option><option>CHAdeMO</option>
            </select>
          </div>
          <div className="field"><label>Speed (kW)</label><input type="number" step="0.1" value={form.kwSpeed} onChange={(e) => set("kwSpeed", Number(e.target.value))} /></div>
          <div className="field"><label>Price $/kWh</label><input type="number" step="0.01" value={form.priceKwh} onChange={(e) => set("priceKwh", Number(e.target.value))} /></div>
          <div className="field"><label>Latitude</label><input type="number" step="0.000001" value={form.latitude} onChange={(e) => set("latitude", Number(e.target.value))} /></div>
          <div className="field"><label>Longitude</label><input type="number" step="0.000001" value={form.longitude} onChange={(e) => set("longitude", Number(e.target.value))} /></div>
          <div className="field"><label>Address</label><input value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="123 E 6th St" /></div>
          <div className="field"><label>City</label><input value={form.city} onChange={(e) => set("city", e.target.value)} /></div>
        </div>
        <div className="field"><label>Description</label><textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} /></div>
        <button className="btn" type="submit">List charger</button>
        {msg && <p>{msg}</p>}
      </form>

      <h2>My chargers</h2>
      <button className="btn secondary" onClick={loadMine}>Refresh</button>
      <div style={{ marginTop: "0.75rem" }} className="charger-list">
        {mine.map((c) => (
          <div key={c.id} className="card">
            <b>{c.name}</b>
            <div style={{ fontSize: "0.9rem", color: "#94a3b8" }}>{c.kwSpeed} kW · ${c.priceKwh}/kWh · {c.liveStatus}</div>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
              {(["available", "busy", "offline"] as const).map((s) => (
                <button key={s} className="btn secondary" disabled={c.liveStatus === s}
                  onClick={async () => { await setAvailability(c.id, s); loadMine(); }}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
