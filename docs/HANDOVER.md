# Übergabe für die nächste Session

Stand: 2026-12-02 · DM-Assistent `main` nach PR „Updates ohne Neu-Download“ · Version in `backend/pyproject.toml`: **0.8.0** (Release `v0.8.0` entsteht automatisch nach dem Merge).
Diese Datei ist der Einstieg für eine neue Session. Maßgeblich bleiben `CLAUDE.md` (Projektregeln) und `docs/ARCHITEKTUR.md`.

**Kurz:** Phase 0–5 sind fertig, dazu Stimmungsmusik, Stat-Vorlagen, Gegner-Zustände und Updates per Knopf (4.1 ✅). Als Nächstes kommen in dieser Reihenfolge:
**4.2 Kampfoberfläche mit Battlemap → 4.3 Würfeln & Kampfregeln → 4.4 Komfort am Tisch → 4.5 Holz-Design (zum Schluss)**.
Jede Aufgabe als eigener Branch + PR. Funktionale PRs nach grüner CI mergen; **das Design (4.5) nicht selbst mergen**, Fred prüft es anhand der Screenshots.

---

## 1. Projekte und Rollen

| Repo | Rolle | Stand |
|---|---|---|
| `DaFreddyy/dand-dm-assistant` | **Hauptanwendung**: Kampagnenverwaltung + integriertes Regelwerk, Windows-exe | aktiv entwickelt |
| `DaFreddyy/dand-rule-assistant` | **Datenquelle** für Regeln (SRD-Import, Kuratierung, Schema, Suchfälle). Eigene Tauri-App bleibt auf v0.7.0 | Daten Schema 1.2.0 |

Entscheidung „Variante B“ (eine App statt zwei) ist getroffen – nicht erneut diskutieren.

## 2. Arbeitsweise (bewährt, bitte beibehalten)

- **Branch → PR → CI grün → mergen** per `gh api` (REST). GraphQL und `gh pr …` gehen nicht.
  - PR anlegen: `gh api repos/DaFreddyy/<repo>/pulls -f title=… -f head=<branch> -f base=main -F body=@datei.md`
  - CI abwarten: `gh api repos/DaFreddyy/<repo>/commits/<sha>/check-runs --jq '.check_runs[]|"\(.name)=\(.status)/\(.conclusion)"'` (Jobs `backend`, `frontend`)
  - Mergen: `gh api -X PUT repos/DaFreddyy/<repo>/pulls/<n>/merge -f merge_method=merge`
- **Pushen** nur mit `git -c push.negotiate=true push`.
- **Aus der Session nicht möglich** (Proxy 403, nicht umgehen): Tags pushen, Remote-Branches löschen. Fred klickt „Delete branch“ im PR. Releases automatisch per Workflow: **Version im PR anheben** (`backend/pyproject.toml` + `uv lock`) → nach dem Merge entsteht `v<version>`; reine Doku-PRs ohne Versionssprung erzeugen kein Release.
- **Netz:** `api.github.com` ist aus der Session erreichbar (die Update-Prüfung lief dort gegen das echte Release). Tests mocken `urllib` trotzdem.
- Commit-Nachrichten und PR-Texte auf Deutsch; Attribution-Zeilen laut System-Hinweis anhängen.
- Fred: Deutsch, direkt, knapp; Windows (PowerShell), Repo-Klon unter `C:\Users\Frederick\Documents\dand-dm-assistant`. Bei mehrdeutigen, teuren Aufgaben vorher kurz fragen (AskUserQuestion), sonst loslegen.
- **Lokal testen:** `cd frontend && pnpm build`, dann `cd backend && DM_DATA_DIR=/tmp/dmtest uv run dm-assistant --no-browser` (Port 8765). Testdaten per `curl` gegen die API anlegen. Screenshots mit Playwright (in der Cloud-Session vorinstalliert: `require('playwright')`, `chromium.launch()` ohne Optionen). HTML5-Drag & Drop klappt dort mit `locator.dragTo(...)`. Nach dem Test den Server beenden (`pkill -f "dm-assistant --no-browser"`).
- **Ende jeder Aufgabe:** README (Funktionen), `docs/ARCHITEKTUR.md` (§2 Schema, §5 Umsetzung/Abweichungen) und diese Datei (§4 Status, §7 Testzahlen) im selben PR nachziehen.

## 3. Was es schon gibt (alles auf `main`)

