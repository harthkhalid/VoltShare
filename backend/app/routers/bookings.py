from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.deps import CurrentUser
from app.models.booking import Booking, BookingStatus
from app.models.charger import Charger, ChargerLiveStatus
from app.models.session import ChargingSession, SessionStatus
from app.schemas.booking import BookingCreate, BookingOut, BookingUpdate
from app.services.geo import booking_overlaps, charger_is_available_window

router = APIRouter(prefix="/bookings", tags=["bookings"])


@router.post("", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
async def create_booking(
    body: BookingCreate,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Booking:
    if not user.is_driver:
        raise HTTPException(status_code=403, detail="Driver role required")
    c = await db.get(Charger, body.charger_id)
    if not c or not c.is_active:
        raise HTTPException(status_code=404, detail="Charger not found")
    ok = await charger_is_available_window(db, c, body.start_time, body.end_time)
    if not ok:
        raise HTTPException(
            status_code=409,
            detail="Charger not available for this window (status or overlap)",
        )
    if await booking_overlaps(db, c.id, body.start_time, body.end_time):
        raise HTTPException(status_code=409, detail="Slot already booked")

    b = Booking(
        charger_id=c.id,
        driver_id=user.id,
        start_time=body.start_time,
        end_time=body.end_time,
        status=BookingStatus.confirmed,
    )
    db.add(b)
    await db.flush()
    sess = ChargingSession(booking_id=b.id, status=SessionStatus.scheduled)
    db.add(sess)
    await db.flush()
    await db.refresh(b)
    return b


@router.get("/mine", response_model=list[BookingOut])
async def my_bookings(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Booking]:
    q = (
        select(Booking)
        .options(selectinload(Booking.session))
        .where(Booking.driver_id == user.id)
        .order_by(Booking.start_time.desc())
    )
    return list((await db.execute(q)).scalars().all())


@router.get("/host", response_model=list[BookingOut])
async def host_bookings(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Booking]:
    if not user.is_host:
        return []
    q = (
        select(Booking)
        .join(Charger)
        .where(Charger.host_id == user.id)
        .order_by(Booking.start_time.desc())
    )
    return list((await db.execute(q)).scalars().all())


@router.patch("/{booking_id}", response_model=BookingOut)
async def update_booking(
    booking_id: int,
    body: BookingUpdate,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Booking:
    b = await db.get(Booking, booking_id)
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    c = await db.get(Charger, b.charger_id)
    if c is None:
        raise HTTPException(status_code=404, detail="Charger missing")
    is_driver = b.driver_id == user.id
    is_host = c.host_id == user.id
    if not is_driver and not is_host:
        raise HTTPException(status_code=403, detail="Not allowed")
    if body.status is None:
        raise HTTPException(status_code=400, detail="No updates")
    b.status = body.status
    await db.flush()
    await db.refresh(b)
    return b


@router.get("/{booking_id}/availability-check")
async def availability_check(
    booking_id: int,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Real-time revalidation before payment or arrival."""
    b = await db.get(Booking, booking_id)
    if not b or b.driver_id != user.id:
        raise HTTPException(status_code=404, detail="Booking not found")
    c = await db.get(Charger, b.charger_id)
    if not c:
        raise HTTPException(status_code=404, detail="Charger not found")
    now = datetime.now(timezone.utc)
    overlap = await booking_overlaps(db, c.id, b.start_time, b.end_time, exclude_booking_id=b.id)
    slot_ok = (
        b.status == BookingStatus.confirmed
        and c.is_active
        and c.live_status == ChargerLiveStatus.available
        and not overlap
    )
    within_window = b.start_time <= now <= b.end_time
    return {
        "booking_id": b.id,
        "charger_live_status": c.live_status.value,
        "overlap": overlap,
        "within_window": within_window,
        "slot_still_valid": slot_ok,
        "can_start_session": bool(slot_ok and within_window),
    }
