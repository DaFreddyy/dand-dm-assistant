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


def test_house_rule_categories_extended_without_data_loss(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "cec7c2def12a")  # Hausregeln ohne Charakteroptionen

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO house_rules (id, campaign_id, lang, title, category, aliases, override_mode,
                                 created_at, updated_at)
            VALUES (1, 1, 'de', 'Krits', 'rule', '[]', 'replace', '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute("SELECT title, category FROM house_rules").fetchall() == [("Krits", "rule")]
    con.execute("UPDATE house_rules SET category = 'feat'")  # neue Kategorie erlaubt
    try:
        con.execute("UPDATE house_rules SET category = 'spam'")
        raise AssertionError("ungültige Kategorie wurde akzeptiert")
    except sqlite3.IntegrityError:
        pass
    con.close()


def test_tags_migration_keeps_data_and_enforces_unique_names(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "6102ebebd3c9")  # Stand vor den Tags

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          created_at, updated_at)
            VALUES (1, 1, 'Gundren', 'alive', 0, 0, '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute("SELECT name FROM npcs").fetchall() == [("Gundren",)]
    con.execute(
        f"INSERT INTO tags (id, campaign_id, name, created_at, updated_at) "
        f"VALUES (1, 1, 'Akt 1', '{now}', '{now}')"
    )
    con.execute("INSERT INTO entity_tags (tag_id, entity_type, entity_id) VALUES (1, 'npc', 1)")
    try:
        con.execute(
            f"INSERT INTO tags (campaign_id, name, created_at, updated_at) "
            f"VALUES (1, 'Akt 1', '{now}', '{now}')"
        )
        raise AssertionError("doppelter Tag-Name wurde akzeptiert")
    except sqlite3.IntegrityError:
        pass
    con.close()


def test_timeline_migration_keeps_sessions(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "c40d900c39ea")  # Stand vor der Zeitleiste

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO sessions (id, campaign_id, number, ingame_date, created_at, updated_at)
            VALUES (1, 1, 1, '1. Mirtul 1492', '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute("SELECT ingame_date FROM sessions").fetchall() == [("1. Mirtul 1492",)]
    con.execute(
        f"INSERT INTO timeline_events (campaign_id, title, session_id, created_at, updated_at) "
        f"VALUES (1, 'Fest', 1, '{now}', '{now}')"
    )
    con.close()


def test_stat_templates_migration_keeps_npcs_and_scene_participants(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "5b1e0c7d9a24")  # Stand vor den Stat-Vorlagen

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players, hp_max,
                          created_at, updated_at)
            VALUES (1, 1, 'Goblin', 'alive', 1, 0, 7, '{now}', '{now}');
        INSERT INTO npc_actions (npc_id, kind, name, sort_order) VALUES (1, 'attack', 'Säbel', 0);
        INSERT INTO adventures (id, campaign_id, title, status, created_at, updated_at)
            VALUES (1, 1, 'Höhle', 'planned', '{now}', '{now}');
        INSERT INTO scenes (id, campaign_id, adventure_id, title, type, status, sort_order,
                            created_at, updated_at)
            VALUES (1, 1, 1, 'Hinterhalt', 'combat', 'planned', 0, '{now}', '{now}');
        INSERT INTO scene_npcs (scene_id, npc_id, role, count) VALUES (1, 1, 'enemy', 3);
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute("SELECT name, hp_max, template_id FROM npcs").fetchall() == [
        ("Goblin", 7, None)
    ]
    assert con.execute("SELECT COUNT(*) FROM npc_actions").fetchone()[0] == 1
    assert con.execute("SELECT count, hp_percent FROM scene_npcs").fetchall() == [(3, 100)]
    con.execute(
        f"INSERT INTO stat_templates (id, campaign_id, name, created_at, updated_at) "
        f"VALUES (1, 1, 'Goblin', '{now}', '{now}')"
    )
    con.execute("UPDATE npcs SET template_id = 1")
    con.commit()
    con.close()


def test_battlemap_migration_keeps_combats_and_combatants(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "50418f7b4038")  # Stand vor der Battlemap

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players, hp_max,
                          created_at, updated_at)
            VALUES (1, 1, 'Oger', 'alive', 1, 0, 59, '{now}', '{now}');
        INSERT INTO combats (id, campaign_id, status, round, current_id, shown_to_players,
                             created_at, updated_at)
            VALUES (1, 1, 'active', 2, 1, 1, '{now}', '{now}');
        INSERT INTO combatants (id, combat_id, kind, npc_id, name, initiative, initiative_bonus,
                                hp_current, hp_max, hp_temp, conditions, hidden,
                                created_at, updated_at)
            VALUES (1, 1, 'npc', 1, 'Oger', 12, -1, 30, 59, 0, '["prone"]', 0, '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute("SELECT round, current_id, map_id FROM combats").fetchall() == [(2, 1, None)]
    assert con.execute(
        "SELECT name, hp_current, conditions, col, row, size FROM combatants"
    ).fetchall() == [("Oger", 30, '["prone"]', None, None, "medium")]
    assert con.execute("SELECT size FROM npcs").fetchall() == [(None,)]
    # Position nur ganz oder gar nicht, Größe nur aus der Liste
    for bad in ("UPDATE combatants SET col = 3", "UPDATE combatants SET size = 'riesig'"):
        try:
            con.execute(bad)
        except sqlite3.IntegrityError:
            pass
        else:  # pragma: no cover
            raise AssertionError(bad)
    con.execute("UPDATE combatants SET col = 3, row = 4, size = 'large'")
    con.commit()
    con.close()


def test_combat_rules_migration_keeps_combatants(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "fa3614aace5a")  # Stand vor den Kampfregeln

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO combats (id, campaign_id, status, round, shown_to_players,
                             created_at, updated_at)
            VALUES (1, 1, 'active', 1, 0, '{now}', '{now}');
        INSERT INTO combatants (id, combat_id, kind, name, initiative_bonus, hp_temp, conditions,
                                hidden, col, row, size, created_at, updated_at)
            VALUES (1, 1, 'other', 'Drache', 0, 0, '[]', 0, 2, 3, 'huge', '{now}', '{now}');
        INSERT INTO combat_areas (combat_id, shape, origin_x, origin_y, direction, size_m,
                                  width_m, hidden, created_at, updated_at)
            VALUES (1, 'cone', 1, 1, 0, 18, 1.5, 0, '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute(
        "SELECT name, col, row, size, death_successes, death_failures, legendary_max,"
        " legendary_used, reaction_used FROM combatants"
    ).fetchall() == [("Drache", 2, 3, "huge", 0, 0, None, 0, 0)]
    assert con.execute("SELECT COUNT(*) FROM combat_areas").fetchone()[0] == 1
    con.close()


def test_template_details_migration_keeps_templates_actions_and_npcs(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "34203d726d5d")  # Stand vor details/Porträt an Vorlagen

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO stat_templates (id, campaign_id, name, ac, created_at, updated_at)
            VALUES (1, 1, 'Wache', 16, '{now}', '{now}');
        INSERT INTO stat_template_actions (template_id, kind, name, sort_order)
            VALUES (1, 'attack', 'Speer', 0);
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          template_id, created_at, updated_at)
            VALUES (1, 1, 'Torwache', 'alive', 1, 0, 1, '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute(
        "SELECT name, ac, details, portrait_media_id FROM stat_templates"
    ).fetchall() == [("Wache", 16, None, None)]
    assert con.execute("SELECT name FROM stat_template_actions").fetchall() == [("Speer",)]
    assert con.execute("SELECT template_id FROM npcs").fetchall() == [(1,)]
    con.close()


