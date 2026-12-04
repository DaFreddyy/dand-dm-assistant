"""Stockwerke: maps.building_id/level, combatants.level, combat_areas.level

maps wird dabei neu aufgebaut (Fremdschlüssel auf sich selbst) – Pins, Nebel, Layout, Kämpfe,
Szenen und Bausteine hängen daran (Datentest in test_migrations.py).

Revision ID: ec8ca7d28333
Revises: b7b1ce938857
Create Date: 2026-12-04 13:53:44.859252
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "ec8ca7d28333"
down_revision: str | None = "b7b1ce938857"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("combat_areas", schema=None) as batch_op:
        batch_op.add_column(sa.Column("level", sa.Integer(), server_default="0", nullable=False))

    with op.batch_alter_table("combatants", schema=None) as batch_op:
        batch_op.add_column(sa.Column("level", sa.Integer(), server_default="0", nullable=False))

    with op.batch_alter_table("maps", schema=None) as batch_op:
        batch_op.add_column(sa.Column("building_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("level", sa.Integer(), server_default="0", nullable=False))
        batch_op.create_index(batch_op.f("ix_maps_building_id"), ["building_id"], unique=False)
        batch_op.create_foreign_key(
            batch_op.f("fk_maps_building_id_maps"),
            "maps",
            ["building_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("maps", schema=None) as batch_op:
        batch_op.drop_constraint(batch_op.f("fk_maps_building_id_maps"), type_="foreignkey")
        batch_op.drop_index(batch_op.f("ix_maps_building_id"))
        batch_op.drop_column("level")
        batch_op.drop_column("building_id")

    with op.batch_alter_table("combatants", schema=None) as batch_op:
        batch_op.drop_column("level")

    with op.batch_alter_table("combat_areas", schema=None) as batch_op:
        batch_op.drop_column("level")
