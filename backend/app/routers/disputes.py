from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.deps import CurrentUser
from app.models.charger import Charger
from app.models.dispute import Dispute, DisputeStatus
from app.models.session import ChargingSession
from app.schemas.dispute import DisputeCreate, DisputeOut

router = APIRouter(prefix="/disputes", tags=["disputes"])


@router.post("", response_model=DisputeOut, status_code=status.HTTP_201_CREATED)
async def open_dispute(
    body: DisputeCreate,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Dispute:
    if body.session_id is not None:
        s = await db.get(ChargingSession, body.session_id)
        if not s or not s.booking:
            raise HTTPException(status_code=404, detail="Session not found")
        b = s.booking
        c = await db.get(Charger, b.charger_id)
        if not c or (b.driver_id != user.id and c.host_id != user.id):
            raise HTTPException(status_code=403, detail="Not a party to this session")
    d = Dispute(
        session_id=body.session_id,
        opened_by_id=user.id,
        title=body.title,
        description=body.description,
        status=DisputeStatus.open,
    )
    db.add(d)
    await db.flush()
    await db.refresh(d)
    return d


@router.get("/mine", response_model=list[DisputeOut])
async def my_disputes(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Dispute]:
    q = select(Dispute).where(Dispute.opened_by_id == user.id).order_by(Dispute.created_at.desc())
    return list((await db.execute(q)).scalars().all())
