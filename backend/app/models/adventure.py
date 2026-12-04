"""Phase 4: Abenteuer, Szenen (mögliche Encounter), Verzweigungen, Belohnungen, Quests."""

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin

ADVENTURE_STATUSES = ("planned", "running", "finished", "abandoned")
SCENE_TYPES = ("combat", "social", "exploration", "mixed")
SCENE_STATUSES = ("planned", "played", "skipped")
SCENE_ROLES = ("enemy", "ally", "neutral", "quest_giver")
QUEST_TYPES = ("main", "side", "personal")
QUEST_STATUSES = ("open", "active", "completed", "failed")


class Adventure(TimestampMixin, Base):
    __tablename__ = "adventures"
    __table_args__ = (CheckConstraint(f"status IN {ADVENTURE_STATUSES}", name="status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    main_goal: Mapped[str | None] = mapped_column(Text)
    summary: Mapped[str | None] = mapped_column(Text)
    possible_outcomes: Mapped[str | None] = mapped_column(Text)
    dm_notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="planned")

    hooks: Mapped[list["AdventureHook"]] = relationship(
        cascade="all, delete-orphan", order_by="AdventureHook.sort_order", lazy="selectin"
    )
    factions: Mapped[list["AdventureFaction"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin"
    )


class AdventureHook(Base):
    __tablename__ = "adventure_hooks"

    id: Mapped[int] = mapped_column(primary_key=True)
    adventure_id: Mapped[int] = mapped_column(
        ForeignKey("adventures.id", ondelete="CASCADE"), index=True
    )
    text: Mapped[str] = mapped_column(Text)
    pc_id: Mapped[int | None] = mapped_column(ForeignKey("pcs.id", ondelete="SET NULL"))
    used: Mapped[bool] = mapped_column(default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class AdventureFaction(Base):
    __tablename__ = "adventure_factions"

    adventure_id: Mapped[int] = mapped_column(
        ForeignKey("adventures.id", ondelete="CASCADE"), primary_key=True
    )
    faction_id: Mapped[int] = mapped_column(
        ForeignKey("factions.id", ondelete="CASCADE"), primary_key=True
    )
    role: Mapped[str | None] = mapped_column(String(200))


class Scene(TimestampMixin, Base):
    __tablename__ = "scenes"
    __table_args__ = (
        CheckConstraint(f"type IN {SCENE_TYPES}", name="type"),
        CheckConstraint(f"status IN {SCENE_STATUSES}", name="status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    adventure_id: Mapped[int] = mapped_column(
        ForeignKey("adventures.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    type: Mapped[str] = mapped_column(String(20), default="combat")
    location_id: Mapped[int | None] = mapped_column(ForeignKey("locations.id", ondelete="SET NULL"))
    map_id: Mapped[int | None] = mapped_column(ForeignKey("maps.id", ondelete="SET NULL"))
    description: Mapped[str | None] = mapped_column(Text)
    tactics: Mapped[str | None] = mapped_column(Text)  # Taktik der Gegner / Verlauf
    music_mood: Mapped[str | None] = mapped_column(String(100))  # Stimmung = Musik-Unterordner
    status: Mapped[str] = mapped_column(String(20), default="planned")
    played_session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL")
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    participants: Mapped[list["SceneNPC"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin"
    )
    branches: Mapped[list["SceneBranch"]] = relationship(
        cascade="all, delete-orphan",
        lazy="selectin",
        foreign_keys="SceneBranch.from_scene_id",
        order_by="SceneBranch.id",
    )


class SceneNPC(Base):
    __tablename__ = "scene_npcs"
    __table_args__ = (
        CheckConstraint(f"role IN {SCENE_ROLES}", name="role"),
        CheckConstraint("count >= 1", name="count"),
    )

    scene_id: Mapped[int] = mapped_column(
        ForeignKey("scenes.id", ondelete="CASCADE"), primary_key=True
    )
    npc_id: Mapped[int] = mapped_column(ForeignKey("npcs.id", ondelete="CASCADE"), primary_key=True)
    role: Mapped[str] = mapped_column(String(20), default="enemy")
    count: Mapped[int] = mapped_column(Integer, default=1)
    # Zustand der Gruppe zu Kampfbeginn: Prozent der TP (50 = „Verletzt“, 150 = „Elite“)
    hp_percent: Mapped[int] = mapped_column(Integer, default=100, server_default="100")
    # Einzeln eingestellt (None = alle wie die Gruppe): je Gegner {hp_percent, conditions}
    members: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)


class SceneBranch(Base):
    """„Was-wäre-wenn“: Wenn <Bedingung>, geht es weiter mit <Szene> (oder offen)."""

    __tablename__ = "scene_branches"

    id: Mapped[int] = mapped_column(primary_key=True)
    from_scene_id: Mapped[int] = mapped_column(
        ForeignKey("scenes.id", ondelete="CASCADE"), index=True
    )
    to_scene_id: Mapped[int | None] = mapped_column(ForeignKey("scenes.id", ondelete="SET NULL"))
    condition: Mapped[str] = mapped_column(Text)


class Quest(TimestampMixin, Base):
    __tablename__ = "quests"
    __table_args__ = (
        CheckConstraint(f"type IN {QUEST_TYPES}", name="type"),
        CheckConstraint(f"status IN {QUEST_STATUSES}", name="status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    adventure_id: Mapped[int | None] = mapped_column(
        ForeignKey("adventures.id", ondelete="SET NULL"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    type: Mapped[str] = mapped_column(String(20), default="side")
    status: Mapped[str] = mapped_column(String(20), default="open")
    giver_npc_id: Mapped[int | None] = mapped_column(ForeignKey("npcs.id", ondelete="SET NULL"))
    location_id: Mapped[int | None] = mapped_column(ForeignKey("locations.id", ondelete="SET NULL"))
    description: Mapped[str | None] = mapped_column(Text)
    player_description: Mapped[str | None] = mapped_column(Text)  # so kennen die Spieler sie
    dm_notes: Mapped[str | None] = mapped_column(Text)
    started_session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL")
    )
    ended_session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL")
    )

    updates: Mapped[list["QuestUpdate"]] = relationship(
        cascade="all, delete-orphan", order_by="QuestUpdate.id", lazy="selectin"
    )


class QuestUpdate(TimestampMixin, Base):
    __tablename__ = "quest_updates"

    id: Mapped[int] = mapped_column(primary_key=True)
    quest_id: Mapped[int] = mapped_column(ForeignKey("quests.id", ondelete="CASCADE"), index=True)
    session_id: Mapped[int | None] = mapped_column(ForeignKey("sessions.id", ondelete="SET NULL"))
    text: Mapped[str] = mapped_column(Text)


class Reward(TimestampMixin, Base):
    """Loot und Belohnungen – an Szene oder Quest geplant, später einem PC zugeteilt."""

    __tablename__ = "rewards"

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    scene_id: Mapped[int | None] = mapped_column(
        ForeignKey("scenes.id", ondelete="SET NULL"), index=True
    )
    quest_id: Mapped[int | None] = mapped_column(
        ForeignKey("quests.id", ondelete="SET NULL"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    value_gp: Mapped[int | None] = mapped_column(Integer)
    given_to_pc_id: Mapped[int | None] = mapped_column(ForeignKey("pcs.id", ondelete="SET NULL"))
    given_session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL")
    )
