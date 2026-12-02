# Übergabe für die nächste Session

Stand: 2026-12-02 · DM-Assistent `main` @ Version 0.7.1 (in `pyproject.toml`), letzter Release-Tag `v0.7.0` (Commit `636dad1`).
Diese Datei ist der Einstieg für eine neue Session. Maßgeblich bleiben `CLAUDE.md` (Projektregeln) und `docs/ARCHITEKTUR.md`.

---

## 1. Projekte und Rollen

| Repo | Rolle | Stand |
|---|---|---|
| `DaFreddyy/dand-dm-assistant` | **Hauptanwendung**: Kampagnenverwaltung + integriertes Regelwerk, Windows-exe | aktiv entwickelt |
| `DaFreddyy/dand-rule-assistant` | **Datenquelle** für Regeln: SRD-Import, Bereinigung, Kuratierung, Schema, Suchfälle. Eigenständige Tauri-App bleibt auf v0.7.0 (keine Weiterentwicklung, nur Pflege, wenn sich die Daten ändern) | Daten Schema 1.2.0 |

Entscheidung „Variante B“ (eine App statt zwei) ist getroffen – nicht erneut diskutieren.

## 2. Arbeitsweise (bewährt, bitte beibehalten)

- **Branch → PR → CI grün → mergen** per `gh api` (REST). GraphQL ist nicht verfügbar.
  - PR anlegen: `gh api repos/DaFreddyy/<repo>/pulls -f title=… -f head=<branch> -f base=main -F body=@datei.md`
  - Mergen: `gh api -X PUT repos/DaFreddyy/<repo>/pulls/<n>/merge -f merge_method=merge`
- **Pushen** nur mit `git -c push.negotiate=true push`.
- **Nicht möglich aus der Session** (Proxy 403 – nicht umgehen):
  - **Tags pushen** → Fred macht Releases selbst (PowerShell, siehe §7).
  - **Remote-Branches löschen** → Fred klickt „Delete branch“ im PR.
- Commit-Nachrichten und PR-Texte auf Deutsch; Attribution-Zeilen laut System-Hinweis anhängen.
- Fred: Deutsch, direkt, knapp; arbeitet unter Windows (PowerShell), Repo-Klon unter `C:\Users\Frederick\Documents\dand-dm-assistant`.
- Lokal testen: Backend mit Testdaten `DM_DATA_DIR=/tmp/dmtest uv run dm-assistant --no-browser` (Port 8765), Frontend vorher `pnpm build`; Screenshots mit Playwright aus `dand-rule-assistant/node_modules/playwright` (`channel: 'chrome'`).

## 3. Was in dieser Session gebaut wurde (alles gemergt)

### Regelwerk im DM-Assistenten (PR #1, #2)
- SRD 5.2.1 DE+EN gebündelt in `frontend/src/rules/srd/` (~1580 Einträge je Sprache), Sync: `cd frontend && pnpm sync:rules <pfad-regel-repo>` (kopiert auch `tests/search-cases.json`).
- Suche (MiniSearch, `src/rules/search.ts`), Modul „Regeln“ `/regeln`, Schnellsuche **Alt+R**, Treffer in **Strg+K**.
- **`#`-Regelverweise** im Editor (`[[regel:<id>|Titel]]`), Hover-Vorschau, Kontextpanel „Regeln“ (`GET /api/campaigns/{id}/rule-refs`).
- **Regel-Pins** am Spieltisch (Verweise der aktiven Szene + angeheftete, Enter in der Suche).
- **Hausregeln pro Kampagne** (Tabelle `house_rules`, Editor, Import der JSON-Dateien des Regel-Assistenten).
- **Kreaturen → NPC** („Als NPC“, `src/rules/creatureToNpc.ts`).
- **Charakteroptionen**: Klassen (Merkmale, Unterklassen, Zauberlisten, Metamagie, Anrufungen), Spezies, Hintergründe, Talente; Kategorien `klasse`/`herkunft`/`talent`, Präfixe `kl:`/`he:`/`t:`.
- Umbenennung sichtbar zu **„DM-Assistent (5E-kompatibel)“**; SRD-Namensnennung wörtlich in `src/rules/license.ts` und README.

