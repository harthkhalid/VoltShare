from celery import Celery
from celery.schedules import crontab

from app.config import get_settings

settings = get_settings()

celery_app = Celery(
    "voltshare",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)

celery_app.conf.beat_schedule = {
    "session-timeouts": {
        "task": "app.tasks.check_session_timeouts",
        "schedule": crontab(minute="*/5"),
    },
    "booking-reminders": {
        "task": "app.tasks.send_booking_reminders",
        "schedule": crontab(minute="*/15"),
    },
    "price-recalc": {
        "task": "app.tasks.recalculate_suggested_prices",
        "schedule": crontab(minute="*/30"),
    },
}

# Register task modules
import app.tasks  # noqa: E402, F401
