import { useCallback, useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { searchChargers } from "../api";
import type { Charger } from "../types";

const DefaultIcon = L.icon({
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

function Locate({ onCenter }: { onCenter: (lat: number, lon: number) => void }) {
  const map = useMap();
  useEffect(() => {
    map.locate().on("locationfound", (e) => {
      map.flyTo(e.latlng, 13);
      onCenter(e.latlng.lat, e.latlng.lng);
    });
  }, [map, onCenter]);
  return null;
}

export default function MapExplorePage() {
  const [center, setCenter] = useState<[number, number]>([30.2672, -97.7431]);
  const [radius, setRadius] = useState(12);
  const [minKw, setMinKw] = useState<number | "">("");
  const [maxPrice, setMaxPrice] = useState<number | "">("");
  const [connector, setConnector] = useState("");
  const [minRating, setMinRating] = useState<number | "">("");
  const [chargers, setChargers] = useState<Charger[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await searchChargers({
        latitude: center[0],
        longitude: center[1],
        radius_km: radius,
        min_kw: minKw === "" ? undefined : minKw,
        max_price_kwh: maxPrice === "" ? undefined : maxPrice,
        connector_type: connector || undefined,
        min_rating: minRating === "" ? undefined : minRating,
      });
      setChargers(data);
    } catch (e: unknown) {
      setError("Could not load chargers. Is the API running?");
      setChargers([]);
    } finally {
      setLoading(false);
    }
  }, [center, radius, minKw, maxPrice, connector, minRating]);

  useEffect(() => {
    void load();
  }, [load]);

  const onCenter = useMemo(
    () => (lat: number, lon: number) => setCenter([lat, lon]),
    []
  );

  const mapsHref = (c: Charger) =>
    `https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`;

  return (
    <div className="page">
      <h1 style={{ marginTop: 0 }}>Nearby chargers</h1>
      <p style={{ color: "#94a3b8", maxWidth: "62ch" }}>
        PostGIS-backed search within a radius, sorted by price and rating. Allow location when
        prompted to center the map on you.
      </p>
      <div className="card" style={{ display: "grid", gap: "0.75rem", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))" }}>
        <div className="field">
          <label>Radius (km)</label>
          <input type="number" value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Min kW</label>
          <input type="number" value={minKw} onChange={(e) => setMinKw(e.target.value === "" ? "" : Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Max $/kWh</label>
          <input type="number" step="0.01" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value === "" ? "" : Number(e.target.value))} />
        </div>
        <div className="field">
          <label>Connector</label>
          <input value={connector} onChange={(e) => setConnector(e.target.value)} placeholder="Type 2" />
        </div>
        <div className="field">
          <label>Min rating</label>
          <input type="number" step="0.1" value={minRating} onChange={(e) => setMinRating(e.target.value === "" ? "" : Number(e.target.value))} />
        </div>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </div>
      {error && <p style={{ color: "#fca5a5" }}>{error}</p>}
      <div className="map-wrap">
        <MapContainer center={center} zoom={12} style={{ height: "100%", width: "100%" }}>
          <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution="&copy; OpenStreetMap &copy; CARTO" />
          <Locate onCenter={onCenter} />
          {chargers.map((c) => (
            <Marker key={c.id} position={[c.latitude, c.longitude]}>
              <Popup>
                <strong>{c.name}</strong>
                <div>
                  {c.kw_speed} kW · {c.connector_type}
                </div>
                <div>${c.base_price_kwh.toFixed(2)}/kWh</div>
                {c.avg_rating != null && <div>★ {c.avg_rating.toFixed(1)}</div>}
                {c.distance_m != null && <div>{(c.distance_m / 1000).toFixed(2)} km</div>}
                <a href={mapsHref(c)} target="_blank" rel="noreferrer">
                  Navigate
                </a>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}