### Initiative-Tracker (PR #4, #5)
- Tabellen `combats`, `combatants`; Router `app/routers/combat.py`, Service `app/services/combat.py`.
- Sitzungsmodus: **Alt+K** Kampf starten (anwesende SC + Gegner der aktiven Szene), **Alt+→/Alt+←** Züge, NPCs würfeln, TP (Enter/Umschalt+Enter, gemeinsame Logik `applyHp` in `lib/dnd.ts`), Zustände als Regel-Chips, verbergen, entfernen mit Rückgängig.
- Spieleransicht: `GET /api/player/initiative` (nur nach Freigabe, ohne TP/RK/Notizen/Initiativewerte, verdeckte fehlen, unbekannte NPCs → „Unbekannte Gestalt“). Umschalter im Tracker und in F9 oben rechts.

### Im Regel-Repo (PR #1, #2 dort)
- README/INTEGRATION: Rolle als Datenquelle dokumentiert.
- Importer `tools/srd-import/import_srd.py`: Charakteroptionen, Zuordnung DE↔EN alphabetisch sortierter Abschnitte (`Abgleich`, `FESTE_PAARE`), Korrekturen in `data/srd/QUELLEN.md`.

## 4. Offene Aufgaben (Priorität von oben nach unten)

Fred plant diese Aufgaben in einer neuen Session ein. Jede Aufgabe als eigener Branch + PR.
**Design-Arbeit (4.1) nicht selbst mergen** – Fred prüft sie anhand der Screenshots. Funktionale Aufgaben
dürfen nach grüner CI gemergt werden, wenn Fred es beim Planen nicht anders sagt.

### 4.1 Optische Überarbeitung: „Holz-Design“ (zuerst)

Freds Wunsch wörtlich: *„es sieht nicht stimmig aus, es sollte schöner sein, irgendwie mit Holzdesign, das zu D&D passt, und nicht so grau-technisch – und dabei trotzdem gut benutzbar und übersichtlich sein.“*

Gestaltungsrichtung:
- **Dunkles Standard-Thema „Taverne“**: warme Holztöne (dunkles Nussbaum/Eiche) für Seitenleiste, Kopfzeilen, Tabs und Rahmen; Inhaltsflächen ruhig und lesbar (dunkles, warmes Braun statt Grau).
- **Helles Thema „Pergament“**: cremefarbenes Papier, braune Schrift, Holzleiste.
- Beide Themen über die vorhandenen Theme-Tokens in `frontend/src/index.css` (`bg`, `panel`, `panel-2`, `border`, `fg`, `muted`, `accent` …), damit alle Seiten automatisch folgen.
- Holzmaserung **dezent und nur auf Rahmenflächen** (CSS-Verläufe oder kleine mitgelieferte SVG/PNG-Textur), nie hinter Fließtext.
- Akzent: Messing/Gold oder tiefes Rot statt Signalrot; Gefahr/Erfolg bleiben klar unterscheidbar.
- Schrift: stimmige Serifenschrift für Überschriften (z. B. Cinzel, EB Garamond, Alegreya – OFL) und gut lesbare Schrift für Text/Zahlen (tabellarische Ziffern behalten). **Lokal bündeln** (z. B. `@fontsource`-Pakete), keine Web-Fonts/CDNs. Lizenzen im README nennen.
- Mitziehen: Buttons, Eingabefelder, Karten, Modals, Regel-Kategoriefarben (`rule-cat-*`), Stat-Block, Initiative-Tracker, Spieleransicht/Präsentationsfenster, Toasts, Kommandopalette.
- **Benutzbarkeit vor Optik**: Kontrast mind. WCAG AA, sichtbare Fokus-Ringe, Informationsdichte am Spieltisch nicht verringern, keine Funktionsänderungen, Tastenkürzel unverändert.

Vorgehen: Vorher-Screenshots (Übersicht, NPC mit Stat-Block, Regeln, Spieltisch mit Initiative, Spieleransicht) → umsetzen in kleinen Commits → Nachher-Screenshots in beiden Themen, kritisch prüfen und nachbessern → alle Prüfungen (§7) → Texturen/Schriften landen über den Vite-Build in `frontend/dist` (und damit in der exe) → Screenshots unter `docs/screenshots/` ablegen und im PR zeigen → PR öffnen, **nicht mergen**.

