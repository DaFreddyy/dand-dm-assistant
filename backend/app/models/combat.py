"""Phase 5: Initiative-Tracker – ein laufender Kampf pro Kampagne, Teilnehmer mit TP."""

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.characters import NPC, PC

COMBAT_STATUSES = ("active", "ended")
COMBATANT_KINDS = ("pc", "npc", "other")
# Größenkategorien (Regeln 2024) → belegte Felder je Seite auf der Battlemap
SIZES = ("tiny", "small", "medium", "large", "huge", "gargantuan")
SIZE_SQUARES = {"tiny": 1, "small": 1, "medium": 1, "large": 2, "huge": 3, "gargantuan": 4}


class Combat(TimestampMixin, Base):
    __tablename__ = "combats"
    __table_args__ = (
        CheckConstraint(f"status IN {COMBAT_STATUSES}", name="status"),
        CheckConstraint("round >= 1", name="round"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    session_id: Mapped[int | None] = mapped_column(ForeignKey("sessions.id", ondelete="SET NULL"))
    scene_id: Mapped[int | None] = mapped_column(ForeignKey("scenes.id", ondelete="SET NULL"))
    # Battlemap des Kampfes (beim Start aus der Szene übernommen)
    map_id: Mapped[int | None] = mapped_column(ForeignKey("maps.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(20), default="active")
    round: Mapped[int] = mapped_column(Integer, default=1)
    # wer gerade am Zug ist (None = Kampf noch nicht begonnen, Initiative wird ausgewürfelt)
    current_id: Mapped[int | None] = mapped_column(Integer)
    # Reihenfolge für die Spieleransicht freigegeben?
    shown_to_players: Mapped[bool] = mapped_column(default=False)

    combatants: Mapped[list["Combatant"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin", order_by="Combatant.id"
    )


class Combatant(TimestampMixin, Base):
    __tablename__ = "combatants"
    __table_args__ = (
        CheckConstraint(f"kind IN {COMBATANT_KINDS}", name="kind"),
        CheckConstraint(f"size IN {SIZES}", name="size"),
        CheckConstraint("(col IS NULL) = (row IS NULL)", name="position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    combat_id: Mapped[int] = mapped_column(ForeignKey("combats.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10), default="other")
    pc_id: Mapped[int | None] = mapped_column(ForeignKey("pcs.id", ondelete="SET NULL"))
    npc_id: Mapped[int | None] = mapped_column(ForeignKey("npcs.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(200))
    initiative: Mapped[int | None] = mapped_column(Integer)
    initiative_bonus: Mapped[int] = mapped_column(Integer, default=0)
    # TP nur für NPCs/Sonstige – bei Spielercharakteren gelten die Werte des Charakters
    hp_current: Mapped[int | None] = mapped_column(Integer)
    hp_max: Mapped[int | None] = mapped_column(Integer)
    hp_temp: Mapped[int] = mapped_column(Integer, default=0)
    ac: Mapped[int | None] = mapped_column(Integer)
    conditions: Mapped[list[str]] = mapped_column(JSON, default=list)  # Regel-IDs
    hidden: Mapped[bool] = mapped_column(default=False)  # für Spieler unsichtbar
    note: Mapped[str | None] = mapped_column(Text)
    # Position auf der Battlemap in Feldern (linke obere Ecke der Figur); NULL = nicht platziert
    col: Mapped[int | None] = mapped_column(Integer)
    row: Mapped[int | None] = mapped_column(Integer)
    size: Mapped[str] = mapped_column(String(12), default="medium", server_default="medium")

    pc: Mapped[PC | None] = relationship(lazy="selectin")
    npc: Mapped[NPC | None] = relationship(lazy="selectin")