- **Phase 0–4:** Kampagnen, SC, NPCs mit Stat-Block, Fraktionen, Sitzungen, Begegnungsgedächtnis mit Haltungen und offenen Fäden, Orte, **Karten** (Leaflet `CRS.Simple`, Pins, Raster `grid_size_px`/`grid_offset_x/y`/`show_grid`, Art `overview`/`battlemap`, Fog of War als Rechtecke `map_reveals`), Abenteuer, Szenen mit Beteiligten, Quests, Encounter-Schwierigkeit (Regeln 2024), Sitzungsmodus `/spieltisch`.
- **Phase 5:** Regelwerk SRD 5.2.1 DE/EN (Alt+R, `#`-Verweise, Pins, Hausregeln, Kreaturen → NPC), **Initiative-Tracker** (`combats`/`combatants`, Alt+K, Alt+←/→, TP, Zustände, Spieleransicht `/api/player/initiative`), Spieleransicht v2 (Porträts, Vorlesetexte, Handouts, Quests), Tags, Zeitleiste, Beziehungsgraph, Import/Export (ZIP/JSON/Markdown).
- **Danach ergänzt:** Stimmungsmusik (Musikordner, Alt+M); kleinere Optimierungen am Tracker (Spielername „Unbekannte Gestalt“ sichtbar, Hinweis bei fehlenden TP/RK); **Stat-Vorlagen** (`/vorlagen`, NPCs verknüpft mit Abweichungen, Drag & Drop auf NPCs und Szenen, „Als Vorlage“ an SRD-Kreaturen); **Zustand je Gegnergruppe** in Szenen (`scene_npcs.hp_percent`: Verletzt ½, Elite +50 % …). „Gegner-Vorlage“ (`is_generic`) heißt in der Oberfläche jetzt **„Gegnertyp“**.
- **Updates (4.1):** Workflow „Windows-exe“ legt bei neuer `pyproject`-Version selbst Tag + Release (exe + `.sha256`) an; in der App „Über & Updates“ (Seitenleiste unten): prüfen, Notizen, „Jetzt aktualisieren“ (Download, SHA256, Backup, exe-Tausch per `update.cmd`, Neustart), Opt-in „Beim Start nach Updates suchen“ (`einstellungen.json`, Standard aus). Einzige erlaubte Netzverbindung, dokumentiert in `ARCHITEKTUR.md` §0 und `CLAUDE.md`.
- Details zu allem: `docs/ARCHITEKTUR.md` §4 und §5, README.

## 4. Offene Aufgaben (in dieser Reihenfolge)

Mit Fred am 2026-12-02 abgestimmt: zuerst Updates (✅ erledigt), dann Kampfoberfläche, dann Würfeln/Kampfregeln, dann Komfort, **Design zum Schluss** (die Themes laufen über CSS-Variablen, neue Oberflächen ziehen dann automatisch mit).

### 4.1 Updates ohne Neu-Download ✅ erledigt

**Status:** umgesetzt wie unten beschrieben, Startprüfung von Fred als Opt-in bestätigt. Noch offen: Abnahme durch Fred – nach dem Merge Release `v0.8.0` einmal manuell herunterladen, ab der nächsten Version per Knopf aktualisieren und dabei prüfen, ob Virenscanner `update.cmd` durchlassen. Unten der ursprüngliche Plan zur Referenz.


**Ziel:** Fred lädt die exe nicht mehr manuell herunter. Neue Versionen entstehen automatisch nach dem Merge, die App aktualisiert sich auf Knopfdruck.

**Hintergrund:** Daten liegen in `%APPDATA%\DM-Assistent` (`app.config.default_data_dir`), nicht in der exe. Ein Austausch der exe verliert nichts; Alembic migriert beim Start (`app/services/migrations.py`), beim Start wird außerdem ein Backup angelegt (`app/services/backup.py`).

**Teil A – Releases ohne Tag-Pushen** (`.github/workflows/windows-exe.yml`):
- Bei Push auf `main` die Version aus `backend/pyproject.toml` lesen. Existiert Tag `v<version>` noch nicht, nach dem Smoke-Test ein Release anlegen: `softprops/action-gh-release@v2` mit `tag_name: v<version>`, `target_commitish: ${{ github.sha }}`, `files: dist/DM-Assistent.exe` und **zusätzlich `dist/DM-Assistent.exe.sha256`** (in PowerShell: `(Get-FileHash dist\DM-Assistent.exe -Algorithm SHA256).Hash.ToLower()`). Die bestehende Tag-Auslösung (`tags: ["v*"]`) kann bleiben.
- Prüfen, ob der Tag existiert: `git ls-remote --tags origin "refs/tags/v$version"` (Checkout mit `fetch-depth: 0` oder ls-remote).
- **Achtung:** Tags, die per `GITHUB_TOKEN` entstehen, lösen keine weiteren Workflows aus. Darum Release im selben Job anlegen, nicht auf einen Tag-Trigger hoffen.
- Danach gilt: **Version im PR anheben** (`backend/pyproject.toml` + `uv lock`), mergen, nach ca. 5 min liegt das Release bereit. Bei reinen Doku-PRs die Version nicht anheben (dann entsteht kein Release).
- Release-Notizen: `generate_release_notes: true` reicht (PR-Titel sind deutsch).

