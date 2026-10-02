export type Charger = {
  id: number;
  hostId: number;
  name: string;
  description: string | null;
  chargerType: string;
  kwSpeed: number;
  connectorType: string;
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  country: string;
  priceKwh: number;
  priceHour: number;
  liveStatus: 'available' | 'busy' | 'offline';
  isActive: boolean;
  avgRating: number | null;
  ratingCount: number;
  distanceKm?: number | null;
  occupiedNow?: boolean;
  host?: { id: number; fullName: string };
};

export type User = {
  id: number;
  email: string;
  fullName: string;
  isHost: boolean;
  isDriver: boolean;
  isAdmin: boolean;
  stripeAccountId: string | null;
};

export type Booking = {
  id: number;
  chargerId: number;
  driverId: number;
  startTime: string;
  endTime: string;
  status: 'pending' | 'confirmed' | 'active' | 'completed' | 'cancelled';
  totalKwh?: number | null;
  totalCostCents?: number | null;
  createdAt: string;
  charger?: Charger;
  payment?: Payment | null;
  payout?: Payout | null;
};

export type Payment = {
  id: number;
  bookingId: number;
  amountCents: number;
  currency: string;
  status: string;
  stripePaymentIntentId: string | null;
  booking?: Booking;
};

export type Payout = {
  id: number;
  bookingId: number | null;
  amountCents: number;
  currency: string;
  status: string;
  createdAt: string;
  booking?: Booking | null;
};

export type Stats = {
  activeUsers: number;
  chargers: number;
  bookings: number;
  volumeCents: number;
  volumeDollars: number;
};