def test_kartenbau_migration_keeps_maps_pins_reveals_and_references(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "10265d77dc43")  # Stand vor dem Kartenbau (maps wird neu aufgebaut)

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO media (id, campaign_id, kind, sha256, mime, ext, width, height, bytes,
                           has_tiles, created_at, updated_at)
            VALUES (1, 1, 'map', 'abc', 'image/png', 'png', 700, 350, 10, 0, '{now}', '{now}');
        INSERT INTO maps (id, campaign_id, media_id, name, kind, grid_size_px, grid_offset_x,
                          grid_offset_y, show_grid, fog_enabled, created_at, updated_at)
            VALUES (1, 1, 1, 'Gruft', 'battlemap', 70, 0, 0, 1, 1, '{now}', '{now}');
        INSERT INTO map_pins (map_id, x, y, label, dm_only) VALUES (1, 0.5, 0.5, 'Altar', 1);
        INSERT INTO map_reveals (map_id, x1, y1, x2, y2) VALUES (1, 0, 0, 0.5, 0.5);
        INSERT INTO combats (id, campaign_id, status, round, shown_to_players, map_id,
                             created_at, updated_at)
            VALUES (1, 1, 'active', 1, 0, 1, '{now}', '{now}');
        INSERT INTO adventures (id, campaign_id, title, status, created_at, updated_at)
            VALUES (1, 1, 'A', 'running', '{now}', '{now}');
        INSERT INTO scenes (id, campaign_id, adventure_id, title, type, map_id, status,
                            sort_order, created_at, updated_at)
            VALUES (1, 1, 1, 'Kampf in der Gruft', 'combat', 1, 'planned', 0, '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute("SELECT id, media_id, name FROM maps").fetchall() == [(1, 1, "Gruft")]
    assert con.execute("SELECT label FROM map_pins").fetchall() == [("Altar",)]
    assert con.execute("SELECT COUNT(*) FROM map_reveals").fetchone()[0] == 1
    assert con.execute("SELECT map_id FROM combats").fetchall() == [(1,)]
    assert con.execute("SELECT map_id FROM scenes").fetchall() == [(1,)]
    # gebaute Karte ohne Bild ist jetzt erlaubt
    con.execute(
        "INSERT INTO maps (campaign_id, name, kind, grid_offset_x, grid_offset_y, show_grid,"
        f" fog_enabled, created_at, updated_at) VALUES (1, 'Neu', 'battlemap', 0, 0, 1, 0,"
        f" '{now}', '{now}')"
    )
    con.close()


def test_damage_types_migration_backfills_from_text(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "b307dde32ea0")  # Stand vor strukturierten Schadensarten

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    details = '{"resistances": "Feuer, Kälte", "immunities": "Gift; Vergiftet"}'
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO stat_templates (id, campaign_id, name, details, created_at, updated_at)
            VALUES (1, 1, 'Höllenhund', '{details}', '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          key_bonuses, created_at, updated_at)
            VALUES (1, 1, 'Luftelementar', 'alive', 1, 0,
                    'Fertigkeiten Wahrnehmung +2 · Resistenzen Blitz, Hieb, Stich, Wucht · '
                    || 'Immunitäten Gift, Schall; Bewusstlos, Vergiftet', '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          template_id, created_at, updated_at)
            VALUES (2, 1, 'Hund', 'alive', 0, 0, 1, '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    rows = con.execute(
        "SELECT damage_resistances, damage_immunities, damage_vulnerabilities FROM stat_templates"
    ).fetchall()
    assert rows == [('["cold", "fire"]', '["poison"]', None)]
    npcs = con.execute(
        "SELECT id, damage_resistances, damage_immunities FROM npcs ORDER BY id"
    ).fetchall()
    assert npcs == [
        (1, '["bludgeoning", "lightning", "piercing", "slashing"]', '["poison", "thunder"]'),
        (2, None, None),  # erbt von der Vorlage
    ]
    con.close()


def test_floors_migration_keeps_maps_and_everything_attached(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "b7b1ce938857")  # Stand vor den Stockwerken (maps wird neu aufgebaut)

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'K', '{now}', '{now}');
        INSERT INTO maps (id, campaign_id, name, kind, grid_size_px, grid_offset_x,
                          grid_offset_y, show_grid, fog_enabled, vision_auto,
                          created_at, updated_at)
            VALUES (1, 1, 'Taverne', 'battlemap', 70, 0, 0, 1, 1, 1, '{now}', '{now}');
        INSERT INTO map_layouts (map_id, cols, rows, data, revision, updated_at)
            VALUES (1, 4, 3, '{{"version": 1}}', 3, '{now}');
        INSERT INTO map_pins (map_id, x, y, label, dm_only) VALUES (1, 0.5, 0.5, 'Theke', 1);
        INSERT INTO map_reveals (map_id, x1, y1, x2, y2) VALUES (1, 0, 0, 0.5, 0.5);
        INSERT INTO combats (id, campaign_id, status, round, shown_to_players, map_id,
                             created_at, updated_at)
            VALUES (1, 1, 'active', 1, 0, 1, '{now}', '{now}');
        INSERT INTO combatants (id, combat_id, kind, name, initiative_bonus, hp_temp, size,
                                hidden, col, row, conditions, created_at, updated_at)
            VALUES (1, 1, 'npc', 'Wirt', 0, 0, 'medium', 0, 2, 1, '[]', '{now}', '{now}');
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute("SELECT id, name, building_id, level, vision_auto FROM maps").fetchall() == [
        (1, "Taverne", None, 0, 1)
    ]
    assert con.execute("SELECT map_id, revision FROM map_layouts").fetchall() == [(1, 3)]
    assert con.execute("SELECT label FROM map_pins").fetchall() == [("Theke",)]
    assert con.execute("SELECT COUNT(*) FROM map_reveals").fetchone()[0] == 1
    assert con.execute("SELECT map_id FROM combats").fetchall() == [(1,)]
    assert con.execute("SELECT col, row, level FROM combatants").fetchall() == [(2, 1, 0)]
    con.close()


def test_central_templates_migration_keeps_templates_actions_and_npcs(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "14b31c062b67")  # Stand vor den zentralen Vorlagen

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'A', '{now}', '{now}');
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (2, 'B', '{now}', '{now}');
        INSERT INTO stat_templates (id, campaign_id, name, ac, created_at, updated_at)
            VALUES (1, 1, 'Wache', 16, '{now}', '{now}');
        INSERT INTO stat_templates (id, campaign_id, name, ac, created_at, updated_at)
            VALUES (2, 2, 'Ritter', 18, '{now}', '{now}');
        INSERT INTO stat_template_actions (template_id, kind, name, sort_order)
            VALUES (1, 'attack', 'Speer', 0);
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          template_id, created_at, updated_at)
            VALUES (1, 1, 'Torwache', 'alive', 1, 0, 1, '{now}', '{now}');
        INSERT INTO search_index (entity_type, entity_id, campaign_id, title, subtitle, body)
            VALUES ('stat_template', 1, 1, 'Wache', 'Vorlage', '');
        INSERT INTO entity_links (source_type, source_id, source_field, target_type, target_id,
                                  campaign_id)
            VALUES ('stat_template', 1, 'notes', 'npc', 1, 1);
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    assert con.execute(
        "SELECT id, campaign_id, name FROM stat_templates ORDER BY id"
    ).fetchall() == [
        (1, None, "Wache"),
        (2, None, "Ritter"),
    ]
    assert con.execute("SELECT name FROM stat_template_actions").fetchall() == [("Speer",)]
    assert con.execute("SELECT template_id FROM npcs").fetchall() == [(1,)]
    assert con.execute(
        "SELECT campaign_id FROM search_index WHERE entity_type = 'stat_template'"
    ).fetchall() == [(None,)]
    assert con.execute("SELECT COUNT(*) FROM entity_links").fetchone()[0] == 0
    con.close()

    command.downgrade(cfg, "14b31c062b67")  # zurück: an die Kampagne des NPCs bzw. die älteste
    con = sqlite3.connect(settings.db_path)
    assert con.execute("SELECT id, campaign_id FROM stat_templates ORDER BY id").fetchall() == [
        (1, 1),
        (2, 1),
    ]
    con.close()


