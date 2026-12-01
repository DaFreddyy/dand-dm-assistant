"""Hausregeln pro Kampagne – ergänzen oder ersetzen Regeln aus dem SRD."""

from sqlalchemy import JSON, CheckConstraint, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

RULE_CATEGORIES = (
    "condition",
    "action",
    "rule",
    "spell",
    "equipment",
    "magic_item",
    "weapon_mastery",
    "creature",
    "character_class",
    "origin",
    "feat",
    "other",
)


class HouseRule(TimestampMixin, Base):
    __tablename__ = "house_rules"
    __table_args__ = (
        CheckConstraint("lang IN ('de', 'en')", name="lang"),
        CheckConstraint(
            "category IN (" + ", ".join(f"'{c}'" for c in RULE_CATEGORIES) + ")",
            name="category",
        ),
        CheckConstraint("override_mode IN ('replace', 'supplement')", name="override_mode"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    lang: Mapped[str] = mapped_column(String(2), default="de")
    title: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(20), default="other")
    subcategory: Mapped[str | None] = mapped_column(String(100))
    # eine Zeile = ein Stichpunkt der Kurzfassung
    summary: Mapped[str | None] = mapped_column(Text)
    details: Mapped[str | None] = mapped_column(Text)  # Markdown
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list)
    # Regel-ID aus dem SRD (z. B. srd521:condition/prone), die ergänzt oder ersetzt wird
    overrides: Mapped[str | None] = mapped_column(String(200))
    override_mode: Mapped[str] = mapped_column(String(20), default="supplement")
    author: Mapped[str | None] = mapped_column(String(200))
