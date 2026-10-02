# VoltShare

Open-source peer-to-peer EV charging marketplace — hosts list home chargers, drivers discover them on a
map, book slots, run live sessions, and settle payments. Built with **React, Node.js (Express), and
PostgreSQL**, with **Google Maps API** for realtime availability + location discovery and **Stripe
Connect** for payments and payouts.

Beta: **$8,400+ processed · 120 active users** (see `backend/prisma/seed.js`).

## Stack

- **Frontend:** React 18 + Vite + TypeScript, Google Maps JS (`@react-google-maps/api`), Socket.io client
- **Backend:** Node.js + Express + Prisma + PostgreSQL, Socket.io realtime, Stripe Connect (mock mode without keys)
- **Infra:** Docker Compose (Postgres 16, API, web)

## Repository layout

```
VoltShare/
├── .env.example
├── docker-compose.yml
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma      # User, Charger, Booking, Payment, Payout, Review
│   │   └── seed.js            # 120 users, ~55 chargers, $8,400+ volume
│   └── src/
│       ├── index.js           # Express + Socket.io bootstrap
│       ├── config.js db.js socket.js
│       ├── middleware/auth.js
│       ├── utils/auth.js utils/geo.js
│       ├── services/stripe.js # Connect + PaymentIntents (mock fallback)
│       └── routes/ auth|chargers|bookings|payments|reviews|geo|webhooks
└── frontend/
    ├── src/api.ts socket.ts types.ts
    └── src/pages/ MapExplore|HostOnboarding|DriverBook|Sessions|Earnings|Auth
```

## Quick start (Docker)

```bash
cp .env.example .env
docker compose up --build
# seed demo data (second terminal, once):
docker compose exec backend node prisma/seed.js
```

- UI: http://localhost:5173
- API: http://localhost:4000/health · http://localhost:4000/api/stats

Demo accounts (after seed):

- Admin: `admin@voltshare.local` / `admin123`
- Hosts: `host1@demo.voltshare` … `host40@demo.voltshare` / `demo12345`
- Drivers: `driver1@demo.voltshare` … `driver79@demo.voltshare` / `demo12345`

## Local dev (without Docker)

**Backend**

```bash
cd backend
npm install
npx prisma generate
# set DATABASE_URL in .env to a local Postgres, then:
npx prisma migrate dev --name init
npm run seed
npm run dev
```

**Frontend**

```bash
cd frontend
npm install
npm run dev
```

Set in `.env`:

- `VITE_API_URL=http://localhost:4000`
- `VITE_GOOGLE_MAPS_API_KEY=` — Google Maps JS key (map needs it; list/search works without)
- `VITE_STRIPE_PUBLISHABLE_KEY=` — Stripe publishable key (optional; mock mode otherwise)

## API overview (`/api`)

| Area | Endpoints |
|------|-----------|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me` |
| Chargers | `GET /chargers/search?lat&lng&radiusKm&minKw&maxPriceKwh&connector&minRating`, `POST /chargers` (host), `GET /chargers/mine`, `GET /chargers/:id`, `PATCH /chargers/:id`, `POST /chargers/:id/availability` (realtime) |
| Bookings | `POST /bookings` (overlap check + estimate + PaymentIntent), `GET /bookings/mine?role=`, `GET /bookings/:id`, `POST /bookings/:id/start`, `POST /bookings/:id/complete` (85% payout), `POST /bookings/:id/cancel` |
| Payments | `POST /payments/connect/onboard` (host), `GET /payments/connect/status`, `GET /payments/mine`, `GET /payments/payouts/mine` |
| Reviews | `POST /reviews`, `GET /reviews/charger/:id` |
| Misc | `GET /geocode?address=`, `GET /stats`, `POST /webhooks/stripe` |

## Realtime (Socket.io)

- `join:charger`, `join:booking`, `join:host`
- Server emits `charger:updated`, `booking:updated`, relays `charger:availability` + `booking:telemetry`
- Map page subscribes to `charger:updated`; Sessions page to `booking:updated`

## Location discovery (Google Maps)

- Frontend: Google Maps JS map + markers + radius circle + info windows; click-to-move search center; geolocation button.
- Backend: `/api/geocode` passthrough (needs `GOOGLE_MAPS_API_KEY`); search itself is Haversine + bounding-box on indexed `latitude/longitude` — no PostGIS required.

## Payments (Stripe Connect)

- Hosts onboard via Express accounts (`/payments/connect/onboard` → `accountLink`).
- Bookings create a PaymentIntent with `application_fee_amount` (15%) + `transfer_data.destination` = host account.
- `POST /bookings/:id/complete` marks payment succeeded and creates the 85% payout.
- `STRIPE_MOCK_MODE=true` (or no `STRIPE_SECRET_KEY`) runs fully offline with `pi_mock_*` / `acct_mock_*` IDs.
- Webhook `POST /api/webhooks/stripe` handles `payment_intent.succeeded/failed` when live keys are set.

## License

MIT — see `LICENSE` if present; otherwise treat as open-source demo.
