import { useState } from "react";
import { createCharger, suggestPricing } from "../api";

export default function HostOnboardingPage() {
  const [name, setName] = useState("Home wallbox");
  const [kw, setKw] = useState(11);
  const [connector, setConnector] = useState("Type 2");
  const [lat, setLat] = useState(30.2672);
  const [lon, setLon] = useState(-97.7431);
  const [priceKwh, setPriceKwh] = useState(0.29);
  const [priceHr, setPriceHr] = useState(4.5);
  const [ai, setAi] = useState<Record<string, unknown> | null>(null);
  const [chargerId, setChargerId] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const c = await createCharger({
        name,
        charger_type: "wallbox",
        kw_speed: kw,
        connector_type: connector,
        latitude: lat,
        longitude: lon,
        address_line: "123 Demo Lane",
        city: "Austin",
        country: "US",
        base_price_kwh: priceKwh,
        base_price_hour: priceHr,
        availability_schedule: { weekdays: [{ start: "07:00", end: "22:00" }] },
      });
      setChargerId(c.id);
      setMsg(`Charger #${c.id} created.`);
    } catch {
      setMsg("Failed — log in as a host-capable user.");
    }
  }

  async function runAi() {
    if (!chargerId) {
      setMsg("Create a charger first to attach AI pricing.");
      return;
    }
    try {
      const out = await suggestPricing(chargerId);
      setAi(out.recommendation);
      setMsg(`AI source: ${out.source}`);
    } catch {
      setMsg("AI pricing request failed.");
    }
  }

  return (
    <div className="page" style={{ maxWidth: 640 }}>
      <h1>Host onboarding</h1>
      <p style={{ color: "#94a3b8" }}>
        Register your charger, set base kWh/hour pricing, and optionally ask the API for dynamic
        pricing hints (OpenAI when configured; heuristic fallback otherwise).
      </p>
      {msg && <p style={{ color: "#a5f3fc" }}>{msg}</p>}
      <form className="card" onSubmit={submit}>
        <div className="field">
          <label>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label>kW</label>
          <input type="number" value={kw} onChange={(e) => setKw(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Connector</label>
          <input value={connector} onChange={(e) => setConnector(e.target.value)} />
        </div>
        <div className="field">
          <label>Latitude</label>
          <input type="number" step="0.0001" value={lat} onChange={(e) => setLat(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Longitude</label>
          <input type="number" step="0.0001" value={lon} onChange={(e) => setLon(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Base $/kWh</label>
          <input type="number" step="0.01" value={priceKwh} onChange={(e) => setPriceKwh(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Base $/hour idle</label>
          <input type="number" step="0.1" value={priceHr} onChange={(e) => setPriceHr(Number(e.target.value))} />
        </div>
        <button className="btn" type="submit">
          Save charger
        </button>
        <button type="button" className="btn secondary" style={{ marginLeft: "0.5rem" }} onClick={() => void runAi()}>
          AI pricing
        </button>
      </form>
      {ai && (
        <pre className="card" style={{ overflow: "auto" }}>
          {JSON.stringify(ai, null, 2)}
        </pre>
      )}
    </div>
  );
}
