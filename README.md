# VoltShare

Peer-to-peer EV charging sharing: hosts list home chargers, drivers search on a map, book slots, run live charging sessions (QR), and settle mock payouts. The API uses **FastAPI**, **PostgreSQL + PostGIS**, **Redis + Celery**, and optional **OpenAI** for pricing, matching, and anomaly explanation.

## Screenshots

Replace these placeholders after you capture the running app:

| Area            | Placeholder                                      |
|-----------------|--------------------------------------------------|
| Map + filters   | `docs/screenshots/map.png` (add file when ready) |
| Host onboarding | `docs/screenshots/host.png`                      |
| Live session    | `docs/screenshots/session.png`                   |
| Admin panel     | `docs/screenshots/admin.png`                     |

## Repository layout

```
VoltShare/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── README.md
├── nginx/
│   ├── Dockerfile
│   └── nginx.conf              # prod-like reverse proxy (API + Vite + WS)
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── scripts/
│   │   ├── wait_for_db.py
│   │   └── seed_mock_data.py   # 10 hosts, 20 chargers, sample bookings
│   └── app/
│       ├── main.py
│       ├── config.py
│       ├── database.py
│       ├── security.py
│       ├── deps.py
│       ├── celery_app.py
│       ├── tasks.py
│       ├── websocket_manager.py
│       ├── openai_prompts.py
│       ├── models/             # SQLAlchemy + PostGIS Geography
│       ├── schemas/            # Pydantic
│       ├── routers/            # auth, chargers, bookings, sessions, payments, reviews, disputes, ai, admin
│       └── services/           # geo queries, OpenAI client, charger serialization
└── frontend/
    ├── Dockerfile
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    ├── index.html
    ├── public/
    │   ├── manifest.json       # PWA manifest
    │   ├── sw.js               # minimal service worker
    │   └── favicon.svg
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── api.ts
        ├── types.ts
        ├── index.css
        └── pages/              # map, host, book, sessions, earnings, admin, auth
```

## Quick start (Docker)

1. Copy environment file:

   ```bash
   cp .env.example .env
   ```

2. Start stack (PostGIS, Redis, API, Celery worker + beat, Vite dev server):

   ```bash
   docker compose up --build
   ```

3. Initialize demo data (once):

   ```bash
   docker compose exec backend python scripts/seed_mock_data.py
   ```

4. Open the UI at [http://localhost:5173](http://localhost:5173) and the API docs at [http://localhost:8000/docs](http://localhost:8000/docs).

**Demo accounts (after seed):**

- Admin: `admin@voltshare.local` / `admin123`
- Hosts: `host1@demo.voltshare` … `host10@demo.voltshare` / `demo12345`
- Drivers: `driver1@demo.voltshare` … `driver5@demo.voltshare` / `demo12345`

## Local development (without Docker)

**Backend**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows
pip install -r requirements.txt
set PYTHONPATH=.
# Start PostgreSQL with PostGIS and Redis locally; set DATABASE_URL / REDIS in .env
uvicorn app.main:app --reload --port 8000
```

**Frontend**

```bash
cd frontend
npm install
npm run dev
```

Set `VITE_API_URL` and `VITE_WS_URL` in `.env` (see `.env.example`).

## API overview (`/api/v1`)

| Area        | Endpoints (summary) |
|------------|----------------------|
| Auth       | `POST /auth/register`, `POST /auth/token`, `GET /auth/me`, `PATCH /auth/me/roles`, Google OAuth `/auth/oauth/google/*`, Apple stub `/auth/oauth/apple/start` |
| Chargers   | `GET /chargers/search` (PostGIS radius + filters, price + rating sort), `POST /chargers`, `PATCH /chargers/{id}`, `GET /chargers/mine/list` |
| Bookings   | `POST /bookings`, `GET /bookings/mine`, `GET /bookings/host`, `PATCH /bookings/{id}`, `GET /bookings/{id}/availability-check` |
| Sessions   | `GET /sessions/mine`, `GET /sessions/{id}`, `GET /sessions/by-token/{qr}`, `POST /sessions/start`, `PATCH /sessions/{id}/telemetry`, `POST /sessions/{id}/stop`, **WebSocket** `/sessions/ws/{id}?token=JWT`, **SSE** `/sessions/{id}/stream?token=JWT` |
| Payments   | `GET /payments/mine`, `GET /payments/mock-intent/{session_id}`, `GET /payments/payouts/mine` |
| Reviews    | `POST /reviews` (host/driver mutual ratings; updates aggregates) |
| Disputes   | `POST /disputes` (optional `session_id` for general reports), `GET /disputes/mine` |
| AI         | `POST /ai/pricing/suggest`, `POST /ai/match/chargers` |
| Admin      | `GET /admin/sessions`, `GET /admin/disputes`, `PATCH /admin/disputes/{id}`, `GET /admin/users`, `GET /admin/reports/summary` |

Interactive OpenAPI: **`/docs`** (Swagger UI).

## PostGIS

Charger locations use `Geography(POINT, 4326)`. Search uses `ST_DWithin` + distance in meters, ordered by `base_price_kwh`, `avg_rating`, then distance (see `app/services/geo.py`).

## Background jobs (Celery)

- Session timeout sweep (stale `active` sessions)
- Booking reminder logging (email hooks ready)
- Periodic AI/heuristic price hints written to `chargers.ai_recommended_*`

Run worker and beat via `docker compose` services `celery_worker` and `celery_beat`.

## OpenAI

Set `OPENAI_API_KEY` for live LLM JSON responses. Without a key, pricing, matching, and anomaly explanation fall back to heuristics (see `app/openai_prompts.py`, `app/services/openai_client.py`).

## Nginx (production-style)

The `nginx/` image proxies `/api`, `/docs`, `/openapi.json`, and `/ws` to the API and `/` to the Vite dev server. For real production, build the frontend (`npm run build`) and point `root` to static assets instead of the Vite upstream.

## License

Proprietary / your choice — add a `LICENSE` file if you open-source the project.