**Teil B – „Nach Updates suchen“ in der App:**
- Backend `app/services/updates.py` + Router (z. B. in `app/routers/system.py`):
  - `GET /api/system/update` → `{current, latest, newer: bool, notes, published_at, asset_url, sha256_url, can_install}`. Abfrage `https://api.github.com/repos/DaFreddyy/dand-dm-assistant/releases/latest` mit `urllib.request` (User-Agent setzen, Timeout ca. 5 s), Versionen mit `packaging.version` vergleichen (oder einfacher Tupel-Vergleich). Aktuelle Version: `APP_VERSION` aus `app/main.py`. Fehler (offline, Rate-Limit) → verständliche Meldung, nie Absturz.
  - `POST /api/system/update/install`: nur wenn `FROZEN`. Asset herunterladen nach `<exe-Ordner>/DM-Assistent.new.exe` (Fortschritt optional über `GET …/progress`), **SHA256 prüfen**, Backup `backup_database(settings, "update")`, dann ein Hilfsskript `update.cmd` in `%TEMP%` schreiben und starten (`subprocess.Popen(..., creationflags=DETACHED_PROCESS)`): wartet, bis die PID der laufenden App beendet ist (`tasklist`-Schleife), benennt `DM-Assistent.exe` → `DM-Assistent.old.exe`, `DM-Assistent.new.exe` → `DM-Assistent.exe`, startet die neue exe und löscht die alte. Danach beendet sich die App selbst: Fenster schließen bzw. `server.should_exit = True` wie beim normalen Schließen in `app/desktop.py` (Ablauf dort vorher lesen).
  - Pfad der exe: `sys.executable` (wenn `FROZEN`). Ist der Ordner nicht beschreibbar (z. B. `C:\Program Files`), `can_install=false` und stattdessen „Im Browser herunterladen“ (Release-Seite öffnen) anbieten.
- Frontend: neuer Eintrag unten in der Seitenleiste **„Über & Updates“** (Dialog): Version, Knopf „Nach Updates suchen“, Release-Notizen, „Jetzt aktualisieren“ mit Fortschritt, Hinweis „Vorher wird automatisch ein Backup angelegt“. Optionaler Schalter „Beim Start nach Updates suchen“ (**Standard aus**, gespeichert wie `musik.json` als `<Datenordner>/einstellungen.json` oder im `localStorage`), bei neuer Version ein dezenter Toast.
- **Offline-Regel:** Das ist der einzige Netzzugriff der App, nur auf Klick bzw. per Opt-in. Fred hat dem Plan zugestimmt; **vor dem Bau kurz bestätigen lassen**, dass die optionale Startprüfung erwünscht ist. Danach die Ausnahme in `docs/ARCHITEKTUR.md` §0 und in `CLAUDE.md` („Komplett offline“) dokumentieren.
- Tests: `tests/test_updates.py` mit gemocktem `urllib` (die Session kommt nicht an `api.github.com`): neuer/gleicher/älterer Stand, offline, falsche Prüfsumme, nicht `FROZEN` → 409. Frontend-Test für den Dialog (Hooks per `vi.mock`).
- Fallstricke: SmartScreen warnt bei unsignierter exe, aber nur bei Dateien mit „Mark of the Web“ (Browser-Download); der App-eigene Download hat keins. Virenscanner können `update.cmd` blockieren, dann bleibt der manuelle Weg. Nie die laufende exe direkt überschreiben (Windows sperrt sie).
- **Abnahme:** Version auf 0.8.0 anheben → nach dem Merge existiert Release `v0.8.0` mit exe + `.sha256`. Fred aktualisiert einmal manuell, ab dann per Knopf.

### 4.2 Kampfoberfläche mit Battlemap (Hauptaufgabe)

**Freds Wunsch (wörtlich):** *„eine vernünftige Kampfoberfläche auch mit der Möglichkeit, Karten drunterzulegen, damit ich weiß, wer wo steht und wie die Abstände sind, auf der ich die Figuren auch bewegen kann“*.

