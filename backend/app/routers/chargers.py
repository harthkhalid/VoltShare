from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from geoalchemy2.elements import WKTElement
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.deps import CurrentUser
from app.models.charger import Charger, ChargerLiveStatus
from app.schemas.charger import ChargerCreate, ChargerOut, ChargerUpdate
from app.services.charger_serialization import charger_to_out
from app.services.geo import fetch_charger_ids_near

router = APIRouter(prefix="/chargers", tags=["chargers"])


@router.get("/mine/list", response_model=list[ChargerOut])
async def my_chargers(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[ChargerOut]:
    if not user.is_host:
        return []
    result = await db.execute(select(Charger).where(Charger.host_id == user.id))
    rows = result.scalars().all()
    return [await charger_to_out(db, c) for c in rows]


@router.get("/search", response_model=list[ChargerOut])
async def search_chargers(
    db: Annotated[AsyncSession, Depends(get_db)],
    latitude: float = Query(ge=-90, le=90),
    longitude: float = Query(ge=-180, le=180),
    radius_km: float = Query(default=10, gt=0, le=200),
    min_kw: float | None = Query(default=None, gt=0),
    max_price_kwh: float | None = Query(default=None, gt=0),
    connector_type: str | None = None,
    min_rating: float | None = Query(default=None, ge=0, le=5),
) -> list[ChargerOut]:
    pairs = await fetch_charger_ids_near(
        db,
        longitude,
        latitude,
        radius_km,
        min_kw=min_kw,
        max_price_kwh=max_price_kwh,
        connector_type=connector_type,
        min_rating=min_rating,
    )
    if not pairs:
        return []
    ids = [p[0] for p in pairs]
    dist_map = dict(pairs)
    result = await db.execute(select(Charger).where(Charger.id.in_(ids)))
    by_id = {c.id: c for c in result.scalars().all()}
    out: list[ChargerOut] = []
    for cid in ids:
        c = by_id.get(cid)
        if c:
            out.append(await charger_to_out(db, c, distance_m=dist_map.get(cid)))
    return out


@router.get("/{charger_id}", response_model=ChargerOut)
async def get_charger(
    charger_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChargerOut:
    c = await db.get(Charger, charger_id)
    if not c or not c.is_active:
        raise HTTPException(status_code=404, detail="Charger not found")
    return await charger_to_out(db, c)


@router.post("", response_model=ChargerOut, status_code=status.HTTP_201_CREATED)
async def create_charger(
    body: ChargerCreate,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChargerOut:
    if not user.is_host:
        raise HTTPException(status_code=403, detail="Host role required")
    user.is_host = True
    loc = WKTElement(f"POINT({body.longitude} {body.latitude})", srid=4326)
    c = Charger(
        host_id=user.id,
        name=body.name,
        description=body.description,
        charger_type=body.charger_type,
        kw_speed=body.kw_speed,
        connector_type=body.connector_type,
        location=loc,
        address_line=body.address_line,
        city=body.city,
        country=body.country,
        base_price_kwh=body.base_price_kwh,
        base_price_hour=body.base_price_hour,
        availability_schedule=body.availability_schedule,
        live_status=ChargerLiveStatus.available,
    )
    db.add(c)
    await db.flush()
    await db.refresh(c)
    return await charger_to_out(db, c)


@router.patch("/{charger_id}", response_model=ChargerOut)
async def update_charger(
    charger_id: int,
    body: ChargerUpdate,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChargerOut:
    c = await db.get(Charger, charger_id)
    if not c or c.host_id != user.id:
        raise HTTPException(status_code=404, detail="Charger not found")
    data = body.model_dump(exclude_unset=True)
    lat = data.pop("latitude", None)
    lon = data.pop("longitude", None)
    for k, v in data.items():
        setattr(c, k, v)
    if lat is not None and lon is not None:
        c.location = WKTElement(f"POINT({lon} {lat})", srid=4326)
    await db.flush()
    await db.refresh(c)
    return await charger_to_out(db, c)
