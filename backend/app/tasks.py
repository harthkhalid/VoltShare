"""Celery tasks: session safety net, reminders, AI price refresh."""

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session, sessionmaker

from app.celery_app import celery_app
from app.config import get_settings
from app.models.booking import Booking, BookingStatus
from app.models.charger import Charger
from app.models.session import ChargingSession, SessionStatus
from app.services.openai_client import heuristic_pricing, suggest_dynamic_pricing

logger = logging.getLogger(__name__)


def _sync_database_url() -> str:
    url = get_settings().database_url
    if "+asyncpg" in url:
        return url.replace("+asyncpg", "+psycopg2")
    return url


def _sync_session_factory():
    engine = create_engine(_sync_database_url(), pool_pre_ping=True)
    return sessionmaker(bind=engine, class_=Session, expire_on_commit=False)


SessionLocal = _sync_session_factory()


def _count_nearby_sync(db: Session, lon: float, lat: float, radius_km: float = 5.0) -> int:
    radius_m = radius_km * 1000.0
    q = text("""
        SELECT COUNT(*) AS n
        FROM chargers c
        WHERE c.is_active
          AND ST_DWithin(
              c.location::geography,
              ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
              :radius_m
          )
    """)
    row = db.execute(q, {"lon": lon, "lat": lat, "radius_m": radius_m}).mappings().one()
    return int(row["n"])


@celery_app.task(name="app.tasks.check_session_timeouts")
def check_session_timeouts() -> str:
    """Mark stale active sessions as timeout (no stop signal)."""
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=6)
    with SessionLocal() as db:
        q = select(ChargingSession).where(
            ChargingSession.status == SessionStatus.active,
            ChargingSession.started_at.is_not(None),
            ChargingSession.started_at < cutoff,
        )
        rows = db.execute(q).scalars().all()
        for s in rows:
            s.status = SessionStatus.timeout
            s.ended_at = now
            flags = list(s.anomaly_flags or [])
            flags.append("auto_timeout_6h")
            s.anomaly_flags = flags
        db.commit()
        return f"timed_out={len(rows)}"


@celery_app.task(name="app.tasks.send_booking_reminders")
def send_booking_reminders() -> str:
    """Log reminder for bookings starting in ~1h (email integration placeholder)."""
    now = datetime.now(timezone.utc)
    window_start = now + timedelta(minutes=50)
    window_end = now + timedelta(minutes=70)
    with SessionLocal() as db:
        q = select(Booking).where(
            Booking.status == BookingStatus.confirmed,
            Booking.start_time >= window_start,
            Booking.start_time <= window_end,
        )
        rows = db.execute(q).scalars().all()
        for b in rows:
            logger.info(
                "REMINDER booking_id=%s driver_id=%s starts_at=%s",
                b.id,
                b.driver_id,
                b.start_time.isoformat(),
            )
        return f"reminders={len(rows)}"


@celery_app.task(name="app.tasks.recalculate_suggested_prices")
def recalculate_suggested_prices() -> str:
    """Refresh AI/heuristic recommended prices for active chargers."""
    now = datetime.now(timezone.utc)
    hour = now.hour

    async def _openai_for(c: Charger, density: int) -> dict:
        try:
            return await suggest_dynamic_pricing(
                {
                    "base_kwh": c.base_price_kwh,
                    "base_hour": c.base_price_hour,
                    "kw": c.kw_speed,
                    "connector": c.connector_type,
                    "local_time": now.isoformat(),
                    "weather": "unknown (integrate weather API)",
                    "events": "none (integrate events API)",
                    "density_5km": density,
                    "avg_peer_kwh": round(c.base_price_kwh, 3),
                }
            )
        except Exception:
            return heuristic_pricing(c.base_price_kwh, c.base_price_hour, density, hour)

    with SessionLocal() as db:
        chargers = db.execute(select(Charger).where(Charger.is_active.is_(True))).scalars().all()
        updated = 0
        for c in chargers:
            try:
                row = db.execute(
                    text(
                        "SELECT ST_X(location::geometry) AS lon, ST_Y(location::geometry) AS lat "
                        "FROM chargers WHERE id = :id"
                    ),
                    {"id": c.id},
                ).mappings().first()
                if not row:
                    continue
                lon, lat = float(row["lon"]), float(row["lat"])
            except Exception:  # noqa: BLE001
                continue

            density = _count_nearby_sync(db, lon, lat, 5.0)
            try:
                out = asyncio.run(_openai_for(c, density))
            except Exception:  # noqa: BLE001
                out = heuristic_pricing(c.base_price_kwh, c.base_price_hour, density, hour)

            c.ai_recommended_kwh = float(out.get("suggested_price_kwh", c.base_price_kwh))
            c.ai_recommended_hour = float(out.get("suggested_price_hour", c.base_price_hour))
            c.ai_recommendation_updated_at = now
            updated += 1
        db.commit()
        return f"updated={updated}"


__all__ = ["check_session_timeouts", "send_booking_reminders", "recalculate_suggested_prices"]
