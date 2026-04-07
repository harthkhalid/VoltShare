from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.charger import Charger
from app.schemas.charger import ChargerOut


async def charger_coords(db: AsyncSession, charger_id: int) -> tuple[float, float]:
    row = (
        await db.execute(
            text(
                "SELECT ST_X(location::geometry) AS lon, ST_Y(location::geometry) AS lat "
                "FROM chargers WHERE id = :id"
            ),
            {"id": charger_id},
        )
    ).mappings().first()
    if not row:
        raise ValueError("charger not found")
    return float(row["lon"]), float(row["lat"])


async def charger_to_out(
    db: AsyncSession,
    c: Charger,
    distance_m: float | None = None,
) -> ChargerOut:
    lon, lat = await charger_coords(db, c.id)
    return ChargerOut(
        id=c.id,
        host_id=c.host_id,
        name=c.name,
        description=c.description,
        charger_type=c.charger_type,
        kw_speed=c.kw_speed,
        connector_type=c.connector_type,
        latitude=lat,
        longitude=lon,
        address_line=c.address_line,
        city=c.city,
        country=c.country,
        base_price_kwh=c.base_price_kwh,
        base_price_hour=c.base_price_hour,
        availability_schedule=c.availability_schedule,
        live_status=c.live_status,
        is_active=c.is_active,
        avg_rating=c.avg_rating,
        rating_count=c.rating_count,
        ai_recommended_kwh=c.ai_recommended_kwh,
        ai_recommended_hour=c.ai_recommended_hour,
        ai_recommendation_updated_at=c.ai_recommendation_updated_at,
        distance_m=distance_m,
    )
