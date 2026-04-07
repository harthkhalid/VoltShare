from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.deps import AdminUser
from app.models.dispute import Dispute
from app.models.session import ChargingSession
from app.models.user import User
from app.schemas.dispute import DisputeOut, DisputeUpdateAdmin
from app.schemas.session import SessionOut

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/sessions", response_model=list[SessionOut])
async def list_all_sessions(
    _: AdminUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 200,
) -> list[ChargingSession]:
    q = (
        select(ChargingSession)
        .options(selectinload(ChargingSession.booking))
        .order_by(ChargingSession.id.desc())
        .limit(min(limit, 500))
    )
    return list((await db.execute(q)).scalars().all())


@router.get("/disputes", response_model=list[DisputeOut])
async def list_disputes(
    _: AdminUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 200,
) -> list[Dispute]:
    q = select(Dispute).order_by(Dispute.created_at.desc()).limit(min(limit, 500))
    return list((await db.execute(q)).scalars().all())


@router.patch("/disputes/{dispute_id}", response_model=DisputeOut)
async def update_dispute(
    dispute_id: int,
    body: DisputeUpdateAdmin,
    _: AdminUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Dispute:
    d = await db.get(Dispute, dispute_id)
    if not d:
        raise HTTPException(status_code=404, detail="Dispute not found")
    data = body.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(d, k, v)
    await db.flush()
    await db.refresh(d)
    return d


@router.get("/users", response_model=list[dict])
async def list_users(
    _: AdminUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 200,
) -> list[dict]:
    q = select(User).order_by(User.id.asc()).limit(min(limit, 500))
    users = (await db.execute(q)).scalars().all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "is_host": u.is_host,
            "is_driver": u.is_driver,
            "is_superuser": u.is_superuser,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.get("/reports/summary")
async def reported_issues_summary(
    _: AdminUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Disputes without a session are treated as general reports."""
    q = select(Dispute).where(Dispute.session_id.is_(None))
    rows = (await db.execute(q)).scalars().all()
    return {"general_reports": len(rows), "sample": [d.title for d in rows[:10]]}
