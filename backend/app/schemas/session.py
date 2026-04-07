from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.models.session import SessionStatus


class SessionStartByQr(BaseModel):
    qr_token: str = Field(min_length=8, max_length=128)


class SessionTelemetry(BaseModel):
    energy_kwh: float = Field(ge=0)
    cost_accrued: float = Field(ge=0)


class SessionOut(BaseModel):
    id: int
    booking_id: int
    qr_token: str
    status: SessionStatus
    energy_kwh: float
    cost_accrued: float
    started_at: datetime | None
    ended_at: datetime | None
    anomaly_flags: list[Any] | None
    updated_at: datetime

    model_config = {"from_attributes": True}
