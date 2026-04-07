from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.deps import CurrentUser
from app.models.payment import Payment, Payout
from app.models.session import ChargingSession
from app.schemas.payment import PaymentOut, PayoutOut

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("/mine", response_model=list[PaymentOut])
async def my_payments(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Payment]:
    q = select(Payment).where(Payment.user_id == user.id).order_by(Payment.created_at.desc())
    return list((await db.execute(q)).scalars().all())


@router.get("/mock-intent/{session_id}")
async def mock_payment_intent(
    session_id: int,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Stripe-ready shape without calling Stripe."""
    s = await db.get(ChargingSession, session_id)
    if not s or not s.booking or s.booking.driver_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    existing = await db.execute(select(Payment).where(Payment.session_id == s.id))
    pay = existing.scalar_one_or_none()
    return {
        "client_secret": f"{pay.stripe_mock_payment_intent_id}_secret_mock"
        if pay
        else None,
        "amount_cents": int(round(s.cost_accrued * 100, 0)),
        "currency": "usd",
        "publishable_key": "pk_test_mock",
        "session_id": s.id,
        "stripe_connect_mock": True,
    }


@router.get("/payouts/mine", response_model=list[PayoutOut])
async def my_payouts(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Payout]:
    if not user.is_host:
        return []
    q = select(Payout).where(Payout.host_id == user.id).order_by(Payout.created_at.desc())
    return list((await db.execute(q)).scalars().all())
