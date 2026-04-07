from datetime import datetime

from pydantic import BaseModel, Field

from app.models.review import ReviewTargetRole


class ReviewCreate(BaseModel):
    session_id: int
    subject_id: int
    target_role: ReviewTargetRole
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=2000)


class ReviewOut(BaseModel):
    id: int
    session_id: int
    author_id: int
    subject_id: int
    target_role: ReviewTargetRole
    rating: int
    comment: str | None
    created_at: datetime

    model_config = {"from_attributes": True}
