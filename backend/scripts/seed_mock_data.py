"""
Seed PostgreSQL/PostGIS with demo hosts, chargers, drivers, and bookings.

Usage (from repo root with DB running):
  cd backend && set PYTHONPATH=. && python scripts/seed_mock_data.py

Docker:
  docker compose exec backend python scripts/seed_mock_data.py
"""
from __future__ import annotations

import asyncio
import os
import random
import sys
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from geoalchemy2.elements import WKTElement  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app.database import AsyncSessionLocal, init_db  # noqa: E402
from app.models.booking import Booking, BookingStatus  # noqa: E402
from app.models.charger import Charger, ChargerLiveStatus  # noqa: E402
from app.models.session import ChargingSession, SessionStatus  # noqa: E402
from app.models.user import User  # noqa: E402
from app.security import get_password_hash  # noqa: E402

CONNECTORS = ["Type 2", "CCS", "CHAdeMO", "NACS"]


async def main() -> None:
    await init_db()
    async with AsyncSessionLocal() as db:
        existing = await db.execute(select(User).where(User.email == "admin@voltshare.local"))
        if existing.scalar_one_or_none():
            print("Seed already applied (admin user exists). Skipping.")
            return

        admin = User(
            email="admin@voltshare.local",
            hashed_password=get_password_hash("admin123"),
            full_name="VoltShare Admin",
            is_host=True,
            is_driver=True,
            is_superuser=True,
        )
        db.add(admin)

        hosts: list[User] = []
        for i in range(10):
            u = User(
                email=f"host{i + 1}@demo.voltshare",
                hashed_password=get_password_hash("demo12345"),
                full_name=f"Demo Host {i + 1}",
                is_host=True,
                is_driver=random.choice([True, False]),
            )
            db.add(u)
            hosts.append(u)

        drivers: list[User] = []
        for i in range(5):
            u = User(
                email=f"driver{i + 1}@demo.voltshare",
                hashed_password=get_password_hash("demo12345"),
                full_name=f"Demo Driver {i + 1}",
                is_host=False,
                is_driver=True,
            )
            db.add(u)
            drivers.append(u)

        await db.flush()

        base_lat, base_lon = 30.2672, -97.7431
        chargers: list[Charger] = []
        for hi, host in enumerate(hosts):
            for j in range(2):
                lat = base_lat + random.uniform(-0.08, 0.08)
                lon = base_lon + random.uniform(-0.12, 0.12)
                conn = random.choice(CONNECTORS)
                kw = random.choice([7.4, 11, 22, 50])
                c = Charger(
                    host_id=host.id,
                    name=f"Home charger {hi + 1}-{j + 1}",
                    description="Residential wallbox — VoltShare demo",
                    charger_type="wallbox",
                    kw_speed=kw,
                    connector_type=conn,
                    location=WKTElement(f"POINT({lon} {lat})", srid=4326),
                    address_line=f"{100 + hi * 10 + j} Demo Street",
                    city="Austin",
                    country="US",
                    base_price_kwh=round(random.uniform(0.18, 0.42), 3),
                    base_price_hour=round(random.uniform(2.0, 8.0), 2),
                    availability_schedule={
                        "weekdays": [{"start": "07:00", "end": "22:00"}],
                        "weekend": [{"start": "08:00", "end": "23:00"}],
                    },
                    live_status=ChargerLiveStatus.available,
                    avg_rating=round(random.uniform(3.8, 5.0), 2),
                    rating_count=random.randint(0, 40),
                )
                db.add(c)
                chargers.append(c)

        await db.flush()

        now = datetime.now(timezone.utc)
        for k in range(12):
            c = random.choice(chargers)
            drv = random.choice(drivers)
            start = now + timedelta(days=random.randint(-2, 3), hours=random.randint(0, 8))
            end = start + timedelta(hours=random.choice([1, 2, 3]))
            st = random.choice(
                [BookingStatus.confirmed, BookingStatus.completed, BookingStatus.cancelled]
            )
            b = Booking(
                charger_id=c.id,
                driver_id=drv.id,
                start_time=start,
                end_time=end,
                status=st,
            )
            db.add(b)
            await db.flush()
            sess_status = SessionStatus.scheduled
            if st == BookingStatus.completed:
                sess_status = SessionStatus.completed
            elif st == BookingStatus.cancelled:
                sess_status = SessionStatus.cancelled
            sess = ChargingSession(
                booking_id=b.id,
                status=sess_status,
                energy_kwh=random.uniform(5, 45) if st == BookingStatus.completed else 0.0,
                cost_accrued=random.uniform(3, 25) if st == BookingStatus.completed else 0.0,
            )
            if st == BookingStatus.completed:
                sess.started_at = start
                sess.ended_at = end
            db.add(sess)

        await db.commit()
        print("Seed complete: admin@voltshare.local / admin123 ; hosts host1..10 ; drivers driver1..5")


if __name__ == "__main__":
    asyncio.run(main())
