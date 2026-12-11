"""NPC-Orte zusammenführen: „Ansässig in“ wird ein Eintrag „wohnt hier“ unter „Anzutreffen“

Nur Daten, keine Tabelle wird neu aufgebaut. Gibt es für Ort und NPC schon einen Eintrag,
bleibt er unverändert. Die Spalte `npcs.home_location_id` bleibt (für alte Dateien und Exporte).

Revision ID: 7c1e5a9d2b40
Revises: 593a34b3166c
Create Date: 2026-12-11 15:00:00
"""

from collections.abc import Sequence

from alembic import op

revision: str = "7c1e5a9d2b40"
down_revision: str | None = "593a34b3166c"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        INSERT INTO location_npcs (location_id, npc_id, role, count, sort_order)
        SELECT n.home_location_id, n.id, 'wohnt hier', 1,
               COALESCE((SELECT MAX(e.sort_order) + 1 FROM location_npcs e
                         WHERE e.location_id = n.home_location_id), 0)
        FROM npcs n
        JOIN locations l ON l.id = n.home_location_id
        WHERE n.home_location_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM location_npcs e
                          WHERE e.location_id = n.home_location_id AND e.npc_id = n.id)
        """
    )


def downgrade() -> None:
    # Einträge bleiben – sie schaden der alten Version nicht
    pass