### 4.2 Spieleransicht v2 (Rest) ✅ erledigt (Branch `spieleransicht-v2`)
Porträts (NPC/PC), Vorlesetexte (Ort oder freier Text), Handouts (neues Modul `/handouts`, Tabelle `handouts`) und Quests „an Spieler senden“. Knopf `PresentButton` an NPC, PC, Ort, Quest, Questliste, Handouts und im Sitzungsmodus (Szene: Vorlesetext des Orts, Porträts der Beteiligten, „Quests zeigen“); erneuter Klick blendet aus. F9-Kopfzeile: „Quests zeigen/ausblenden“ und „… ausblenden“. Filterung serverseitig in `app/routers/player.py`, Tests in `tests/test_player.py`.
Mögliche Ergänzungen: freier Vorlesetext direkt im Sitzungsmodus eingeben; Vorlesetext an Szenen (bisher nur an Orten); „gezeigt in Sitzung“ (`handouts.shown_session_id`) automatisch setzen.

### 4.3 Restliche Phase 5 ✅ erledigt (PR #10 Tags, #11 Zeitleiste, #12 Beziehungsgraph, #13 Import/Export)
- **Tags** (`tags`, `entity_tags`, Router `tags.py`): im Kontextpanel jeder Detailseite vergeben, Modul `/tags`, Tag-Namen im Volltextindex.
- **Zeitleiste** (`/zeitleiste`, Tabelle `timeline_events`, Router `timeline.py`): Sitzungen, Begegnungen, eigene Ereignisse nach In-Game-Datum; Datumserkennung aus Freitext in `services/ingame_dates.py` (T.M.J, Monatsnamen gregorianisch/Harptos, „Jahr N“, „Tag N“).
- **Beziehungsgraph** (`/beziehungen`, Router `graph.py`): SC/NPCs/Fraktionen, Kanten Haltung/Mitglied/Begegnungen/Erwähnungen; eigenes SVG-Kräftelayout (`lib/graph.ts`) statt React Flow.
- **Import/Export** (Router `campaign_io.py`, Services `campaign_io.py`, `campaign_markdown.py`): Kampagne als ZIP (JSON + Bilder), JSON oder Markdown exportieren; ZIP/JSON als neue Kampagne importieren (neue IDs, Verweise umgeschrieben).
- `CURRENT_PHASE` steht jetzt auf 5 (offen nur die optionalen KI-Hilfen).
Mögliche Ergänzungen: Tags als Filter in den Listen (NPCs, Orte …), Zeitleiste auch für Quest-Verlauf, Graph um Orte erweitern, Markdown-Import.

### 4.4 Stimmungsmusik ✅ erledigt (Branch `stimmungsmusik`)
Musikordner (Standard `<Datenordner>/musik`, eigener Ordner wählbar), Unterordner = Stimmungen, Zuordnung an Szenen (`scenes.music_mood`, Sitzungsmodus wechselt automatisch), Überblenden (0–10 s), Lautstärke, Kürzel `Alt+M`, `Alt+1…9`, `Alt+0`, `Alt+.`, `Alt+↑/↓`. Details: ARCHITEKTUR §5, README „Stimmungsmusik“.
**Keine gebündelten Tracks:** aus der Session waren keine Stücke mit eindeutig dokumentierter CC0-Lizenz beschaffbar (Netz nur Paketquellen/GitHub). Fred legt eigene Tracks in die Ordner (README beschreibt, wie und wo CC0-Musik zu finden ist). Mögliche Ergänzungen: kuratiertes CC0-Paket als optionaler Download (ZIP mit `LIZENZEN.txt` je Track, entpacken in den Musikordner), Musikwechsel bei Kampfbeginn (Alt+K), Stimmung auch an Orten, Geräuschkulissen (mehrere Spuren gleichzeitig).

### 4.6 Stat-Vorlagen und Gegner-Zustände ✅ erledigt (Branch `stat-vorlagen`)
Freds Wunsch: Vorlagen für Monster/NPC-Stats, die man auf NPCs zieht, mit vorgefertigten, aber anpassbaren Werten; dazu Zustände wie „Verletzt“, die TP verändern, um Encounter anzupassen. Entscheidungen (von Fred): **verknüpft mit Abweichungen** (nicht kopiert), Zustand **pro Gegnergruppe in der Szene**, Schwierigkeitsanzeige bleibt **offiziell** nach HG. Umsetzung siehe ARCHITEKTUR §5 und README „Vorlagen für NPCs und Monster“. „Gegner-Vorlage“ (`is_generic`) heißt in der Oberfläche jetzt „Gegnertyp“.
Mögliche Ergänzungen: Vorlagen direkt im Initiative-Tracker hinzufügen, Zustand auch einzeln pro Gegner (nicht nur je Gruppe), kampagnenübergreifende Vorlagen-Bibliothek (Export/Import einzelner Vorlagen).

