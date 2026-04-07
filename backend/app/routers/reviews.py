from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.deps import CurrentUser
from app.models.booking import Booking
from app.models.charger import Charger
from app.models.review import Review, ReviewTargetRole
from app.models.session import ChargingSession, SessionStatus
from app.models.user import User
from app.schemas.review import ReviewCreate, ReviewOut

router = APIRouter(prefix="/reviews", tags=["reviews"])


async def _recompute_charger_rating(db: AsyncSession, charger_id: int) -> None:
    c = await db.get(Charger, charger_id)
    if not c:
        return
    row = (
        await db.execute(
            select(func.avg(Review.rating), func.count())
            .select_from(Review)
            .join(ChargingSession, Review.session_id == ChargingSession.id)
            .join(Booking, ChargingSession.booking_id == Booking.id)
            .where(
                Booking.charger_id == charger_id,
                Review.target_role == ReviewTargetRole.host,
            )
        )
    ).one()
    avg, cnt = row[0], row[1]
    c.avg_rating = float(avg) if avg is not None else None
    c.rating_count = int(cnt or 0)


async def _recompute_driver_rating(db: AsyncSession, driver_id: int) -> None:
    u = await db.get(User, driver_id)
    if not u:
        return
    row = (
        await db.execute(
            select(func.avg(Review.rating), func.count()).where(
                Review.subject_id == driver_id,
                Review.target_role == ReviewTargetRole.driver,
            )
        )
    ).one()
    avg, cnt = row[0], row[1]
    u.driver_avg_rating = float(avg) if avg is not None else None
    u.driver_rating_count = int(cnt or 0)


@router.post("", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
async def create_review(
    body: ReviewCreate,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Review:
    q = (
        select(ChargingSession)
        .options(selectinload(ChargingSession.booking).selectinload(Booking.charger))
        .where(ChargingSession.id == body.session_id)
    )
    s = (await db.execute(q)).scalar_one_or_none()
    if not s or not s.booking:
        raise HTTPException(status_code=404, detail="Session not found")
    if s.status not in (SessionStatus.completed, SessionStatus.disputed):
        raise HTTPException(status_code=409, detail="Session not finished")
    b = s.booking
    c = b.charger
    if body.target_role == ReviewTargetRole.host:
        if body.subject_id != c.host_id:
            raise HTTPException(status_code=400, detail="subject_id must be the host user id")
        if b.driver_id != user.id:
            raise HTTPException(status_code=403, detail="Only driver can review host")
    else:
        if body.subject_id != b.driver_id:
            raise HTTPException(status_code=400, detail="subject_id must be the driver user id")
        if c.host_id != user.id:
            raise HTTPException(status_code=403, detail="Only host can review driver")

    dup = await db.execute(
        select(Review).where(
            Review.session_id == body.session_id,
            Review.author_id == user.id,
            Review.target_role == body.target_role,
        )
    )
    if dup.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Already reviewed for this role")

    r = Review(
        session_id=body.session_id,
        author_id=user.id,
        subject_id=body.subject_id,
        target_role=body.target_role,
        rating=body.rating,
        comment=body.comment,
    )
    db.add(r)
    await db.flush()
    if body.target_role == ReviewTargetRole.host:
        await _recompute_charger_rating(db, c.id)
    else:
        await _recompute_driver_rating(db, b.driver_id)
    await db.refresh(r)
    return r
