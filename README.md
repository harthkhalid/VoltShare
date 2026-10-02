# ⚡ VoltShare

> Book a neighbor's home charger instead of hunting for a station.

Hosts list their chargers. Drivers find them on a map, book a slot, charge, and pay. Hosts get paid out automatically.

**Beta:** $8,400+ processed across 120 users.

---

### Built with

React · Node.js (Express) · PostgreSQL · Google Maps · Stripe Connect · Socket.io

---

### Run it

```bash
cp .env.example .env
docker compose up --build

# in another terminal, load demo data:
docker compose exec backend node prisma/seed.js
```

App → http://localhost:5173
API → http://localhost:4000/health

### Log in

```
admin@voltshare.local / admin123
host1@demo.voltshare / demo12345
driver1@demo.voltshare / demo12345
```

---

### How it works

**Find** — Search chargers near you on Google Maps. Filter by speed, price, plug type. Green means available right now.

**Host** — List your home charger with a price per kWh. Flip between available / busy / offline and it updates live for everyone.

**Book** — Pick a time slot. Conflicts are blocked automatically and you'll get a cost estimate upfront.

**Charge + pay** — Start the session when you plug in, complete it when you're done. The driver is charged through Stripe, the host keeps 85%.

---

### Notes

- No Stripe keys? No problem. It runs in mock mode so the whole flow works locally.
- No Google Maps key? The list + search still works, you just won't see the map tiles. Add `VITE_GOOGLE_MAPS_API_KEY` to `.env` to enable it.
- Local dev: `cd backend && npm install && npm run dev` + `cd frontend && npm install && npm run dev`. Backend needs `DATABASE_URL` pointed at Postgres.

MIT
