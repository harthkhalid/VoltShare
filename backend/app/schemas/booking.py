from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.models.booking import BookingStatus


class BookingCreate(BaseModel):
    charger_id: int
    start_time: datetime
    end_time: datetime

    @model_validator(mode="after")
    def window_ok(self) -> "BookingCreate":
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class BookingUpdate(BaseModel):
    status: BookingStatus | None = None


class BookingOut(BaseModel):
    id: int
    charger_id: int
    driver_id: int
    start_time: datetime
    end_time: datetime
    status: BookingStatus
    created_at: datetime

    model_config = {"from_attributes": True}
