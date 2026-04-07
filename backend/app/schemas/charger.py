from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.models.charger import ChargerLiveStatus


class ChargerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    charger_type: str = Field(default="wallbox", max_length=80)
    kw_speed: float = Field(gt=0, le=500)
    connector_type: str = Field(min_length=1, max_length=80)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    address_line: str = Field(default="", max_length=500)
    city: str = Field(default="", max_length=120)
    country: str = Field(default="", max_length=80)
    base_price_kwh: float = Field(gt=0, le=10)
    base_price_hour: float = Field(gt=0, le=200)
    availability_schedule: dict[str, Any] | None = None


class ChargerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    charger_type: str | None = Field(default=None, max_length=80)
    kw_speed: float | None = Field(default=None, gt=0, le=500)
    connector_type: str | None = Field(default=None, max_length=80)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    address_line: str | None = Field(default=None, max_length=500)
    city: str | None = Field(default=None, max_length=120)
    country: str | None = Field(default=None, max_length=80)
    base_price_kwh: float | None = Field(default=None, gt=0, le=10)
    base_price_hour: float | None = Field(default=None, gt=0, le=200)
    availability_schedule: dict[str, Any] | None = None
    live_status: ChargerLiveStatus | None = None
    is_active: bool | None = None


class ChargerOut(BaseModel):
    id: int
    host_id: int
    name: str
    description: str | None
    charger_type: str
    kw_speed: float
    connector_type: str
    latitude: float
    longitude: float
    address_line: str
    city: str
    country: str
    base_price_kwh: float
    base_price_hour: float
    availability_schedule: dict[str, Any] | None
    live_status: ChargerLiveStatus
    is_active: bool
    avg_rating: float | None
    rating_count: int
    ai_recommended_kwh: float | None = None
    ai_recommended_hour: float | None = None
    ai_recommendation_updated_at: datetime | None = None
    distance_m: float | None = None

    model_config = {"from_attributes": True}


class ChargerSearchParams(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    radius_km: float = Field(default=10, gt=0, le=200)
    min_kw: float | None = Field(default=None, gt=0)
    max_price_kwh: float | None = Field(default=None, gt=0)
    connector_type: str | None = None
    min_rating: float | None = Field(default=None, ge=0, le=5)