**Stand:** (a) Schema + Platzieren/Bewegen + Raster/Lineal ✅ (PR #19) · (b) Spieleransicht ✅ (Version 0.9.0) · (c) Wirkungsbereiche + Nebel aufdecken ✅ (Version 0.10.0). **4.2 ist fertig** – weiter mit 4.3. Details zur Umsetzung: `ARCHITEKTUR.md` §5.

**Mit Fred geklärt (2026-12-02):** eigene Seite `/kampf` · jedes Feld 1,5 m, auch diagonal · nur der DM bewegt, Spieler sehen live · Spieler sehen bei Gegnern höchstens „schwer verletzt“ ab ≤ ½ TP, nie Zahlen.

**Abweichungen in (a):** Position als `col`/`row` (beide NULL = nicht platziert) statt zusätzlichem `placed`-Flag. Größe als eigenes Feld `size` an NPC/Vorlage/Teilnehmer.

~~Vor dem Start mit Fred klären~~ (erledigt, siehe oben):
1. Wo lebt die Oberfläche: eigene Seite `/kampf` (Vollbild, Tracker als Seitenleiste) **oder** großer Bereich im Sitzungsmodus? Empfehlung: eigene Seite, aus dem Sitzungsmodus per Knopf/Kürzel erreichbar.
2. Diagonalen: Regeln 2024 = jedes Feld 1,5 m (Empfehlung). Alternative als Hausregel: 1,5/3 m im Wechsel.
3. Sollen die Spieler ihre Figuren selbst bewegen können? Empfehlung: nein, DM bewegt; Spieler sehen live.

**Datenmodell (Alembic-Migration, Datentest in `test_migrations.py`):**
- `combats.map_id` (FK `maps`, SET NULL): die Battlemap des Kampfes. Beim Kampfstart aus einer Szene `scenes.map_id` übernehmen.
- `combatants`: `x`, `y` (Float, normiert 0..1 wie `map_pins`, oder Feldkoordinaten als Integer; **Empfehlung: Feldkoordinaten** `col`, `row` + `placed` bool, weil alles am Raster einrastet), `size` (`tiny|small|medium|large|huge|gargantuan` → 1/1/1/2/3/4 Felder; aus dem NPC übernehmen, sonst `medium`), optional `color`.
- Größe der Kreatur: bei NPCs fehlt ein Feld. Entweder `npcs.size` (+ `stat_templates.size`, in `STAT_FIELDS` aufnehmen, damit es vererbt wird) oder aus `title`/`creature_type` („Mittelgroßer Humanoide“) ableiten. Empfehlung: eigenes Feld `size`, beim „Als NPC/Als Vorlage“ aus dem SRD-Typ parsen (`creatureToNpc.ts`).
- Wirkungsbereiche: Tabelle `combat_areas` (`combat_id`, `shape: cone|sphere|line|cube|cylinder`, Ursprung, Richtung, Größe in m, Farbe, `label`, `hidden`), damit sie die Runde über liegen bleiben.

**Backend:**
- `PATCH /api/combatants/{id}` um `col/row/placed/size` erweitern; ein Endpunkt zum Verschieben mehrerer Figuren auf einmal ist optional.
- `PATCH /api/combats/{id}` um `map_id` erweitern (Karte muss zur Kampagne gehören, Art egal, Raster nötig: ohne `grid_size_px` Hinweis „Raster in der Karte einstellen“).
- **Spieleransicht:** `/api/player/initiative` bzw. ein neuer `/api/player/battle` liefert Karte (Bild über die bestehende `/api/player/map-image`-Logik mit Fog of War), Raster und **nur sichtbare Figuren** (nicht `hidden`, nur platzierte, nicht unter Fog). Name wie in `combat.player_name` („Unbekannte Gestalt“), **keine TP-Zahlen**, höchstens grober Zustand (z. B. „schwer verletzt“ ab ≤ ½ TP – mit Fred klären). Serverseitig filtern, Test in `tests/test_player.py`.
- Bewegung loggen ist nicht nötig; Rückgängig für die letzte Verschiebung im Frontend reicht.

**Frontend (neue Komponente, z. B. `components/battle/BattleMap.tsx`):**
- Basis: vorhandener Leaflet-Viewer (`components/MapViewer.tsx`, `CRS.Simple`) wiederverwenden **oder** eigenes SVG/Canvas über dem Kartenbild. Empfehlung: **SVG-Ebene über dem Bild** in einem eigenen Pan/Zoom-Container (wie `lib/graph.ts`/GraphPage es für den Beziehungsgraphen macht): Figuren, Raster, Lineal und Flächen sind dann einfache SVG-Elemente, Tests mit jsdom möglich. Leaflet nur, wenn Kacheln/sehr große Karten nötig werden.
- **Figuren (Tokens):** Porträt rund (`Portrait`), sonst Initialen; Rahmenfarbe SC/Gegner/Verbündete; TP-Ring (nur DM), Zustands-Punkte, Markierung „am Zug“ (synchron mit Alt+←/→). Unplatzierte Figuren in einer Leiste am Rand, per Drag auf die Karte.
- **Bewegen:** Ziehen mit Einrasten aufs Raster; Pfeiltasten bewegen die ausgewählte Figur um ein Feld (Umschalt = 2 Felder); Esc bricht ab; Rückgängig (Strg+Z) für die letzte Bewegung. Während des Ziehens: zurückgelegte Strecke in Metern und Bewegungsrate der Figur („6 / 9 m“, Bewegungsrate aus `speed` parsen, erste Zahl in m).
- **Lineal:** Taste `M` oder Rechtsklick-Ziehen misst von Feld zu Feld (Regeln 2024: jedes Feld 1,5 m, auch diagonal). Abstand zwischen ausgewählter Figur und Mauszeiger immer anzeigen.
- **Wirkungsbereiche:** Werkzeugleiste Kegel/Kugel/Linie/Würfel mit Größe in m; Platzieren per Klick, Drehen per Mausbewegung; betroffene Figuren hervorheben (Mittelpunkt im Bereich, wie Regeln 2024 Bereichsschablonen). Entfernen per Entf.
- **Sichtbarkeit:** Figur verbergen (wie im Tracker), Fog of War aufdecken direkt hier (vorhandene `map_reveals`-API, Rechteck ziehen).
- **Tracker daneben:** bestehender `InitiativeTracker` als Seitenleiste; Klick auf eine Zeile wählt die Figur und zentriert die Karte; Klick auf eine Figur öffnet Mini-Stat-Block + Schaden/Heilung (`applyHp`).
- **Spieler:** F9/Präsentationsfenster zeigt die Battlemap mit Figuren live (Poll 1 s wie bisher). Präsentationsmodus `battle` in `app/routers/player.py` ergänzen; Umschalter „Spielern zeigen“ wie beim Tracker.
- Kürzel dokumentieren (README, Tooltipps) und keine bestehenden überschreiben (Alt+K, Alt+←/→, Alt+R, Alt+M, Alt+1…9, Strg+K, F9).

**Aufteilung in PRs (Vorschlag):** (a) Schema + Platzieren/Bewegen + Raster/Lineal, (b) Spieleransicht der Battlemap, (c) Wirkungsbereiche + Fog-Werkzeug. Jeder PR einzeln mergen.
**Abnahme:** Szene mit Battlemap → Alt+K → Figuren platzieren und ziehen, Strecke stimmt (5 Felder = 7,5 m), Spieler sehen Positionen ohne TP und ohne verdeckte Gegner. Screenshots (DM + Spieler) im PR.

### 4.3 Würfeln und Kampfregeln im Tracker

**Stand:** Punkte 1 und 2 (Würfelfeld, Würfeln aus dem Stat-Block) ✅ Version 0.11.0 · Punkte 3–5 (Konzentration, Todesrettungswürfe, legendäre Aktionen, Reaktion) ✅ Version 0.12.0. **4.3 ist fertig** – weiter mit 4.4.

1. **Würfelfeld** (global, z. B. `Alt+W` – vorher prüfen, ob frei): Ausdrücke `2W6+3`, `1W20+5`, `4W6kh3`, deutsch und englisch (`d`/`W`), Vorteil/Nachteil-Knöpfe. Verlauf der letzten Würfe (lokal, `localStorage` mit try/catch). Reine Logik in `lib/dice.ts` mit Tests; Zufall über `crypto.getRandomValues`.
2. **Aus dem Stat-Block würfeln:** Klick auf Angriffsbonus/Schaden in `StatBlock` würfelt (Treffer und Schaden, Krit bei 20 → Schadenswürfel doppelt). Ergebnis als Toast/Verlauf; optional „Schaden anwenden“ auf eine ausgewählte Figur.
3. **Konzentration:** Erleidet eine Figur mit Zustand `srd521:rule/concentration` Schaden, Hinweis „Konzentration: SG max(10, ½ Schaden) Konstitutions-Rettungswurf“ (Regeln 2024: SG höchstens 30) mit Knöpfen „gehalten“/„verloren“ (entfernt den Zustand).
4. **Todesrettungswürfe:** SC auf 0 TP → Zähler 3 Erfolge/3 Fehlschläge am Tracker (neue Felder an `combatants` oder `pcs`, Migration), Heilung setzt zurück, Schaden bei 0 TP = Fehlschlag (Krit = 2). Spieler sehen nur „bewusstlos“.
5. **Legendäre Aktionen/Reaktionen:** Zähler je Figur (Anzahl aus den Aktionen `kind='legendary'` bzw. Standard 3), setzt sich zu Beginn des eigenen Zuges zurück; Reaktion abhaken, Reset am Rundenbeginn.
6. Vorher prüfen, ob die Regeltexte der Regeln 2024 dazu im gebündelten SRD stehen (Regelkarten verlinken statt Text abschreiben).

### 4.4 Komfort am Spieltisch (kleinere Punkte, einzeln umsetzbar)

**Stand:** Rast und NPC-Namen ✅ Version 0.13.0 (Fred: öffentlicher Name gilt überall) · Zufallstabellen ✅ Version 0.14.0 · Backup-Ordner ✅ Version 0.15.0. **4.4 ist fertig** (offen nur die „Ideen für später“) – weiter mit 4.5.

- **Rast:** Knöpfe „Kurze Rast“ / „Lange Rast“ im Sitzungsmodus für die anwesenden SC (lange Rast: TP voll, temporäre TP weg, Zustände/Erschöpfung −1; kurze Rast: nur Hinweis auf Trefferwürfel – keine Trefferwürfel-Verwaltung ohne Rückfrage bei Fred).
- **Zufallstabellen:** eigene Tabellen pro Kampagne (Namen, Begegnungen, Beute, Wetter, Gerüchte), Einträge mit Gewicht, Würfeln per Klick, Ergebnis optional als Schnellnotiz. Neue Tabelle + `SPECS`-Registrierung (Suche) + Import/Export läuft automatisch mit.
- **Backup in eigenen Ordner:** Einstellung „Backup-Ordner“ (z. B. OneDrive, USB); bei „Sitzung abschließen“ und beim Start zusätzlich dorthin kopieren (`backup.py`), rotierend.
- **Offene Entscheidung von 4.5 (alt):** Porträtansicht (`/api/player/state`) zeigt einen gesetzten `public_name` auch bei **nicht** bekannten NPCs, die Initiative zeigt dann „Unbekannte Gestalt“. Fred fragen, welche Regel für beide gelten soll, und vereinheitlichen (`player.npc_public_name` ↔ `combat.player_name`).
- Ideen für später (nur auf Wunsch): Vorlagen direkt im Tracker hinzufügen, Zustand pro einzelnem Gegner statt Gruppe, Musikwechsel bei Kampfbeginn, freier Vorlesetext im Sitzungsmodus, Tags als Listenfilter.

### 4.5 Holz-Design (zum Schluss)

**Stand (2026-12-02):** Branch `design/holz-design` per Merge auf `main` 0.15.0 gebracht (ein Konflikt im Initiative-Tracker gelöst, kein Force-Push), alle Prüfungen grün. Neue Oberflächen geprüft: Kampfkarte, Würfelfeld, Zufallstabellen, „Über & Updates“ mit Backup – feste Farben auf Theme-Tokens bzw. Hell/Dunkel-Paare umgestellt (Krit/Patzer `success`/`danger`, Warnungen `amber-700`/`amber-400`). Screenshots `docs/screenshots/holz-neu-*-{dark,light}.png`. **Wartet auf Freds Abnahme – nicht automatisch mergen.**

Es gibt schon **PR #8 „Holz-Design: Themen Taverne und Pergament“** (Branch `design/holz-design`). Er ist **nicht mergebar** (Konflikte, ca. 30+ Commits hinter `main`) und enthält noch keine Seiten, die danach dazugekommen sind (Handouts, Tags, Zeitleiste, Graph, Musik, Vorlagen, Kampfoberfläche).

> **Stand:** umgesetzt auf Branch `design/holz-design`, PR offen – wartet auf Freds Prüfung (nicht selbst mergen). Screenshots: `docs/screenshots/holz-design/`.

Freds Wunsch wörtlich: *„es sieht nicht stimmig aus, es sollte schöner sein, irgendwie mit Holzdesign, das zu D&D passt, und nicht so grau-technisch – und dabei trotzdem gut benutzbar und übersichtlich sein.“*

Vorgehen:
1. Branch aktualisieren: `git checkout design/holz-design && git merge origin/main` (kein Rebase, kein Force-Push), Konflikte lösen, alle Prüfungen (§7) grün.
2. Gestaltung wie in PR #8 beschrieben: dunkles Thema „Taverne“ (warme Holztöne auf Rahmenflächen, ruhige dunkelbraune Inhaltsflächen), helles Thema „Pergament“; alles über die Theme-Tokens in `frontend/src/index.css` (`bg`, `panel`, `panel-2`, `border`, `fg`, `muted`, `accent` …). Holzmaserung dezent und nur auf Rahmenflächen, nie hinter Fließtext. Akzent Messing/Gold oder tiefes Rot; Gefahr/Erfolg klar unterscheidbar. Serifenschrift für Überschriften (Cinzel/EB Garamond/Alegreya, OFL) **lokal gebündelt** (`@fontsource`), Lizenzen im README.
3. Neue Oberflächen mitziehen: Kampfoberfläche/Battlemap-Tokens, Vorlagen (kursive geerbte Werte müssen lesbar bleiben), Musik-Bedienfeld, Graph, Zeitleiste, Toasts, Kommandopalette, Spieleransicht/Präsentationsfenster.
4. **Benutzbarkeit vor Optik:** Kontrast mind. WCAG AA, sichtbare Fokus-Ringe, gleiche Informationsdichte, keine Funktionsänderungen, Kürzel unverändert.
5. Vorher-/Nachher-Screenshots in beiden Themen (Übersicht, NPC mit Stat-Block, Regeln, Spieltisch mit Initiative, Kampfoberfläche, Spieleransicht) unter `docs/screenshots/`, im PR zeigen, **nicht mergen**.

### Optional (nur, wenn Fred es möchte)
- Seitenverweise aufs Spielerhandbuch („SHB S. x“) an Regelkarten und eigene Notizen als Hausregeln – **ohne Buchtext**. **Nicht machen:** Spielerhandbuch einscannen/einbauen (urheberrechtlich nicht drin, Repo ist öffentlich).
- Code-Signatur der exe (Windows-Warnung) – kostet ein Zertifikat, Freds Entscheidung.
- Lokale KI-Hilfen (NPC-Generator, Sitzungszusammenfassung), standardmäßig aus, bevorzugt lokales Modell.

## 5. Bekannte Fallstricke (bereits gelöst – nicht wiederholen)

| Thema | Problem | Lösung / Regel |
|---|---|---|
| `.gitignore` | Root ignoriert `data/` → Regeldaten wurden nicht committet | Regeldaten liegen unter `frontend/src/rules/srd/` |
| TypeScript | `erasableSyntaxOnly`: keine Constructor-Parameter-Properties | explizite Felder |
| Regel-IDs | enthalten `:` (`srd521:condition/prone`) | Verweise immer **am ersten Doppelpunkt** trennen (`splitMentionId`) |
| Toasts | liegen **unter** offenen `<dialog>`-Modals, Aktionen dort nicht klickbar | in Dialogen Rückmeldung inline (z. B. Knopf „NPC öffnen“) |
| Alembic/SQLite | CHECK-Constraint ändern | `batch_alter_table(recreate="always")`, Name mit `batch_op.f("ck_…")` (sonst doppelt präfixiert); immer Datentest in `tests/test_migrations.py` |
| Alembic | Autogenerate erkennt CHECK-Änderungen nicht | Migration von Hand schreiben |
| Alembic | Neue Migration erzeugen | `DM_DATA_DIR=/tmp/mig uv run alembic upgrade head && DM_DATA_DIR=/tmp/mig uv run alembic revision --autogenerate -m "…"`, danach Docstring auf Deutsch und `ruff format` |
| oxlint | `set-state-in-effect` | Zustand aus Props im Render ableiten („state from props“), keine `setState` in Effects |
| oxlint | `only-export-components`: Komponenten-Dateien dürfen keine Hooks/Funktionen exportieren | Hilfsfunktionen nach `lib/`, Hooks nach `hooks/` (z. B. `lib/templates.ts`, `hooks/useTemplateDrop.ts`) |
| oxlint | `react(immutability)`: Variablen im Render nicht nachträglich ändern | in reine Funktion auslagern (`lib/timeline.ts`) |
| jsdom | `scrollIntoView` fehlt | `?.scrollIntoView?.()` |
| jsdom | kein `DataTransfer` für Drag & Drop | kleines Objekt mit `setData/getData/types` an `fireEvent.dragStart/drop` übergeben (siehe `TemplateDnD.test.tsx`) |
| Tests | Testing Library ohne globales Cleanup | `afterEach(cleanup)` in jeder Komponenten-Testdatei |
| Tests | `openapi-fetch` merkt sich `fetch` beim Modul-Laden → `vi.stubGlobal('fetch')` greift für `api.*` nicht | Hooks per `vi.mock('@/api/…')` ersetzen (siehe `TagEditor.test.tsx`, `InitiativeTracker.test.tsx`) |
| Tests | Komponenten mit `<Link>` brauchen Router | in Tests mit `<MemoryRouter>` umschließen |
| Rundung | Python `round()` rundet 16,5 → 16 (Banker's Rounding), JS `Math.round` → 17 | gemeinsame Rechnung muss identisch sein: ganzzahlig `(x * p + 50) // 100` ↔ `Math.floor((x * p + 50) / 100)` |
| Vererbung | Wirksame NPC-Werte (Vorlage) | `NPCOut` rechnet sie per `model_validator(mode="before")` aus; im Backend Werte nie direkt von `npc.hp_max` lesen, sondern `models.templates.stat(npc, "hp_max")` |
| Formulare | Autosave schickt nur geänderte Felder (`useEntityDraft`) | Wert ohne Speichern setzen: `replace(key, value)`; vorher `flush()`, wenn direkt per PATCH gespeichert wird |
| Suche | Charakteroptionen verdrängten Regeln | Kategorie-Gewicht `klasse 0.5`, `herkunft/talent 0.8`; **in beiden Repos identisch halten** (`search.ts` ↔ `suche.ts`) |
| Suche | Indexaufbau wurde langsamer (E2E „< 1 s“ rot) | Charakteroptionen und Sammelkarten nicht volltext-indizieren; E2E misst ab `data-suchindex="bereit"` |
| SRD-Quelle DE | „Licht“ heißt in der Quelle „Leicht“ u. a. | in `tools/srd-import/kuratiert/de.json` korrigiert/als Aliase |
| SRD-Quelle | Klassenoptionen je Sprache **alphabetisch** sortiert | Zuordnung per Inhalt (`Abgleich`), Distant/Subtle Spell fest (`FESTE_PAARE`) |
| Lizenz | SRD erlaubt außer der Namensnennung keine Verweise auf den Herausgeber | sichtbar „5E-kompatibel“, „Regeln 2024“ statt „D&D“/„DMG“; Namensnennung wörtlich lassen |
| Version | Tag `v0.7.0` wurde mit `pyproject` 0.6.0 gebaut | **vor jedem Release `backend/pyproject.toml` (+ `uv lock`) anheben** – genau das löst das Release aus; Workflow bricht ab, wenn ein Hand-Tag nicht zur Version passt |
| Update | onefile-exe hat zwei Prozesse (PyInstaller-Starter sperrt die Datei) | `update.cmd` wartet auf beide PIDs und wiederholt das Umbenennen; `ping` statt `timeout` (ohne Konsole) |
| Spieleransicht | F9 blieb schwarz, weil Initiative nicht freigegeben | gewollt; Umschalter auch in F9 sichtbar |
| Import | `entity_tags` steht in `sorted_tables` vor den getaggten Tabellen | polymorphe Zuordnungen zuletzt einfügen (`campaign_io.import_data`) |
| Layout | Neue Bedienelemente in Zeilen sprengten die Spalte (`1fr` wächst mit dem Inhalt) | Spalten als `minmax(0,1fr)`, Zeilen mit `flex-wrap` |
| Begriffe | „Vorlage“ doppelt belegt | `is_generic` = **„Gegnertyp“**, Stat-Vorlagen = **„Vorlage“** |

## 6. Wichtige Dateien

- Backend: `app/routers/{rules,combat,search,player,handouts,tags,timeline,graph,campaign_io,music,stat_templates,system}.py`, `app/services/{indexing,combat,ingame_dates,campaign_io,campaign_markdown,music,backup,migrations}.py`, `app/models/{characters,world,adventure,combat,templates}.py`, `app/config.py` (`FROZEN`, `BUNDLE_DIR`, Datenordner), `app/desktop.py` (exe-Start, Fenster), Migrationen `alembic/versions/2026120*_*`.
- Frontend: `src/components/InitiativeTracker.tsx`, `src/components/MapViewer.tsx`, `src/pages/maps/MapPages.tsx`, `src/pages/SessionModePage.tsx`, `src/components/{PlayerView,PlayerContent,PresentButton,StatBlock,StatFields,TemplateDnD,EncounterPanel}.tsx`, `src/pages/templates/*`, `src/lib/{dnd,encounter,graph,timeline,music,templates}.ts`, `src/api/*` (generierter Client `schema.ts`), `src/rules/*`, `src/modules.ts` (Seitenleiste), `src/main.tsx` (Routen), `src/index.css` (Theme-Tokens).
- Packaging/CI: `packaging/dm-assistent.spec`, `.github/workflows/{ci,windows-exe}.yml`.
- Doku: `docs/ARCHITEKTUR.md` (§0 Leitprinzipien, §2 Schema, §5 Roadmap/Umsetzung), README, diese Datei.

## 7. Prüfen und Ausliefern

```bash
cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest -q   # 145 Tests
cd frontend && pnpm typecheck && pnpm lint && pnpm test && pnpm build                    # 305 Tests
cd frontend && pnpm gen:api   # nach API-Änderungen, src/api/schema.ts mitcommitten
```

Release: Version im PR anheben (`backend/pyproject.toml` + `uv lock`) und mergen – der Workflow „Windows-exe“ legt Tag und Release mit `DM-Assistent.exe` + `.sha256` selbst an (~5 min), die App bietet das Update über „Über & Updates“ an. Kein Tag-Pushen mehr nötig; ein von Hand gepushter Tag muss zur `pyproject`-Version passen.

Regel-Repo nach Datenänderungen: `python3 tools/srd-import/import_srd.py --en <srd-en> --de <srd-de>`, `pnpm validate`, `pnpm test`, `pnpm lint`, E2E mit `PW_CHANNEL=chrome npx playwright test`; danach im DM-Assistenten `pnpm sync:rules`.
