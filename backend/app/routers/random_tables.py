"""Zufallstabellen pro Kampagne (Namen, Begegnungen, Beute, Wetter, Gerüchte).

Gewürfelt wird im Frontend (`lib/randomTables.ts`); hier nur Pflege und Papierkorb.
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import RandomTable
from app.routers.campaigns import get_campaign_or_404
from app.schemas import RandomTableCreate, RandomTableOut, RandomTableUpdate
from app.services import crud

router = APIRouter(tags=["random_tables"])


@router.get("/api/campaigns/{campaign_id}/random-tables", response_model=list[RandomTableOut])
def list_tables(
    campaign_id: int, q: str | None = None, session: Session = Depends(get_session)
) -> list[RandomTable]:
    get_campaign_or_404(campaign_id, session)
    stmt = select(RandomTable).where(
        RandomTable.campaign_id == campaign_id, RandomTable.deleted_at.is_(None)
    )
    stmt = crud.search(stmt, q, RandomTable.name)
    return list(session.scalars(stmt.order_by(RandomTable.category, func.lower(RandomTable.name))))


@router.post(
    "/api/campaigns/{campaign_id}/random-tables",
    response_model=RandomTableOut,
    status_code=status.HTTP_201_CREATED,
)
def create_table(
    campaign_id: int, body: RandomTableCreate, session: Session = Depends(get_session)
) -> RandomTable:
    get_campaign_or_404(campaign_id, session)
    table = RandomTable(campaign_id=campaign_id, **body.model_dump())
    session.add(table)
    session.commit()
    return table


@router.get("/api/random-tables/{table_id}", response_model=RandomTableOut)
def get_table(table_id: int, session: Session = Depends(get_session)) -> RandomTable:
    return crud.get_or_404(session, RandomTable, table_id)


@router.patch("/api/random-tables/{table_id}", response_model=RandomTableOut)
def update_table(
    table_id: int, body: RandomTableUpdate, session: Session = Depends(get_session)
) -> RandomTable:
    table = crud.get_or_404(session, RandomTable, table_id)
    crud.apply(table, crud.patch_values(body, {"name", "category"}))
    session.commit()
    return table


@router.delete("/api/random-tables/{table_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_table(table_id: int, session: Session = Depends(get_session)) -> None:
    crud.soft_delete(session, crud.get_or_404(session, RandomTable, table_id))


@router.post("/api/random-tables/{table_id}/restore", response_model=RandomTableOut)
def restore_table(table_id: int, session: Session = Depends(get_session)) -> RandomTable:
    table = crud.get_or_404(session, RandomTable, table_id, deleted=True)
    crud.restore(session, table)
    return table
