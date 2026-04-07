import json
from datetime import datetime, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.deps import CurrentUser
from app.models.charger import Charger
from app.models.user import User
from app.services.geo import count_nearby_chargers, fetch_charger_ids_near
from app.services.openai_client import heuristic_pricing, suggest_charger_ranking, suggest_dynamic_pricing

router = APIRouter(prefix="/ai", tags=["ai"])


class DynamicPricingRequest(BaseModel):
    charger_id: int
    weather: str = Field(default="unknown", max_length=500)
    events: str = Field(default="none", max_length=2000)


class SmartMatchRequest(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    radius_km: float = Field(default=15, gt=0, le=200)
    urgency: str = Field(default="medium")
    connector: str = Field(default="Type 2", max_length=80)
    max_kwh_price: float = Field(default=1.0, gt=0, le=10)
    route_hint: str = Field(default="", max_length=500)
    past_preferred_host_ids: list[int] = Field(default_factory=list)


@router.post("/pricing/suggest")
async def suggest_pricing(
    body: DynamicPricingRequest,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    c = await db.get(Charger, body.charger_id)
    if not c or c.host_id != user.id:
        raise HTTPException(status_code=404, detail="Charger not found")
    from sqlalchemy import text

    row = (
        await db.execute(
            text(
                "SELECT ST_X(location::geometry) AS lon, ST_Y(location::geometry) AS lat "
                "FROM chargers WHERE id = :id"
            ),
            {"id": c.id},
        )
    ).mappings().first()
    if not row:
        raise HTTPException(status_code=400, detail="Missing geometry")
    lon, lat = float(row["lon"]), float(row["lat"])
    density = await count_nearby_chargers(db, lon, lat, 5.0)
    now = datetime.now(timezone.utc)
    ctx = {
        "base_kwh": c.base_price_kwh,
        "base_hour": c.base_price_hour,
        "kw": c.kw_speed,
        "connector": c.connector_type,
        "local_time": now.isoformat(),
        "weather": body.weather,
        "events": body.events,
        "density_5km": density,
        "avg_peer_kwh": round(c.base_price_kwh, 3),
    }
    try:
        out = await suggest_dynamic_pricing(ctx)
        source = "openai"
    except Exception:  # noqa: BLE001
        out = heuristic_pricing(c.base_price_kwh, c.base_price_hour, density, now.hour)
        source = "heuristic"
    return {"source": source, "recommendation": out}


@router.post("/match/chargers")
async def smart_match(
    body: SmartMatchRequest,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    if not user.is_driver:
        raise HTTPException(status_code=403, detail="Driver role required")
    pairs = await fetch_charger_ids_near(
        db,
        body.longitude,
        body.latitude,
        body.radius_km,
        max_price_kwh=body.max_kwh_price,
        connector_type=body.connector,
    )
    if not pairs:
        return {"ranked_ids": [], "summary": "No chargers in range", "candidates": []}
    ids = [p[0] for p in pairs[:20]]
    dist_map = dict(pairs)
    result = await db.execute(select(Charger).where(Charger.id.in_(ids)))
    chargers = result.scalars().all()
    candidates: list[dict[str, Any]] = []
    for c in chargers:
        host = await db.get(User, c.host_id)
        candidates.append(
            {
                "id": c.id,
                "distance_km": round((dist_map.get(c.id, 0) or 0) / 1000, 3),
                "kw": c.kw_speed,
                "price_kwh": c.base_price_kwh,
                "rating": c.avg_rating,
                "host_name": host.full_name if host else "",
            }
        )
    try:
        out = await suggest_charger_ranking(
            {
                "urgency": body.urgency,
                "connector": body.connector,
                "max_kwh": str(body.max_kwh_price),
                "route_hint": body.route_hint or "unspecified",
                "past_hosts": json.dumps(body.past_preferred_host_ids),
                "candidates": json.dumps(candidates),
            }
        )
        source = "openai"
    except Exception:  # noqa: BLE001
        candidates_sorted = sorted(
            candidates,
            key=lambda x: (x["price_kwh"], -(x["rating"] or 0), x["distance_km"]),
        )
        out = {
            "ranked_ids": [c["id"] for c in candidates_sorted],
            "summary": "Heuristic ranking by price, rating, and distance.",
        }
        source = "heuristic"
    return {"source": source, **out, "candidates": candidates}
