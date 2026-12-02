# Projektregeln für Claude

- **Komplett offline:** Keine Laufzeit-Abhängigkeit vom Internet (keine CDNs, Web-Fonts, externen APIs, Telemetrie). Alles bündeln. Backend nur auf 127.0.0.1. Einzige Ausnahme: die Update-Prüfung gegen GitHub-Releases (`app/services/updates.py`) – nur auf Klick in „Über & Updates“ oder per Opt-in beim Start (Standard aus), offline läuft alles weiter. Keine weiteren Netzzugriffe ohne Rückfrage bei Fred.
- **Nur für den DM:** Es gibt eine umschaltbare Spieleransicht. DM-Daten (Geheimnisse, Notizen, Stat-Blöcke, Haltungen, unentdeckte Hinweise) dürfen nie über `/api/player/*` ausgeliefert werden – serverseitig filtern, nicht per CSS verstecken.
- **Live-Pflege am Spieltisch:** Autosave, kein Datenverlust, Soft Delete statt endgültigem Löschen, Tastaturkürzel, Eingaben in wenigen Klicks.

- Regelbasis: 5E-kompatibel, Regeln 2024 (deutsche Begriffe, z. B. Spezies, RK, TP, SG).
- Maßgeblich für Architektur, Schema und Phasen: `docs/ARCHITEKTUR.md`. Abweichungen dort nachtragen.
- Sprache: UI-Texte und Doku auf Deutsch; Code, Bezeichner, DB-Spalten und Enum-Keys auf Englisch.
- Backend: Python 3.12, FastAPI, SQLModel/SQLAlchemy 2, Alembic. Jede Schemaänderung als Alembic-Migration. Tooling: uv, ruff, pytest.
- Frontend: React + TypeScript + Vite, Tailwind + shadcn/ui, TanStack Query, API-Client aus OpenAPI generiert. Tooling: pnpm, oxlint, vitest. TypeScript bleibt auf 5.9, weil openapi-typescript die JS-API von TS braucht (TS 7 hat keine). Nach Backend-API-Änderungen `pnpm gen:api` ausführen und `src/api/schema.ts` mitcommitten.
- Auslieferung als `DM-Assistent.exe` (PyInstaller, `packaging/dm-assistent.spec`, Einstieg `app/desktop.py`). Neue Laufzeit-Dateien (Templates, Daten) in der Spec unter `datas` eintragen; Pfade über `app.config` (`FROZEN`, `BUNDLE_DIR`) auflösen, nie relativ zum Repo.
- SQLite immer mit `PRAGMA foreign_keys=ON` und WAL – außer in Alembic-Migrationen (dort OFF + `foreign_key_check`, sonst löscht `batch_alter_table` abhängige Zeilen). Jede Migration, die Tabellen neu aufbaut, in `tests/test_migrations.py` mit Daten prüfen.
- Medien nie in der DB, sondern unter `data/media/` (Hash-Dateinamen); `data/` ist nicht versioniert.
- Verlinkungen im Text als `[[typ:id|Anzeige]]`, Regelbegriffe als `[[regel:slug]]`. Neue Entitäten mit Textfeldern in `app/services/indexing.py` (`SPECS`) registrieren – dann pflegen sich Suche und Backlinks automatisch. Langtextfelder im Frontend mit `RichTextField`.
- Kleine, fokussierte Commits pro Feature; Tests für Router und Services.
