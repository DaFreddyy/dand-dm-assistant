# DM-Assistent (5E-kompatibel)

Lokale Arbeitsumgebung für Dungeon Master (deutsch, 5E-kompatibel, Regeln 2024): Spielercharaktere, NPCs, Begegnungsgedächtnis, Orte & Karten mit Pins, Abenteuer- und Encounter-Planung – plus umschaltbare Spieleransicht. Läuft komplett offline.

**Stack:** Python/FastAPI · SQLite · React/TypeScript/Vite · Tailwind · Leaflet

Architektur, Datenbankschema und Roadmap: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md)

## Per Doppelklick starten (Windows)
1. Auf GitHub unter **Releases** (oder **Actions → Windows-exe → Artefakte**) `DM-Assistent.exe` herunterladen.
2. Doppelklick – die App öffnet sich in einem eigenen Fenster. Kein Python, Node oder Terminal nötig, läuft offline.
3. Beim ersten Start warnt Windows SmartScreen (die exe ist nicht signiert): **Weitere Informationen → Trotzdem ausführen**.

Deine Daten liegen in `%APPDATA%\DM-Assistent` (Datenbank, Bilder, Backups, Logdatei). Für ein Update nur die exe austauschen – die Daten bleiben.

Neue Release-Version erzeugen: `git tag v0.2.0 && git push --tags` → GitHub baut die exe und legt ein Release an.

## Aus dem Quellcode starten (Entwicklung)

### Voraussetzungen (einmalig, mit Internet)
- [uv](https://docs.astral.sh/uv/) (installiert Python automatisch)
- Node.js 22 + pnpm (`npm i -g pnpm`) – nur zum Bauen des Frontends

```bash
cd backend && uv sync
cd ../frontend && pnpm install && pnpm build
```

### Starten (offline)
```bash
cd backend
uv run dm-assistant            # öffnet http://127.0.0.1:8765 im Browser
```
Alle Daten liegen in `data/` (Datenbank `dm.sqlite`, Bilder in `media/`, automatische Backups in `backups/`). Zum Sichern einfach den Ordner kopieren.

### Entwicklung
```bash
# Terminal 1 – Backend mit Auto-Reload
cd backend && uv run dm-assistant --reload --no-browser
# Terminal 2 – Frontend mit Hot Reload (http://127.0.0.1:5173)
cd frontend && pnpm dev
```

| Aufgabe | Befehl |
|---|---|
| Backend-Tests / Lint | `cd backend && uv run pytest && uv run ruff check .` |
| Frontend-Tests / Lint | `cd frontend && pnpm test && pnpm lint` |
| API-Typen neu erzeugen | `cd frontend && pnpm gen:api` |
| Neue DB-Migration | `cd backend && uv run alembic revision --autogenerate -m "…"` |
| exe lokal bauen (unter Windows) | `cd frontend && pnpm build` · `cd backend && uv sync --extra desktop --group build && uv run pyinstaller ../packaging/dm-assistent.spec --distpath ../dist --workpath ../build --noconfirm` |
| App-Fenster aus dem Quellcode | `cd backend && uv sync --extra desktop && uv run dm-assistant-desktop` |

Migrationen werden beim Start automatisch angewendet; vorher wird ein Backup angelegt.

## Status
- [x] Phase 0 – Fundament (App-Shell, Kampagnen, Medien-Upload, Autosave, Backups)
- [x] Phase 1 – Spielercharaktere, NPCs, Fraktionen mit Porträts, Stat-Blöcken, Papierkorb und ZIP-Export
- [x] Phase 2 – Begegnungsgedächtnis: Sitzungen, Begegnungen (Alt+I), Haltungen, offene Fäden, @-Verweise, Volltextsuche
- [x] Phase 3 – Orte als Baum mit Hinweisen (SG), Karten mit Pins und Fog of War, Spieleransicht (F9, Präsentationsfenster, Alt+B Schwarzbild)
- [x] Phase 4 – Abenteuer mit Aufhängern und Fraktionen, Szenen mit Verzweigungen, Encounter-Schwierigkeit (Regeln 2024), Quests, Belohnungen, Sitzungsmodus
- [ ] Phase 5 – Vollausbau; erledigt: Regelwerk (SRD 5.2.1 DE/EN inkl. Klassen, Spezies, Hintergründe, Talente) mit Suche (Alt+R), Initiative-Tracker (Alt+K) mit Spieleransicht, #-Regelverweisen, Regel-Pins am Spieltisch, Hausregeln pro Kampagne, Kreaturen als NPC

## Design & Schriften
Zwei Themen, umschaltbar unten in der Seitenleiste: **„Taverne“** (dunkel, Standard) und **„Pergament“** (hell). Holzrahmen für Seitenleiste, Tab-Leiste und Dialogköpfe, Messing als Akzentfarbe. Farben stehen als Tokens in `frontend/src/index.css`; `cd frontend && pnpm check:contrast` prüft sie gegen WCAG AA (läuft auch in `pnpm test`). Screenshots: `docs/screenshots/holz-design/`.

Schriften (lokal gebündelt über `@fontsource`, keine Web-Fonts):
- [Cinzel](https://github.com/NDISCOVER/Cinzel-Font) – Copyright 2020 The Cinzel Project Authors, SIL Open Font License 1.1
- [Alegreya](https://github.com/huertatipografica/Alegreya) – Copyright 2011 The Alegreya Project Authors, SIL Open Font License 1.1

Die Holzmaserung (`frontend/src/assets/wood-grain-*.svg`) ist ein eigener SVG-Rauschfilter ohne fremdes Bildmaterial.

## Regeldaten & Lizenz
Das Regelwerk (Modul „Regeln“, `Alt+R`) stammt aus dem Repo [dand-rule-assistant](https://github.com/DaFreddyy/dand-rule-assistant) und wird mit `cd frontend && pnpm sync:rules <pfad-zum-regel-repo>` aktualisiert. Quellen und Bereinigungen: `frontend/src/rules/srd/QUELLEN.md`.

Dieses Werk enthält Material aus dem Systemreferenzdokument 5.2.1 („SRD 5.2.1“) von Wizards of the Coast LLC, verfügbar unter https://www.dndbeyond.com/srd. Das SRD 5.2.1 ist lizenziert gemäß Creative Commons Namensnennung 4.0 International Public License (verfügbar unter https://creativecommons.org/licenses/by/4.0/legalcode.de).
