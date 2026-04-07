"""PostGIS helpers: nearest chargers within radius, sorted by price then rating."""

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.booking import Booking, BookingStatus
from app.models.charger import Charger, ChargerLiveStatus


def chargers_within_radius_stmt(
    lon: float,
    lat: float,
    radius_km: float,
    min_kw: float | None = None,
    max_price_kwh: float | None = None,
    connector_type: str | None = None,
    min_rating: float | None = None,
):
    """Raw SQL for reliable ST_DWithin with geography; returns charger rows with distance_m."""
    radius_m = radius_km * 1000.0
    filters = [
        "c.is_active = true",
        "c.live_status = 'available'",
        """ST_DWithin(
            c.location::geography,
            ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
            :radius_m
        )""",
    ]
    params: dict = {"lon": lon, "lat": lat, "radius_m": radius_m}

    if min_kw is not None:
        filters.append("c.kw_speed >= :min_kw")
        params["min_kw"] = min_kw
    if max_price_kwh is not None:
        filters.append("c.base_price_kwh <= :max_price_kwh")
        params["max_price_kwh"] = max_price_kwh
    if connector_type:
        filters.append("LOWER(c.connector_type) = LOWER(:connector_type)")
        params["connector_type"] = connector_type
    if min_rating is not None:
        filters.append("c.avg_rating IS NOT NULL AND c.avg_rating >= :min_rating")
        params["min_rating"] = min_rating

    where_sql = " AND ".join(filters)
    stmt = text(f"""
        SELECT c.id,
               ST_Distance(
                   c.location::geography,
                   ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
               ) AS distance_m
        FROM chargers c
        WHERE {where_sql}
        ORDER BY c.base_price_kwh ASC,
                 c.avg_rating DESC NULLS LAST,
                 distance_m ASC
    """)
    return stmt, params


async def fetch_charger_ids_near(
    db: AsyncSession,
    lon: float,
    lat: float,
    radius_km: float,
    min_kw: float | None = None,
    max_price_kwh: float | None = None,
    connector_type: str | None = None,
    min_rating: float | None = None,
) -> list[tuple[int, float]]:
    stmt, params = chargers_within_radius_stmt(
        lon, lat, radius_km, min_kw, max_price_kwh, connector_type, min_rating
    )
    result = await db.execute(stmt, params)
    return [(row.id, float(row.distance_m)) for row in result.mappings().all()]


async def count_nearby_chargers(
    db: AsyncSession, lon: float, lat: float, radius_km: float = 5.0
) -> int:
    """Charger density for AI pricing context."""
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
    row = (await db.execute(q, {"lon": lon, "lat": lat, "radius_m": radius_m})).mappings().one()
    return int(row["n"])


async def booking_overlaps(
    db: AsyncSession,
    charger_id: int,
    start,
    end,
    exclude_booking_id: int | None = None,
) -> bool:
    q = select(Booking.id).where(
        Booking.charger_id == charger_id,
        Booking.status.in_([BookingStatus.pending, BookingStatus.confirmed]),
        Booking.start_time < end,
        Booking.end_time > start,
    )
    if exclude_booking_id is not None:
        q = q.where(Booking.id != exclude_booking_id)
    res = await db.execute(q.limit(1))
    return res.scalar_one_or_none() is not None


async def charger_is_available_window(
    db: AsyncSession, charger: Charger, start, end
) -> bool:
    if not charger.is_active or charger.live_status != ChargerLiveStatus.available:
        return False
    return not await booking_overlaps(db, charger.id, start, end)
