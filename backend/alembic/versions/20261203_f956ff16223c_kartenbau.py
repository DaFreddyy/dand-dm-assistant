"""Kartenbau: gebaute Karten ohne Bild (maps.media_id optional) und Tabelle map_layouts

Revision ID: f956ff16223c
Revises: 10265d77dc43
Create Date: 2026-12-03 19:45:54.966794
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f956ff16223c"
down_revision: str | None = "10265d77dc43"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # maps wird neu aufgebaut (SQLite kann NOT NULL nicht direkt lösen) – Pins, Nebel,
    # Kämpfe und Szenen hängen per Fremdschlüssel daran (Datentest in test_migrations.py).
    with op.batch_alter_table("maps", schema=None, recreate="always") as batch_op:
        batch_op.alter_column("media_id", existing_type=sa.INTEGER(), nullable=True)

    op.create_table(
        "map_layouts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("map_id", sa.Integer(), nullable=False),
        sa.Column("cols", sa.Integer(), nullable=False),
        sa.Column("rows", sa.Integer(), nullable=False),
        sa.Column("data", sa.Text(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "cols BETWEEN 1 AND 150 AND rows BETWEEN 1 AND 150",
            name=op.f("ck_map_layouts_size"),
        ),
        sa.ForeignKeyConstraint(
            ["map_id"], ["maps.id"], name=op.f("fk_map_layouts_map_id_maps"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_map_layouts")),
    )
    with op.batch_alter_table("map_layouts", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_map_layouts_map_id"), ["map_id"], unique=True)


def downgrade() -> None:
    with op.batch_alter_table("map_layouts", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_map_layouts_map_id"))
    op.drop_table("map_layouts")

    # gebaute Karten haben kein Bild und passen nicht ins alte Schema
    op.execute("DELETE FROM map_pins WHERE map_id IN (SELECT id FROM maps WHERE media_id IS NULL)")
    op.execute(
        "DELETE FROM map_reveals WHERE map_id IN (SELECT id FROM maps WHERE media_id IS NULL)"
    )
    op.execute("DELETE FROM maps WHERE media_id IS NULL")
    with op.batch_alter_table("maps", schema=None, recreate="always") as batch_op:
        batch_op.alter_column("media_id", existing_type=sa.INTEGER(), nullable=False)
