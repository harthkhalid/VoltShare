import enum
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, Enum, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.charger import Charger
    from app.models.dispute import Dispute
    from app.models.payment import Payment, Payout
    from app.models.review import Review
    from app.models.session import ChargingSession


class OAuthProvider(str, enum.Enum):
    email = "email"
    google = "google"
    apple = "apple"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)
    full_name: Mapped[str] = mapped_column(String(200), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_superuser: Mapped[bool] = mapped_column(Boolean, default=False)
    is_host: Mapped[bool] = mapped_column(Boolean, default=False)
    is_driver: Mapped[bool] = mapped_column(Boolean, default=True)

    oauth_provider: Mapped[str] = mapped_column(
        String(32), default=OAuthProvider.email.value, nullable=False
    )
    oauth_sub: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)

    driver_avg_rating: Mapped[float | None] = mapped_column(nullable=True)
    driver_rating_count: Mapped[int] = mapped_column(default=0)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    chargers: Mapped[list["Charger"]] = relationship(back_populates="host", cascade="all, delete-orphan")
    bookings_as_driver: Mapped[list["Booking"]] = relationship(
        back_populates="driver", foreign_keys="Booking.driver_id"
    )
    payments: Mapped[list["Payment"]] = relationship(back_populates="user")
    payouts: Mapped[list["Payout"]] = relationship(back_populates="host")
    reviews_written: Mapped[list["Review"]] = relationship(
        back_populates="author", foreign_keys="Review.author_id"
    )
    sessions_opened_disputes: Mapped[list["Dispute"]] = relationship(
        back_populates="opened_by", foreign_keys="Dispute.opened_by_id"
    )
