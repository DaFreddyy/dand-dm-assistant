"""Vorlagen zentral: stat_templates.campaign_id darf NULL sein, alle Vorlagen gelten überall

Bestehende Vorlagen werden zentral (campaign_id NULL). Ihr Suchindex wandert mit, ihre
Backlinks entfallen (Verweise aus einer zentralen Vorlage gehören keiner Kampagne).

Revision ID: 6b268c2c7747
Revises: 14b31c062b67
Create Date: 2026-12-05 16:57:07.516623
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "6b268c2c7747"
down_revision: str | None = "14b31c062b67"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("stat_templates", schema=None) as batch_op:
        batch_op.alter_column("campaign_id", existing_type=sa.INTEGER(), nullable=True)
    op.execute("UPDATE stat_templates SET campaign_id = NULL")
    op.execute("UPDATE search_index SET campaign_id = NULL WHERE entity_type = 'stat_template'")
    op.execute("DELETE FROM entity_links WHERE source_type = 'stat_template'")


def downgrade() -> None:
    # Zurück an eine Kampagne: die des ersten verknüpften NPCs, sonst die älteste Kampagne
    op.execute(
        "UPDATE stat_templates SET campaign_id = COALESCE("
        "(SELECT n.campaign_id FROM npcs n WHERE n.template_id = stat_templates.id "
        "ORDER BY n.id LIMIT 1), (SELECT MIN(id) FROM campaigns)) WHERE campaign_id IS NULL"
    )
    op.execute(
        "DELETE FROM stat_template_actions WHERE template_id IN "
        "(SELECT id FROM stat_templates WHERE campaign_id IS NULL)"
    )
    op.execute("DELETE FROM stat_templates WHERE campaign_id IS NULL")
    op.execute(
        "UPDATE search_index SET campaign_id = (SELECT t.campaign_id FROM stat_templates t "
        "WHERE t.id = search_index.entity_id) WHERE entity_type = 'stat_template'"
    )
    with op.batch_alter_table("stat_templates", schema=None) as batch_op:
        batch_op.alter_column("campaign_id", existing_type=sa.INTEGER(), nullable=False)
