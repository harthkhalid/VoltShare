export type Charger = {
  id: number;
  host_id: number;
  name: string;
  description: string | null;
  charger_type: string;
  kw_speed: number;
  connector_type: string;
  latitude: number;
  longitude: number;
  address_line: string;
  city: string;
  country: string;
  base_price_kwh: number;
  base_price_hour: number;
  availability_schedule: Record<string, unknown> | null;
  live_status: string;
  is_active: boolean;
  avg_rating: number | null;
  rating_count: number;
  ai_recommended_kwh?: number | null;
  ai_recommended_hour?: number | null;
  distance_m?: number | null;
};

export type User = {
  id: number;
  email: string;
  full_name: string;
  is_host: boolean;
  is_driver: boolean;
  driver_avg_rating?: number | null;
  driver_rating_count?: number;
};

export type Booking = {
  id: number;
  charger_id: number;
  driver_id: number;
  start_time: string;
  end_time: string;
  status: string;
  created_at: string;
};

export type Session = {
  id: number;
  booking_id: number;
  qr_token: string;
  status: string;
  energy_kwh: number;
  cost_accrued: number;
  started_at: string | null;
  ended_at: string | null;
  anomaly_flags: string[] | null;
  updated_at: string;
};
