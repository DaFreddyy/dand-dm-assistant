"""Phase 5: Hausregeln pro Kampagne. Die SRD-Regeln selbst liegen gebündelt im Frontend."""

from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import HouseRule
from app.routers.campaigns import get_campaign_or_404
from app.schemas import HouseRuleCreate, HouseRuleOut, HouseRuleUpdate
from app.services import crud

router = APIRouter(tags=["rules"])

NON_NULLABLE = {"title", "lang", "category", "aliases", "override_mode"}


def _clean_aliases(values: dict) -> None:
    if "aliases" in values and values["aliases"] is not None:
        values["aliases"] = [a.strip() for a in values["aliases"] if a and a.strip()]


@router.get("/api/campaigns/{campaign_id}/house-rules", response_model=list[HouseRuleOut])
def list_house_rules(campaign_id: int, session: Session = Depends(get_session)) -> list[HouseRule]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(HouseRule).where(
        HouseRule.campaign_id == campaign_id, HouseRule.deleted_at.is_(None)
    )
    return list(session.scalars(stmt.order_by(func.lower(HouseRule.title))))


@router.post(
    "/api/campaigns/{campaign_id}/house-rules",
    response_model=HouseRuleOut,
    status_code=status.HTTP_201_CREATED,
)
def create_house_rule(
    campaign_id: int, body: HouseRuleCreate, session: Session = Depends(get_session)
) -> HouseRule:
    get_campaign_or_404(campaign_id, session)
    values = body.model_dump()
    _clean_aliases(values)
    rule = HouseRule(campaign_id=campaign_id, **values)
    session.add(rule)
    session.commit()
    return rule


@router.get("/api/house-rules/{rule_id}", response_model=HouseRuleOut)
def get_house_rule(rule_id: int, session: Session = Depends(get_session)) -> HouseRule:
    return crud.get_or_404(session, HouseRule, rule_id)


@router.patch("/api/house-rules/{rule_id}", response_model=HouseRuleOut)
def update_house_rule(
    rule_id: int, body: HouseRuleUpdate, session: Session = Depends(get_session)
) -> HouseRule:
    rule = crud.get_or_404(session, HouseRule, rule_id)
    values = crud.patch_values(body, NON_NULLABLE)
    _clean_aliases(values)
    crud.apply(rule, values)
    session.commit()
    return rule


@router.delete("/api/house-rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_house_rule(rule_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, HouseRule, rule_id))


@router.post("/api/house-rules/{rule_id}/restore", response_model=HouseRuleOut)
def restore_house_rule(rule_id: int, session: Session = Depends(get_session)) -> HouseRule:
    rule = crud.get_or_404(session, HouseRule, rule_id, deleted=True)
    crud.restore(session, rule)
    return rule
