import axios from "axios";
import type { Booking, Charger, Payout, Payment, Stats, User } from "./types";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export const api = axios.create({ baseURL: `${API}/api` });

api.interceptors.request.use((config) => {
  const t = localStorage.getItem("voltshare_token");
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

export function authToken() {
  return localStorage.getItem("voltshare_token");
}

// Auth
export async function login(email: string, password: string) {
  const { data } = await api.post<{ token: string; user: User }>("/auth/login", { email, password });
  localStorage.setItem("voltshare_token", data.token);
  return data;
}

export async function register(payload: { email: string; password: string; fullName: string; isHost: boolean }) {
  const { data } = await api.post<{ token: string; user: User }>("/auth/register", {
    email: payload.email,
    password: payload.password,
    fullName: payload.fullName,
    isHost: payload.isHost,
  });
  localStorage.setItem("voltshare_token", data.token);
  return data;
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get<{ user: User }>("/auth/me");
  return data.user;
}

// Chargers + Google Maps discovery
export type SearchParams = {
  lat: number;
  lng: number;
  radiusKm?: number;
  minKw?: number;
  maxPriceKwh?: number;
  connector?: string;
  minRating?: number;
};

export async function searchChargers(p: SearchParams): Promise<{ chargers: Charger[]; count: number }> {
  const params: Record<string, unknown> = { lat: p.lat, lng: p.lng };
  if (p.radiusKm) params.radiusKm = p.radiusKm;
  if (p.minKw) params.minKw = p.minKw;
  if (p.maxPriceKwh) params.maxPriceKwh = p.maxPriceKwh;
  if (p.connector) params.connector = p.connector;
  if (p.minRating) params.minRating = p.minRating;
  const { data } = await api.get("/chargers/search", { params });
  return data;
}

export async function createCharger(payload: Record<string, unknown>): Promise<Charger> {
  const { data } = await api.post<{ charger: Charger }>("/chargers", payload);
  return data.charger;
}

export async function myChargers(): Promise<Charger[]> {
  const { data } = await api.get<{ chargers: Charger[] }>("/chargers/mine");
  return data.chargers;
}

export async function setAvailability(id: number, liveStatus: string): Promise<Charger> {
  const { data } = await api.post<{ charger: Charger }>(`/chargers/${id}/availability`, { liveStatus });
  return data.charger;
}

// Bookings (live sessions are booking status active/completed)
export async function createBooking(payload: { chargerId: number; startTime: string; endTime: string }) {
  const { data } = await api.post<{
    booking: Booking;
    estimate: { hours: number; kwh: number; amountCents: number };
    payment: { id: number; clientSecret: string; mock: boolean; publishableKey: string };
  }>("/bookings", payload);
  return data;
}

export async function myBookings(role: string = "all"): Promise<Booking[]> {
  const { data } = await api.get<{ bookings: Booking[] }>("/bookings/mine", { params: { role } });
  return data.bookings;
}

export async function startBooking(id: number): Promise<Booking> {
  const { data } = await api.post<{ booking: Booking }>(`/bookings/${id}/start`);
  return data.booking;
}

export async function completeBooking(id: number) {
  const { data } = await api.post(`/bookings/${id}/complete`);
  return data;
}

export async function cancelBooking(id: number): Promise<Booking> {
  const { data } = await api.post<{ booking: Booking }>(`/bookings/${id}/cancel`);
  return data.booking;
}

// Stripe Connect
export async function connectOnboard() {
  const { data } = await api.post("/payments/connect/onboard");
  return data as { mock: boolean; accountId: string; onboardingUrl: string; publishableKey: string };
}

export async function connectStatus() {
  const { data } = await api.get("/payments/connect/status");
  return data as { mock: boolean; accountId: string | null; onboarded: boolean };
}

export async function myPayments(): Promise<Payment[]> {
  const { data } = await api.get<{ payments: Payment[] }>("/payments/mine");
  return data.payments;
}

export async function myPayouts(): Promise<{ payouts: Payout[]; totalCents: number; totalDollars: number }> {
  const { data } = await api.get("/payments/payouts/mine");
  return data;
}

// Reviews + stats
export async function postReview(bookingId: number, rating: number, comment: string) {
  const { data } = await api.post("/reviews", { bookingId, rating, comment });
  return data;
}

export async function fetchStats(): Promise<Stats> {
  const { data } = await api.get<Stats>("/stats");
  return data;
}
