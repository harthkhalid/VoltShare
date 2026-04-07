import enum
from datetime import datetime
from typing import TYPE_CHECKING, Any

from geoalchemy2 import Geography
from sqlalchemy import Boolean, DateTime, Enum, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.user import User


class ChargerLiveStatus(str, enum.Enum):
    available = "available"
    charging_own = "charging_own"
    offline = "offline"


class Charger(Base):
    __tablename__ = "chargers"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    host_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    charger_type: Mapped[str] = mapped_column(String(80), default="wallbox")
    kw_speed: Mapped[float] = mapped_column(Float, nullable=False)
    connector_type: Mapped[str] = mapped_column(String(80), nullable=False)

    # PostGIS geography point (lon, lat) SRID 4326
    location: Mapped[Any] = mapped_column(Geography(geometry_type="POINT", srid=4326), nullable=False)

    address_line: Mapped[str] = mapped_column(String(500), default="")
    city: Mapped[str] = mapped_column(String(120), default="")
    country: Mapped[str] = mapped_column(String(80), default="")

    base_price_kwh: Mapped[float] = mapped_column(Float, nullable=False)
    base_price_hour: Mapped[float] = mapped_column(Float, nullable=False)
    availability_schedule: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    live_status: Mapped[ChargerLiveStatus] = mapped_column(
        Enum(ChargerLiveStatus, name="charger_live_status"),
        default=ChargerLiveStatus.available,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    avg_rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    rating_count: Mapped[int] = mapped_column(Integer, default=0)

    ai_recommended_kwh: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_recommended_hour: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_recommendation_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    host: Mapped["User"] = relationship(back_populates="chargers")
    bookings: Mapped[list["Booking"]] = relationship(back_populates="charger", cascade="all, delete-orphan")
