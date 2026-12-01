"""Phase 2: Sitzungen und Begegnungsgedächtnis (wer hat wen wann wo getroffen)."""

from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, utcnow
from app.models.characters import NPC, PC

ATTITUDES = ("allied", "friendly", "neutral", "suspicious", "hostile")
THREAD_KINDS = ("promise", "debt", "rumor", "consequence")
THREAD_STATUSES = ("open", "resolved", "dropped")

session_pcs = Table(
    "session_pcs",
    Base.metadata,
    Column("session_id", ForeignKey("sessions.id", ondelete="CASCADE"), primary_key=True),
    Column("pc_id", ForeignKey("pcs.id", ondelete="CASCADE"), primary_key=True),
)

interaction_npcs = Table(
    "interaction_npcs",
    Base.metadata,
    Column("interaction_id", ForeignKey("interactions.id", ondelete="CASCADE"), primary_key=True),
    Column("npc_id", ForeignKey("npcs.id", ondelete="CASCADE"), primary_key=True),
)

interaction_pcs = Table(
    "interaction_pcs",
    Base.metadata,
    Column("interaction_id", ForeignKey("interactions.id", ondelete="CASCADE"), primary_key=True),
    Column("pc_id", ForeignKey("pcs.id", ondelete="CASCADE"), primary_key=True),
)


class GameSession(TimestampMixin, Base):
    """Eine Spielsitzung. Heißt GameSession, um Verwechslung mit DB-Sessions zu vermeiden."""

    __tablename__ = "sessions"
    __table_args__ = (
        UniqueConstraint("campaign_id", "number", name="uq_sessions_campaign_number"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    number: Mapped[int] = mapped_column(Integer)
    real_date: Mapped[date | None] = mapped_column(Date)
    ingame_date: Mapped[str | None] = mapped_column(String(200))
    title: Mapped[str | None] = mapped_column(String(200))
    summary: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)

    pcs: Mapped[list[PC]] = relationship(secondary=session_pcs, lazy="selectin")

    @property
    def pc_ids(self) -> list[int]:
        return sorted(p.id for p in self.pcs)


class Interaction(TimestampMixin, Base):
    __tablename__ = "interactions"

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL"), index=True
    )
    location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), index=True
    )
    place: Mapped[str | None] = mapped_column(String(200))  # Freitext, z. B. ohne angelegten Ort
    ingame_date: Mapped[str | None] = mapped_column(String(200))
    whole_party: Mapped[bool] = mapped_column(default=False)
    summary: Mapped[str] = mapped_column(Text)
    details: Mapped[str | None] = mapped_column(Text)
    sort_key: Mapped[int] = mapped_column(Integer, default=0)

    npcs: Mapped[list[NPC]] = relationship(secondary=interaction_npcs, lazy="selectin")
    pcs: Mapped[list[PC]] = relationship(secondary=interaction_pcs, lazy="selectin")

    @property
    def npc_ids(self) -> list[int]:
        return sorted(n.id for n in self.npcs)

    @property
    def pc_ids(self) -> list[int]:
        return sorted(p.id for p in self.pcs)


class NPCAttitude(Base):
    """Haltungs-Historie: jede Änderung ein Eintrag; der jüngste ist der aktuelle Stand."""

    __tablename__ = "npc_attitudes"
    __table_args__ = (CheckConstraint(f"attitude IN {ATTITUDES}", name="attitude"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    npc_id: Mapped[int] = mapped_column(ForeignKey("npcs.id", ondelete="CASCADE"), index=True)
    pc_id: Mapped[int | None] = mapped_column(
        ForeignKey("pcs.id", ondelete="CASCADE")
    )  # None = Gruppe
    attitude: Mapped[str] = mapped_column(String(20))
    reason: Mapped[str | None] = mapped_column(Text)
    interaction_id: Mapped[int | None] = mapped_column(
        ForeignKey("interactions.id", ondelete="SET NULL")
    )
    session_id: Mapped[int | None] = mapped_column(ForeignKey("sessions.id", ondelete="SET NULL"))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Thread(TimestampMixin, Base):
    """Offene Fäden: Versprechen, Schulden, Gerüchte, ausgelöste Konsequenzen."""

    __tablename__ = "threads"
    __table_args__ = (
        CheckConstraint(f"kind IN {THREAD_KINDS}", name="kind"),
        CheckConstraint(f"status IN {THREAD_STATUSES}", name="status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20))
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="open")
    origin_interaction_id: Mapped[int | None] = mapped_column(
        ForeignKey("interactions.id", ondelete="SET NULL")
    )
    npc_id: Mapped[int | None] = mapped_column(ForeignKey("npcs.id", ondelete="SET NULL"))
    pc_id: Mapped[int | None] = mapped_column(ForeignKey("pcs.id", ondelete="SET NULL"))
    due_note: Mapped[str | None] = mapped_column(String(200))
    resolved_session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL")
    )


class EntityLink(Base):
    """Backlink-Index – aus [[typ:id|Name]]-Erwähnungen abgeleitet, jederzeit neu aufbaubar."""

    __tablename__ = "entity_links"

    source_type: Mapped[str] = mapped_column(String(20), primary_key=True)
    source_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_field: Mapped[str] = mapped_column(String(50), primary_key=True)
    target_type: Mapped[str] = mapped_column(String(20), primary_key=True)
    target_id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    campaign_id: Mapped[int] = mapped_column(Integer, index=True)
