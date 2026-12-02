"""Spieleransicht v2: Handouts pro Kampagne (Briefe, Bilder, Notizen zum Zeigen)."""

from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import Handout
from app.routers.campaigns import get_campaign_or_404
from app.schemas import HandoutCreate, HandoutOut, HandoutUpdate
from app.services import crud

router = APIRouter(tags=["handouts"])


@router.get("/api/campaigns/{campaign_id}/handouts", response_model=list[HandoutOut])
def list_handouts(
    campaign_id: int, q: str | None = None, session: Session = Depends(get_session)
) -> list[Handout]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(Handout).where(Handout.campaign_id == campaign_id, Handout.deleted_at.is_(None))
    stmt = crud.search(stmt, q, Handout.title)
    return list(session.scalars(stmt.order_by(func.lower(Handout.title))))


@router.post(
    "/api/campaigns/{campaign_id}/handouts",
    response_model=HandoutOut,
    status_code=status.HTTP_201_CREATED,
)
def create_handout(
    campaign_id: int, body: HandoutCreate, session: Session = Depends(get_session)
) -> Handout:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    crud.check_media(session, campaign_id, values)
    handout = Handout(campaign_id=campaign_id, **values)
    session.add(handout)
    session.commit()
    return handout


@router.get("/api/handouts/{handout_id}", response_model=HandoutOut)
def get_handout(handout_id: int, session: Session = Depends(get_session)) -> Handout:
    return crud.get_or_404(session, Handout, handout_id)


@router.patch("/api/handouts/{handout_id}", response_model=HandoutOut)
def update_handout(
    handout_id: int, body: HandoutUpdate, session: Session = Depends(get_session)
) -> Handout:
    handout = crud.get_or_404(session, Handout, handout_id)
    values = crud.patch_values(body, {"title"})
    crud.check_media(session, handout.campaign_id, values)
    crud.apply(handout, values)
    session.commit()
    return handout


@router.delete("/api/handouts/{handout_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_handout(handout_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, Handout, handout_id))


@router.post("/api/handouts/{handout_id}/restore", response_model=HandoutOut)
def restore_handout(handout_id: int, session: Session = Depends(get_session)) -> Handout:
    handout = crud.get_or_404(session, Handout, handout_id, deleted=True)
    crud.restore(session, handout)
    return handout
