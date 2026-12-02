"""Phase 5: Tags – frei vergebbare Schlagwörter für alle Einträge einer Kampagne."""

from sqlalchemy import ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

TAG_COLORS = ("gray", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink")


class Tag(TimestampMixin, Base):
    __tablename__ = "tags"
    __table_args__ = (UniqueConstraint("campaign_id", "name", name="uq_tags_campaign_name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(60))
    color: Mapped[str | None] = mapped_column(String(20))


class EntityTag(Base):
    """Zuordnung Tag ↔ Eintrag, bewusst polymorph (Typ + ID wie bei entity_links)."""

    __tablename__ = "entity_tags"
    __table_args__ = (Index("ix_entity_tags_entity", "entity_type", "entity_id"),)

    tag_id: Mapped[int] = mapped_column(ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True)
    entity_type: Mapped[str] = mapped_column(String(20), primary_key=True)
    entity_id: Mapped[int] = mapped_column(Integer, primary_key=True)
