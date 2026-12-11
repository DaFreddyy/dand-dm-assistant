# DM-Assistent (5E-kompatibel) – Architektur & Entwicklungsplan

Lokal lauffähige Web-/Desktop-Anwendung für Dungeon Master (deutschsprachig): Spielercharaktere, NPCs, Begegnungsgedächtnis, Orte & Karten, Abenteuer- und Encounter-Planung.

## 0. Leitprinzipien (nicht verhandelbar)

**Komplett lokal & offline**
- Nach der einmaligen Installation läuft die App ohne Internet: keine Cloud, kein Login, keine Telemetrie.
- Keine externen Ressourcen zur Laufzeit: keine CDNs, Web-Fonts, Kartenkacheln oder APIs aus dem Netz. Schriften, Icons und Bibliotheken werden mitgebündelt.
- Backend bindet nur an `127.0.0.1`.
- Alle Daten (DB + Medien) liegen in einem Ordner `data/` auf dem Rechner des DM.
- Optionale Funktionen, die Netz bräuchten (z. B. KI-Hilfen), sind standardmäßig aus und dürfen nie Voraussetzung für eine Kernfunktion sein.
- **Einzige Ausnahme: Update-Prüfung.** `GET https://api.github.com/repos/DaFreddyy/dand-dm-assistant/releases/latest` (und beim Aktualisieren der Download der exe + `.sha256`) – nur auf Klick in „Über & Updates“ oder, wenn der DM es einschaltet, einmal beim Start (Standard aus). Keine Daten werden gesendet; offline läuft alles weiter.

**Pflege während des Spiels**
- Der DM erfasst live am Tisch: jede Eingabe muss in wenigen Sekunden und mit wenigen Klicks möglich sein.
- **Autosave** für alle Felder (debounced ~500 ms), kein „Speichern“-Knopf, kein Datenverlust bei Absturz oder Stromausfall (SQLite WAL).
- **Rückgängig** für die letzten Änderungen; Löschen nur mit Papierkorb (Soft Delete), nicht endgültig.
- Automatisches lokales Backup beim Start und bei „Sitzung abschließen“ (rotierend, z. B. letzte 10).
- Tastatur-first: Strg+K überall, Schnellerfassungs-Dialoge (`N` = Notiz, `I` = Interaktion, `H` = Haltung ändern), sinnvolle Vorbelegung (aktuelle Session, aktueller Ort).
- Schnelle Antwortzeiten auch mit großen Kampagnen (Ziel: < 100 ms pro Ansicht).

---

## 1. Tech-Stack

| Schicht | Wahl | Begründung |
|---|---|---|
| Backend | **Python 3.12 + FastAPI** | Schnell, typisiert (Pydantic), automatische OpenAPI-Doku → Frontend-Client wird generiert |
| ORM / Migrationen | **SQLModel / SQLAlchemy 2 + Alembic** | Saubere Modelle, Schema-Evolution über Phasen hinweg ohne Datenverlust |
| Datenbank | **SQLite** (WAL-Modus, `foreign_keys=ON`) + **FTS5** | Eine Datei, kein Server, Backup = Datei kopieren; FTS5 für globale Volltextsuche |
| Bilder | **Pillow** (MVP), **pyvips** (große Karten, Phase 3) | Thumbnails, EXIF-Rotation, Größenbegrenzung; pyvips erzeugt Kacheln für Karten > 8000 px |
| Frontend | **React 18 + TypeScript + Vite** | Großes Ökosystem, gute Komponentenbibliotheken |
| UI | **Tailwind CSS + shadcn/ui** (Radix), Icons: **lucide-react** | Modernes, zugängliches Design, Dark Mode ohne Mehraufwand |
| Daten-Fetching | **TanStack Query** + per `openapi-typescript` generierter Client | Caching, optimistische Updates, typsichere API |
| Routing | **React Router** | Deep-Links auf jeden Eintrag (`/npcs/42`) |
| Rich Text | **TipTap** (Markdown-kompatibel) | `@`-Erwähnungen für Verlinkungen (`@Gundren`, `#regel:Liegend`) |
| Karten | **Leaflet** (`CRS.Simple`) via react-leaflet | Zoom/Pan/Pins auf beliebigen Bildern; später Kachel-Layer für Riesenkarten |
| Graph (optional) | **React Flow** | Beziehungsnetz NPC↔PC, Szenen-Verzweigungen |
| Desktop-Hülle | **pywebview** (Windows: Edge WebView2) | Gleiche App als natives Fenster, kein Browser nötig |
| Verteilung | **PyInstaller** → `DM-Assistent.exe` (eine Datei), gebaut per GitHub Actions auf Windows | Start per Doppelklick, ohne Python/Node/Terminal |
| Tooling | uv, ruff, pytest · pnpm, oxlint, vitest, Playwright | |

**Start für den DM:** Doppelklick auf `DM-Assistent.exe`. Die exe startet den FastAPI-Server im Hintergrund (127.0.0.1:8765, bei belegtem Port ein freier) und öffnet ein App-Fenster; Fenster schließen beendet alles. Ein zweiter Start nutzt die laufende Instanz. Daten liegen in `%APPDATA%\DM-Assistent`, getrennt von der exe (Update = exe austauschen). Fehler landen in `dm-assistent.log` im Datenordner.

**Start für Entwicklung:** `uv run dm-assistant` (Browser) bzw. Vite (Port 5173) + FastAPI (Port 8765) getrennt mit Hot Reload.

### Medienverwaltung
- Ablage außerhalb der DB: `data/media/<sha256[:2]>/<sha256>.<ext>` → Deduplizierung über Hash.
- DB speichert nur Metadaten (Tabelle `media`).
- Beim Upload: MIME-Prüfung, EXIF-Rotation, Original behalten, Thumbnail (256 px) + Vorschau (1600 px) erzeugen.
- Karten > 8000 px: zusätzlich Kacheln (`pyvips dzsave`, Format `{z}/{x}/{y}.webp`).
- Auslieferung über `GET /media/{id}/{variant}` mit Cache-Headern.
- Backup/Export: `data/` als ZIP (DB + Medien).

### Projektstruktur
```
backend/
  app/
    main.py            # FastAPI, Static-Serving, Startup
    db.py              # Engine, Session, SQLite-Pragmas
    models/            # SQLModel-Tabellen je Modul
    schemas/           # Pydantic Ein-/Ausgabe
    routers/           # pcs, npcs, interactions, locations, maps, adventures …
    services/          # media, links (Backlink-Index), search
  alembic/
  tests/
frontend/
  src/
    features/          # pcs/, npcs/, memory/, locations/, maps/, adventures/, sessions/
    components/        # Layout, Sidebar, EntityLink, RichText, StatBlock
    api/               # generierter Client
data/                  # gitignored: dm.sqlite, media/, musik/, monster/, grafiken/
docs/
```

---

## 2. Datenbank-Schema

Konventionen: `id INTEGER PRIMARY KEY`, `created_at`/`updated_at` und `deleted_at` (Soft Delete/Papierkorb) auf allen Haupttabellen (hier weggelassen), Änderungsprotokoll `change_log` (Entität, Feld, alter/neuer Wert) als Basis für „Rückgängig“, Enums als `TEXT` + `CHECK`, Langtexte als Markdown. Alles hängt an `campaign_id` → mehrere Kampagnen in einer DB.

### 2.1 Basis
```sql
CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  ingame_calendar TEXT              -- optional: Name/Format des Kalenders
);

CREATE TABLE media (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('portrait','map','handout','other')),
  sha256 TEXT NOT NULL,
  original_name TEXT,
  mime TEXT NOT NULL,
  width INTEGER, height INTEGER,
  has_tiles INTEGER NOT NULL DEFAULT 0,
  UNIQUE (campaign_id, sha256)
);

CREATE TABLE factions (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  goals TEXT,
  emblem_media_id INTEGER REFERENCES media(id) ON DELETE SET NULL
);
```

### 2.2 Charaktere (Phase 1)
```sql
CREATE TABLE pcs (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  player_name TEXT,
  class TEXT, subclass TEXT,
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 20),
  species TEXT, background TEXT,
  portrait_media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  ac INTEGER, hp_max INTEGER, hp_current INTEGER, hp_temp INTEGER DEFAULT 0,
  initiative_bonus INTEGER, passive_perception INTEGER,
  passive_insight INTEGER, passive_investigation INTEGER,
  save_str INTEGER, save_dex INTEGER, save_con INTEGER,
  save_int INTEGER, save_wis INTEGER, save_cha INTEGER,
  backstory TEXT, goals TEXT, secrets TEXT, bonds TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,       -- ausgeschiedene PCs archivieren
  sheet JSON                                  -- Charakterbogen (Version 0.23.0), Schema `CharacterSheet`
);

CREATE TABLE pc_skills (
  pc_id INTEGER NOT NULL REFERENCES pcs(id) ON DELETE CASCADE,
  skill_key TEXT NOT NULL,                    -- 'wahrnehmung', 'heimlichkeit' …
  bonus INTEGER NOT NULL,
  proficiency TEXT CHECK (proficiency IN ('none','proficient','expertise')),
  PRIMARY KEY (pc_id, skill_key)
);

CREATE TABLE npcs (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  title TEXT,                                 -- Titel/Beruf
  faction_id INTEGER REFERENCES factions(id) ON DELETE SET NULL,
  home_location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,     -- "ansässig"
  current_location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,  -- "aktuell"
  status TEXT NOT NULL DEFAULT 'alive'
    CHECK (status IN ('alive','missing','dead','unknown')),
  is_generic INTEGER NOT NULL DEFAULT 0,      -- Gegnertyp ("Bandit"), mehrfach einsetzbar
  portrait_media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  appearance TEXT, voice TEXT, motivation TEXT, secrets TEXT, backstory TEXT,
  -- kompakter Stat-Block
  ac INTEGER, hp_max INTEGER, speed TEXT,
  str INTEGER, dex INTEGER, con INTEGER, int INTEGER, wis INTEGER, cha INTEGER,
  challenge TEXT,                             -- HG/CR
  key_bonuses TEXT,                           -- "Heimlichkeit +6, Täuschung +5"
  damage_resistances JSON, damage_immunities JSON, damage_vulnerabilities JSON,  -- 0.24.0, NULL = Vorlage
  template_id INTEGER REFERENCES stat_templates(id) ON DELETE SET NULL
                                              -- Stat-Vorlage: leere Stat-Felder/Aktionen werden geerbt
);

CREATE TABLE stat_templates (                 -- Stat-Vorlagen ("Bandit", "Wache"), siehe Phase 5
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,  -- NULL = zentral (seit 0.55.0)
  name TEXT NOT NULL, creature_type TEXT,
  ac INTEGER, hp_max INTEGER, speed TEXT,
  str INTEGER, dex INTEGER, con INTEGER, int INTEGER, wis INTEGER, cha INTEGER,
  challenge TEXT, key_bonuses TEXT, notes TEXT,
  damage_resistances JSON, damage_immunities JSON, damage_vulnerabilities JSON,  -- 0.24.0
  source_rule_id TEXT                         -- SRD-Kreatur, aus der die Vorlage stammt
);                                            -- + stat_template_actions wie npc_actions

CREATE TABLE npc_actions (
  id INTEGER PRIMARY KEY,
  npc_id INTEGER NOT NULL REFERENCES npcs(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('attack','ability','reaction','legendary')),
  name TEXT NOT NULL,
  to_hit INTEGER,                             -- +5
  damage TEXT,                                -- "1W8+3 Stich"
  save_dc INTEGER, save_ability TEXT,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
```

### 2.3 Sessions & Begegnungsgedächtnis (Phase 2)
```sql
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  real_date DATE,
  ingame_date TEXT,                           -- frei, da Kalender variieren
  title TEXT,
  summary TEXT,
  notes TEXT,                                 -- Schnellnotizen während der Sitzung
  UNIQUE (campaign_id, number)
);

CREATE TABLE session_pcs (                    -- Anwesenheit
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  pc_id INTEGER NOT NULL REFERENCES pcs(id) ON DELETE CASCADE,
  PRIMARY KEY (session_id, pc_id)
);

-- Kern des Begegnungsgedächtnisses: ein Eintrag = eine Interaktion
CREATE TABLE interactions (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
  location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  ingame_date TEXT,
  whole_party INTEGER NOT NULL DEFAULT 0,     -- 1 = gesamte Gruppe beteiligt
  summary TEXT NOT NULL,                      -- "Gruppe half dem Händler, Rabatt erhalten"
  details TEXT,
  sort_key INTEGER NOT NULL DEFAULT 0         -- Reihenfolge innerhalb einer Session
);

CREATE TABLE interaction_npcs (               -- n:m
  interaction_id INTEGER NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,
  npc_id INTEGER NOT NULL REFERENCES npcs(id) ON DELETE CASCADE,
  PRIMARY KEY (interaction_id, npc_id)
);

CREATE TABLE interaction_pcs (                -- n:m (leer + whole_party=1 → alle)
  interaction_id INTEGER NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,
  pc_id INTEGER NOT NULL REFERENCES pcs(id) ON DELETE CASCADE,
  PRIMARY KEY (interaction_id, pc_id)
);

-- Haltungs-Historie: jede Änderung ein Datensatz, aktueller Stand = jüngster
CREATE TABLE npc_attitudes (
  id INTEGER PRIMARY KEY,
  npc_id INTEGER NOT NULL REFERENCES npcs(id) ON DELETE CASCADE,
  pc_id INTEGER REFERENCES pcs(id) ON DELETE CASCADE,   -- NULL = gegenüber der Gruppe
  attitude TEXT NOT NULL CHECK (attitude IN
    ('allied','friendly','neutral','suspicious','hostile')),
  reason TEXT,
  interaction_id INTEGER REFERENCES interactions(id) ON DELETE SET NULL,
  session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_att_npc ON npc_attitudes(npc_id, pc_id, recorded_at DESC);

CREATE VIEW npc_attitudes_current AS
SELECT * FROM npc_attitudes a
WHERE a.id = (SELECT b.id FROM npc_attitudes b
              WHERE b.npc_id = a.npc_id AND b.pc_id IS a.pc_id
              ORDER BY b.recorded_at DESC, b.id DESC LIMIT 1);

-- Offene Fäden: Versprechen, Schulden, Gerüchte, Konsequenzen
CREATE TABLE threads (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('promise','debt','rumor','consequence')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dropped')),
  origin_interaction_id INTEGER REFERENCES interactions(id) ON DELETE SET NULL,
  npc_id INTEGER REFERENCES npcs(id) ON DELETE SET NULL,
  pc_id INTEGER REFERENCES pcs(id) ON DELETE SET NULL,  -- NULL = Gruppe
  due_note TEXT,                              -- "bis zum Erntefest"
  resolved_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL
);
```

