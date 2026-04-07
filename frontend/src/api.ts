import axios from "axios";
import type { Booking, Charger, Session, User } from "./types";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const PREFIX = "/api/v1";

export const api = axios.create({ baseURL: `${API}${PREFIX}` });

api.interceptors.request.use((config) => {
  const t = localStorage.getItem("voltshare_token");
  if (t) {
    config.headers.Authorization = `Bearer ${t}`;
  }
  return config;
});

export async function login(email: string, password: string) {
  const body = new URLSearchParams();
  body.set("username", email);
  body.set("password", password);
  const { data } = await axios.post<{ access_token: string }>(
    `${API}${PREFIX}/auth/token`,
    body,
    { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
  );
  localStorage.setItem("voltshare_token", data.access_token);
  return data.access_token;
}

export async function register(payload: {
  email: string;
  password: string;
  full_name: string;
  is_host: boolean;
  is_driver: boolean;
}) {
  await api.post<User>("/auth/register", payload);
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get<User>("/auth/me");
  return data;
}

export async function searchChargers(params: {
  latitude: number;
  longitude: number;
  radius_km?: number;
  min_kw?: number;
  max_price_kwh?: number;
  connector_type?: string;
  min_rating?: number;
}): Promise<Charger[]> {
  const { data } = await api.get<Charger[]>("/chargers/search", { params });
  return data;
}

export async function createCharger(payload: Record<string, unknown>) {
  const { data } = await api.post<Charger>("/chargers", payload);
  return data;
}

export async function myChargers() {
  const { data } = await api.get<Charger[]>("/chargers/mine/list");
  return data;
}

export async function createBooking(payload: {
  charger_id: number;
  start_time: string;
  end_time: string;
}) {
  const { data } = await api.post<Booking>("/bookings", payload);
  return data;
}

export async function myBookings() {
  const { data } = await api.get<Booking[]>("/bookings/mine");
  return data;
}

export async function mySessions() {
  const { data } = await api.get<Session[]>("/sessions/mine");
  return data;
}

export async function startSession(qr_token: string) {
  const { data } = await api.post<Session>("/sessions/start", { qr_token });
  return data;
}

export async function sessionTelemetry(
  sessionId: number,
  energy_kwh: number,
  cost_accrued: number
) {
  const { data } = await api.patch<Session>(`/sessions/${sessionId}/telemetry`, {
    energy_kwh,
    cost_accrued,
  });
  return data;
}

export async function stopSession(sessionId: number) {
  const { data } = await api.post<Session>(`/sessions/${sessionId}/stop`);
  return data;
}

export async function suggestPricing(chargerId: number) {
  const { data } = await api.post("/ai/pricing/suggest", {
    charger_id: chargerId,
    weather: "clear",
    events: "none",
  });
  return data as { source: string; recommendation: Record<string, unknown> };
}

export async function payoutsMine() {
  const { data } = await api.get("/payments/payouts/mine");
  return data;
}

export async function adminSessions() {
  const { data } = await api.get<Session[]>("/admin/sessions");
  return data;
}

export async function adminDisputes() {
  const { data } = await api.get("/admin/disputes");
  return data;
}

export function wsSessionUrl(sessionId: number): string {
  const base = import.meta.env.VITE_WS_URL ?? "ws://localhost:8000";
  const token = localStorage.getItem("voltshare_token") ?? "";
  return `${base}${PREFIX}/sessions/ws/${sessionId}?token=${encodeURIComponent(token)}`;
}
