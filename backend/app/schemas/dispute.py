from datetime import datetime

from pydantic import BaseModel, Field

from app.models.dispute import DisputeStatus


class DisputeCreate(BaseModel):
    session_id: int | None = None
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10, max_length=8000)


class DisputeOut(BaseModel):
    id: int
    session_id: int | None
    opened_by_id: int
    title: str
    description: str
    status: DisputeStatus
    admin_notes: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class DisputeUpdateAdmin(BaseModel):
    status: DisputeStatus | None = None
    admin_notes: str | None = Field(default=None, max_length=8000)