### 2.4 Orte & Karten (Phase 3)
```sql
CREATE TABLE locations (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  parent_id INTEGER REFERENCES locations(id) ON DELETE CASCADE,  -- Baumstruktur
  type TEXT NOT NULL CHECK (type IN
    ('world','region','city','area','building','dungeon','room','other')),
  name TEXT NOT NULL,
  read_aloud TEXT,                            -- Vorlesetext
  visible_details TEXT,
  dm_notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
-- Pfad/Teilbaum per rekursivem CTE (WITH RECURSIVE)

CREATE TABLE location_secrets (               -- versteckte Hinweise
  id INTEGER PRIMARY KEY,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  skill_key TEXT,                             -- 'nachforschungen'
  dc INTEGER,                                 -- SG
  discovered INTEGER NOT NULL DEFAULT 0,
  discovered_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL
);

CREATE TABLE maps (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  media_id INTEGER REFERENCES media(id) ON DELETE RESTRICT, -- NULL = gebaute Karte (Kartenbau)
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('overview','battlemap')),
  grid_size_px INTEGER,                       -- Battlemap-Raster (gebaute Karten: fest 70)
  grid_offset_x INTEGER DEFAULT 0, grid_offset_y INTEGER DEFAULT 0,
  scale_note TEXT                             -- "1 Feld = 1,5 m"
);

CREATE TABLE map_stamps (                     -- Kartenbau-Bausteine (Version 0.22.0)
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE, -- NULL = alle Kampagnen
  name TEXT NOT NULL, cols INTEGER NOT NULL, rows INTEGER NOT NULL, -- CHECK 1..40
  data TEXT NOT NULL,                         -- Layout-JSON wie map_layouts.data
  created_at, updated_at, deleted_at
);

CREATE TABLE map_layouts (                    -- Kartenbau (Version 0.20.0), 1:1 zu maps
  id INTEGER PRIMARY KEY,
  map_id INTEGER NOT NULL UNIQUE REFERENCES maps(id) ON DELETE CASCADE,
  cols INTEGER NOT NULL, rows INTEGER NOT NULL, -- CHECK 1..150
  data TEXT NOT NULL,                         -- JSON: palette, terrain[cols*rows], walls, objects, labels
  revision INTEGER NOT NULL,                  -- jedes Speichern +1 (Konfliktschutz)
  updated_at TIMESTAMP NOT NULL
);

CREATE TABLE map_pins (
  id INTEGER PRIMARY KEY,
  map_id INTEGER NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
  x REAL NOT NULL CHECK (x BETWEEN 0 AND 1),  -- normiert → unabhängig von Auflösung
  y REAL NOT NULL CHECK (y BETWEEN 0 AND 1),
  label TEXT,
  icon TEXT, color TEXT,
  dm_only INTEGER NOT NULL DEFAULT 1,
  target_location_id INTEGER REFERENCES locations(id) ON DELETE CASCADE,
  target_npc_id      INTEGER REFERENCES npcs(id)      ON DELETE CASCADE,
  target_scene_id    INTEGER REFERENCES scenes(id)    ON DELETE CASCADE,
  target_map_id      INTEGER REFERENCES maps(id)      ON DELETE CASCADE, -- Drill-down
  CHECK ((target_location_id IS NOT NULL) + (target_npc_id IS NOT NULL)
       + (target_scene_id IS NOT NULL) + (target_map_id IS NOT NULL) <= 1)
);
```
Pins nutzen getrennte, nullable Fremdschlüssel statt eines polymorphen `target_type/target_id` – so bleibt referentielle Integrität erhalten (Löschen eines NPC entfernt seine Pins).

**Sichtbarkeit für die Spieleransicht** (Ergänzungen):
```sql
-- Freigabe-Flags an den Haupttabellen
ALTER TABLE npcs      ADD COLUMN known_to_players INTEGER NOT NULL DEFAULT 0;
ALTER TABLE npcs      ADD COLUMN public_name TEXT;         -- "Der Mann mit der Narbe"
ALTER TABLE npcs      ADD COLUMN public_description TEXT;  -- was die Gruppe weiß
ALTER TABLE locations ADD COLUMN known_to_players INTEGER NOT NULL DEFAULT 0;
ALTER TABLE maps      ADD COLUMN player_visible INTEGER NOT NULL DEFAULT 0;
-- map_pins.dm_only existiert bereits; location_secrets.discovered steuert Hinweise

CREATE TABLE map_reveals (                    -- Fog of War: aufgedeckte Bereiche
  id INTEGER PRIMARY KEY,
  map_id INTEGER NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
  shape TEXT NOT NULL,                        -- GeoJSON-Polygon, normierte Koordinaten
  session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL
);

CREATE TABLE handouts (                       -- Material zum Zeigen (umgesetzt in Phase 5)
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  text TEXT,                                  -- sehen die Spieler
  dm_notes TEXT,                              -- DM-only
  shown_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL
  -- + created_at/updated_at/deleted_at (Papierkorb)
);
```
Felder wie `secrets`, `dm_notes`, Stat-Block-Werte und `npc_attitudes` sind per Definition DM-only und tauchen in keinem `/api/player/*`-Schema auf.

### 2.5 Abenteuer, Szenen, Quests (Phase 4)
```sql
CREATE TABLE adventures (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  main_goal TEXT,
  summary TEXT,
  possible_outcomes TEXT,
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned','running','finished','abandoned'))
);

CREATE TABLE adventure_hooks (
  id INTEGER PRIMARY KEY,
  adventure_id INTEGER NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  pc_id INTEGER REFERENCES pcs(id) ON DELETE SET NULL,   -- persönlicher Aufhänger
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE adventure_factions (
  adventure_id INTEGER NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
  faction_id INTEGER NOT NULL REFERENCES factions(id) ON DELETE CASCADE,
  role TEXT,                                  -- "Auftraggeber", "Gegenspieler"
  PRIMARY KEY (adventure_id, faction_id)
);

CREATE TABLE scenes (                         -- Szenen = mögliche Encounter
  id INTEGER PRIMARY KEY,
  adventure_id INTEGER NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('combat','social','exploration','mixed')),
  location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  map_id INTEGER REFERENCES maps(id) ON DELETE SET NULL,
  description TEXT,
  music_mood TEXT,                            -- Stimmungsmusik = Unterordner des Musikordners
  difficulty TEXT,                            -- "mittel", berechnetes XP-Budget
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned','played','skipped')),
  played_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE scene_npcs (                     -- Beteiligte & Gegner
  scene_id INTEGER NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  npc_id INTEGER NOT NULL REFERENCES npcs(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('enemy','ally','neutral','quest_giver')),
  count INTEGER NOT NULL DEFAULT 1,           -- 4× Goblin (Gegnertyp)
  hp_percent INTEGER NOT NULL DEFAULT 100,    -- Zustand zu Kampfbeginn: 50 = „Verletzt“, 150 = „Elite“
  PRIMARY KEY (scene_id, npc_id)
);

CREATE TABLE scene_branches (                 -- "Was-wäre-wenn"
  id INTEGER PRIMARY KEY,
  from_scene_id INTEGER NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  to_scene_id INTEGER REFERENCES scenes(id) ON DELETE CASCADE,  -- NULL = offenes Ende
  condition TEXT NOT NULL                     -- "Wenn die Gruppe den Wächter besticht…"
);

CREATE TABLE rewards (                        -- Loot/Belohnungen
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  scene_id INTEGER REFERENCES scenes(id) ON DELETE SET NULL,
  quest_id INTEGER REFERENCES quests(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  value_gp INTEGER,
  given_to_pc_id INTEGER REFERENCES pcs(id) ON DELETE SET NULL,
  given_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL
);

CREATE TABLE quests (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  adventure_id INTEGER REFERENCES adventures(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('main','side','personal')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','active','completed','failed')),
  giver_npc_id INTEGER REFERENCES npcs(id) ON DELETE SET NULL,
  location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  description TEXT,
  started_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
  ended_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL
);

CREATE TABLE quest_updates (                  -- Verlauf pro Quest
  id INTEGER PRIMARY KEY,
  quest_id INTEGER NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
  text TEXT NOT NULL
);
```

### 2.6 Querschnitt: Verlinkung, Tags, Suche, Regeln
```sql
-- Backlink-Index: wird beim Speichern eines Textfelds aus den Erwähnungen neu aufgebaut.
-- Bewusst polymorph (abgeleitete Daten, jederzeit regenerierbar).
CREATE TABLE entity_links (
  source_type TEXT NOT NULL, source_id INTEGER NOT NULL, source_field TEXT NOT NULL,
  target_type TEXT NOT NULL, target_id INTEGER NOT NULL,
  PRIMARY KEY (source_type, source_id, source_field, target_type, target_id)
);
CREATE INDEX ix_links_target ON entity_links(target_type, target_id);

CREATE TABLE tags (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name TEXT NOT NULL, color TEXT,
  UNIQUE (campaign_id, name)
);
CREATE TABLE entity_tags (
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL, entity_id INTEGER NOT NULL,
  PRIMARY KEY (tag_id, entity_type, entity_id)
);

-- Hausregeln pro Kampagne (Phase 5). Die SRD-Regeln selbst liegen nicht in der DB,
-- sondern gebündelt im Frontend (siehe 4.). Regelverweise im Text ([[regel:<id>|…]])
-- werden bei Bedarf aus den Textfeldern gelesen (GET /api/campaigns/{id}/rule-refs),
-- eine eigene Tabelle rule_refs ist dafür nicht nötig.
CREATE TABLE house_rules (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lang TEXT NOT NULL DEFAULT 'de' CHECK (lang IN ('de','en')),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',     -- condition|action|rule|spell|equipment|magic_item|weapon_mastery|creature|character_class|origin|feat|other
  subcategory TEXT,
  summary TEXT,                               -- eine Zeile = ein Stichpunkt
  details TEXT,                               -- Markdown
  aliases JSON NOT NULL DEFAULT '[]',
  overrides TEXT,                             -- SRD-Regel-ID, z. B. 'srd521:rule/cover'
  override_mode TEXT NOT NULL DEFAULT 'supplement' CHECK (override_mode IN ('replace','supplement')),
  author TEXT,
  created_at, updated_at, deleted_at
);

-- Globale Suche
CREATE VIRTUAL TABLE search_index USING fts5(
  entity_type UNINDEXED, entity_id UNINDEXED, campaign_id UNINDEXED,
  title, body, tokenize = 'unicode61 remove_diacritics 2'
);
```

### 2.7 Beziehungsübersicht
```mermaid
erDiagram
  campaigns ||--o{ pcs : ""
  campaigns ||--o{ npcs : ""
  campaigns ||--o{ sessions : ""
  factions  ||--o{ npcs : ""
  locations ||--o{ locations : "parent"
  locations ||--o{ npcs : "home/current"
  sessions  ||--o{ interactions : ""
  locations ||--o{ interactions : ""
  interactions }o--o{ npcs : "interaction_npcs"
  interactions }o--o{ pcs  : "interaction_pcs"
  npcs ||--o{ npc_attitudes : ""
  pcs  ||--o{ npc_attitudes : "NULL = Gruppe"
  interactions ||--o{ threads : "origin"
  maps ||--o{ map_pins : ""
  map_pins }o--o| locations : ""
  map_pins }o--o| npcs : ""
  map_pins }o--o| scenes : ""
  adventures ||--o{ scenes : ""
  scenes }o--o{ npcs : "scene_npcs"
  scenes ||--o{ scene_branches : ""
  adventures ||--o{ quests : ""
  sessions }o--o{ pcs : "session_pcs"
```

**Typische Abfrage – „Wer kennt wen?“** (alle Begegnungen eines NPC mit einem PC, chronologisch):
```sql
SELECT s.number, i.ingame_date, l.name AS ort, i.summary
FROM interactions i
JOIN interaction_npcs inp ON inp.interaction_id = i.id AND inp.npc_id = :npc
LEFT JOIN interaction_pcs ip ON ip.interaction_id = i.id
LEFT JOIN sessions s ON s.id = i.session_id
LEFT JOIN locations l ON l.id = i.location_id
WHERE ip.pc_id = :pc OR i.whole_party = 1
ORDER BY s.number, i.sort_key;
```

---

## 3. UI- & Navigationskonzept

### Layout
```
┌──────────────┬──────────────────────────────────────────┬───────────────┐
│ Kampagne ▾   │  Breadcrumb · Tabs (offene Einträge)  ⌘K │               │
│──────────────│──────────────────────────────────────────│  Kontext-     │
│ ▸ Übersicht  │                                          │  panel        │
│ ▸ Sitzungen  │           Hauptbereich                   │  (Backlinks,  │
│ ▸ Spieler    │   Liste ↔ Detailansicht                  │   Haltungen,  │
│ ▸ NPCs       │                                          │   offene      │
│ ▸ Fraktionen │                                          │   Fäden,      │
│ ▸ Gedächtnis │                                          │   Regel-      │
│ ▸ Orte  (Baum)│                                         │   vorschau)   │
│ ▸ Karten     │                                          │  einklappbar  │
│ ▸ Abenteuer  │                                          │               │
│ ▸ Quests     │                                          │               │
│──────────────│                                          │               │
│ ● Sitzungs-  │                                          │               │
│   modus      │                                          │               │
└──────────────┴──────────────────────────────────────────┴───────────────┘
```

- **Sidebar:** Module; „Orte“ als aufklappbarer Baum (Drag & Drop zum Umhängen).
- **Tabs:** Jeder geöffnete Eintrag wird ein Tab (wie im Browser/IDE); mittlere Maustaste = neuer Tab.
- **Command-Palette (Strg+K):** Globale Suche über FTS5 + Schnellaktionen („Neue Interaktion“, „NPC anlegen“).
- **Kontextpanel rechts:** Zum aktiven Eintrag: „Erwähnt in…“ (Backlinks), aktuelle Haltungen, offene Fäden, Hover-Vorschau von Regelbegriffen.

### Detailansichten
- **PC/NPC:** Kopf mit Porträt, Name, Status-Badge, Fraktion. Tabs: *Übersicht* (Stat-Block-Karte im 5e-Stil) · *Rollenspiel* · *Geheimnisse* (rot markiert, im Spielermodus ausblendbar) · *Begegnungen* (Zeitleiste aus dem Gedächtnis) · *Beziehungen* (Haltungsmatrix NPC×PC).
- **Begegnungsgedächtnis:** Chronologische Zeitleiste, gruppiert nach Session; Filter nach NPC, PC, Ort, Haltung. Schnellerfassung als Dialog: Session (vorbelegt) → Ort → Beteiligte (Multi-Select mit Porträts) → Kurztext → optional Haltungsänderung + offener Faden.
- **Ort:** Breadcrumb des Baumpfads, Vorlesetext als hervorgehobener Kasten, sichtbare Details, versteckte Hinweise als Checkliste mit SG-Badge, ansässige/aktuell anwesende NPCs, zugeordnete Karten.
- **Karten-Viewer:** Leaflet-Vollbild, Zoom/Pan, Werkzeugleiste (Pin setzen, Raster ein/aus, Ebenen filtern). Pin-Klick → Popover mit Vorschau + „Öffnen“. Pin auf Karte kann auf Unterkarte verweisen (Drill-down Welt → Stadt → Gebäude).
- **Abenteuer:** Übersicht (Ziel, Hooks, Fraktionen, Ausgänge) + Szenenliste (sortierbar) + Flussansicht (React Flow) der Was-wäre-wenn-Verzweigungen.
- **Sitzungsmodus:** Reduzierte Ansicht für den Spieltisch: aktive Szene, PC-Leiste mit TP/RK/PW, Schnellnotiz-Feld (Zeitstempel), Ein-Klick-Erfassung von Interaktionen; am Ende „Sitzung abschließen“ → Zusammenfassung, gespielte Szenen markieren, Quests aktualisieren.

### Spieleransicht (umschaltbar)
Die App ist ein reines DM-Werkzeug. Für den Tisch gibt es zusätzlich eine **Spieleransicht**, die nur zeigt, was die Spieler wissen dürfen. Der DM schaltet sie gezielt ein.

- **Zwei Varianten:**
  1. *Umschalten am selben Bildschirm* (Tastenkürzel `F9` / Schalter in der Kopfzeile): Die Oberfläche wechselt in den Spielermodus, z. B. um kurz eine Karte zu zeigen. Ein zweiter Druck holt die DM-Ansicht zurück.
  2. *Zweites Fenster* (`/praesentation`) für Beamer, TV oder zweiten Monitor: Der DM steuert vom Hauptfenster aus, was dort erscheint („An Spieler senden“ bei Karte, Porträt, Vorlesetext, Handout). Die Synchronisierung läuft lokal über BroadcastChannel/WebSocket auf 127.0.0.1, also offline.
- **Was Spieler sehen:** Karten mit aufgedeckten Bereichen und Spieler-Pins, Porträts und öffentliche Namen bekannter NPCs, Vorlesetexte, entdeckte Hinweise, Handouts, aktive Quests in Spielerformulierung.
- **Was immer verborgen bleibt:** Geheimnisse, DM-Notizen, Stat-Blöcke, unentdeckte Hinweise (inkl. SG), DM-Pins, Haltungen, Was-wäre-wenn-Zweige, unbekannte NPCs und Orte.
- **Filterung serverseitig:** Die Spieleransicht nutzt eigene Endpunkte (`/api/player/...`), die nur freigegebene Felder liefern. DM-Daten werden nicht bloß per CSS ausgeblendet, sondern gar nicht erst an diese Ansicht geschickt.
- **Sicherheitsnetz:** Spieleransicht ist ein eigenes, reduziertes Layout (keine Sidebar, keine Suche), Kopfzeile zeigt deutlich „SPIELERANSICHT“. Ein „Bild einfrieren“/„Schwarzbild“-Knopf blendet sofort alles aus.
- **Karten mit Fog of War:** Der DM deckt Bereiche einer Karte per Rechteck/Polygon/Pinsel auf; aufgedeckte Bereiche bleiben gespeichert. Einzelne Pins schaltet er für Spieler sichtbar.

