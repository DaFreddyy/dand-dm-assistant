from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

MEDIA_KINDS = ("portrait", "map", "handout", "other")


class Media(TimestampMixin, Base):
    __tablename__ = "media"
    __table_args__ = (
        UniqueConstraint("campaign_id", "sha256", name="uq_media_campaign_sha256"),
        CheckConstraint(f"kind IN {MEDIA_KINDS}", name="kind"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20))
    sha256: Mapped[str] = mapped_column(String(64))
    original_name: Mapped[str | None] = mapped_column(String(500))
    mime: Mapped[str] = mapped_column(String(100))
    ext: Mapped[str] = mapped_column(String(10))
    width: Mapped[int | None] = mapped_column(Integer)
    height: Mapped[int | None] = mapped_column(Integer)
    bytes: Mapped[int] = mapped_column(Integer)
    has_tiles: Mapped[bool] = mapped_column(default=False)