### 4.5 Kleinere Optimierungen (Pflichtteil ✅ erledigt, Branch `kleinere-optimierungen`)
- ✅ Initiative: Im Tracker steht unter dem Namen „Spieler sehen: …“, wenn die Spieler einen anderen Namen sehen (Feld `player_name`/`name_visible_to_players` in `CombatantOut`). Unbekannte NPCs („Unbekannte Gestalt“) lassen sich dort direkt **als bekannt markieren** oder **als Gegner-Vorlage** markieren (PATCH am NPC).
- ✅ Initiative: ohne TP steht statt „– / –“ ein Link „TP im Charakterbogen eintragen“ (SC, `/spieler/<id>#werte`) bzw. „TP im Stat-Block eintragen“ (NPC, `/npcs/<id>#werte`), bei freien Teilnehmern „Keine TP erfasst“; fehlende RK zeigt den Hinweis als Tooltip.
- ✅ `CURRENT_PHASE` geprüft: steht bereits auf 5, Phase 5 laut ARCHITEKTUR §5 vollständig – unverändert.
- Offen/zu klären: `/api/player/state` (Porträt) zeigt einen gesetzten `public_name` auch bei nicht bekannten NPCs, die Initiative dagegen „Unbekannte Gestalt“ (nur bekannte NPCs mit öffentlichem Namen). Fred entscheiden lassen, welche Regel für beide gelten soll.
- Optional (offen), falls Fred es möchte: Seitenverweise aufs Spielerhandbuch („SHB S. x“) an Regelkarten und eigene Notizen als Hausregeln – **ohne Buchtext**.
- Optional (offen): Code-Signatur der exe (Windows-Warnung), lokale KI-Hilfen.

**Nicht machen:** Spielerhandbuch (gekauftes Buch) einscannen/einbauen – urheberrechtlich nicht drin, Repo ist öffentlich.

## 5. Bekannte Fallstricke (bereits gelöst – nicht wiederholen)