### Verlinkung
- Im Editor löst `@` eine Suche über alle Entitäten aus; eingefügt wird ein Chip (`[[npc:42|Gundren]]` im gespeicherten Markdown).
- `#` verlinkt Regeln über ihre stabile ID (`[[regel:srd521:condition/prone|Liegend]]`, Hausregeln `custom:house/<id>`). Ältere Verweise mit Slug (`[[regel:zustand/liegend]]`) werden weiterhin aufgelöst. Klick öffnet die Regel-Schnellsuche, Hover zeigt eine Vorschau.
- Beim Speichern parst das Backend die Links und aktualisiert `entity_links` → Backlinks überall verfügbar.
- Umbenennen bricht keine Links, da über IDs verlinkt wird.

### Design
- **Holz-Design** mit zwei Themen: „Taverne“ (dunkel, Standard – abends am Spieltisch) und „Pergament“ (hell). Rohwerte je Thema als `--paper-*` (Inhaltsflächen) und `--wood-*` (Rahmenflächen) in `frontend/src/index.css`; die Utilities (`bg-panel`, `text-muted` …) lesen `--bg`, `--panel` usw. über `@theme inline`.
- Klasse `wood` (Seitenleiste, Tab-Leiste, Dialogköpfe) definiert die Tokens lokal auf Holz um und legt die Maserung (`src/assets/wood-grain-*.svg`) darunter – nie hinter Fließtext. Klasse `paper` setzt sie innerhalb von Holz wieder zurück (aktiver Tab, Dialoge).
- Akzent Messing/Gold, Gefahr Rot, Erfolg Grün. Schriften: Cinzel (Seitentitel), Alegreya (Überschriften, Vorlesetexte), Systemschrift für Text und Zahlen; lokal gebündelt (`@fontsource`, OFL).
- Kontrast mind. WCAG AA, geprüft von `pnpm check:contrast` (auch Teil von `pnpm test`); sichtbare Fokus-Ringe für alle bedienbaren Elemente. Spieleransicht/Präsentation ist themenunabhängig: schwarzer Hintergrund (Beamer, Schwarzbild), Initiative-Tafel mit Holzrahmen.
- Farbcodes: Haltung (grün verbündet → rot feindselig), Questsatus, Encounter-Typ.
- Alle Bezeichnungen auf Deutsch, interne Keys auf Englisch.

---

## 4. Regelwerk (integriert, Phase 5)

**Entscheidung (Dez. 2026):** Regel-Nachschlagen ist Teil des DM-Assistenten statt einer separat laufenden App. Gründe: eine exe, keine Laufzeit-Kopplung über Ports, Regelverweise, Szenen-Pins und Hausregeln sitzen direkt an den Kampagnendaten. Das Repo `dand-rule-assistant` bleibt die **Datenquelle** (Import, Bereinigung, Kuratierung, Tests); die eigenständige Regel-App bleibt als leichtes Zusatzwerkzeug auf Stand v0.7.0.

1. **Daten:** SRD 5.2.1 (CC-BY-4.0) auf Deutsch und Englisch, je ~1580 Einträge (Glossar, Zauber, Ausrüstung, Waffenmeisterschaften, magische Gegenstände, Kreaturen, Klassen mit Merkmalen/Unterklassen/Zauberlisten, Spezies, Hintergründe, Talente) im Austauschformat des Regel-Repos (`rule.schema.json`, Feldnamen dort deutsch). Übernahme mit `pnpm sync:rules <pfad-zum-regel-repo>` nach `frontend/src/rules/srd/` (inkl. Commit-Stand in `origin.json`). Die Daten werden zur Build-Zeit eingebettet – offline, kein Backend nötig.
2. **IDs:** sprachneutral und stabil, `srd521:<typ>/<englischer-slug>` (z. B. `srd521:condition/prone`), Hausregeln `custom:house/<id>`. `resolveRuleRef` löst zusätzlich alte Slugs `kategorie/name` auf.
3. **Suche:** MiniSearch im Browser (`src/rules/search.ts`, aus dem Regel-Repo übernommen): Präfix- und Fuzzy-Suche, Synonyme, Kategorie-Präfixe (`z:`, `zb:`, `k:` …), Titel der anderen Sprache. Index wird im Leerlauf vorbereitet; Suchfälle des Regel-Repos laufen als Tests mit.
4. **Oberfläche:** Modul „Regeln“ (`/regeln`), Schnellsuche `Alt+R` von überall, Regeltreffer in `Strg+K`, `#`-Verweise im Editor mit Hover-Vorschau, Kontextpanel „Regeln“ des geöffneten Eintrags, Regel-Pins am Spieltisch (Verweise der aktiven Szene + angeheftete Regeln, `Enter` in der Suche).
5. **Hausregeln:** pro Kampagne in `house_rules` (Autosave, Papierkorb, Volltextsuche über `SPECS`), live ins Regelwerk gemischt; ergänzen oder ersetzen eine SRD-Regel (Hinweis an deren Karte). Import der JSON-Dateien des Regel-Assistenten.
6. **Kreaturen → NPC:** „Als NPC“ an Kreaturenkarten legt einen Gegnertyp (NPC) mit Stat-Block an; „Als Vorlage“ legt stattdessen eine Stat-Vorlage an (Werte, Boni, Aktionen aus dem Volltext geparst, `src/rules/creatureToNpc.ts`); die DM-Notizen verlinken die Regelkarte mit Lizenzhinweis.
7. **Lizenz:** Namensnennung laut `src/rules/srd/QUELLEN.md` (CC-BY-4.0), Quelle steht auf jeder Regelkarte.

---

## 5. Roadmap

### Phase 0 – Fundament (≈ 1 Woche) ✅
- Monorepo, uv + pnpm, FastAPI-Skelett, Vite/React/Tailwind/shadcn, SQLite + Alembic.
- App-Shell: Sidebar, Routing, Tabs, Dark Mode, Kampagnen-Auswahl.
- Medien-Service (Upload, Hash, Thumbnails, Auslieferung).
- CI: ruff, pytest, oxlint, vitest.

### Phase 1 – MVP: PCs & NPCs mit Bildern (≈ 2 Wochen) ✅
- CRUD für Kampagnen, PCs, NPCs, Fraktionen, inkl. Porträt-Upload (Drag & Drop, Zuschnitt).
- Stat-Block-Karten, NPC-Aktionen, Statusfilter, Listen mit Suche/Sortierung.
- Langtexte zunächst als einfache Textfelder; der Rich-Text-Editor (TipTap) kommt mit den `@`-Verlinkungen in Phase 2.
- Löschen mit Papierkorb und „Rückgängig“, Abschnitte von Detailseiten per URL-Hash verlinkbar (`/npcs/42#werte`).
- Export/Backup als ZIP.
- **Ergebnis:** brauchbares Nachschlagewerk für alle Charaktere.

### Phase 2 – Begegnungsgedächtnis (≈ 2 Wochen) ✅
- Sessions inkl. Anwesenheit.
- Interaktionen mit n:m zu NPCs/PCs, Zeitleiste mit Filtern.
- Haltungs-Historie + Haltungsmatrix, offene Fäden.
- `@`-Erwähnungen + Backlink-Index, globale Suche (FTS5, Strg+K).
- **Ergebnis:** „Wer hat wem wann was versprochen?“ beantwortbar in Sekunden.
- Umsetzung: Schnellerfassung (`Alt+I`) legt Begegnung, Haltungsänderungen und neue Fäden in einer Transaktion an. Backlinks und FTS5-Index werden per SQLAlchemy-`after_flush` automatisch gepflegt und beim Start komplett neu aufgebaut. Texteditor: TipTap, gespeichert bleibt Klartext mit `[[typ:id|Name]]`.
- Bis Phase 3 hat eine Begegnung statt `location_id` ein Freitextfeld `place`; die Migration in Phase 3 ergänzt `location_id`.

### Phase 3 – Orte & Karten (≈ 2–3 Wochen) ✅
- Ortsbaum mit Drag & Drop, Orts-Steckbrief, versteckte Hinweise mit SG.
- Karten-Viewer (Leaflet `CRS.Simple`), Pins mit Verknüpfungen, Drill-down-Karten.
- Battlemap-Raster; Kachelung großer Karten mit pyvips.
- NPC-Aufenthaltsorte auf Karten anzeigen.
- **Spieleransicht v1:** Umschalter (`F9`) und Präsentationsfenster für Karten; Fog of War aufdecken, Pins freigeben, Schwarzbild-Knopf; serverseitig gefilterte `/api/player/*`-Endpunkte.
- Umsetzung / Abweichungen:
  - Aufgedeckte Bereiche sind Rechtecke (`map_reveals` mit x1/y1/x2/y2 statt GeoJSON-Polygon); Polygone/Pinsel können später ergänzt werden.
  - Spielerbild wird serverseitig mit Pillow erzeugt (max. 4096 px, verdeckte Teile schwarz) und pro Aufdeck-Stand gecacht. Unaufgedeckte Kartenteile verlassen den Server nie.
  - Was gezeigt wird, hält der Server im Speicher (Start = Schwarzbild); Spieleransicht fragt jede Sekunde nach.
  - Kachelung sehr großer Karten (pyvips) ist verschoben: Karten werden im DM-Viewer im Original geladen, das reicht bis etwa 8000 px.
  - Migrationen laufen mit `foreign_keys=OFF` und anschließendem `PRAGMA foreign_key_check`, damit der Tabellen-Neuaufbau keine abhängigen Daten per CASCADE löscht (Test: `test_migrations.py`).

### Phase 4 – Abenteuer- & Encounter-Planer (≈ 3 Wochen) ✅
- Abenteuer, Hooks, Fraktionsrollen, Szenen mit Beteiligten und Loot.
- Was-wäre-wenn-Verzweigungen als Flussdiagramm.
- Quest-Tracker mit Verlauf; Belohnungen an PCs vergeben.
- Encounter-Schwierigkeit (XP-Budget nach Gruppengröße/-stufe).
- **Sitzungsmodus** inkl. Schnellnotizen und „Sitzung abschließen“-Assistent.
- Umsetzung / Abweichungen:
  - Verzweigungen als eigenes, schlankes SVG-Diagramm (Schichten-Layout) statt React Flow – keine zusätzliche Bibliothek nötig.
  - Encounter-Schwierigkeit wird im Frontend berechnet (`lib/encounter.ts`): XP-Budget pro Charakter laut Regeln 2024 (Obergrenzen niedrig/mittel/hoch), HG→EP-Tabelle, ohne Multiplikator. Gegner ohne HG werden ausgewiesen, aber nicht gezählt.
  - Sitzungsmodus unter `/spieltisch`: TP-Verwaltung der anwesenden Charaktere (temporäre TP zuerst), aktive Szene mit Taktik, Schwierigkeit und Stat-Blöcken, Schnellnotizen mit Uhrzeit, offene Fäden, Begegnungen.
  - „Sitzung abschließen“: Zusammenfassung, gespielte Szenen, Quest-Fortschritt/-Status, danach automatisches Backup `dm-…-sitzungN.sqlite`.

