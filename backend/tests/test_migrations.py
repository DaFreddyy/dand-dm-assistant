"""Migrationen dürfen keine Daten verlieren – auch wenn Tabellen neu aufgebaut werden."""

import sqlite3

from alembic import command

from app.config import Settings
from app.services.migrations import alembic_config


def test_upgrade_keeps_dependent_rows(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "a38559af7825")  # Stand nach Phase 2

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          created_at, updated_at)
            VALUES (1, 1, 'Gundren', 'alive', 0, 0, '{now}', '{now}');
        INSERT INTO npc_actions (npc_id, kind, name, sort_order) VALUES (1, 'attack', 'Axt', 0);
        INSERT INTO interactions (id, campaign_id, whole_party, summary, sort_key,
                                  created_at, updated_at)
            VALUES (1, 1, 1, 'Treffen', 1, '{now}', '{now}');
        INSERT INTO interaction_npcs (interaction_id, npc_id) VALUES (1, 1);
        INSERT INTO npc_attitudes (npc_id, attitude, recorded_at) VALUES (1, 'friendly', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")

    con = sqlite3.connect(settings.db_path)
    for table in ("npcs", "npc_actions", "interactions", "interaction_npcs", "npc_attitudes"):
        assert con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == 1, table
    con.close()
