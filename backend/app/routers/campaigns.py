from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import Campaign
from app.models.base import utcnow
from app.schemas import CampaignCreate, CampaignOut, CampaignUpdate, TrashEntryOut
from app.services import trash

router = APIRouter(prefix="/api/campaigns", tags=["campaigns"])


def get_campaign_or_404(campaign_id: int, session: Session) -> Campaign:
    campaign = session.get(Campaign, campaign_id)
    if campaign is None or campaign.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kampagne nicht gefunden")
    return campaign


@router.get("", response_model=list[CampaignOut])
def list_campaigns(session: Session = Depends(get_session)) -> list[Campaign]:
    stmt = select(Campaign).where(Campaign.deleted_at.is_(None)).order_by(Campaign.name)
    return list(session.scalars(stmt))


@router.post("", response_model=CampaignOut, status_code=status.HTTP_201_CREATED)
def create_campaign(body: CampaignCreate, session: Session = Depends(get_session)) -> Campaign:
    campaign = Campaign(**body.model_dump())
    session.add(campaign)
    session.commit()
    return campaign


@router.get("/{campaign_id}", response_model=CampaignOut)
def get_campaign(campaign_id: int, session: Session = Depends(get_session)) -> Campaign:
    return get_campaign_or_404(campaign_id, session)


@router.patch("/{campaign_id}", response_model=CampaignOut)
def update_campaign(
    campaign_id: int, body: CampaignUpdate, session: Session = Depends(get_session)
) -> Campaign:
    campaign = get_campaign_or_404(campaign_id, session)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(campaign, key, value)
    session.commit()
    return campaign


@router.delete("/{campaign_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_campaign(campaign_id: int, session: Session = Depends(get_session)) -> None:
    """Soft Delete: Kampagne landet im Papierkorb, Daten bleiben erhalten."""
    campaign = get_campaign_or_404(campaign_id, session)
    campaign.deleted_at = utcnow()
    session.commit()


@router.get("/{campaign_id}/trash", response_model=list[TrashEntryOut])
def list_trash(campaign_id: int, session: Session = Depends(get_session)) -> list[TrashEntryOut]:
    """Papierkorb der Kampagne: alle gelöschten Einträge, zuletzt gelöschte zuerst."""
    get_campaign_or_404(campaign_id, session)
    return [TrashEntryOut.model_validate(asdict(e)) for e in trash.list_trash(session, campaign_id)]
