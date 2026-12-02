"""Stimmungsmusik: Stimmung (Musik-Unterordner) an Szenen

Revision ID: 5b1e0c7d9a24
Revises: 8a0b2dd8fb24
Create Date: 2026-12-02 10:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "5b1e0c7d9a24"
down_revision: str | None = "8a0b2dd8fb24"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Reines ADD COLUMN – SQLite baut die Tabelle dafür nicht neu auf.
    with op.batch_alter_table("scenes", schema=None) as batch_op:
        batch_op.add_column(sa.Column("music_mood", sa.String(length=100), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("scenes", schema=None) as batch_op:
        batch_op.drop_column("music_mood")
