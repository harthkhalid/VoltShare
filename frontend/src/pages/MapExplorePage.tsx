import { useEffect, useMemo, useState } from "react";
import { CircleF, GoogleMap, InfoWindowF, MarkerF, useJsApiLoader } from "@react-google-maps/api";
import { fetchStats, searchChargers } from "../api";
import { getSocket } from "../socket";
import type { Charger, Stats } from "../types";

const AUSTIN = { lat: 30.2672, lng: -97.7431 };
const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

export default function MapExplorePage() {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: KEY ?? "",
    libraries: useMemo(() => ["places"] as ("places")[], []),
  });
  const [center, setCenter] = useState(AUSTIN);
  const [radiusKm, setRadiusKm] = useState(12);
  const [minKw, setMinKw] = useState(0);
  const [maxPrice, setMaxPrice] = useState(0);
  const [connector, setConnector] = useState("");
  const [chargers, setChargers] = useState<Charger[]>([]);
  const [selected, setSelected] = useState<Charger | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  async function runSearch(lat = center.lat, lng = center.lng) {
    setError("");
    try {
      const res = await searchChargers({
        lat, lng, radiusKm,
        ...(minKw ? { minKw } : {}),
        ...(maxPrice ? { maxPriceKwh: maxPrice } : {}),
        ...(connector ? { connector } : {}),
      });
      setChargers(res.chargers);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Search failed");
    }
  }

  useEffect(() => {
    fetchStats().then(setStats).catch(() => {});
    runSearch();
    const s = getSocket();
    const onUpdate = (c: Charger) => {
      setChargers((prev) => {
        const i = prev.findIndex((x) => x.id === c.id);
        if (i === -1) return prev;
        const next = [...prev];
        next[i] = { ...next[i], liveStatus: c.liveStatus };
        return next;
      });
    };
    s.on("charger:updated", onUpdate);
    return () => { s.off("charger:updated", onUpdate); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function useMyLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      setCenter({ lat, lng });
      runSearch(lat, lng);
    });
  }

  return (
    <div className="page">
      <h1>Find a charger</h1>
      <p style={{ color: "#94a3b8" }}>
        Real-time availability + location discovery via Google Maps.{" "}
        {stats && (
          <span>
            Beta: <b style={{ color: "#f8fafc" }}>${stats.volumeDollars.toLocaleString()}+</b> processed ·{" "}
            <b style={{ color: "#f8fafc" }}>{stats.activeUsers}</b> users ·{" "}
            <b style={{ color: "#f8fafc" }}>{stats.chargers}</b> chargers
          </span>
        )}
      </p>

      <div className="card" style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "end" }}>
        <div className="field" style={{ minWidth: 120 }}>
          <label>Radius (km)</label>
          <input type="number" value={radiusKm} min={1} max={100} onChange={(e) => setRadiusKm(Number(e.target.value))} />
        </div>
        <div className="field" style={{ minWidth: 120 }}>
          <label>Min kW</label>
          <input type="number" value={minKw} min={0} onChange={(e) => setMinKw(Number(e.target.value))} />
        </div>
        <div className="field" style={{ minWidth: 140 }}>
          <label>Max $/kWh (0 = any)</label>
          <input type="number" step="0.01" value={maxPrice} min={0} onChange={(e) => setMaxPrice(Number(e.target.value))} />
        </div>
        <div className="field" style={{ minWidth: 140 }}>
          <label>Connector</label>
          <select value={connector} onChange={(e) => setConnector(e.target.value)}>
            <option value="">Any</option>
            <option>J1772</option>
            <option>CCS</option>
            <option>NACS</option>
            <option>Tesla</option>
            <option>Type2</option>
            <option>CHAdeMO</option>
          </select>
        </div>
        <button className="btn" onClick={() => runSearch()}>Search</button>
        <button className="btn secondary" onClick={useMyLocation}>Use my location</button>
      </div>

      {error && <div className="card">Search error: {error}</div>}
      {!KEY && (
        <div className="card">
          Set <code>VITE_GOOGLE_MAPS_API_KEY</code> in <code>.env</code> to enable the live map.
          Charger list still works below.
        </div>
      )}
      {loadError && <div className="card">Google Maps failed to load — check API key.</div>}

      {KEY && isLoaded && (
        <div className="map-wrap">
          <GoogleMap
            mapContainerStyle={{ width: "100%", height: "100%" }}
            center={center}
            zoom={12}
            onClick={(e) => {
              if (e.latLng) {
                const lat = e.latLng.lat();
                const lng = e.latLng.lng();
                setCenter({ lat, lng });
              }
            }}
            options={{ mapTypeControl: false, streetViewControl: false }}
          >
            <CircleF center={center} radius={radiusKm * 1000} options={{ fillOpacity: 0.06, strokeOpacity: 0.4 }} />
            {chargers.map((c) => (
              <MarkerF
                key={c.id}
                position={{ lat: c.latitude, lng: c.longitude }}
                onClick={() => setSelected(c)}
                icon={
                  c.liveStatus === "available" && !c.occupiedNow
                    ? undefined
                    : {
                        path: google.maps.SymbolPath.CIRCLE,
                        scale: 9,
                        fillColor: c.liveStatus === "offline" ? "#ef4444" : "#f59e0b",
                        fillOpacity: 1,
                        strokeWeight: 2,
                        strokeColor: "#fff",
                      }
                }
              />
            ))}
            {selected && (
              <InfoWindowF position={{ lat: selected.latitude, lng: selected.longitude }} onCloseClick={() => setSelected(null)}>
                <div style={{ color: "#0f172a", minWidth: 220 }}>
                  <b>{selected.name}</b>
                  <div>{selected.kwSpeed} kW · {selected.connectorType} · ${selected.priceKwh}/kWh</div>
                  <div>{selected.address} {selected.city}</div>
                  <div>Status: {selected.occupiedNow ? "occupied (booked now)" : selected.liveStatus} · ★ {selected.avgRating ?? "new"}</div>
                  <a href={`/book?charger=${selected.id}`}>Book this charger →</a>
                </div>
              </InfoWindowF>
            )}
          </GoogleMap>
        </div>
      )}

      <h2 style={{ marginTop: "1.5rem" }}>{chargers.length} chargers within {radiusKm} km</h2>
      <div className="charger-list">
        {chargers.map((c) => (
          <div key={c.id} className="card">
            <b>{c.name}</b>
            <div style={{ color: "#94a3b8", fontSize: "0.9rem" }}>
              {c.kwSpeed} kW · {c.connectorType} · ${c.priceKwh}/kWh · {c.distanceKm?.toFixed(1)} km
            </div>
            <div style={{ fontSize: "0.9rem" }}>{c.address} {c.city}</div>
            <div style={{ margin: "0.4rem 0" }}>
              <span className={`badge ${c.liveStatus === "available" && !c.occupiedNow ? "green" : c.liveStatus === "offline" ? "red" : "yellow"}`}>
                {c.occupiedNow ? "occupied now" : c.liveStatus}
              </span>{" "}
              <span style={{ fontSize: "0.85rem" }}>★ {c.avgRating ?? "new"} ({c.ratingCount})</span>
            </div>
            <a className="btn" href={`/book?charger=${c.id}`}>Book</a>
          </div>
        ))}
      </div>
    </div>
  );
}