### Phase 5 – Vollausbau ✅
- ✅ Regelwerk integriert (siehe 4.): Modul „Regeln“, Alt+R, `#`-Verweise mit Vorschau, Regel-Pins am Spieltisch, Hausregeln pro Kampagne, SRD-Kreaturen als NPC.
- ✅ Initiative-Tracker im Sitzungsmodus (PCs + Szenen-Gegner, TP-Verwaltung). Umsetzung: Tabellen `combats`/`combatants`, ein laufender Kampf pro Kampagne; TP/RK von Spielercharakteren bleiben am Charakter (eine Quelle); Zustände als Regel-IDs; Initiative der NPCs wird serverseitig gewürfelt, Spieler würfeln selbst. Der Tracker zeigt, unter welchem Namen die Spieler einen NPC sehen („Unbekannte Gestalt“), und markiert ihn auf Klick als bekannt oder Gegnertyp; fehlende TP/RK verweisen auf Charakterbogen bzw. Stat-Block.
- ✅ Beziehungsgraph (`/beziehungen`, `GET /api/campaigns/{id}/graph`): Knoten sind Spielercharaktere, NPCs und Fraktionen; Kanten sind die aktuelle Haltung NPC → SC (Farbe wie in der Haltungsmatrix, Haltung zur Gruppe als gestrichelter Ring), Mitgliedschaft NPC → Fraktion, gemeinsame Begegnungen (Strichstärke = Anzahl, „ganze Gruppe“ = alle aktiven SC; SC↔SC wird weggelassen) und `@`-Erwähnungen aus dem Backlink-Index. Abweichung: statt React Flow ein eigenes SVG mit kräftebasiertem Layout (`lib/graph.ts`, deterministisch) – keine zusätzliche Bibliothek. Filter nach Knoten- und Kantenart, Ausgeschiedene aus-/einblendbar, Klick = Fokus auf die Nachbarschaft mit Detailliste (`?fokus=npc:12`), Doppelklick öffnet, Knoten verschiebbar, Zoom/Pan.
- ✅ Zeitleiste der In-Game-Daten (`/zeitleiste`): Sitzungen, Begegnungen und eigene **Ereignisse** (neue Tabelle `timeline_events`: Titel, In-Game-Datum als Freitext, Beschreibung, optional Sitzung; Papierkorb, Volltextsuche, Tags, `@`-verlinkbar als `[[timeline_event:id|…]]`) chronologisch, gruppiert nach Tag mit Jahres-Trennern. In-Game-Daten bleiben Freitext; `app/services/ingame_dates.py` leitet daraus einen Sortierschlüssel ab (Zahlendatum `T.M.J`, Monatsnamen gregorianisch de/en und Harptos, „Jahr 1000“, „Tag 12“). Begegnungen ohne eigenes Datum übernehmen das ihrer Sitzung; Nicht-Erkanntes steht am Ende unter „Ohne erkennbares In-Game-Datum“. Filter nach Art und Tag (`GET /api/campaigns/{id}/timeline?tag_id=`).
- ✅ Tags: frei vergebbare, farbige Schlagwörter für jeden Eintragstyp (`tags`, `entity_tags` wie in 2.6, `tags` zusätzlich mit Zeitstempeln/Papierkorb). Vergeben im Kontextpanel jeder Detailseite (tippen, Enter übernimmt Vorschlag oder legt neuen Tag an, Rücktaste entfernt), Modul „Tags“ (`/tags`) zum Umbenennen, Einfärben, Löschen und mit allen Einträgen eines Tags. Tag-Namen landen im Volltextindex (Strg+K findet „Zhentarim“ auch über den Tag). Zuordnungen eines gelöschten Tags bleiben erhalten, damit „Rückgängig“ sie zurückbringt; Einträge im Papierkorb zählen nicht mit.
- ✅ Spieleransicht v2: Porträts, Vorlesetexte, Handouts und Quests „an Spieler senden“. Umsetzung: Präsentationsmodi `portrait` (NPC/PC), `read_aloud` (Vorlesetext eines Orts oder freier Text), `handout`, `quests` (alle aktiven einer Kampagne oder eine einzelne Quest); `GET /api/presentation` sagt dem DM, was gerade gesendet ist (Knöpfe werden zu „ausblenden“). `/api/player/state` liefert nur Spielerfelder: NPC-Name nur öffentlich/bekannt/generisch (sonst „Unbekannte Gestalt“), nur `public_description`, bei Quests nur Titel/Art/Status/`player_description`, Verweise als Klartext; `/api/player/image` liefert ausschließlich das Bild des gerade gezeigten Porträts oder Handouts. Neue Tabelle `handouts` (Titel, Bild, Spielertext, `dm_notes` nur für den DM, Papierkorb). Umschalter „Quests zeigen“ und „… ausblenden“ auch in der F9-Kopfzeile. ✅ Initiative-Reihenfolge für Spieler sichtbar (`/api/player/initiative`: nur nach Freigabe, ohne TP/RK/Notizen, verdeckte Teilnehmer fehlen, NPCs nur mit Namen, wenn bekannt oder generisch – sonst „Unbekannte Gestalt“).
- ✅ Import/Export (Desktop-Fenster + exe bereits seit Phase 0): Übersicht → „Kampagne exportieren“ als **ZIP** (`kampagne.json` + Originalbilder unter `media/<sha256>.<ext>`), **JSON** (nur Daten) oder **Markdown** (ZIP mit einem Ordner je Eintragstyp, Wiki-Links `[[NPCs/Gundren|Gundren]]`, Begegnungen und offene Fäden gesammelt; enthält DM-Daten). „Kampagne importieren“ (Übersicht, Neue-Kampagne-Dialog, Willkommensseite) legt aus ZIP/JSON immer eine **neue** Kampagne an. Umsetzung `app/services/campaign_io.py`: generisch über die SQLAlchemy-Metadaten (jede Zeile mit `campaign_id` plus alles, was über einen Pflicht-Fremdschlüssel daran hängt – neue Tabellen sind automatisch dabei, Papierkorb inklusive, `entity_links` wird neu aufgebaut). Beim Import neue IDs; umgeschrieben werden Fremdschlüssel (auch der Ortsbaum), `entity_tags` und Verweise im Text (`[[npc:12|…]]`, `[[regel:custom:house/3|…]]`, Verweise ins Leere werden Klartext). Fehlende Bilder entfallen (Pflicht-Bild → Zeile entfällt, z. B. Karte), unbekannte Spalten/Tabellen aus neueren Versionen werden ignoriert, Dateien mit höherer Formatversion abgelehnt. Abweichung: Markdown nur als Export (zum Lesen/Weiterverarbeiten) – Wiederherstellen und Übertragen läuft über ZIP/JSON.
- ✅ Stimmungsmusik (Ergänzung nach Phase 5): Hintergrundmusik nach Stimmung, komplett offline. **Musik liegt nie in der DB und nicht in der exe**, sondern in einem Ordner auf dem Rechner des DM: Standard `<Datenordner>/musik` (beim ersten Aufruf mit `Kampf`, `Bosskampf`, `Taverne`, `Stadt`, `Wildnis`, `Dungeon`, `Spannung`, `Rast` und `LIESMICH.txt` angelegt), abweichend wählbar (gespeichert in `<Datenordner>/musik.json`). Jeder Unterordner = eine Stimmung, Tracks werden rekursiv gelesen (MP3/OGG/Opus/M4A/AAC/WAV/FLAC/WebM, versteckte Dateien ignoriert). Backend `app/services/music.py`, Router `app/routers/music.py`: `GET /api/music` (Stimmungen + Tracks), `GET /api/music/file/{pfad}` (Range-fähig, nur Audiodateien innerhalb des Musikordners), `PUT /api/music/settings` (eigener Ordner), `POST /api/music/open-folder` (Explorer). Szenen haben `music_mood` (Freitext = Ordnername; fehlt der Ordner, zeigt der Editor „(Ordner fehlt)“). Frontend: Wiedergabe-Engine `lib/music.ts` mit zwei `Audio`-Spuren im Wechsel (Überblenden beim Stimmungs- und Titelwechsel, Titel gemischt ohne direkte Wiederholung, quadratische Lautstärkekurve), Einstellungen (Lautstärke, Überblenddauer, „Szenen wechseln die Musik“, letzte Stimmung) im `localStorage`; eine Instanz für die ganze App, läuft über Seitenwechsel und F9 hinweg; das Präsentationsfenster spielt nichts. Bedienung: Seitenleiste „Musik“ (Bedienfeld, kein Modal), Musikleiste im Sitzungsmodus, Szene mit Stimmung aktiv → Musik wechselt. Kürzel (`hooks/useMusicHotkeys.ts`): `Alt+M` Start/Pause, `Alt+1…9` Stimmung (nur Stimmungen mit Musik zählen), `Alt+0` ausblenden, `Alt+.` nächster Titel, `Alt+↑/↓` Lautstärke. Abweichung von der ursprünglichen Idee: keine gebündelten Tracks – aus der Entwicklungsumgebung ließen sich keine Stücke mit eindeutig dokumentierter CC0-Lizenz beschaffen, und die exe bleibt so klein.
- ✅ Stat-Vorlagen (Ergänzung nach Phase 5): Modul „Vorlagen“ (`/vorlagen`, Tabellen `stat_templates`/`stat_template_actions`, Router `stat_templates.py`) für wiederverwendbare Stat-Blöcke. **Verknüpft statt kopiert:** `npcs.template_id`; leere Stat-Felder (`STAT_FIELDS` in `models/templates.py`) erbt der NPC von der Vorlage, gesetzte sind Abweichungen; Aktionen erbt er, solange er keine eigenen hat. `NPCOut` liefert die wirksamen Werte plus `template_name` und `inherited` (Liste der geerbten Felder); PATCH mit `null` setzt eine Abweichung zurück. Anwenden im Frontend = verknüpfen und eigene Stat-Felder leeren (mit Rückgängig). Weitere Endpunkte: NPC aus Vorlage (`POST /api/stat-templates/{id}/npcs`), NPC als Vorlage speichern (`POST /api/npcs/{id}/to-template`, NPC wird verknüpft), von der Vorlage lösen (`POST /api/npcs/{id}/detach-template`, Werte werden fest übernommen). Vorlage im Papierkorb: NPCs behalten ihre Werte. Bedienung: Vorlagen-Leiste in der NPC-Liste (auf einen NPC ziehen), im Stat-Block eines NPCs wählen/ziehen (geerbte Werte kursiv mit Ketten-Symbol, ↺ setzt zurück), in Szenen auf die Beteiligten ziehen (legt einen Gegnertyp an), „Als Vorlage“ an SRD-Kreaturenkarten. Kampfstart und Initiative nutzen die wirksamen Werte. Begriffsklärung: `is_generic` heißt in der Oberfläche jetzt „Gegnertyp“ (früher „Gegner-Vorlage“).
- ✅ Zustand je Gegnergruppe in Szenen (`scene_npcs.hp_percent`, 10–300 %): Unversehrt, Angeschlagen (¾), Verletzt (½), Schwer verletzt (¼), Gestärkt (+25 %), Elite (+50 %). Beim Kampfstart sinken unter 100 % die aktuellen TP (Maximum bleibt), über 100 % steigen aktuelle und maximale TP; gerundet wird kaufmännisch, mindestens 1 TP (`scaledHp` in `lib/dnd.ts` ↔ `_npc_combatants`). Entscheidung: Die Encounter-Schwierigkeit bleibt die offizielle nach HG/EP; das Panel zeigt zusätzlich die Gegner-TP zu Kampfbeginn.
- ✅ Updates ohne Neu-Download (Ergänzung nach Phase 5, Version 0.8.0). **Releases:** `.github/workflows/windows-exe.yml` liest bei jedem Push auf `main` die Version aus `backend/pyproject.toml`; fehlt Tag `v<version>` (`git ls-remote`), legt der Job nach dem Smoke-Test selbst Tag + Release an (`softprops/action-gh-release`, `target_commitish` = Commit, Assets `DM-Assistent.exe` + `DM-Assistent.exe.sha256`, Notizen aus den PR-Titeln). Im selben Job, weil per `GITHUB_TOKEN` erzeugte Tags keine Workflows auslösen. Ein von Hand gepushter Tag muss zur `pyproject`-Version passen, sonst bricht der Job ab. **In der App:** `app/services/updates.py`, Endpunkte in `app/routers/system.py`: `GET /api/system/update` (aktuelle/neueste Version, Notizen, `can_install` + `install_hint`; offline/Rate-Limit → `error`, nie 5xx), `POST /api/system/update/install` (nur in der exe unter Windows mit beschreibbarem exe-Ordner, sonst 409; holt die Release-Daten selbst neu, übernimmt keine URLs vom Client), `GET /api/system/update/progress`, `POST /api/system/update/open-page` (Release-Seite im Standardbrowser), `GET/PUT /api/system/settings` (`<Datenordner>/einstellungen.json`, derzeit `check_updates_on_start`, Standard aus). Ablauf der Installation: Download nach `<exe>.new.exe.part` → SHA256-Vergleich (bei Abweichung abbrechen, nichts geändert) → `.new.exe` → `backup_database(settings, "update")` → `%TEMP%\dm-assistent-update.cmd` losgelöst starten → App beendet sich über den Exit-Handler aus `app/desktop.py` (Fenster schließen, `server.should_exit`). Das Skript wartet auf **beide** Prozesse der onefile-exe (Python-Prozess und PyInstaller-Starter, der die Datei sperrt), benennt `exe` → `.old.exe` (mit Wiederholungen), `.new.exe` → `exe`, startet die neue exe und löscht die alte; Reste räumt `cleanup_leftovers` beim nächsten Start weg. `ping` statt `timeout` als Pause, weil `timeout` ohne Konsole abbricht. Die laufende exe wird nie direkt überschrieben. `APP_VERSION` liegt jetzt in `app/config.py`. Frontend: Eintrag „Über & Updates“ unten in der Seitenleiste (`components/UpdateDialog.tsx`, Store `stores/about.ts`), Fortschrittsbalken, nach dem Neustart wartet die Seite auf die neue Version (`/api/health`) und lädt neu; Opt-in-Startprüfung `hooks/useStartupUpdateCheck.ts` (einmal pro Start, offline still, bei neuer Version Toast „Ansehen“).
- ✅ Kampfkarte mit Battlemap (Ergänzung nach Phase 5, in drei Schritten). **(a) erledigt:** Seite `/kampf` (`pages/BattlePage.tsx`, Seitenleiste „Kampfkarte“, `Alt+K` wechselt zwischen Spieltisch und Kampfkarte; startet ein Kampf aus einer Szene mit Karte, geht es direkt dorthin). Schema (Migration `5e85dba18804`): `combats.map_id` (FK `maps`, SET NULL; beim Start aus `scenes.map_id`, per `PATCH /api/combats/{id}` änderbar, Karte muss zur Kampagne gehören), `combatants.col/row` (Feldkoordinaten der linken oberen Ecke, beide NULL = nicht platziert, CHECK „beide oder keins“ – **Abweichung** vom Vorschlag `placed`-Flag: NULL reicht), `combatants.size` (`tiny…gargantuan`, CHECK, Standard `medium`; beim Hinzufügen aus der wirksamen NPC-Größe), `npcs.size` und `stat_templates.size` (in `STAT_FIELDS`, wird also vererbt; `creatureToNpc.ts` liest sie aus dem SRD-Typ „Großer Riese“). `CombatantOut` liefert zusätzlich `col`, `row`, `size` und `speed` (vom Charakter bzw. NPC inkl. Vorlage). Frontend: `components/battle/BattleMap.tsx` – **SVG über dem Kartenbild** mit eigenem Pan/Zoom (wie der Beziehungsgraph, kein Leaflet), Raster als SVG-Pattern, Figuren mit Porträt/Initialen, Rahmenfarbe nach Art, TP-Ring (nur DM), Zustands-Punkte, Ring „am Zug“; Ziehen mit Einrasten (optimistisch im Query-Cache), Pfeiltasten, Strg+Z (letzte 50 Bewegungen, nur im Frontend), Lineal (M/rechte Maustaste), Abstand Auswahl → Mauszeiger von Kante zu Kante. Reine Logik in `lib/battle.ts` (Regeln 2024: jedes Feld 1,5 m, auch diagonal; Bewegungsrate aus Freitext, Fuß werden umgerechnet). Der Initiative-Tracker ist Seitenleiste (`selectedId`/`onSelect`), darüber ein Infofeld der Auswahl (TP, RK, Bewegung, Größe, „Von der Karte nehmen“). Entscheidungen mit Fred (2026-12-02): eigene Seite, Diagonale 1,5 m, nur der DM bewegt, Spieler sehen bei Gegnern höchstens „schwer verletzt“ (≤ ½ TP). **(b) erledigt (Version 0.9.0):** Präsentationsmodus `battle` (`POST /api/presentation {mode: "battle", campaign_id}`, 422 ohne laufenden Kampf; endet der Kampf, sehen die Spieler Schwarzbild). `PresentationState.battle` (`PlayerBattle`: Runde, `PlayerMap` mit immer sichtbarem Raster oder `null` ohne Karte/Raster, `PlayerToken`s). Gefiltert in `services/combat.py` (`token_visible`, `to_player_tokens`): nur platzierte, nicht verborgene Figuren; NPCs/Sonstige nur, wenn der Mittelpunkt im aufgedeckten Bereich liegt (`fog.is_visible`), Spielercharaktere immer. Kein TP-Wert, nur `defeated` und `badly_hurt` (Gegner mit TP ≤ ½, nicht bei SC). Name wie in der Initiative („Unbekannte Gestalt“), Porträt nur für SC und bekannte NPCs über `/api/player/token-image/{combatant_id}` (prüft Sichtbarkeit, liefert das Vorschaubild). `/api/player/map-image` liefert im Kampfmodus die geschwärzte Battlemap. Frontend: `components/battle/PlayerBattleView.tsx` in `PlayerView` (SVG-Figuren über dem Kartenbild, Ring „am Zug“, Zustands-Punkte, „schwer verletzt“); auf der Kampfkarte „Spielern zeigen“ und ein Nebel-Schalter (`maps.fog_enabled`) mit Hinweis, wenn noch nichts aufgedeckt ist. **(c) erledigt (Version 0.10.0):** Tabelle `combat_areas` (Migration `fa3614aace5a`: `combat_id`, `shape` cone|sphere|line|cube|cylinder, Ursprung `origin_x/y` in Feldeinheiten (0.5 = Feldmitte), `direction` in Grad (0 = rechts, im Uhrzeigersinn), `size_m` = Radius bzw. Länge bzw. Kante, `width_m` nur Linie, `color`, `label`, `hidden`, Papierkorb). Endpunkte `POST /api/combats/{id}/areas`, `PATCH|DELETE /api/combat-areas/{id}` (+ `/restore`); `CombatOut.areas`, für Spieler `PlayerBattle.areas` ohne verborgene. Geometrie nur im Frontend (`lib/areas.ts`): Kegel nach Regeln 2024 (Breite = Abstand zum Ursprung), Würfel mit Ursprung in der Mitte einer Seite; **betroffen = Mittelpunkt mindestens eines belegten Felds im Bereich** (auch große Kreaturen). Kampfkarte: Werkzeuge Bereich (B) und Aufdecken (N, Rechteck auf Feldern → bestehende `map_reveals`-API), DM sieht den Nebel abgedunkelt (SVG-Maske), „Alles verdecken“. Kürzel nur ohne Alt/Strg und nicht in Eingabefeldern.
- ✅ Komfort am Spieltisch (Ergänzung nach Phase 5). **(a) erledigt (Version 0.13.0):** Spielernamen von NPCs einheitlich (mit Fred geklärt): `combat.player_name` und `player.npc_public_name` folgen derselben Regel – bekannt → öffentlicher Name oder echter Name; generisch → nummerierter Name („Goblin 2“); sonst öffentlicher Name, falls gesetzt, ansonsten „Unbekannte Gestalt“ (`UNKNOWN_NAME` nur noch in `services/combat.py`). Porträts auf der Kampfkarte weiterhin nur für bekannte NPCs. Rast: `POST /api/sessions/{id}/long-rest` (anwesende SC: TP voll, temporäre TP 0; Antwort mit TP vorher/nachher), im Sitzungsmodus „Kurze Rast“ (nur Hinweis, keine Trefferwürfel-Verwaltung) und „Lange Rast“ (Rückfrage). Erschöpfung ist an SC nicht gespeichert und bleibt Sache der Bögen. **(b) erledigt (Version 0.14.0):** Tabelle `random_tables` (Migration `34203d726d5d`: `name`, `category` encounters|names|loot|weather|rumors|other, `entries` als Text – **eine Zeile pro Eintrag, Gewicht als Präfix „3×/3x/3:“**, `#` = Kommentar –, `notes`, Papierkorb). Bewusst keine eigene Eintragstabelle: so greifen Suche, Verweise/Backlinks (`SPECS`, Typ `random_table`, Link `[[random_table:id]]`), Markdown- und Kampagnen-Export ohne Sonderfälle. Router `routers/random_tables.py`; gewürfelt wird im Frontend (`lib/randomTables.ts`, `crypto.getRandomValues`). Neuer Endpunkt `POST /api/sessions/{id}/quick-note` hängt „[HH:MM] Text“ serverseitig an die Sitzungsnotizen an. Seiten `/tabellen`, `/tabellen/:id` (`pages/tables/RandomTablePages.tsx`). **(c) erledigt (Version 0.15.0):** App-Einstellungen in eigenes Modul `services/app_settings.py` (vorher in `updates.py`; dort weiter importierbar). Schlüssel `backup_folder` in `einstellungen.json`; `PUT /api/system/settings` prüft absoluten, vorhandenen, beschreibbaren Ordner (`""` = entfernen), `GET` meldet `backup_folder_reachable`. `services/backup.run_backup` kopiert nach jedem lokalen Backup zusätzlich dorthin und rotiert dort ebenso (`backups_to_keep`, nur `dm-*.sqlite`); Fehler (Ordner weg) werden geloggt und zurückgegeben, nie geworfen – `backup_database` bleibt für bestehende Aufrufer. `POST /api/system/backup` = „Jetzt sichern“ (Grund `manuell`). Im App-Fenster Ordnerdialog über `DesktopApi.choose_folder` (pywebview `FOLDER_DIALOG`). Nur die Datenbank, keine Medien.
- ✅ Holz-Design (Version 0.16.0, PR #8): Themen „Taverne“/„Pergament“, Holz auf Rahmenflächen, Messing-Akzent, Cinzel/Alegreya lokal gebündelt, Kontrastprüfung `pnpm check:contrast`, Fokus-Ringe; Gestaltungsregeln in §3 „Design“.
- ✅ Monster-Bibliothek (Version 0.17.0): lokaler Ordner mit JSON-Stat-Blöcken für alle Kampagnen (Standard `<Datenordner>/monster`, Schlüssel `monster_folder` in `einstellungen.json`). Bewusst **keine DB-Tabelle**: `services/monster_library.py` liest den Ordner bei jedem `GET /api/library/monsters` neu (rekursiv, versteckte Pfade übersprungen, max. 5 MB je Datei), normalisiert Aliase (deutsche Kurzformen) und validiert mit `StatTemplateCreate`; Fehler je Datei/Eintrag werden gesammelt statt geworfen. `PUT /api/library/settings` (eigener Ordner, leer = Standard), `POST /api/library/open-folder`. Benutzen = **Kopie** als Kampagnen-Vorlage über den bestehenden Endpunkt, Herkunft in `stat_templates.source_rule_id = "lib:<datei>#<name>"` (keine Migration nötig). Oberfläche: Abschnitt „Bibliothek“ auf `/vorlagen` (`components/MonsterLibrary.tsx`, `lib/library.ts`). Offen/später: Bibliothek in Alt+R/Strg+K, „Aus Bibliothek aktualisieren“ für Kopien.
- ✅ Monster-Bibliothek Format 2 (Version 0.18.0): Familiendateien (`family`, `lore`, `tables`, `quotes`, `sidebars`, `lair`, `habitat`, `treasure`, `source`, `image`) und erweiterte Monsterfelder. Alles ohne Vorlagen-Spalte landet beim Einlesen in `details` (Familienangaben + Monsterextras, `_…`-Felder werden verworfen; Familientext als `family_lore`). Migration `10265d77dc43`: `stat_templates.details` (JSON) und `stat_templates.portrait_media_id`. `POST /api/campaigns/{id}/library/copy` kopiert ein Monster serverseitig (idempotent über `source_rule_id`) und übernimmt das Bild als Medium (`routers/media.save_media`); `GET /api/library/image?path=` liefert Bilder nur aus dem Ordner. NPCs aus einer Vorlage übernehmen das Porträt; `NPCOut.template_details` zeigt den erweiterten Stat-Block auch am NPC. Frontend: `lib/monster.ts` (Typ `MonsterDetails`, Filter, HG-Werte), `components/MonsterLore.tsx`, `StatBlock` mit `details`. Strg+K findet Bibliotheksmonster (`/vorlagen?bibliothek=<id>`); in Alt+R sind sie noch nicht.
- ✅ Gegner-Suche über alle Quellen (Version 0.19.0): `hooks/useEnemySearch.ts` sucht NPCs, Vorlagen, Bibliothek und SRD-Kreaturen (MiniSearch, Filter `kreatur`) und blendet Dubletten aus (Vorlage mit Gegnertyp → nur NPC; kopiertes Bibliotheks-/SRD-Monster → nur Vorlage). `useResolveEnemy` legt Fehlendes an (Bibliothek: `/library/copy`, SRD: `creatureToTemplate`, dann Gegnertyp aus der Vorlage, vorhandener generischer NPC wird wiederverwendet). `components/EnemyPicker.tsx` ersetzt die NPC-Auswahl in der Szene und das Hinzufügen-Feld im Initiative-Tracker (dort zusätzlich SC und freier Name). Keine Backend-Änderung.
- ✅ Würfeln und Kampfregeln im Tracker (Ergänzung nach Phase 5). **(a) erledigt (Version 0.11.0):** Würfellogik `lib/dice.ts` (Ausdrücke `2W6+3`, `1d20+5`, `4W6kh3`/`kl`, W/d, max. 100 Würfel; Vorteil/Nachteil auf den ersten W20; natürliche 20/1; Krit nach Regeln 2024 = Schadenswürfel doppelt, Boni einfach; `diceInText` holt den Ausdruck aus Schadenstexten; Zufall `crypto.getRandomValues` mit Verwerfungsverfahren). Store `stores/dice.ts` (Verlauf der letzten 30 Würfe im `localStorage`, try/catch; Ziele für „Schaden anwenden“ meldet die Kampfkarte an). Würfelfeld `components/DicePanel.tsx` (Alt+W, Seitenleiste „Würfeln“, schwebt unten rechts). `StatBlock` → `ActionRolls`: Bonus = Angriff + Schaden, Schadenstext = nur Schaden; auch im Infofeld der Kampfkarte. Rein im Frontend, keine Schemaänderung. **(b) erledigt (Version 0.12.0):** Migration `5126fd1e0882`: `combatants.death_successes/death_failures` (0–3), `legendary_max` (NULL = keine; beim Hinzufügen 3, wenn der NPC inkl. Vorlage Aktionen `kind='legendary'` hat), `legendary_used`, `reaction_used`. `services/combat.start_turn`: beim Zugwechsel vorwärts bekommt der Teilnehmer, der dran ist, Reaktion und legendäre Aktionen zurück (Regeln 2024: zu Beginn des eigenen Zugs – **Abweichung** vom Vorschlag „Reset am Rundenbeginn“). Über 0 TP (Heilung) setzt der Server die Todesrettungswürfe zurück. Regeln als reine Funktionen in `lib/combatRules.ts` (Konzentrations-SG max(10, ½ Schaden) ≤ 30; Todesrettungswurf 1/2–9/10–19/20; Schaden bei 0 TP = Fehlschlag, Krit zwei; massiver Schaden: Rest nach 0 TP ≥ TP-Maximum → 3 Fehlschläge). `damagePatch` wird von Tracker und „Schaden anwenden“ (Würfelfeld) genutzt; offene Konzentrationsproben im Store `stores/combatNotices.ts`. Spieler sehen bei SC auf 0 TP „bewusstlos“ statt durchgestrichen. Regelkarten verlinkt: `srd521:rule/concentration`, `srd521:rule/death-saving-throw` (für legendäre Aktionen gibt es im SRD-Glossar keine eigene Karte).
- ✅ Kartenbau Phase A (Version 0.20.0, Plan: `docs/PLAN-KARTENBAU.md`). Schema (Migration `f956ff16223c`): `maps.media_id` nullable (Tabelle per `recreate="always"` neu aufgebaut, Datentest in `test_migrations.py`), Tabelle `map_layouts` (eigene `id` statt `map_id` als PK, damit Export/Import sie generisch über den Pflicht-FK mitnimmt). Layout-JSON (`schemas.LayoutData`, Version 1): `palette` (Katalog-IDs), `terrain` (cols×rows Indizes, -1 = leer), `walls` (Rasterpunkte, waagerecht/senkrecht/45°, `kind` wall|door|door_open|door_locked|secret_door|window|portcullis|curtain), `objects` (`type`, `col/row/w/h` in Feldern, `rot`, `hidden`, `label` = DM-Notiz), `labels` (`dm_only`). Endpunkte: `POST /api/campaigns/{id}/maps/built` (Raster fest 70 px, `kind` battlemap, Nebel standardmäßig aus), `GET|PUT /api/maps/{id}/layout` (PUT mit `revision`, sonst 409), `POST /api/maps/{id}/duplicate` (ohne Pins/Nebel). Bei gebauten Karten ignoriert `PATCH` Rasteränderungen. `MapOut.has_layout`, `width/height` aus Layout. Spieleransicht: `PlayerMap.layout` aus `services/map_layout.to_player` – mit Nebel nur Felder, deren Mittelpunkt aufgedeckt ist (`terrain` sonst -1), Wände in Einheitsstücke zerlegt und nur neben sichtbaren Feldern, Objekte nach Mittelpunkt; `hidden`-Objekte, Objekt-Notizen und `dm_only`-Labels fallen weg, `secret_door` → `wall`, `door_locked` → `door`. `/api/player/map-image` liefert für gebaute Karten ein schwarzes Bild in Kartengröße, `fog_version` hängt an der Layout-Revision. Import: Bildkarten ohne Bild entfallen weiter (`REQUIRED_IF_SET`), gebaute Karten bleiben. Frontend: Katalog `lib/mapkit/catalog.ts` (Untergründe/Gegenstände mit Regelwirkung, Auswertung erst Phase B), Grafiken `lib/mapkit/objectArt.ts` (eigene SVGs, 100 Einheiten je Feld, ohne IDs), Texturen `assets/mapkit/terrain/*.webp` aus `tools/mapkit/generate_textures.py` (eigene, nahtlose Rauschtexturen, 256 px = 3 Felder). Renderer `components/mapkit/LayoutLayer.tsx` (Untergrund per `lib/mapkit/mesh.ts` zu Rechtecken zusammengefasst, je Paletteneintrag ein `<pattern>`), eingebunden in `BattleMap` (Layout als Prop aus `BattlePage`), `PlayerBattleView`, `PlayerView` (Kartenmodus), `MapViewer` (Leaflet `SVGOverlay`) und `MapThumb`. Editor `/karten/:id/bauen` (`pages/maps/MapBuilderPage.tsx`, `components/mapkit/BuilderCanvas.tsx`), reine Bearbeitungsfunktionen `lib/mapkit/edit.ts` (Wände intern als Einheitsstücke, gespeichert zusammengefasst; Türen bleiben einzeln), Verlauf/Autosave `hooks/useLayoutEditor.ts` (Schnappschüsse, ein Strich = ein Schritt, 700 ms Verzögerung, 409 → Auswahl „gespeicherten Stand laden“ oder „meinen Stand speichern“). Entscheidungen mit Fred (2026-12-03): Grafiken selbst erzeugen (Vorbild frei lizenzierte Stile), Wände warnen nur, Sichtlinien erst Phase D, Generatoren: Gebäude/Taverne, Wald/Feld, Dungeon, Höhle, Stadt/Dorf/Burg mit Hof.
- ✅ Kartenbau Phase B (Version 0.21.0), rein im Frontend, keine Schemaänderung. Regeln in `lib/mapkit/rules.ts`: `moveRules(layout)` baut ein Kostenraster (1 normal, 2 schwierig/Schwimmen, ∞ nicht betretbar – aus Untergrund und Gegenständen) und die Menge blockierender Wand-Einheitsstücke (`WALL_KINDS.blocksMove`, offene Tür/Vorhang lassen durch); `findPath` = A* mit Bucket-Queue und Chebyshev-Schätzung, Diagonale 1,5 m, für n×n-Figuren (teuerstes belegtes Feld, Wände an der Vorderkante). Diagonale an einer Wandecke: nur gesperrt, wenn beide Umwege über die Nachbarfelder durch Wände versperrt sind. Andere Figuren werden beim Weg nicht berücksichtigt. `coverBetween`: Ecken-Methode (beste Ecke des Angreifers → 4 Ecken des Zielfelds, Ecken 0,02 nach innen), 1–2 verdeckte Linien = halb, 3 = Dreiviertel, 4 = voll; Sichtwände = wall/door/door_locked/secret_door/curtain (Fenster, Fallgitter, offene Tür lassen durch); Gegenstände mit `cover` geben ihre Deckung, wenn eine freie Linie sie schneidet (nicht im Feld von Angreifer oder Ziel); große Ziele: günstigstes Zielfeld. Figuren geben keine Deckung (Abweichung von Regeln 2024, später möglich). `BattleMap`: Weg als Polylinie, HUD mit Kosten/Warnung (rot), Deckung beim Zeigen auf ein Ziel, Türklick (`lib/mapkit/quick.toggledDoor`: zu ↔ offen, verschlossen/geheim → offen), Werkzeug Gelände (G, `components/battle/TerrainTools.tsx`, Schnellauswahl `QUICK_OBJECTS`/`QUICK_TERRAINS`). Kartenänderungen laufen über `onLayoutChange` → `hooks/useLayoutSaver.ts` (sofort im Query-Cache, Speichern nacheinander mit aktueller Revision, schnelle Folgeänderungen zusammengefasst) und stehen im selben Verlauf wie Bewegungen (Strg+Z).
- ✅ Kartenbau Phase C (Version 0.22.0). Generatoren in `lib/mapkit/generators.ts` (Arten `tavern`, `dungeon`, `cave`, `forest`, `field`, `village`, `town`, `castle`; Mindestgrößen je Art) auf Basis von `lib/mapkit/draft.ts` (`Rng` = mulberry32, deterministisch je Seed; `Draft` mit Untergrund je Feld, Wand-Einheitsstücken, Belegung 1 = Gegenstand, 3 = blockierender Gegenstand, 2 = frei halten; `place` entfernt blockierende Gegenstände wieder, wenn danach nicht mehr alles erreichbar ist; `autoWalls` zieht Wände an allen Bereichsgrenzen außer an Türen; `valueNoise` für Flecken). Höhle: zellulärer Automat (45 %, 5 Durchgänge), größte Region. Dungeon: BSP-Räume, L-Gänge, Türen an jedem Übergang Raum↔Gang (Art zufällig: zu/offen/verschlossen/geheim), Raumthemen. Neue Textur `rock_wall` („Massiver Fels“, nicht betretbar). Test `generators.test.ts`: je Art 3 Größen × 3 Dichten × 3 Seeds – gültig, keine Überlappung, kein Gegenstand auf blockierendem Boden, alle begehbaren Felder erreichbar (Türen und Fallgitter gelten als zu öffnen). Fallgitter lassen sich auf der Kampfkarte jetzt ebenfalls per Klick öffnen. Dialog `components/mapkit/QuickMapDialog.tsx` (Vorschau mit `LayoutLayer`, Neu würfeln) in Kartenliste, `BattlePage` (setzt `combat.map_id`) und `ScenePage` (setzt `scene.map_id`). „Alle platzieren“ und Ablegen aus der Leiste meiden auf gebauten Karten nicht betretbare Felder. Bausteine: Tabelle `map_stamps` (Migration `2d9b6c0fb7f1`: `campaign_id` NULL = global, `name`, `cols/rows` ≤ 40, `data` = Layout-JSON, Papierkorb), `GET /api/map-stamps?campaign_id=` (global + Kampagne), `POST`, `PATCH`, `DELETE` + `/restore`; Export nimmt nur kampagnengebundene Bausteine mit. Editor: Werkzeuge Ausschnitt (A) und Baustein (B), `edit.extractRegion/pasteRegion/clearRegion` (leere Felder lassen beim Einsetzen den Untergrund stehen), mitgelieferte Bausteine in `lib/mapkit/stamps.ts`. Beispielkarten als Vorlagen entfallen – die Generatoren decken das ab.
- ✅ Charakterbogen E1 (Version 0.23.0). `pcs.sheet` (JSON, Migration `b307dde32ea0`), geprüft per Pydantic `CharacterSheet` (Attribute, Übungen, Rüstung, Waffen, Zauber, Plätze, Paktmagie, Ressourcen, Resistenzen, Ausrüstung, Geld …). Abgeleitete Werte rechnet nur das Frontend (`lib/character.ts`: `derive`, Klassentabellen `CLASS_INFO`/`slotsFor`, Übernahme aus dem SRD `weaponFromRule`/`armorFromRule`/`spellFromRule`) und schreibt sie per `pcFieldsFromSheet` in die alten Spalten (`ac`, `initiative_bonus`, `save_*`, passive Werte, `speed`, `pc_skills`) – Tracker, Kampfkarte und Rast lesen weiter diese. Oberfläche `components/character/SheetEditor.tsx` + `RulePicker.tsx` (Suche im Regelwerk nach ID-Präfix). Rast: `services/sheet_rest.py` (`short_rest`, `long_rest`), `POST /api/sessions/{id}/short-rest`. Der Bogen geht nicht über `/api/player/*` raus; der Export nimmt ihn als Spalte automatisch mit.
- ✅ Aktionen E2a (Version 0.24.0): Schadensarten strukturiert. `npcs` und `stat_templates` haben `damage_resistances`, `damage_immunities`, `damage_vulnerabilities` (JSON-Listen der Enum-Keys, NULL = von der Vorlage erben; in `STAT_FIELDS`). Migration `c5f8c5434706` übernimmt bestehende Angaben aus `details` (Bibliothek) und `key_bonuses` (SRD-Import). Parser `app/services/damage_types.py` (deutsch/englisch, Wortanfang, „Vergiftet“/„Poisoned“ zählen nicht); die Monster-Bibliothek leitet die Listen beim Einlesen aus `resistances`/`immunities`/`vulnerabilities` ab (Text bleibt in `details`), der SRD-Import (`creatureToNpc`) aus den Mechanik-Zeilen. Oberfläche: `components/DamageTypeChips.tsx` in `StatFields` (geerbte Werte kursiv), Anzeige im `StatBlock`. Rechenkern `lib/actions.ts`: `actionsFromSheet`/`actionsFromNpc` (Waffen, vorbereitete Zauber mit skalierten Zaubertricks, NPC-Angriffe/-SG, Schadensanteile ohne bedingte Zusätze), `pcDefense`/`npcDefense`, `attackNeeded`/`saveNeeded`, `keptD20` (Vorteil/Nachteil), `resolveTarget` (nat. 20/1 nur beim Angriff, halb bei Erfolg abgerundet, Resistenz/Immunität/Anfälligkeit je Schadensart, je Ziel überschreibbar), `parseRolled` (eingetragene Augen „4+6“).
- ✅ Aktionen E2b (Version 0.25.0): Aktion im Initiative-Tracker. Zustand der laufenden Aktion in `stores/actionDraft.ts` (Kampf, Handelnder, Aktion, Ziele – geteilt mit der Kampfkarte in E2c). `components/combat/useCombatEntities.ts` lädt SC/NPCs und liefert `actionsFor`/`defenseFor` (RK des Teilnehmers vor Bogen/Stat-Block). `components/combat/ActionPanel.tsx`: Aktion wählen, Ziele (Chips oder Fadenkreuz in der Tracker-Zeile), Wurfmodus, W20 je Ziel mit „Treffer ab“/„geschafft ab“, Schadensaugen einmal für alle Ziele (Krit: zusätzliche Würfel), Resistenz je Ziel und Schadensart umstellbar, Anwenden über `damagePatch`/`applyHp` (Konzentration, Todesrettungswürfe), Rückgängig per Toast mit den alten TP-Werten. Alt+A öffnet/schließt für den Teilnehmer am Zug. Keine Backend-Änderung.
- ✅ Aktionen E2c (Version 0.26.0): Ziele auf der Kampfkarte. `BattleMap` liest `stores/actionDraft.ts`: Klick ohne Ziehen auf eine Figur schaltet sie als Ziel (Ziehen bewegt weiter), Ziele mit rotem Fadenkreuz, Handelnder gestrichelt. Wählt man im Aktionsfeld einen Zauber mit Bereich, legt `setAction` eine Vorgabe (`area`: Form, Größe, Name, Farbe nach Schadensart) in den Store; Knopf „Bereich platzieren“ im Aktionsbanner der Karte setzt das Bereichswerkzeug damit, nach dem Platzieren werden die Betroffenen (`affected`) zu Zielen (abwählbar) und der Bereich bleibt als normaler Wirkungsbereich liegen. Aktionsfeld: Abstand je Ziel (`tokenDistance`, Kante zu Kante) gegen `parseRange` (rot außer Reichweite, gelb große Entfernung), Deckung je Ziel (`COVER_BONUS` auf RK und GES-Rettung via `withCover`); automatisch aus `coverBetween` nur ohne Bereich (bei Flächen zählt der Ursprung), sonst von Hand. `BattlePage` reicht `coverFor` an den Tracker, wenn die Karte gebaut ist.
- ✅ Ressourcen im Kampf E3 (Version 0.27.0): `combatants.resources_used` (JSON, Aktionsname → Verbrauch; Migration `f054e697173f`, nicht in der Spieleransicht) für begrenzte NPC-Fähigkeiten. `lib/actions.ts`: `usesOf` („3/Tag“, „Aufladung 5–6“), `upcastFromRule`/`upcastDice` (Würfel je höherem Grad aus „Verwenden von Zauberplätzen höheren Grades“, sonst Hinweistext), `slotOptions`/`spendSlot` (Zauberplätze und Paktmagie ab dem Grad des Zaubers). Vorbereitete Zauber ohne Wurf/Schaden sind jetzt auch Aktionen (`kind: 'utility'`, ohne Ziele anwendbar). Aktionsfeld: Platzwahl mit Hochstufen, Verbrauch beim Anwenden (SC-Bogen über `usePatchPc`, NPC über `resources_used`), Konzentration wird beim Handelnden gesetzt (Wechsel = vorheriger Zauber endet), alles im Rückgängig enthalten. Ressourcenleiste: Plätze/Pakt frei, Bogen-Ressourcen mit −1, „aufladen“ (W6) für leere Aufladungs-Fähigkeiten. NPC-Verbrauch gilt je Kampf (neuer Kampf = neue Teilnehmer = voll); SC füllen über die Rast auf.
- ✅ Mehrere Geschosse/Strahlen (Version 0.28.0): `projectilesOf` erkennt Zauber mit mehreren Geschossen oder Strahlen aus dem Regeltext („drei leuchtende Wurfpfeile“, „weiteren Wurfpfeil“ je Grad, Zaubertrick-Aufwertung „mehr Strahlen“), sonst am Namen (Magisches Geschoss, Sengender Strahl, Schauriger Strahl). `actionsFromSheet` bekommt dafür optional den Regeltext (`useCombatEntities` → `getRulebooks`) und setzt `projectiles` (Anzahl; bei Zaubertricks nach Charakterstufe via `cantripBeams` – Würfel werden dann **nicht** mehr über `cantripDice` vergrößert; Magisches Geschoss ohne gespeicherten Schaden bekommt 1W4+1 Energie). Aktionsfeld: Verteilung je Ziel (−/+, Vorgabe `distribute`), Anzahl wächst mit dem Platz; je Geschoss eigener W20 (bei Angriffen), eigener Schaden, Krit-Zusatzwürfel; `resolveShots` rechnet je Treffer (Resistenz je Treffer abgerundet). Beim Anwenden eine TP-Änderung je Ziel, aber je Treffer eine Konzentrationsprobe und bei 0 TP je Treffer ein Fehlschlag (Krit zwei).
- ✅ Mehrfachangriff (Version 0.29.0): `parseMultiattack` liest die Folge der Teilangriffe aus dem Text der NPC-Aktion „Mehrfachangriff“/„Multiattack“ („einen Bissangriff und zwei Tentakelangriffe“, „drei Angriffe mit A oder B in beliebiger Kombination“ → Vorgabe A, „setzt X ein“, „two Claw attacks“, ohne Namen der erste Angriff) und ordnet Namen per Normalisierung zu (Komposita „Bissangriff“, „Vernichtendes-Schwert-Angriff“). `actionsFromNpc` stellt den Mehrfachangriff (`kind: 'multi'`, `steps`) vor die Einzelaktionen. Test deckt >95 % der SRD-Kreaturen mit Mehrfachangriff ab (de/en). Oberfläche `components/combat/MultiattackResolver.tsx`: je Teilangriff eine Zeile mit umstellbarer Aktion und eigenem Ziel, W20 mit „Treffer ab“/„geschafft ab“ (Deckung von der Karte), Schaden je Zeile und Schadensart, Krit; Anwenden summiert je Ziel (eine TP-Änderung), Konzentrationsprobe und 0-TP-Fehlschlag je Treffer, begrenzte Teilfähigkeiten zählen mit. `Status` ausgelagert nach `components/combat/Status.tsx`.
- ✅ Zustände beim Anwenden (Version 0.30.0): `lib/conditions.ts` erkennt die 14 Zustände (Regel-IDs `srd521:condition/…`) in Zauber- und Aktionstexten (`conditionsInText`: Satz mit „hat den Zustand“, „ist … vergiftet“, „wird gepackt“, „umgestoßen“, „has/have the … condition“; nicht bei Verneinung, Immunität, Ende, „Bei einem Erfolg …“, „Solange/Während …“). `CombatAction.conditions` aus Regeltext (SC-Zauber) bzw. Schadens-/Beschreibungstext (NPC). `Defense.conditionImmunities` aus Bogen (`condition_immunities`) bzw. „Zustandsimmunitäten …“ in den Boni und Bibliotheks-Details. Aktionsfeld und Mehrfachangriff zeigen je Ziel `ConditionChips`: vorausgewählt bei Treffer/misslungenem Rettungswurf/automatisch, nicht bei Immunität oder vorhandenem Zustand, per Klick umschaltbar; Anwenden ergänzt die Zustände beim Ziel, Rückgängig nimmt sie zurück.
- ✅ Zauber für NPCs (Version 0.31.0): `lib/npcSpells.ts` liest die Aktion „Zauberwirken“/„Spellcasting“ (`parseSpellcasting`: SG, Angriffsbonus – sonst SG − 8 –, Gruppen „Beliebig oft“, „Je 2-mal täglich“/„2/Day Each“, ältere Stat-Blöcke „1. Grad (4 Plätze)“/„1st level (4 slots)“, „Version des 4. Grades“ als fester Wirkungsgrad). `spellActions` macht je Zauber eine Aktion (Karte über `spellFinder`, deutsch/englisch nach Titel, Auswertung immer auf der deutschen Karte; Würfel bei fester Version hochgestuft; „x/Tag“ über den Namen und `uses`; Plätze als `slotPool`, Verbrauch in `combatants.resources_used` unter `Platz N`). `useCombatEntities.npcActions` hängt die Zauber an die NPC-Aktionen; `mergeSpellLists` repariert ältere Importe, in denen „Beliebig oft:“ usw. als eigene Einträge lagen. SRD-Import (`creatureToNpc.parseActions`) hängt Zauberlisten jetzt an den vorigen Eintrag an. `usesOf` versteht auch „3-mal täglich“. Heilzauber (ab 0.40.0): `parseSpellcasting` liest das Attribut zum Zauberwirken („mit Weisheit als Attribut zum Zauberwirken“, „using Wisdom as the spellcasting ability“); `npcSpellMod` nimmt dessen Modifikator aus den NPC-Werten, sonst SG − 8 − Übungsbonus (ÜB/PB aus dem HG-Text oder nach HG), sonst den besten Modifikator von INT/WEI/CHA; `spellActions(…, spellMod)` addiert ihn zu Heilwürfeln.
- ✅ Licht und Dunkelsicht – Kartenbau Phase D, Teil 3 (Version 0.41.0): `LayoutData.ambient` (bright/dim/dark, JSON im Layout, keine Migration) und `LayoutObject.light_m` (Katalog-Vorgabe `ObjectDef.light`: Lagerfeuer/Kamin 6 m, Kerzenleuchter 1,5 m). Migration `b7b1ce938857`: `combatants.light_m` (getragenes Licht, heller Radius) und `darkvision_m` (None = aus der Spezies). `lib/mapkit/vision.ts`: `lightSources`, `lightLevels` (0/1/2 je Feld; Quellen erhellen per Sichtlinie – hell bis Radius, dämmrig bis doppelt), `visibleCells(…, light)` verlangt Licht oder Dunkelsicht (`Viewer.darkvision` in Feldern). `lib/mapkit/darkvision.ts` `speciesDarkvision` liest die Reichweite aus der Spezies-Karte (de/en). `useAutoVision` nutzt beides; `BattleMap` hat den Umgebungslicht-Schalter und zeichnet `LightShade` (Streifen je Zeile, nur DM); Inspector in `BattlePage`: getragenes Licht und Dunkelsicht. Spieleransicht unverändert (Nebel).
- ✅ Kartenvorlagen V1 (Version 0.42.0, Plan `docs/PLAN-KARTENVORLAGEN.md`): `lib/mapkit/templates/` – `build.ts` baut aus einem Textplan (ein Zeichen je Feld, `BASE_LEGEND` + Räume mit Nummer) per `Draft` deterministisch eine Karte: Wände automatisch zwischen Räumen (`autoWalls`), Türen/Durchgänge `[col,row,Seite,Art|open]`, Gegenstände an festen Stellen (Fehlschläge → `problems`), DM-Labels, `ambient`. `MAP_TEMPLATES` je Kategorie-Datei. `QuickMapDialog` hat Reiter „Zufallskarte | Vorlage“ (`initialMode`), Kartenliste den Knopf „Aus Vorlage“; Kartenbau-Bausteine zeigen „Ganze Vorlagen“ (Vorschauen erst beim Aufklappen). Tests: jede Vorlage ohne Probleme, gültig, zusammenhängend, Licht in dunklen Vorlagen; `scripts/export-templates.test.ts` hält `backend/tests/fixtures/map_templates.json` aktuell (`pnpm templates:export`), `test_builtin_map_templates_are_valid_layouts` speichert jede Vorlage über die API.
- ✅ Kartenvorlagen V2 – Assets (Version 0.43.0): 31 neue Gegenstände mit eigenen Grafiken in `lib/mapkit/objectArtMore.ts` (gleicher Stil, in `OBJECT_ART` eingemischt), Kategorien `werkstatt` und `besonders`; Wirkung und Licht im Katalog. Test `objectArt.test.ts`: jeder Gegenstand hat eine Grafik, keine `id`/`url(#)`-Verweise. 5 neue Bausteine in `stamps.ts`.
- ✅ Stockwerke (Version 0.44.0, Plan `docs/PLAN-KARTENVORLAGEN.md` §7): Migration `ec8ca7d28333` – `maps.building_id` (Erdgeschoss = NULL, Ebenen verweisen darauf) und `maps.level`, `combatants.level`, `combat_areas.level` (maps wird neu aufgebaut, Datentest). `GET /api/maps/{id}/floors` (oben zuerst), `POST /api/maps/{id}/floors` {direction, name, data} legt über dem obersten bzw. unter dem untersten an. `lib/mapkit/floors.ts`: `indoorCells` (vom Rand nicht ohne Wand erreichbar), `floorOutline` (darüber/darunter, Treppen-Gegenstücke), `levelLabel`/`levelName`. `FloorBar` im Kartenbau (mit Anlegen, Unterlage `BuilderCanvas.underlay`) und auf der Kampfkarte (Wechsel = `combat.map_id` auf das Stockwerk). `BattleMap` zeigt nur Figuren/Bereiche der Kartenebene, Leiste „Auf anderen Stockwerken“; Platzieren setzt `level`; `useAutoVision` je Ebene. Spieleransicht: `token_visible` und `to_player_areas` filtern nach `maps.level`.
- ✅ Kartenvorlagen V4 – Tavernen, Läden, Siedlung (Version 0.45.0): `templates/taverns.ts`, `shops.ts`, `settlement.ts` (16 neue Vorlagen); `canvas(cols, rows, fill, rects)` erzeugt Textpläne aus Rechtecken; `template(meta, spec, floors)` mit Stockwerken (`FloorSpec`, Keller standardmäßig dunkel). Tests prüfen jede Ebene und Treppen-Gegenstücke (stairs_up ↔ stairs_down eine Ebene höher); Fixture enthält `key@level`. `QuickMapDialog` legt nach dem Erdgeschoss die Stockwerke über `POST /api/maps/{id}/floors` an (oben aufsteigend, dann abwärts).
- ✅ Kartenvorlagen V5 – Höhlen, Dungeons, Befestigung, besondere Orte (Version 0.46.0): `caves.ts`, `dungeons.ts`, `fortress.ts`, `special.ts` (21 neue Vorlagen). `organic(cols, rows, fill, shapes)` zeichnet Pläne aus Ellipsen mit unregelmäßigem Rand (feste Saat), exakten Ovalen (`oval`, für Türme/Arena), Linien mit Breite und Rechtecken. Dunkle Vorlagen müssen keine Lichtquelle haben (Spieler bringen Fackeln mit).
- ✅ Kartenvorlagen V6 – Wildnis (Version 0.47.0): 7 weitere Vorlagen in `wilderness.ts`; insgesamt 47 Vorlagen in 8 Kategorien, 8 davon mehrstöckig. Damit ist `docs/PLAN-KARTENVORLAGEN.md` umgesetzt.
- ✅ Ebenenwechsel über Übergänge (Version 0.48.0, Wunsch Fred): `levelExits(layout, col, row, size)` in `lib/mapkit/floors.ts` – Treppe aufwärts (hoch), Treppe abwärts und Falltür (runter), Leiter (beides) auf der Figur oder im Rand von einem Feld, Geheimtür an einer Kante der Figur (beides). `LevelControl` im Inspector der Kampfkarte bietet nur erlaubte Richtungen an; nach dem Wechsel wird `combat.map_id` auf die neue Ebene gesetzt (nacheinander, damit der Cache stimmt) – Karte und Spieleransicht folgen der Figur. Nur im Frontend geprüft (DM-Werkzeug).
- ✅ Abenteuer-Export (Version 0.71.0): `services/adventure_export.py` als Gegenstück zum Import. Gesammelt wird bis nichts mehr dazukommt: Szenen/Quests des Abenteuers, deren Orte, Karten (nur gebaute, mit Stockwerken), Beteiligte; Elternorte und Teile von Orten (außer bei Welt/Region), Anzutreffende, Fraktion/Wohn-/Aufenthaltsort der NPCs, Mitglieder beteiligter Fraktionen, Verweise in Texten (`LINKED`, Szenen/Quests nur aus diesem Abenteuer). IDs werden zu Schlüsseln (`_slug`), Verweise ebenso; Verweise auf nicht Exportiertes werden Text. NPC-Werte effektiv über `NPCOut` (Vorlagen). `GET /api/adventures/{id}/export-info` (`picks` je Art mit `linked`, `counts`, `image_maps`) und `GET …/export?npcs=&locations=&handouts=&tables=`. Frontend `AdventureExportDialog`. Rundreise-Test mit dem Beispiel; mit Freds Abenteuer geprüft: alles außer zwei NPCs ohne Bezug und einem unverlinkten Handout automatisch dabei.
- ✅ Papierkorb (Version 0.70.0): `services/trash.py` (`KINDS`: 17 Arten mit Soft Delete, Titel und vorhandenem Restore-Pfad; zentrale Vorlagen mit `campaign_id IS NULL` zählen in jeder Kampagne), `GET /api/campaigns/{id}/trash` (`TrashEntryOut`, zuletzt gelöscht zuerst). Seite `/papierkorb` (Archiv): Filter nach Art, „Wiederherstellen“ ruft den Restore-Pfad auf und invalidiert alle Queries. Endgültiges Löschen bewusst nicht (Projektregel Soft Delete). `lib/trash.deletedLabel` liest Zeiten ohne Zeitzone als UTC.
- ✅ Nutzbarkeit Phase 5 und Laptop-Prüfung (Version 0.69.0): Kampfkarten-Werkzeugleiste – Gelände, Licht, Raster sowie (über neues Prop `mapMenu`) „Alles verdecken“ (`FogReset`) und Kartenbau im `MenuButton` „Karte“; Tastenkürzel-Übersicht (`ShortcutHelp`); Hinweis „nichts aufgedeckt“ kurz am Nebel-Knopf. `tools/laptop-check.mjs`: öffnet alle Listen- und Detailseiten bei 1366 × 768 (IDs per API), prüft `main`-Überlauf, rechts abgeschnittene Bedienelemente und Scrollen der Seitenleiste. Gefunden und behoben: Seitenleiste scrollte bei offener Gruppe Nachschlagen/Archiv → Akkordeon (`ACCORDION`, `focusGroup` in `stores/layout`).
- ✅ Nutzbarkeit Phase 2 – Startseite als Cockpit (Version 0.68.0): `components/Cockpit` mit vier Karten (Sitzung → Spieltisch, Abenteuer mit nächsten Szenen → Vorbereitung, offene Fäden, zuletzt bearbeitet) aus vorhandenen Listen, ohne neue API; Logik in `lib/cockpit.ts` (`activeAdventure`, `upcomingScenes`, `recentItems`, getestet). Modul-Kacheln entfernt; Beschreibung/Kalender und Export/Import/Umzug als `<details>`.
- ✅ Nutzbarkeit Phase 4 – Spieltisch aufgeräumt (Version 0.67.0): Kopf mit Kampf (primär), Begegnung, `MenuButton` „Zeigen“ (Quests, Schwarzbild, Spielerfenster) und „Mehr“ (Rasten, neue Sitzung, abschließen; `data-keep-open` für die Bestätigung der langen Rast). Szene und Ort als große Auswahl; `NextScenes` (Verzweigungen mit `to_scene_id`, sonst nächste geplante Szene nach `sort_order`) markiert gespielt und aktiviert die nächste. Leere Bereiche: `RulePins` einzeilig, offene Fäden nur mit Inhalt, Begegnungen als `<details>`, Tageszeit erst mit Ort. Raster `minmax(0,1fr)_minmax(0,22rem)` – vorher lief die rechte Spalte auf dem Laptop aus dem Bild.
- ✅ Nutzbarkeit Phase 6 – NPC-Orte zusammengeführt (Version 0.66.1): Migration `7c1e5a9d2b40` (nur Daten) legt für jeden NPC mit `home_location_id` einen `location_npcs`-Eintrag „wohnt hier“ an, sofern es für Ort und NPC noch keinen gibt; die Spalte bleibt. `services/npc_places.ensure_home_presence` tut dasselbe, wenn ein Wohnort per API (NPC anlegen/ändern) oder Abenteuer-Import gesetzt wird. Frontend: NPC-Formular mit einem Block „Wo zu finden“ (`NpcPresenceEditor` + „Gerade (vorübergehend) in“ = `current_location_id`); `withVisitors` (`lib/locationNpcs`) ergänzt „gerade hier“ in Spieltisch, Szene und Ort-Leseansicht; Ort-Seite ohne Liste „Ansässig“.
- ✅ Nutzbarkeit Phase 3 – Leseansicht (Version 0.66.0): `hooks/useReadMode` (Lesen/Bearbeiten je Seite; Start im Formular, wenn der Eintrag fast leer ist; „E“ außerhalb von Feldern, Esc in der Capture-Phase: erst Feld verlassen, dann zurück – offenes @/#-Menü ausgenommen; `focusFieldByLabel` springt per Beschriftung ins Feld). `components/ReadView`: `ReadModeButton`, `ReadBlock` (leer → nicht da, Doppelklick → Feld), `ReadFacts`, `ReadEmptyHint`. Leseansichten `NpcRead` (Reiter je Feld über `FIELD_SECTION`), `LocationRead` (Hinweise abhakbar, `PresenceList`), `SceneRead`, `AdventureRead` (Aufhänger abhakbar). Fehler behoben: Verweis-Muster `LINK_RE` (Frontend und `indexing.py`) erlaubt jetzt `_` im Typ – `[[random_table:…]]`, `[[stat_template:…]]`, `[[house_rule:…]]` waren vorher Rohtext und ohne Rückverweis (Index baut beim Start neu).
- ✅ Nutzbarkeit Phase 1 (Version 0.65.0, Plan: `docs/PLAN-NUTZBARKEIT.md`): Seitenleiste mit Gruppen (`Sidebar.tsx`: `GROUPS`, `Group`, `ModuleLink`; Einklappen in `stores/layout.ts`, persistiert unter `dm-assistant-layout`; Gruppe der aktiven Seite immer offen), Einträge `py-1`, Thema-Knopf als Symbol neben „Über & Updates“. Kontextpanel: `useContextPanel` (`layout/contextPanelState.ts`) – nur mit Eintrag, nicht auf Spieltisch/Kampfkarte/Kartenansicht; Modus `auto` (offen ab 1500 px, `useMediaQuery`), `open`, `closed`; Knopf in der Tab-Leiste mit Zahl (Rückverweise + Regelverweise); `contextPanelOpen` aus `stores/app` entfernt. Leere Kontextbereiche einzeilig (`Section hint`). Begriffe: Spieltisch, Spieleransicht (F9), Spielerfenster, NPC.
- ✅ Listen auf Laptops (Version 0.64.1): Kartenraster der Listen (Handouts, Karten, SC, Fraktionen, Vorlagen, Zufallstabellen) mit `repeat(auto-fill, minmax(min(100%,18rem),1fr))` statt fester Spalten je Bildschirmbreite – Seitenleiste und Kontextpanel lassen sonst zu schmale Karten übrig. Handout-Karte: „Zeigen“ unter dem Text. `Portrait`-Initialen überspringen Wörter ohne Buchstaben/Ziffern („H1 – Brief“ → „HB“).
- ✅ Eigene Grafiken (Version 0.64.0): `services/assets.py` und `routers/assets.py`. `GET /api/assets` liest den Ordner (Standard `<Daten>/grafiken` mit LIESMICH, abweichend über `grafiken.json`) samt Unterordnern ein: PNG, WebP, JPG, höchstens 5000 Dateien, versteckte Ordner ausgenommen. Kennung `asset_<sha1(Pfad)[:16]>` passt zu `CatalogId` – keine Schemaänderung, gleiche Pfade auf anderem Gerät ergeben gleiche Kennung. Größe aus dem Namen (`_2x1`, `(3x2)`), sonst Bildgröße / `cell_px` (Standard 200, 1–20 Felder). `PUT /api/assets/settings` (Ordner, `cell_px`), `POST /api/assets/open-folder`, `GET /api/assets/file/{pfad}` (nur Bilddateien im Ordner). Frontend: `AssetsGate` lädt die Liste beim Start, `registerAssets` (`lib/mapkit/assets.ts`) trägt sie in `OBJECT_BY_ID` (ohne Regelwirkung) und `OBJECT_ART` (`<image>`) ein. Damit zeichnen Kartenbau, Kampfkarte und Spieleransicht ohne Sonderweg; der Bildexport bettet die Dateien als data-URL ein. Komplett-Export: Ordner `grafiken/` (`assets=`), Wiederherstellen ergänzt ihn.
- ✅ Layout über Bildkarten (Version 0.63.0): `POST /api/maps/{id}/layout` legt an eine Bildkarte mit Raster ein leeres Layout (Terrain -1 = durchsichtig), Größe = ganze Felder des Bildrasters (`map_layout.overlay_size`), höchstens `LAYOUT_MAX`. Breite und Höhe der Karte kommen weiter vom Bild; das Raster liegt danach fest. Feld → Kartenanteil läuft über `map_layout.frac` bzw. `cellFrac` (Frontend) mit Raster-Versatz und Feldgröße, damit Nebel, `reveals/cells` und die gefilterte Spieleransicht zum Bild passen. Kartenbau (`backdrop` in `BuilderCanvas`), Kartenansicht und Kampfkarte zeichnen das Bild unter dem Layout.
- ✅ Deckung durch Figuren (Version 0.62.0): `coverBetween` nimmt optional `creatures` (`coverCreatures`: andere platzierte Teilnehmer derselben Ebene, nicht bei 0 TP). Trifft eine Linie der Ecken-Methode eine Kreatur (Rand um 0,15 Felder eingezogen, damit Streiflinien an Ecken nicht zählen), gibt das halbe Deckung mit dem Namen als Quelle. Stärkere Deckung durch Wände und Gegenstände hat Vorrang. Über Stockwerke (`lookAcross`) zählen Kreaturen nicht.
- ✅ Spieleransicht über Stockwerke (Version 0.61.0): Das DM-Frontend berechnet mit `lookAcross` nur aus SC-Sicht (`playerAcrossIds` in `lib/mapkit/levels.ts`), wen die SC der gezeigten Ebene auf ±1 Ebene sehen, und schreibt die IDs entprellt in die neue Spalte `combats.player_across` (JSON, Migration `593a34b3166c`). `to_player_tokens` nimmt diese Teilnehmer zusätzlich auf (`level_label`), filtert aber selbst: nur eigene, platzierte, nicht verborgene Teilnehmer genau eine Ebene entfernt.
- ✅ NSC-Seite ordnet Orte zu (Version 0.60.0, Wunsch Fred 11.12.): `components/NpcPresenceEditor.tsx` schreibt per `PATCH /api/locations/{id}` die Liste `npcs` des gewählten Orts (hinzufügen/entfernen), Rolle mit dem NSC-Titel vorbelegt. Nur Frontend.
- ✅ Karte als Bild (Version 0.59.0, Plan Fred 11.12. Punkt 5; Spieler-Version Standard, Bildkarten mit Raster – beides bestätigt): `lib/mapkit/exportImage.ts` – `renderToStaticMarkup(LayoutLayer)` → SVG, Texturen als data-URL eingebettet (SVG als Bild lädt keine Dateien), Canvas → PNG; `playerLayout` wie `map_layout.player_layout` ohne Nebel; `fitCell` begrenzt das Canvas (Kante 16384, Fläche 120 Mio. Pixel); Bildkarten: Original + Rasterlinien. Dialog `components/mapkit/MapImageDialog.tsx` in Kartenansicht und Kartenbau. Nur Frontend.
- ✅ Tageszeit-Filter bei „Hier anzutreffen“ (Version 0.58.0, Plan Fred 11.12. Punkt 3): `lib/locationNpcs.ts` `timesOf(when)` liest Tageszeiten aus dem Freitext (Wortanfänge, Bereiche mit „bis“/„–“ auch über Mitternacht; `always`/`unknown` zählen immer), `presentAt`; Auswahl je Kampagne in `stores/sessionPlace.ts`, `PresenceList` mit `time` (Rest unter „zu anderen Zeiten“) und `hereId`; Vorschläge per `datalist` im Editor. Kein Datenbankfeld.
- ✅ Aktueller Ort im Sitzungsmodus (Version 0.57.0, Plan Fred 11.12. Punkt 2): `components/CurrentLocation.tsx` (Ortsauswahl mit Pfad, Vorlesetext, Details, Geheimnisse abhaken per `useUpdateLocation`, `PresenceList`, Unterorte, Karten des Orts), Ort je Kampagne in `stores/sessionPlace.ts` (zustand `persist`); eine gewählte Szene setzt ihren Ort, „Hier anzutreffen“ der Szene entfällt dann (sonst doppelt). Nur Frontend.
- ✅ Update-Prüfung robuster (Version 0.56.1, Fehlerbericht Fred: neuer Laptop meldet „Keine Verbindung zu GitHub“, obwohl der Browser online ist): `updates._open` mit zweitem Versuch, Zeitlimit 15 s und Ausweich-Zertifikaten aus `certifi` (Python unter Windows liest nur die bereits geladenen Stammzertifikate – auf frischen Systemen fehlen sie oft), `connection_reason` nennt den Grund in der Meldung; `certifi` als Abhängigkeit und in `hiddenimports` der Spec.
- ✅ Komplett-Export und Wiederherstellen (Version 0.56.0, Wunsch Fred: alles auf den neuen Laptop): `services/full_backup.py`. `GET /api/export?music=&monsters=` liefert ZIP mit `manifest.json` (Format `dm-assistent/komplett` v1, App-Version, Alembic-Revision, Zähler), `dm.sqlite` (Online-Backup), `media/`, `musik/`, `monster/` (aus dem eingestellten Ordner) und `einstellungen.json` ohne `*_folder`-Schlüssel. `GET /api/system/export-info` (Größen). Wiederherstellen in zwei Schritten: `POST /api/system/restore/check` (Upload in `<Daten>/wiederherstellen/`, Prüfung: ZIP, Pfade ohne `..`/`\\`/Laufwerk, `integrity_check`, Revision bekannt – unbekannt = neuere Version → abgelehnt) → `POST /api/system/restore/{token}`: Backup `vor-wiederherstellen`, Engine schließen, WAL-Dateien weg, DB ersetzen (Windows-Sperre: bis 10 s neu versuchen), Dateien **ergänzen** statt ersetzen, Einstellungen ohne Pfade übernehmen, `upgrade_to_head`, `init_engine`. Frontend `FullBackupPanel` auf der Übersicht (Upload per XHR mit Fortschritt, danach Neuladen).
- ✅ NSC an Orten (Version 0.54.0, Wunsch Fred): Tabelle `location_npcs` (Migration `14b31c062b67`: `location_id`, `npc_id`, `role`, `count`, `when`, `player_description`, `dialogue`, `sort_order`), als Liste `LocationOut.npcs` wie die Geheimnisse (PATCH ersetzt die Liste, `null` lässt sie stehen; NSC nur aus derselben Kampagne). Suche/Verweise über `Location.npc_texts`. Präsentation: `portrait` mit `text` ersetzt die öffentliche Beschreibung (Beschreibung „Was die Spieler sehen“). Frontend: `LocationNpcsEditor` (Ortsseite), `PresenceList` im Sitzungsmodus über `lib/locationNpcs.presenceAround` (Ort, alle Unterorte, darüber liegende Gebäude/Dungeons), „Anzutreffen“ auf der NSC-Seite. Abenteuer-Format: `locations[].npcs`. Texte: `RichTextView` zeigt **fett**, _kursiv_ und Listenzeilen (`markSegments`, `bulletOf`); `plain_text`/`plainText` entfernen die Zeichen für Suche und Spieleransicht.
- ✅ Neustart nach Update (Version 0.54.1, Fehlerbericht Fred): Die neue exe scheiterte nach dem Tausch mit „Failed to load Python DLL …\_MEI…\python312.dll“, weil sie die PyInstaller-Variablen der alten exe erbte (`_MEIPASS2`, `_PYI_*`) und deren gelöschten Entpack-Ordner suchte. `update.cmd` und der Start des Hilfsskripts setzen jetzt `PYINSTALLER_RESET_ENVIRONMENT=1` und leeren diese Variablen (`updates.fresh_environment`, `PYI_ENV_VARS`). Wirkt erst für Updates, die von 0.54.1 aus installiert werden.
- ✅ Zentrale Vorlagen (Version 0.55.0, Wunsch Fred): Migration `6b268c2c7747` – `stat_templates.campaign_id` darf NULL sein, alle bestehenden Vorlagen werden zentral (NULL), ihr Suchindex mit; Backlinks aus Vorlagen entfallen (`indexing._write` schreibt für Einträge ohne Kampagne keine). Neue Routen `GET/POST /api/stat-templates`; die Kampagnen-Routen liefern dieselbe Liste. NPCs jeder Kampagne dürfen zentrale Vorlagen nutzen (`get_template_for_campaign`); `POST /api/stat-templates/{id}/npcs` braucht `campaign_id`. Suche: `campaign_id = :c OR campaign_id IS NULL`. Bibliothek: `/library/copy` legt zentral an (Bild in den Medien der aktuellen Kampagne). Kampagnen-Export nimmt die von NPCs genutzten Vorlagen mit; der Import verknüpft mit einer vorhandenen zentralen Vorlage gleichen Namens und gleicher Herkunft (`source_rule_id`) oder legt sie zentral an. Frontend: `useStatTemplates()` ohne Kampagne; `TemplatePalette` sucht über `useTemplateSearch` auch in Bibliothek und Regelwerk und legt Treffer per `useResolveTemplate` als Vorlage an („Vorlage wählen“ ist nie mehr gesperrt). Dazu `sizeFromType`: bei einer Wahl („Kleiner oder mittelgroßer Humanoide“) gilt Mittelgroß.
- ✅ Abenteuer-Import (Version 0.53.0, Wunsch Fred): Dateiformat `dm-assistent/abenteuer` v1 als Pydantic-Modelle in `app/adventure_format.py` (`extra=allow` → unbekannte Felder werden Hinweise), JSON-Schema daraus in `docs/abenteuer-format.schema.json` (Test prüft Aktualität), Blueprint `docs/ABENTEUER-FORMAT.md`, Beispiel `docs/beispiel-abenteuer.json`. `POST /api/campaigns/{id}/adventure-import?dry_run=` (`services/adventure_import.py`): eine Transaktion, Verweise über `key` (sonst gleichnamiger Eintrag der Kampagne, sonst Hinweis), `[[typ:schlüssel|…]]` in Texten → IDs, Karten mit Stockwerken (`building_id`/`level`), Probelauf = anlegen, zählen, Rollback. Frontend `lib/adventureImport.ts` löst vorher Kartenvorlagen (`TEMPLATE_BY_KEY`) und Kreaturen (`creatureToNpc`) auf; Dialog `AdventureImportDialog` (Blueprint und Beispiel per `?raw` gebündelt, `server.fs.allow ['..']` für den Dev-Server). Neues NPC-Feld `dialogue` (Migration `29315c6abced`, nur Spalte hinzu; in `indexing.SPECS`).
- ✅ Zustände mit Größenbedingung (Version 0.52.0, Wunsch Fred): `sizeLimitIn(text)` in `lib/conditions.ts` erkennt „von höchstens großer Größe“, „Large or smaller“, „mittelgroß oder kleiner“ und relativ „no more than one size larger than you“ → `SizeLimit` (`{max}` oder `{relative}`); `CombatAction.sizeLimit` nur, wenn die Aktion (oder ihr Rettungswurf nach Treffer) einen Zustand verhängt. `ActionPanel` und `MultiattackResolver` behandeln Zustände bei zu großem Ziel wie Immunität (nicht vorausgewählt, abwählbar), `ConditionChips` zeigt „(zu groß)“ und den Hinweis.
- ✅ Gegner einzeln in Szenen (Version 0.51.0, Wunsch Fred): `scene_npcs.members` (JSON, nullable; Migration `15809e76e807`, nur Spalte hinzu) = Liste `{hp_percent, conditions}` je Gegner (`SceneMemberIO`); fehlende Einträge nehmen den Gruppenwert. `_npc_combatants` setzt TP und `conditions` je Gegner; Frontend `groupMembers`/`membersSummary` in `lib/dnd.ts`, `MembersEditor` in `ScenePage`, Zustandsliste aus `hooks/useConditionOptions.ts` (mit dem Tracker geteilt). Export/Import nimmt die Spalte generisch mit.
- ✅ Sicht und Fernkampf zwischen Stockwerken (Version 0.50.0, Wunsch Fred): Untergrund `open_air` mit `opening: true` (Textur aus `tools/mapkit/generate_textures.py`), Wandart `railing` (blockiert Bewegung, nicht Sicht; halbe Deckung in `coverBetween`; Backend-`WallKind` erweitert, keine Migration – JSON). `lib/mapkit/levels.ts`: Stockwerk = 2 Felder, Augen 1 Feld über dem Boden → die Linie durchstößt den oberen Boden auf halber Strecke, dort muss eine Öffnung liegen; davor gelten Wände/undurchsichtige Felder der eigenen, danach der anderen Ebene (`visibleAcross`, `lookAcross` mit Deckung „Geländer“/„Boden“/„Decke“, `levelDistance` = max(waagerecht, |Δ Ebene|·2)). `useFloorLayouts` lädt die Layouts aller Stockwerke (`useQueries`, gleicher Cache-Key wie `useMapLayout`). Kampfkarte: `across`-Figuren (sichtbar von einer Figur der gezeigten Ebene) halbtransparent mit Ebenen-Schild; `coverOnFloors` im BattlePage für das Aktionsfeld. Spieleransicht unverändert (nur gezeigte Ebene, serverseitig gefiltert).
- ✅ Übergang ist Pflicht beim Kartenbau (Version 0.49.0, Wunsch Fred): `floorLink(layout, neighbor, direction)` prüft, ob eine Ebene mit der Nachbarebene verbunden ist (Geheimtür, oder Übergang mit Gegenstück an derselben Stelle: Treppe aufwärts ↔ Treppe abwärts, Leiter/Falltür ↔ Leiter) und listet fehlende Gegenstücke; `hasExitTowards(layout, direction)` sperrt in `FloorBar` das Anlegen eines Stockwerks ohne Übergang. `FloorLinks` zeigt im Kartenbau den Warnbalken und setzt Gegenstücke per Klick (andere Ebene: Layout laden, `addObject`, speichern mit `revision`).
- ✅ Sichtlinien – Kartenbau Phase D, Teil 1 (Version 0.32.0): `maps.vision_auto` (Migration `a669b7108a26`). `lib/mapkit/vision.ts` `visibleCells`: Strahlen vom Auge (Mitte der Figur) zu Mitte und vier Ecken jedes Feldes; blockieren Wände/geschlossene, verschlossene und Geheimtüren/Vorhänge (Berühren zählt, damit nichts durch Wandecken schlüpft), Gelände und Gegenstände mit `blocksSight`; blockierende Felder selbst sind sichtbar; optional Sichtweite. `hooks/useAutoVision` (Kampfkarte): bei „Nebel“ + „Sicht der SC“ nach jeder SC-Bewegung bzw. Layout-Änderung (Tür) die noch verdeckten sichtbaren Felder an `POST /api/maps/{id}/reveals/cells` – der Server überspringt Sichtbares und fasst Felder per `fog.merge_cells` zu Rechtecken zusammen; Spieleransicht/Token-Filter wie bisher über `map_reveals`. Erkundetes bleibt aufgedeckt (kein „gerade nicht sichtbar“-Zustand), Licht und Dunkelsicht werden nicht berücksichtigt. Rest von Phase D (Bildkarten-Overlay, PNG-Export, eigene Tilesets, Bereiche an Wänden kappen, Stockwerke) bleibt offen.
- ✅ Bereiche an Wänden kappen – Kartenbau Phase D, Teil 2 (Version 0.33.0): `lib/mapkit/vision.ts` `effectReach(layout, ox, oy)` – Wirkungslinie vom Ursprung des Bereichs zu Mitte oder Ecke eines Feldes; blockieren Wände, geschlossene/verschlossene/Geheimtüren und Fenster (Vorhänge, Fallgitter und offene Türen nicht) sowie massives Gelände (`blocksMove` + `blocksSight`); eine Wand genau durch den Ursprung zählt nicht. `affected(area, tokens, reach?)` und `blockedCells` in `lib/areas.ts`. `AreaShapeView` spart auf gebauten Karten unerreichbare Felder per SVG-Maske aus (DM- und Spieleransicht); die Zielvorauswahl beim „Bereich platzieren“ und die Zählung „x betroffen“ nutzen dieselbe Wirkungslinie. Gegenstände halten Bereiche nicht auf.
- ✅ Flächenzauber frei zielen (Version 0.36.0): `ActionAreaPreset` trägt `range_m` (`parseRange`) und `self` (Reichweite „Selbst“). `BattleMap` startet das Zielen beim Wählen der Aktion selbst (Zustandsabgleich im Render über `areaKey`, kein Effekt); Vorschau `ghostArea` folgt der Maus (`areaHover`), zählt Betroffene live, gestrichelter Reichweitenkreis um den Handelnden, HUD „außer Reichweite“ (nur Warnung). `aimAt`: frei bzw. bei `self` und Kegel/Linie Ursprung am Rand des Handelnden in Mausrichtung, ein Klick setzt (`finishPlacing`). Die Formleiste ist beim Zielen einer Aktion ausgeblendet (kein Springen der Karte).
- ✅ Springende Zauber (Version 0.37.0): `chainOf(text)` liest aus dem Zaubertext (de/en) Zahl der Sprünge, Umkreis und „zusätzlicher Blitz je Grad“; `chainTargets` schlägt Teilnehmer auf der Karte im Umkreis des ersten Ziels vor (Kante zu Kante, Gegenseite SC↔NPC zuerst, dann nach Abstand). `ActionResolver` setzt die Vorschläge einmal je erstem Ziel und Sprungzahl in den Aktions-Store (abgewählte kommen nicht wieder), zeigt je Sprungziel den Abstand zum ersten Ziel statt zum Zaubernden und warnt bei zu vielen.
- ✅ Zauberbeschreibung beim Hover (Version 0.38.0): Aktionsknöpfe tragen `data-rule` + `data-rule-full` + `data-rule-hint`; `RuleHoverPreview` zeigt in der vollen Ansicht die Mechanik (ohne Grad/Klassen) und `details` als Markdown (`rules/markdown.ts` `renderMarkdown`, aus `RuleCard` ausgelagert). Aktionen ohne Regel-ID: `title` mit der Beschreibung.
- ✅ Dauer von Zuständen (Version 0.34.0): `combatants.effects` (JSON, Migration `f6960175c9d6`; Schema `EffectIO`: Bezeichnung, Zustand, Verursacher, `until` {who, at start/end, round}, `save` {Attribut, SG}, `concentration_of`; nicht in der Spieleransicht). Server: `services/combat.step` ruft nach „nächster Zug“ `expire_effects` (Ende des Zugs des bisherigen Teilnehmers, Beginn des neuen, jeweils ab der gespeicherten Runde); entfernt mit dem Effekt seinen Zustand, sofern kein anderer Effekt ihn trägt; läuft eine Konzentration ab oder wird sie im Patch entfernt (`end_concentration`), enden alle Effekte mit `concentration_of` dieses Teilnehmers. Frontend `lib/durations.ts`: `durationOf` (bis Ende/Beginn deines nächsten Zugs, bis Ende seines nächsten Zugs, „für die Wirkungsdauer“ → `daten.wirkungsdauer` der Zauberkarte, „eine Minute lang“), `repeatsSave`, `untilFor` (nächster Zug je nach Reihenfolge), `effectsFor`. Aktionsfeld und Mehrfachangriff speichern beim Setzen von Zuständen die Effekte; Konzentrationszauber setzen beim Zaubernden einen Konzentrations-Effekt mit der Wirkungsdauer (Wechsel: erst alte Konzentration beenden). Tracker: Zustands-Chips mit ⏳ und Hinweis, ✕ entfernt Zustand samt Effekt; nach dem Zugwechsel Abfrage „Rettungswurf … geschafft ab …“ (geschafft = Effekt und Zustand enden).
- ✅ Rettungswurf im Treffer (Version 0.35.0): `lib/actions.ts` `riderOf(text)` erkennt im Treffertext „…rettungswurf: SG n. Misserfolg: …“ (2024), „…rettungswurf (SG n) bestehen, oder …“, „… Saving Throw: DC n. Failure: …“ und den englischen Import ohne Attribut („following effect. DC n. …“); Misserfolgstext endet vor „Erfolg/Misserfolg um“; nach „lange Rast/long rest“ kein Rider. NPC-Angriffe bekommen `CombatAction.rider` {Attribut, SG, Misserfolgstext, Zustände}; dessen Zustände fallen aus den direkten `conditions` heraus. `riderState` (Bonus aus `Defense.saves`, keine natürliche 20/1) liefert je Ziel offen/geschafft/misslungen und die vorausgewählten Zustände. Aktionsfeld und Mehrfachangriff zeigen bei Treffer/Krit `RiderSave` (W20 je Ziel, Pflicht vor „Anwenden“); Effekte mit `effectsFor(text = Misserfolgstext)`. Kein Backend-Anteil. Ab 0.39.0: `Rider.parts` (`npcDamageParts(failText)`) und `halfOnSave`; NPC-Trefferschaden wird vor dem Rider abgeschnitten (`RIDER_START`), `riderState(…, rolls, adjust)` liefert `damage` {needed, pending, parts, total}; `RiderSave` zeigt Würfelfelder, Aktionsfeld und Mehrfachangriff addieren den Folgeschaden zum Treffer.
- Optional und standardmäßig deaktiviert: KI-Hilfen (NPC-Generator, Sitzungszusammenfassung), bevorzugt über ein lokales Modell, damit die App offline bleibt.

---

## 6. Offene Entscheidungen
- ~~Regelversion?~~ → Entschieden: **5E-kompatibel, Regeln 2024**. Begriffe wie „Spezies“, Hintergrund mit Attributswerten, Encounter-Schwierigkeit nach XP-Budget der Regeln 2024 (niedrig/mittel/hoch pro Charakterstufe).
- ~~Spieleransicht?~~ → Entschieden: reines DM-Tool mit umschaltbarer Spieleransicht und optionalem Präsentationsfenster (siehe 3.). Freigabe-Flags werden ab Phase 1 im Schema mitgeführt.
