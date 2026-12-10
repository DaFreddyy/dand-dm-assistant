"""Stat-Vorlagen: wiederverwendbare Werte (RK, TP, Attribute, Aktionen) für NPCs und Monster.

Vorlagen sind zentral: Sie gehören keiner Kampagne (`campaign_id` NULL) und stehen in allen
Kampagnen zur Verfügung. Ein NPC kann mit einer Vorlage verknüpft sein (`npcs.template_id`).
Seine eigenen Stat-Felder sind dann Abweichungen: Leere Felder erbt er von der Vorlage,
gesetzte überschreiben sie.
Aktionen erbt er, solange er keine eigenen hat.
"""

from typing import TYPE_CHECKING, Any

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.characters import ACTION_KINDS

if TYPE_CHECKING:
    from app.models.characters import NPC

# Felder, die NPC und Vorlage gemeinsam haben und die ein NPC erben kann
STAT_FIELDS = (
    "ac",
    "hp_max",
    "speed",
    "size",
    "str_score",
    "dex_score",
    "con_score",
    "int_score",
    "wis_score",
    "cha_score",
    "challenge",
    "key_bonuses",
    "damage_resistances",
    "damage_immunities",
    "damage_vulnerabilities",
)
ACTION_FIELDS = ("kind", "name", "to_hit", "damage", "save_dc", "save_ability", "description")


class StatTemplate(TimestampMixin, Base):
    __tablename__ = "stat_templates"

    id: Mapped[int] = mapped_column(primary_key=True)
    # NULL = zentrale Vorlage für alle Kampagnen (seit 0.55.0 der Normalfall). Ältere Dateien
    # und Exporte können noch eine Kampagne tragen; der Import macht daraus zentrale Vorlagen.
    campaign_id: Mapped[int | None] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    creature_type: Mapped[str | None] = mapped_column(String(200))  # „Mittelgroßer Humanoide“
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
    damage_resistances: Mapped[list[str] | None] = mapped_column(JSON)
    damage_immunities: Mapped[list[str] | None] = mapped_column(JSON)
    damage_vulnerabilities: Mapped[list[str] | None] = mapped_column(JSON)
    notes: Mapped[str | None] = mapped_column(Text)
    # SRD-Kreatur, aus der die Vorlage stammt
    source_rule_id: Mapped[str | None] = mapped_column(String(200))
    # Erweiterter Stat-Block (Merkmale, Rettungswürfe, Sinne, legendäre Aktionen, Hort, Fließtext,
    # Tabellen …) – v. a. aus der Monster-Bibliothek kopiert; Aufbau siehe services/monster_library
    details: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    portrait_media_id: Mapped[int | None] = mapped_column(
        ForeignKey("media.id", ondelete="SET NULL")
    )

    actions: Mapped[list["StatTemplateAction"]] = relationship(
        cascade="all, delete-orphan", order_by="StatTemplateAction.sort_order", lazy="selectin"
    )


class StatTemplateAction(Base):
    __tablename__ = "stat_template_actions"
    __table_args__ = (CheckConstraint(f"kind IN {ACTION_KINDS}", name="kind"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    template_id: Mapped[int] = mapped_column(
        ForeignKey("stat_templates.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20), default="attack")
    name: Mapped[str] = mapped_column(String(200))
    to_hit: Mapped[int | None] = mapped_column(Integer)
    damage: Mapped[str | None] = mapped_column(String(200))
    save_dc: Mapped[int | None] = mapped_column(Integer)
    save_ability: Mapped[str | None] = mapped_column(String(10))
    description: Mapped[str | None] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


def _action_dict(a: Any) -> dict[str, Any]:
    return {f: getattr(a, f) for f in ACTION_FIELDS}


def stat(npc: "NPC", field: str) -> Any:
    """Wirksamer Wert eines Stat-Felds: eigener Wert, sonst der der Vorlage."""
    own = getattr(npc, field)
    if own is not None or npc.template is None:
        return own
    return getattr(npc.template, field)


def inherited_fields(npc: "NPC") -> list[str]:
    """Felder, deren Wert gerade aus der Vorlage kommt."""
    t = npc.template
    if t is None:
        return []
    out = [f for f in STAT_FIELDS if getattr(npc, f) is None and getattr(t, f) is not None]
    if not npc.actions and t.actions:
        out.append("actions")
    return out


def effective_actions(npc: "NPC") -> list[dict[str, Any]]:
    source = npc.actions or (npc.template.actions if npc.template is not None else [])
    return [_action_dict(a) for a in source]
