"""Phase 3: Orte (Baum), versteckte Hinweise, Karten mit Pins und aufgedeckten Bereichen."""

from sqlalchemy import CheckConstraint, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.media import Media

LOCATION_TYPES = ("world", "region", "city", "area", "building", "dungeon", "room", "other")
MAP_KINDS = ("overview", "battlemap")


class Location(TimestampMixin, Base):
    __tablename__ = "locations"
    __table_args__ = (CheckConstraint(f"type IN {LOCATION_TYPES}", name="type"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), index=True
    )
    type: Mapped[str] = mapped_column(String(20), default="other")
    name: Mapped[str] = mapped_column(String(200))
    read_aloud: Mapped[str | None] = mapped_column(Text)
    visible_details: Mapped[str | None] = mapped_column(Text)
    dm_notes: Mapped[str | None] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    known_to_players: Mapped[bool] = mapped_column(default=False)

    secrets: Mapped[list["LocationSecret"]] = relationship(
        cascade="all, delete-orphan", order_by="LocationSecret.sort_order", lazy="selectin"
    )


class LocationSecret(Base):
    """Versteckter Hinweis an einem Ort, optional mit Fertigkeit und SG."""

    __tablename__ = "location_secrets"

    id: Mapped[int] = mapped_column(primary_key=True)
    location_id: Mapped[int] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE"), index=True
    )
    description: Mapped[str] = mapped_column(Text)
    skill_key: Mapped[str | None] = mapped_column(String(50))
    dc: Mapped[int | None] = mapped_column(Integer)
    discovered: Mapped[bool] = mapped_column(default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class GameMap(TimestampMixin, Base):
    __tablename__ = "maps"
    __table_args__ = (CheckConstraint(f"kind IN {MAP_KINDS}", name="kind"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), index=True
    )
    media_id: Mapped[int] = mapped_column(ForeignKey("media.id", ondelete="RESTRICT"))
    media: Mapped[Media] = relationship(lazy="joined")
    name: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20), default="overview")
    grid_size_px: Mapped[int | None] = mapped_column(Integer)
    grid_offset_x: Mapped[int] = mapped_column(Integer, default=0)
    grid_offset_y: Mapped[int] = mapped_column(Integer, default=0)
    show_grid: Mapped[bool] = mapped_column(default=False)
    scale_note: Mapped[str | None] = mapped_column(String(100))
    dm_notes: Mapped[str | None] = mapped_column(Text)
    fog_enabled: Mapped[bool] = mapped_column(default=True)  # Spieler sehen nur Aufgedecktes

    pins: Mapped[list["MapPin"]] = relationship(
        cascade="all, delete-orphan",
        order_by="MapPin.id",
        lazy="selectin",
        foreign_keys="MapPin.map_id",
    )
    reveals: Mapped[list["MapReveal"]] = relationship(
        cascade="all, delete-orphan", order_by="MapReveal.id", lazy="selectin"
    )

    @property
    def width(self) -> int | None:
        return self.media.width

    @property
    def height(self) -> int | None:
        return self.media.height


class MapPin(Base):
    __tablename__ = "map_pins"
    __table_args__ = (
        CheckConstraint("x BETWEEN 0 AND 1 AND y BETWEEN 0 AND 1", name="coords"),
        CheckConstraint(
            "(target_location_id IS NOT NULL) + (target_npc_id IS NOT NULL)"
            " + (target_map_id IS NOT NULL) <= 1",
            name="one_target",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    map_id: Mapped[int] = mapped_column(ForeignKey("maps.id", ondelete="CASCADE"), index=True)
    x: Mapped[float] = mapped_column(Float)  # normiert 0..1 → unabhängig von der Auflösung
    y: Mapped[float] = mapped_column(Float)
    label: Mapped[str | None] = mapped_column(String(200))
    color: Mapped[str | None] = mapped_column(String(20))
    dm_only: Mapped[bool] = mapped_column(default=True)
    note: Mapped[str | None] = mapped_column(Text)
    target_location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL")
    )
    target_npc_id: Mapped[int | None] = mapped_column(ForeignKey("npcs.id", ondelete="SET NULL"))
    target_map_id: Mapped[int | None] = mapped_column(ForeignKey("maps.id", ondelete="SET NULL"))


class MapReveal(Base):
    """Aufgedeckter Bereich (Fog of War) als Rechteck in normierten Koordinaten."""

    __tablename__ = "map_reveals"
    __table_args__ = (
        CheckConstraint("x1 >= 0 AND y1 >= 0 AND x2 <= 1 AND y2 <= 1", name="bounds"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    map_id: Mapped[int] = mapped_column(ForeignKey("maps.id", ondelete="CASCADE"), index=True)
    x1: Mapped[float] = mapped_column(Float)
    y1: Mapped[float] = mapped_column(Float)
    x2: Mapped[float] = mapped_column(Float)
    y2: Mapped[float] = mapped_column(Float)
