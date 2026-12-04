"""Phase 1: Fraktionen, Spielercharaktere (PCs) und Nicht-Spieler-Charaktere (NPCs)."""

from typing import TYPE_CHECKING

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.templates import StatTemplate

NPC_STATUSES = ("alive", "missing", "dead", "unknown")
ACTION_KINDS = ("attack", "ability", "reaction", "bonus", "legendary")
PROFICIENCIES = ("none", "proficient", "expertise")


def _media_fk() -> Mapped[int | None]:
    return mapped_column(ForeignKey("media.id", ondelete="SET NULL"))


class Faction(TimestampMixin, Base):
    __tablename__ = "factions"

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    goals: Mapped[str | None] = mapped_column(Text)
    secrets: Mapped[str | None] = mapped_column(Text)
    emblem_media_id: Mapped[int | None] = _media_fk()
    known_to_players: Mapped[bool] = mapped_column(default=False)


class PC(TimestampMixin, Base):
    __tablename__ = "pcs"
    __table_args__ = (CheckConstraint("level BETWEEN 1 AND 20", name="level"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    player_name: Mapped[str | None] = mapped_column(String(200))
    character_class: Mapped[str | None] = mapped_column("class", String(100))
    subclass: Mapped[str | None] = mapped_column(String(100))
    level: Mapped[int] = mapped_column(Integer, default=1)
    species: Mapped[str | None] = mapped_column(String(100))
    background: Mapped[str | None] = mapped_column(String(100))
    portrait_media_id: Mapped[int | None] = _media_fk()

    ac: Mapped[int | None] = mapped_column(Integer)
    hp_max: Mapped[int | None] = mapped_column(Integer)
    hp_current: Mapped[int | None] = mapped_column(Integer)
    hp_temp: Mapped[int] = mapped_column(Integer, default=0)
    speed: Mapped[str | None] = mapped_column(String(50))
    initiative_bonus: Mapped[int | None] = mapped_column(Integer)
    passive_perception: Mapped[int | None] = mapped_column(Integer)
    passive_insight: Mapped[int | None] = mapped_column(Integer)
    passive_investigation: Mapped[int | None] = mapped_column(Integer)
    save_str: Mapped[int | None] = mapped_column(Integer)
    save_dex: Mapped[int | None] = mapped_column(Integer)
    save_con: Mapped[int | None] = mapped_column(Integer)
    save_int: Mapped[int | None] = mapped_column(Integer)
    save_wis: Mapped[int | None] = mapped_column(Integer)
    save_cha: Mapped[int | None] = mapped_column(Integer)

    backstory: Mapped[str | None] = mapped_column(Text)
    goals: Mapped[str | None] = mapped_column(Text)
    secrets: Mapped[str | None] = mapped_column(Text)
    bonds: Mapped[str | None] = mapped_column(Text)
    dm_notes: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(default=True)
    # Charakterbogen (JSON, Format in schemas.CharacterSheet); RK, Initiative, Rettungswürfe,
    # passive Werte und Fertigkeiten werden daraus im Frontend berechnet und mitgespeichert
    sheet: Mapped[dict | None] = mapped_column(JSON)

    skills: Mapped[list["PCSkill"]] = relationship(
        cascade="all, delete-orphan", order_by="PCSkill.skill_key", lazy="selectin"
    )


class PCSkill(Base):
    __tablename__ = "pc_skills"
    __table_args__ = (CheckConstraint(f"proficiency IN {PROFICIENCIES}", name="proficiency"),)

    pc_id: Mapped[int] = mapped_column(ForeignKey("pcs.id", ondelete="CASCADE"), primary_key=True)
    skill_key: Mapped[str] = mapped_column(String(50), primary_key=True)
    bonus: Mapped[int] = mapped_column(Integer)
    proficiency: Mapped[str] = mapped_column(String(20), default="proficient")


class NPC(TimestampMixin, Base):
    __tablename__ = "npcs"
    __table_args__ = (CheckConstraint(f"status IN {NPC_STATUSES}", name="status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    title: Mapped[str | None] = mapped_column(String(200))
    faction_id: Mapped[int | None] = mapped_column(
        ForeignKey("factions.id", ondelete="SET NULL"), index=True
    )
    home_location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), index=True
    )
    current_location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), index=True
    )
    status: Mapped[str] = mapped_column(String(20), default="alive")
    is_generic: Mapped[bool] = mapped_column(default=False)
    portrait_media_id: Mapped[int | None] = _media_fk()

    appearance: Mapped[str | None] = mapped_column(Text)
    voice: Mapped[str | None] = mapped_column(Text)
    # mögliche Dialoge und typische Sätze (nur DM)
    dialogue: Mapped[str | None] = mapped_column(Text)
    motivation: Mapped[str | None] = mapped_column(Text)
    secrets: Mapped[str | None] = mapped_column(Text)
    backstory: Mapped[str | None] = mapped_column(Text)
    dm_notes: Mapped[str | None] = mapped_column(Text)

    ac: Mapped[int | None] = mapped_column(Integer)
    hp_max: Mapped[int | None] = mapped_column(Integer)
    speed: Mapped[str | None] = mapped_column(String(100))
    size: Mapped[str | None] = mapped_column(String(12))  # tiny … gargantuan
    str_score: Mapped[int | None] = mapped_column("str", Integer)
    dex_score: Mapped[int | None] = mapped_column("dex", Integer)
    con_score: Mapped[int | None] = mapped_column("con", Integer)
    int_score: Mapped[int | None] = mapped_column("int", Integer)
    wis_score: Mapped[int | None] = mapped_column("wis", Integer)
    cha_score: Mapped[int | None] = mapped_column("cha", Integer)
    challenge: Mapped[str | None] = mapped_column(String(20))
    key_bonuses: Mapped[str | None] = mapped_column(Text)
    # Schadensarten (Liste von Enum-Keys); NULL = von der Vorlage erben
    damage_resistances: Mapped[list[str] | None] = mapped_column(JSON)
    damage_immunities: Mapped[list[str] | None] = mapped_column(JSON)
    damage_vulnerabilities: Mapped[list[str] | None] = mapped_column(JSON)

    # Spieleransicht: was die Gruppe über den NPC weiß
    known_to_players: Mapped[bool] = mapped_column(default=False)
    public_name: Mapped[str | None] = mapped_column(String(200))
    public_description: Mapped[str | None] = mapped_column(Text)

    # Stat-Vorlage: leere Stat-Felder und fehlende Aktionen kommen von dort (app.models.templates)
    template_id: Mapped[int | None] = mapped_column(
        ForeignKey("stat_templates.id", ondelete="SET NULL"), index=True
    )
    template: Mapped["StatTemplate | None"] = relationship(lazy="selectin")

    actions: Mapped[list["NPCAction"]] = relationship(
        cascade="all, delete-orphan", order_by="NPCAction.sort_order", lazy="selectin"
    )


class NPCAction(Base):
    __tablename__ = "npc_actions"
    __table_args__ = (CheckConstraint(f"kind IN {ACTION_KINDS}", name="kind"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    npc_id: Mapped[int] = mapped_column(ForeignKey("npcs.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20), default="attack")
    name: Mapped[str] = mapped_column(String(200))
    to_hit: Mapped[int | None] = mapped_column(Integer)
    damage: Mapped[str | None] = mapped_column(String(200))
    save_dc: Mapped[int | None] = mapped_column(Integer)
    save_ability: Mapped[str | None] = mapped_column(String(10))
    description: Mapped[str | None] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
