"""Phase 5: Zeitleiste – eigene Ereignisse der Spielwelt (Geschichte, Hintergrund, Termine)."""

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class TimelineEvent(TimestampMixin, Base):
    __tablename__ = "timeline_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    ingame_date: Mapped[str | None] = mapped_column(String(200))  # Freitext wie bei Sitzungen
    description: Mapped[str | None] = mapped_column(Text)
    session_id: Mapped[int | None] = mapped_column(  # optional: in welcher Sitzung es geschah
        ForeignKey("sessions.id", ondelete="SET NULL")
    )
