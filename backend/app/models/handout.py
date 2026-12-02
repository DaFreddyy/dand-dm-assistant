"""Spieleransicht v2: Handouts – Briefe, Bilder, Notizen zum Zeigen."""

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class Handout(TimestampMixin, Base):
    __tablename__ = "handouts"

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    media_id: Mapped[int | None] = mapped_column(ForeignKey("media.id", ondelete="SET NULL"))
    text: Mapped[str | None] = mapped_column(Text)  # sehen die Spieler
    dm_notes: Mapped[str | None] = mapped_column(Text)  # sehen sie nie
    shown_session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL")
    )
