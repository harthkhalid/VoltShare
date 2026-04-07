import asyncio
import json
import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import AsyncSessionLocal, get_db
from app.deps import CurrentUser
from app.models.booking import Booking, BookingStatus
from app.models.charger import Charger
from app.models.payment import Payment, PaymentStatus, Payout, PayoutStatus
from app.models.session import ChargingSession, SessionStatus
from app.schemas.session import SessionOut, SessionStartByQr, SessionTelemetry
from app.security import safe_decode_token
from app.services.openai_client import explain_anomaly, heuristic_anomaly
from app.websocket_manager import session_ws_manager

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.get("/mine", response_model=list[SessionOut])
async def my_sessions(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[ChargingSession]:
    q = (
        select(ChargingSession)
        .join(Booking, ChargingSession.booking_id == Booking.id)
        .join(Charger, Booking.charger_id == Charger.id)
        .where((Booking.driver_id == user.id) | (Charger.host_id == user.id))
        .order_by(ChargingSession.id.desc())
    )
    return list((await db.execute(q)).scalars().all())


async def _get_session_for_user(
    db: AsyncSession, session_id: int, user_id: int
) -> tuple[ChargingSession, Booking, Charger]:
    q = (
        select(ChargingSession)
        .options(selectinload(ChargingSession.booking).selectinload(Booking.charger))
        .where(ChargingSession.id == session_id)
    )
    s = (await db.execute(q)).scalar_one_or_none()
    if not s or not s.booking:
        raise HTTPException(status_code=404, detail="Session not found")
    b = s.booking
    c = b.charger
    if b.driver_id != user_id and c.host_id != user_id:
        raise HTTPException(status_code=403, detail="Not allowed")
    return s, b, c


@router.get("/{session_id}/stream")
async def session_sse(
    session_id: int,
    token: Annotated[str, Query(description="JWT access token")],
) -> StreamingResponse:
    """Server-Sent Events alternative to WebSocket for session snapshots."""

    payload = safe_decode_token(token)
    if not payload or payload.get("sub") is None:
        raise HTTPException(status_code=401, detail="Invalid token")
    user_id = int(payload["sub"])

    async def event_gen():
        async with AsyncSessionLocal() as db:
            try:
                s, _, _ = await _get_session_for_user(db, session_id, user_id)
                snap = SessionOut.model_validate(s).model_dump(mode="json")
                yield f"data: {json.dumps(snap)}\n\n"
            except HTTPException:
                yield 'data: {"error":"forbidden"}\n\n'
                return
        while True:
            await asyncio.sleep(20)
            yield "event: ping\ndata: {}\n\n"

    return StreamingResponse(event_gen(), media_type="text/event-stream")


@router.get("/{session_id}", response_model=SessionOut)
async def get_session(
    session_id: int,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChargingSession:
    s, _, _ = await _get_session_for_user(db, session_id, user.id)
    return s


@router.get("/by-token/{qr_token}", response_model=SessionOut)
async def session_by_token(
    qr_token: str,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChargingSession:
    q = (
        select(ChargingSession)
        .options(selectinload(ChargingSession.booking).selectinload(Booking.charger))
        .where(ChargingSession.qr_token == qr_token)
    )
    s = (await db.execute(q)).scalar_one_or_none()
    if not s or not s.booking:
        raise HTTPException(status_code=404, detail="Invalid QR token")
    b = s.booking
    c = b.charger
    if b.driver_id != user.id and c.host_id != user.id:
        raise HTTPException(status_code=403, detail="Not allowed")
    return s


@router.post("/start", response_model=SessionOut)
async def start_session(
    body: SessionStartByQr,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChargingSession:
    q = (
        select(ChargingSession)
        .options(selectinload(ChargingSession.booking).selectinload(Booking.charger))
        .where(ChargingSession.qr_token == body.qr_token)
    )
    s = (await db.execute(q)).scalar_one_or_none()
    if not s or not s.booking:
        raise HTTPException(status_code=404, detail="Invalid QR token")
    b, c = s.booking, s.booking.charger
    if b.driver_id != user.id:
        raise HTTPException(status_code=403, detail="Only the driver can start charging")
    if b.status != BookingStatus.confirmed:
        raise HTTPException(status_code=409, detail="Booking not confirmed")
    if s.status not in (SessionStatus.scheduled, SessionStatus.active):
        raise HTTPException(status_code=409, detail="Session not startable")
    now = datetime.now(timezone.utc)
    if not (b.start_time <= now <= b.end_time):
        raise HTTPException(status_code=409, detail="Outside booking window")
    s.status = SessionStatus.active
    s.started_at = now
    await db.flush()
    await db.refresh(s)
    await session_ws_manager.broadcast(
        s.id,
        {
            "type": "session_update",
            "session_id": s.id,
            "status": s.status.value,
            "energy_kwh": s.energy_kwh,
            "cost_accrued": s.cost_accrued,
        },
    )
    return s


@router.post("/{session_id}/stop", response_model=SessionOut)
async def stop_session(
    session_id: int,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChargingSession:
    s, b, c = await _get_session_for_user(db, session_id, user.id)
    if s.status != SessionStatus.active:
        raise HTTPException(status_code=409, detail="Session not active")
    now = datetime.now(timezone.utc)
    s.ended_at = now
    s.status = SessionStatus.completed
    b.status = BookingStatus.completed

    planned_h = max(0.01, (b.end_time - b.start_time).total_seconds() / 3600)
    active_h = max(0.01, (now - (s.started_at or now)).total_seconds() / 3600)
    heur = heuristic_anomaly(planned_h, active_h, s.energy_kwh, c.kw_speed)
    flags = list(s.anomaly_flags or [])
    if heur.get("is_anomaly"):
        flags.extend(heur.get("reasons") or [])
        try:
            ai = await explain_anomaly(
                planned_hours=planned_h,
                active_hours=active_h,
                energy_kwh=s.energy_kwh,
                kw=c.kw_speed,
                cost=s.cost_accrued,
                flags=", ".join(flags) or "none",
            )
            if ai.get("is_anomaly"):
                s.status = SessionStatus.disputed
                flags.append("ai_flagged")
        except Exception:  # noqa: BLE001
            if heur.get("is_anomaly"):
                s.status = SessionStatus.disputed
    s.anomaly_flags = flags or None

    existing = await db.execute(select(Payment).where(Payment.session_id == s.id))
    if existing.scalar_one_or_none() is None:
        pay = Payment(
            session_id=s.id,
            user_id=b.driver_id,
            amount=round(s.cost_accrued, 2),
            stripe_mock_payment_intent_id=f"pi_mock_{uuid.uuid4().hex[:24]}",
            status=PaymentStatus.completed,
        )
        db.add(pay)
        host_share = round(s.cost_accrued * 0.85, 2)
        db.add(
            Payout(
                host_id=c.host_id,
                amount=host_share,
                stripe_mock_transfer_id=f"tr_mock_{uuid.uuid4().hex[:24]}",
                status=PayoutStatus.paid,
                period_label=now.strftime("%Y-%m"),
            )
        )

    await db.flush()
    await db.refresh(s)
    await session_ws_manager.broadcast(
        s.id,
        {
            "type": "session_update",
            "session_id": s.id,
            "status": s.status.value,
            "energy_kwh": s.energy_kwh,
            "cost_accrued": s.cost_accrued,
        },
    )
    return s


@router.patch("/{session_id}/telemetry", response_model=SessionOut)
async def telemetry(
    session_id: int,
    body: SessionTelemetry,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChargingSession:
    s, _, _ = await _get_session_for_user(db, session_id, user.id)
    if s.status != SessionStatus.active:
        raise HTTPException(status_code=409, detail="Session not active")
    s.energy_kwh = body.energy_kwh
    s.cost_accrued = body.cost_accrued
    await db.flush()
    await db.refresh(s)
    await session_ws_manager.broadcast(
        s.id,
        {
            "type": "session_update",
            "session_id": s.id,
            "status": s.status.value,
            "energy_kwh": s.energy_kwh,
            "cost_accrued": s.cost_accrued,
        },
    )
    return s


@router.websocket("/ws/{session_id}")
async def session_websocket(websocket: WebSocket, session_id: int, token: str | None = None) -> None:
    if not token:
        await websocket.close(code=4401)
        return
    payload = safe_decode_token(token)
    if not payload or payload.get("sub") is None:
        await websocket.close(code=4401)
        return
    user_id = int(payload["sub"])
    async with AsyncSessionLocal() as db:
        try:
            await _get_session_for_user(db, session_id, user_id)
        except HTTPException:
            await websocket.close(code=4403)
            return

    await session_ws_manager.connect(session_id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            if data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        session_ws_manager.disconnect(session_id, websocket)
