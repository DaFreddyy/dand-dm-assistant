"""Phase 3: Orte (Baum), versteckte Hinweise, Karten mit Pins und aufgedeckten Bereichen.
Kartenbau: gebaute Karten (ohne Bild) mit Layout aus Untergrund, Wänden und Objekten."""

from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, utcnow
from app.models.media import Media

LOCATION_TYPES = ("world", "region", "city", "area", "building", "dungeon", "room", "other")
MAP_KINDS = ("overview", "battlemap")
BUILT_CELL_PX = 70  # virtuelle Feldgröße gebauter Karten (Pixel je 1,5-m-Feld)
LAYOUT_MAX_CELLS = 150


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
    # NSC, die man hier antrifft (Wache am Tor, Ladenbesitzerin …)
    npcs: Mapped[list["LocationNPC"]] = relationship(
        cascade="all, delete-orphan", order_by="LocationNPC.sort_order", lazy="selectin"
    )

    @property
    def npc_texts(self) -> str | None:
        """Texte der hier anzutreffenden NSC (Suche und Verweise)."""
        parts = [t for n in self.npcs for t in (n.role, n.player_description, n.dialogue) if t]
        return "\n\n".join(parts) or None


class LocationNPC(Base):
    """NSC, den man an einem Ort antrifft – mit Rolle, Anzahl, Zeit, Beschreibung für die
    Spieler und Dialogen für genau diesen Ort."""

    __tablename__ = "location_npcs"
    __table_args__ = (CheckConstraint("count >= 1", name="count"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    location_id: Mapped[int] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE"), index=True
    )
    npc_id: Mapped[int] = mapped_column(ForeignKey("npcs.id", ondelete="CASCADE"), index=True)
    role: Mapped[str | None] = mapped_column(String(200))
    count: Mapped[int] = mapped_column(Integer, default=1)
    when: Mapped[str | None] = mapped_column(String(100))  # „tagsüber“, „nachts“ …
    player_description: Mapped[str | None] = mapped_column(Text)  # was die Spieler sehen
    dialogue: Mapped[str | None] = mapped_column(Text)  # Dialog-Optionen an diesem Ort (nur DM)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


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
    # NULL = gebaute Karte (Kartenbau) – dann gibt es ein Layout statt eines Bildes
    media_id: Mapped[int | None] = mapped_column(ForeignKey("media.id", ondelete="RESTRICT"))
    media: Mapped[Media | None] = relationship(lazy="joined")
    name: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20), default="overview")
    grid_size_px: Mapped[int | None] = mapped_column(Integer)
    grid_offset_x: Mapped[int] = mapped_column(Integer, default=0)
    grid_offset_y: Mapped[int] = mapped_column(Integer, default=0)
    show_grid: Mapped[bool] = mapped_column(default=False)
    scale_note: Mapped[str | None] = mapped_column(String(100))
    dm_notes: Mapped[str | None] = mapped_column(Text)
    fog_enabled: Mapped[bool] = mapped_column(default=True)  # Spieler sehen nur Aufgedecktes
    # Gebaute Karten: was die SC sehen (Wände, Türen, Hindernisse), automatisch aufdecken
    vision_auto: Mapped[bool] = mapped_column(default=False, server_default="0")
    # Stockwerke: Karten eines Gebäudes. Das Erdgeschoss hat building_id NULL und level 0,
    # die anderen Ebenen verweisen darauf (level +1 … oben, −1 … unten).
    building_id: Mapped[int | None] = mapped_column(
        ForeignKey("maps.id", ondelete="SET NULL"), index=True
    )
    level: Mapped[int] = mapped_column(Integer, default=0, server_default="0")

    pins: Mapped[list["MapPin"]] = relationship(
        cascade="all, delete-orphan",
        order_by="MapPin.id",
        lazy="selectin",
        foreign_keys="MapPin.map_id",
    )
    reveals: Mapped[list["MapReveal"]] = relationship(
        cascade="all, delete-orphan", order_by="MapReveal.id", lazy="selectin"
    )
    layout: Mapped["MapLayout | None"] = relationship(
        cascade="all, delete-orphan", lazy="selectin", uselist=False
    )

    @property
    def has_layout(self) -> bool:
        return self.layout is not None

    @property
    def width(self) -> int | None:
        if self.media is not None:
            return self.media.width
        return self.layout.cols * BUILT_CELL_PX if self.layout else None

    @property
    def height(self) -> int | None:
        if self.media is not None:
            return self.media.height
        return self.layout.rows * BUILT_CELL_PX if self.layout else None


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


class MapLayout(Base):
    """Gebaute Karte: Raster mit Untergrund, Wänden, Objekten und Beschriftungen.

    `data` ist JSON (Format in `schemas.LayoutData`, Version 1). `revision` zählt jedes
    Speichern hoch – so überschreibt ein zweites Fenster nicht unbemerkt den neueren Stand.
    """

    __tablename__ = "map_layouts"
    __table_args__ = (
        CheckConstraint(
            f"cols BETWEEN 1 AND {LAYOUT_MAX_CELLS} AND rows BETWEEN 1 AND {LAYOUT_MAX_CELLS}",
            name="size",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    map_id: Mapped[int] = mapped_column(
        ForeignKey("maps.id", ondelete="CASCADE"), unique=True, index=True
    )
    cols: Mapped[int] = mapped_column(Integer)
    rows: Mapped[int] = mapped_column(Integer)
    data: Mapped[str] = mapped_column(Text)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class MapStamp(TimestampMixin, Base):
    """Baustein für den Kartenbau: wiederverwendbarer Ausschnitt (Layout-JSON wie `MapLayout.data`).

    `campaign_id` NULL = in allen Kampagnen verfügbar.
    """

    __tablename__ = "map_stamps"
    __table_args__ = (
        CheckConstraint("cols BETWEEN 1 AND 40 AND rows BETWEEN 1 AND 40", name="size"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    campaign_id: Mapped[int | None] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    cols: Mapped[int] = mapped_column(Integer)
    rows: Mapped[int] = mapped_column(Integer)
    data: Mapped[str] = mapped_column(Text)