def test_npc_home_becomes_presence_entry(settings: Settings):
    cfg = alembic_config(settings)
    settings.data_dir.mkdir(parents=True)
    command.upgrade(cfg, "593a34b3166c")  # Stand vor dem Zusammenführen der NPC-Orte

    con = sqlite3.connect(settings.db_path)
    now = "2026-01-01 00:00:00"
    con.executescript(
        f"""
        PRAGMA foreign_keys=ON;
        INSERT INTO campaigns (id, name, created_at, updated_at) VALUES (1, 'A', '{now}', '{now}');
        INSERT INTO locations (id, campaign_id, name, type, known_to_players, sort_order,
                               created_at, updated_at)
            VALUES (1, 1, 'Taverne', 'building', 0, 0, '{now}', '{now}');
        INSERT INTO locations (id, campaign_id, name, type, known_to_players, sort_order,
                               created_at, updated_at)
            VALUES (2, 1, 'Markt', 'area', 0, 1, '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          home_location_id, created_at, updated_at)
            VALUES (1, 1, 'Greta', 'alive', 0, 0, 1, '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          home_location_id, created_at, updated_at)
            VALUES (2, 1, 'Hanno', 'alive', 0, 0, 2, '{now}', '{now}');
        INSERT INTO npcs (id, campaign_id, name, status, is_generic, known_to_players,
                          created_at, updated_at)
            VALUES (3, 1, 'Ohne Ort', 'alive', 0, 0, '{now}', '{now}');
        INSERT INTO location_npcs (location_id, npc_id, role, count, "when", sort_order)
            VALUES (1, 1, 'Wirtin', 1, 'abends', 0);
        """
    )
    con.commit()
    con.close()

    command.upgrade(cfg, "head")
    con = sqlite3.connect(settings.db_path)
    rows = con.execute(
        'SELECT location_id, npc_id, role, count, "when" FROM location_npcs ORDER BY npc_id'
    ).fetchall()
    # Greta hatte schon einen Eintrag (bleibt), Hanno bekommt „wohnt hier“, „Ohne Ort“ nichts
    assert rows == [(1, 1, "Wirtin", 1, "abends"), (2, 2, "wohnt hier", 1, None)]
    assert con.execute("SELECT home_location_id FROM npcs ORDER BY id").fetchall() == [
        (1,),
        (2,),
        (None,),
    ]
    con.close()
