import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import init_db
from app.routers import admin, ai_routes, auth, bookings, chargers, disputes, payments, reviews, sessions

logging.basicConfig(level=logging.INFO)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(
    title="VoltShare API",
    description="Peer-to-peer EV charging sharing network — hosts, drivers, sessions, AI pricing.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

prefix = settings.api_v1_prefix
app.include_router(auth.router, prefix=prefix)
app.include_router(chargers.router, prefix=prefix)
app.include_router(bookings.router, prefix=prefix)
app.include_router(sessions.router, prefix=prefix)
app.include_router(payments.router, prefix=prefix)
app.include_router(reviews.router, prefix=prefix)
app.include_router(disputes.router, prefix=prefix)
app.include_router(ai_routes.router, prefix=prefix)
app.include_router(admin.router, prefix=prefix)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "service": "voltshare-api"}