| Thema | Problem | Lösung / Regel |
|---|---|---|
| `.gitignore` | Root ignoriert `data/` → Regeldaten wurden nicht committet | Regeldaten liegen unter `frontend/src/rules/srd/` |
| TypeScript | `erasableSyntaxOnly`: keine Constructor-Parameter-Properties | explizite Felder |
| Regel-IDs | enthalten `:` (`srd521:condition/prone`) | Verweise immer **am ersten Doppelpunkt** trennen (`splitMentionId`) |
| Toasts | liegen **unter** offenen `<dialog>`-Modals, Aktionen dort nicht klickbar | in Dialogen Rückmeldung inline (z. B. Knopf „NPC öffnen“) |
| Alembic/SQLite | CHECK-Constraint ändern | `batch_alter_table(recreate="always")`, Name mit `batch_op.f("ck_…")` (sonst doppelt präfixiert); immer Datentest in `tests/test_migrations.py` |
| Alembic | Autogenerate erkennt CHECK-Änderungen nicht | Migration von Hand schreiben |
| oxlint | `set-state-in-effect` | Zustand aus Props im Render ableiten („state from props“), keine `setState` in Effects |
| jsdom | `scrollIntoView` fehlt | `?.scrollIntoView?.()` |
| Tests | Testing Library ohne globales Cleanup | `afterEach(cleanup)` in jeder Komponenten-Testdatei |
| Suche | Charakteroptionen verdrängten Regeln (z. B. „weitreichend“) | Kategorie-Gewicht `klasse 0.5`, `herkunft/talent 0.8`; exakter Titel zählt voll – **in beiden Repos identisch halten** (`search.ts` ↔ `suche.ts`) |
| Suche | Indexaufbau wurde durch Charakteroptionen langsamer (E2E „< 1 s“ rot) | Charakteroptionen und Sammelkarten (`srd521:class/*`, `srd521:spell-list/*`) nicht volltext-indizieren; E2E misst ab `data-suchindex="bereit"` |
| SRD-Quelle DE | Zauber „Licht“ heißt in der Markdown-Quelle „Leicht“; Listen nennen „Fliegen/Springen/Verwünschen“ statt Kartentitel | in `tools/srd-import/kuratiert/de.json` korrigiert/als Aliase |
| SRD-Quelle | Klassenoptionen und Merkmale gleicher Stufe je Sprache **alphabetisch** sortiert | Zuordnung per Inhalt (`Abgleich`), Distant/Subtle Spell fest (`FESTE_PAARE`) |
| Lizenz | SRD erlaubt außer der Namensnennung keine Verweise auf den Herausgeber | sichtbar „5E-kompatibel“, „Regeln 2024“ statt „D&D“/„DMG“; Namensnennung wörtlich lassen |
| Version | Tag `v0.7.0` wurde mit `pyproject` 0.6.0 gebaut (App zeigt 0.6.0) | Version jetzt 0.7.1 – **vor jedem Release-Tag `backend/pyproject.toml` (+ `uv lock`) anheben** |
| Spieleransicht | F9 blieb schwarz, weil Initiative nicht freigegeben | gewollt; Umschalter jetzt auch in F9 sichtbar |
| Tests | `openapi-fetch` merkt sich `fetch` beim Modul-Laden → `vi.stubGlobal('fetch')` greift für `api.*` nicht | Hooks per `vi.mock('@/api/…')` ersetzen (siehe `TagEditor.test.tsx`); direktes `fetch` lässt sich stubben |
| Import | `entity_tags` steht in `sorted_tables` vor den getaggten Tabellen | beim Import polymorphe Zuordnungen zuletzt einfügen (`campaign_io.import_data`) |
| oxlint | `react(immutability)`: Variablen im Render nicht nachträglich ändern (z. B. „letztes Jahr“ beim Gruppieren) | in reine Funktion auslagern (`lib/timeline.ts`) |

## 6. Wichtige Dateien

- Backend: `app/routers/{rules,combat,search,player,handouts,tags,timeline,graph,campaign_io,music,stat_templates}.py`, `app/services/{indexing,combat,ingame_dates,campaign_io,campaign_markdown,music}.py`, `app/models/{rules,combat,templates}.py`, Migrationen `alembic/versions/20261201_*`.
- Frontend: `src/rules/*` (Daten, Suche, Hausregeln, Kreatur→NPC, Labels), `src/components/rules/*`, `src/components/InitiativeTracker.tsx`, `src/components/PlayerView.tsx`, `src/components/PlayerContent.tsx`, `src/components/PresentButton.tsx`, `src/components/PlayerModeBanner.tsx`, `src/pages/handouts/*`, `src/pages/SessionModePage.tsx`, `src/pages/{TagsPage,TimelinePage,GraphPage}.tsx`, `src/components/{TagEditor,CampaignImport}.tsx`, `src/lib/{graph,timeline,music}.ts`, `src/components/music/*`, `src/hooks/{useMusicHotkeys,useSceneMusic,useTemplateDrop}.ts`, `src/pages/templates/*`, `src/components/{StatFields,TemplateDnD}.tsx`, `src/api/statTemplates.ts`.
- Doku: `docs/ARCHITEKTUR.md` (§4 Regelwerk, §5 Roadmap), README, diese Datei.

## 7. Prüfen und Ausliefern

```bash
cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest -q   # 98 Tests
cd frontend && pnpm typecheck && pnpm lint && pnpm test && pnpm build                    # 209 Tests
cd frontend && pnpm gen:api   # nach API-Änderungen, schema.ts mitcommitten
```

Release (Fred, PowerShell):
```powershell
cd $HOME\Documents\dand-dm-assistant
git pull
git tag v0.7.1
git push origin v0.7.1
```
Der Workflow „Windows-exe“ hängt `DM-Assistent.exe` automatisch an das Release (~5 min).

Regel-Repo nach Datenänderungen: `python3 tools/srd-import/import_srd.py --en <srd-en> --de <srd-de>`, `pnpm validate`, `pnpm test`, `pnpm lint`, E2E mit `PW_CHANNEL=chrome npx playwright test`; danach im DM-Assistenten `pnpm sync:rules`.
