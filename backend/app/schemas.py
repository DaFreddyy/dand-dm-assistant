from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MediaKind = Literal["portrait", "map", "handout", "other"]


class CampaignCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    ingame_calendar: str | None = None


class CampaignUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    ingame_calendar: str | None = None


class CampaignOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    ingame_calendar: str | None
    created_at: datetime
    updated_at: datetime


class MediaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    campaign_id: int
    kind: MediaKind
    original_name: str | None
    mime: str
    width: int | None
    height: int | None
    bytes: int
    created_at: datetime


class Health(BaseModel):
    status: Literal["ok"]
    version: str
