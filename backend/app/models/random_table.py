from sqlalchemy import CheckConstraint, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

TABLE_CATEGORIES = ("names", "encounters", "loot", "weather", "rumors", "other")


class RandomTable(TimestampMixin, Base):
    """Zufallstabelle der Kampagne. Einträge: eine Zeile pro Eintrag, optional mit Gewicht
    am Anfang („3× Goblin-Patrouille“ oder „3x …“); leere Zeilen und „#…“ zählen nicht."""

    __tablename__ = "random_tables"
    __table_args__ = (
        CheckConstraint(
            "category IN (" + ", ".join(f"'{c}'" for c in TABLE_CATEGORIES) + ")",
            name="category",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(20), default="other")
    entries: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
