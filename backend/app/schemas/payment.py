from datetime import datetime

from pydantic import BaseModel

from app.models.payment import PaymentStatus, PayoutStatus


class PaymentOut(BaseModel):
    id: int
    session_id: int
    user_id: int
    amount: float
    currency: str
    stripe_mock_payment_intent_id: str | None
    status: PaymentStatus
    created_at: datetime

    model_config = {"from_attributes": True}


class PayoutOut(BaseModel):
    id: int
    host_id: int
    amount: float
    currency: str
    stripe_mock_transfer_id: str | None
    status: PayoutStatus
    period_label: str | None
    created_at: datetime

    model_config = {"from_attributes": True}
