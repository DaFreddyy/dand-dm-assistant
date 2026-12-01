# D&D DM-Assistent

Lokale Arbeitsumgebung für Dungeon Master (deutsch, D&D 5e 2024): Spielercharaktere, NPCs, Begegnungsgedächtnis, Orte & Karten mit Pins, Abenteuer- und Encounter-Planung – plus umschaltbare Spieleransicht. Läuft komplett offline.

**Stack:** Python/FastAPI · SQLite · React/TypeScript/Vite · Tailwind · Leaflet

Architektur, Datenbankschema und Roadmap: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md)

## Voraussetzungen (einmalig, mit Internet)
- [uv](https://docs.astral.sh/uv/) (installiert Python automatisch)
- Node.js 22 + pnpm (`npm i -g pnpm`) – nur zum Bauen des Frontends

```bash
cd backend && uv sync
cd ../frontend && pnpm install && pnpm build
```

## Starten (offline)
```bash
cd backend
uv run dm-assistant            # öffnet http://127.0.0.1:8765 im Browser
```
Alle Daten liegen in `data/` (Datenbank `dm.sqlite`, Bilder in `media/`, automatische Backups in `backups/`). Zum Sichern einfach den Ordner kopieren.

## Entwicklung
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

Migrationen werden beim Start automatisch angewendet; vorher wird ein Backup angelegt.

## Status
- [x] Phase 0 – Fundament (App-Shell, Kampagnen, Medien-Upload, Autosave, Backups)
- [ ] Phase 1 – Spielercharaktere, NPCs, Fraktionen mit Porträts
- [ ] Phase 2 – Begegnungsgedächtnis
- [ ] Phase 3 – Orte, Karten & Spieleransicht v1
- [ ] Phase 4 – Abenteuer- & Encounter-Planer, Sitzungsmodus
- [ ] Phase 5 – Vollausbau
