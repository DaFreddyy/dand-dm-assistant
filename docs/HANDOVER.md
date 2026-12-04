# Übergabe für die nächste Session

Stand: 2026-12-04 · Version **0.54.0** (NSC an Orten). **Alle Aufträge sind erledigt** (zuletzt Auftrag 19:35 „NSC Gebäuden zuordnen“, PR #69); offene Arbeit gibt es nicht. Fred hat Mergen nach jedem PR bei grüner CI freigegeben. Nächster Schritt: Fred fragen, was als Nächstes kommt (Vorschläge in §4 „Als Nächstes“).
Diese Datei ist der Einstieg für eine neue Claude-Session. Maßgeblich bleiben `CLAUDE.md` (Projektregeln) und `docs/ARCHITEKTUR.md`. Die Bedienung aus Freds Sicht steht in `docs/ANLEITUNG.md` – dort nachsehen, wie eine Funktion heute benutzt wird, bevor man sie ändert.

## Auftrag Fred 2026-12-04 14:51 und 15:16 – erledigt (0.49.0–0.53.0)

Fred: „Übergang beim Kartenbau mit mehreren Etagen Pflicht“, dann „1–3 und danach eine Funktion, ganze Abenteuer, Szenen etc. per Datei zu importieren, die ich z. B. hier in einem bestimmten Format designen lasse – mit Blueprint des Formats, inklusive Raumbeschreibungen, Dialogen möglicher NPCs usw.“

| PR | Version | Inhalt | Einstieg im Code |
|---|---|---|---|
| #63 | 0.49.0 | Übergang Pflicht: neues Stockwerk nur mit Treppe/Leiter/Falltür/Geheimtür, Warnbalken, Gegenstück per Klick | `lib/mapkit/floors.ts` (`floorLink`, `hasExitTowards`), `components/mapkit/FloorLinks.tsx`, `FloorBar.tsx` |
| #64 | 0.50.0 | Sicht und Fernkampf zwischen Stockwerken: Untergrund „Luftraum“, Wandart „Geländer“, Figuren der Nachbarebene halbtransparent auf der Kampfkarte, Abstand mit Höhe, Deckung über die Ebenen | `lib/mapkit/levels.ts`, `api/mapkit.ts` (`useFloorLayouts`), `BattlePage.tsx` (`useAcross`, `coverOnFloors`) |
| #65 | 0.51.0 | Gegner einzeln in Szenen: je Gegner TP-Zustand und Zustände zu Kampfbeginn | `scene_npcs.members`, `routers/combat.py` (`_npc_combatants`), `ScenePage.tsx` (`MembersEditor`), `lib/dnd.ts` (`groupMembers`) |
| #66 | 0.52.0 | Zustände mit Größenbedingung („höchstens Groß“, „Medium or smaller“, „eine Größe größer als du“) | `lib/conditions.ts` (`sizeLimitIn`, `sizeAllows`), `ActionPanel`, `MultiattackResolver`, `ConditionChips` |
| #67 | 0.53.0 | Abenteuer-Import per Datei + Blueprint; NPC-Feld „Dialoge & typische Sätze“ | siehe nächster Abschnitt |
| #69 | 0.54.0 | NSC an Orten (Auftrag 19:35: „NSC Gebäuden zuordnen wie Wachen, Ladenbesitzer, damit man sie dort antrifft – mit Dialog-Optionen und Beschreibungen für die Spieler“) | `location_npcs`, `components/LocationNpcs.tsx`, `lib/locationNpcs.ts`, `SessionModePage` |

**Abenteuer-Format – was eine neue Session wissen muss:**
- Format `dm-assistent/abenteuer` v1, Modelle in `backend/app/adventure_format.py` (einzige Quelle). Blueprint für Fred und für KI: `docs/ABENTEUER-FORMAT.md`; Beispiel: `docs/beispiel-abenteuer.json` (eigener Inhalt); JSON-Schema: `docs/abenteuer-format.schema.json`.
- **Format ändern:** Modell anpassen → `cd backend && uv run python -m app.adventure_format > ../docs/abenteuer-format.schema.json` (Test `test_schema_file_is_current` prüft das) → Blueprint-Tabellen nachziehen → Beispiel ggf. erweitern (wird in `tests/test_adventure_import.py` komplett importiert). Neue Kartenvorlagen müssen in die Tabelle §5 des Blueprints (Frontend-Test vergleicht sie mit `MAP_TEMPLATES`). Abwärtskompatibel bleiben oder `version` erhöhen.
- Import-Ablauf: Frontend `lib/adventureImport.ts` löst Kartenvorlagen und `creature` (SRD) auf → `POST /api/campaigns/{id}/adventure-import?dry_run=true` (Probelauf: anlegen, zählen, Rollback) → ohne `dry_run` speichern. Dienst `services/adventure_import.py`: eine Transaktion, Verweise über `key`, sonst gleichnamiger Eintrag der Kampagne, `[[typ:schlüssel|…]]` in Texten → IDs, unbekannte Felder als Hinweis.
- Blueprint und Beispiel sind per `?raw` ins Frontend gebündelt (Download im Dialog); dafür `server.fs.allow: ['..']` in `vite.config.ts`.
- Offen/Ideen: Export eines Abenteuers in dasselbe Format (Rundreise, zum Teilen), Porträts per Datei, Bildkarten.

## Kartenvorlagen und Stockwerke (Auftrag Fred, 2026-12-04 10:51 / 13:31) – erledigt (0.42.0–0.47.0)

Fred will **fertige Standardkarten** aus den Assets des Karteneditors: Tavernen, Läden, Siedlung, Höhlen, Dungeons, Wildnis, Befestigung. Der vollständige Plan steht in **`docs/PLAN-KARTENVORLAGEN.md`** – dort beginnen.

- Umgesetzt in sechs PRs (#56–#61): V1 Baukasten + Dialog „Aus Vorlage“ (0.42.0), V2 31 neue Gegenstände (0.43.0), V3 Stockwerke (0.44.0), V4 Tavernen/Läden/Siedlung (0.45.0), V5 Höhlen/Dungeons/Befestigung/besondere Orte (0.46.0), V6 Wildnis (0.47.0). 47 Vorlagen, 8 davon mehrstöckig.
- Kein Backend-Umbau nötig (Anlegen über `useCreateBuiltMap` wie die Schnellkarte); Tests prüfen jede Vorlage automatisch, Playwright-Sichtprüfung jeder Karte vor dem PR.
- Nur eigene Entwürfe (Repo öffentlich), keine Buch-/Abenteuerkarten nachbauen.
- Freds Antworten (13:31) stehen in §6 des Plans: fehlende Orte + Assets im gleichen Stil, **Stockwerke** (§7, Phase V3), Vorlagen als Bausteine (erledigt), nach jedem PR mergen.
- Werkzeug zur Sichtprüfung: Vorlagen als SVG rendern (`renderToStaticMarkup(<LayoutLayer …/>)` in einem temporären vitest) und per Playwright abfotografieren; Texturpfade `/src/…` dabei auf `file://…/frontend/src/…` umschreiben.

**Kurz:** Alle bisher geplanten Aufgaben sind fertig und auf `main` (Phase 0–5, Updates, Kampfkarte, Würfeln, Kampfregeln, Komfort am Tisch, Holz-Design, Monster-Bibliothek mit Format 2, Gegner-Suche über alle Quellen). **Kartenbau Phasen A–C sind umgesetzt (0.20.0–0.22.0), Charakterbogen E1 (0.23.0).** Angriffe und Zauber mit Zielauswahl (E2a–E2c) und Ressourcen im Kampf (E3) sind fertig (0.24.0–0.27.0). Nächste Aufgabe: mit Fred klären (Ideen unten). Kartenbau Phase D nur auf Wunsch.

## Nachtauftrag 2026-12-04 (ab 01:00 Uhr, Europe/Berlin)

Fred hat am 2026-12-03 um 22:07 beauftragt: **E2 und E3 ab 01:00 Uhr selbstständig umsetzen und nach jedem Teil mergen.** Diese Merge-Erlaubnis gilt nur für diese Nacht und nur für die Teile unten. Sie gilt außerdem nur, wenn die CI-Checks `backend` und `frontend` grün sind. Fred ist nicht erreichbar – keine Rückfragen, vernünftig entscheiden und Entscheidungen im PR und hier notieren.

**Ablauf je Teil:**
1. Vom aktuellen `main` einen Branch anlegen.
2. Umsetzen, mit Tests.
3. Checks aus §7 lokal grün.
4. Im Browser mit Playwright prüfen (dunkel und hell).
5. Doku nachziehen: README, ANLEITUNG, ARCHITEKTUR, PLAN §8b, diese Datei.
6. Version in `backend/pyproject.toml` hochzählen und `uv lock` ausführen.
7. Den PR öffnen.
8. Auf die CI warten.
9. Mergen mit `merge_method=merge` und `sha`.
10. Danach den nächsten Teil.

**Wenn etwas schiefgeht:** Ist die CI rot und nicht behebbar, oder ist eine Entscheidung unumkehrbar und unklar, dann nicht mergen. In diesem Fall den PR offen lassen, Stand und Problem hier notieren und aufhören.

| Teil | Inhalt | Version |
|---|---|---|
| **E2a – Datenbasis und Rechenkern** | NPC- und Vorlagen-Resistenzen, -Immunitäten und -Anfälligkeiten strukturiert, mit Migration und Datentest. Übernahme aus dem bisherigen Text per `parseDamageTypes`. Auswahl als Chips im Stat-Block. Neu `lib/actions.ts`: Aktionen eines Teilnehmers sammeln (SC-Bogen: Waffen und Zauber; NPC: `actions` mit Angriffsbonus, Schaden, SG). Die Rechnung umfasst Treffer ab (RK − Bonus), geschafft ab (SG − RW-Bonus), nat. 20/1, Vorteil/Nachteil, Krit (Schadenswürfel doppelt), halb bei Erfolg, Resistenz ½ (abrunden), Immunität 0, Anfälligkeit ×2. Mit Unit-Tests. | 0.24.0 |
| **E2b – Aktion im Initiative-Tracker** | Beim Teilnehmer am Zug: Knopf „Aktion“, dann Aktion wählen und Ziele per Klick in der Liste setzen. Je Ziel ein Feld für den Würfelwert, dazu Bonus und „Treffer ab …“ bzw. „geschafft ab …“ (Rettungswürfe der SC tragen die Spieler-Würfel ein). Schaden einmal eintragen oder „App würfelt“. Resistenz je Ziel umschaltbar. Vorschau „−12 TP“, dann Anwenden über die bestehende TP-Logik (Konzentration, Todesrettungswürfe), mit Rückgängig. | 0.25.0 |
| **E2c – Ziele auf der Kampfkarte** | Aktion auch auf der Karte starten: Figuren anklicken. Bei Bereich (Zauber mit `area`) den Bereich platzieren, die Betroffenen sind über `lib/areas.ts` vorausgewählt und abwählbar. Derselbe Eingabedialog wie im Tracker; Reichweite und Deckung als Hinweis. | 0.26.0 |
| **E3 – Ressourcen im Kampf** | Beim Wirken einen Zauberplatz (Grad wählbar = Hochstufen; Schaden pro Grad, wo erkennbar) bzw. Paktmagie verbrauchen, bei NPC „x/Tag“ bzw. Zauberplätze aus dem Stat-Block. Konzentration setzen und den alten Konzentrationszauber beenden. Ressourcen sind im Tracker sichtbar. Rast füllt auf (bei SC schon da; für NPC ergänzen). | 0.27.0 |

**Stand:**
- 0.23.0 (E1) ist gemergt.
- Nachtfortschritt: E2a ✅ (0.24.0, Resistenzen strukturiert + `lib/actions.ts`), E2b ✅ (0.25.0, Aktion im Tracker), E2c ✅ (0.26.0, Ziele und Bereiche auf der Kampfkarte), E3 ✅ (0.27.0, Ressourcen im Kampf). **Nachtauftrag abgeschlossen.**

### So startet eine neue Session
1. `CLAUDE.md`, diese Datei und – für das betroffene Gebiet – `docs/ARCHITEKTUR.md` und `docs/ANLEITUNG.md` lesen.
2. `git checkout main && git pull`, Branch `feature/<kurzname>` anlegen.
3. Bei teuren oder mehrdeutigen Wünschen kurz nachfragen (AskUserQuestion), sonst loslegen.
4. Umsetzen mit Tests, Checks aus §7 grün, Doku nachziehen (README, ARCHITEKTUR, ANLEITUNG, diese Datei).
5. Version anheben (Funktionsänderung → Minor, z. B. 0.20.0), PR anlegen, CI abwarten, Fred berichten. **Mergen erst, wenn Fred „merge“ sagt.**

### Feste Regeln von Fred
- **Mergen nur auf ausdrückliches „merge“** von Fred (ein eigenmächtiger Merge wurde blockiert).
- Repo ist **öffentlich**: keine Buchinhalte (Monster-JSON aus Freds Sammlung, Fotos, Screenshots mit Buchtext/-bildern) ins Repo, auch nicht in Testdaten oder Commit-Historie. Solche Ergebnisse nur als ZIP per Datei-Versand an Fred.
- Keine Tags pushen, keine Remote-Branches löschen; pushen nur mit `git -c push.negotiate=true push`.
- App bleibt offline; einzige Ausnahme ist die Update-Prüfung. Neue Netzzugriffe nur nach Rückfrage.
- Bild-/Texterkennung über Helfer-Agenten: höchstens 3 parallel (Nutzungslimit), Modell sonnet reicht.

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
  - Mergen (nur nach Freds „merge“): `gh api -X PUT repos/DaFreddyy/<repo>/pulls/<n>/merge -f merge_method=merge -f sha=<head-sha>`
- **Pushen** nur mit `git -c push.negotiate=true push`.
- **Aus der Session nicht möglich** (Proxy 403, nicht umgehen): Tags pushen, Remote-Branches löschen. Fred klickt „Delete branch“ im PR. Releases automatisch per Workflow: **Version im PR anheben** (`backend/pyproject.toml` + `uv lock`) → nach dem Merge entsteht `v<version>`; reine Doku-PRs ohne Versionssprung erzeugen kein Release.
- **Netz:** `api.github.com` ist aus der Session erreichbar (die Update-Prüfung lief dort gegen das echte Release). Tests mocken `urllib` trotzdem.
- Commit-Nachrichten und PR-Texte auf Deutsch; Attribution-Zeilen laut System-Hinweis anhängen.
- Fred: Deutsch, direkt, knapp; Windows (PowerShell), Repo-Klon unter `C:\Users\Frederick\Documents\dand-dm-assistant`. Nutzt die exe und aktualisiert per „Über & Updates“.
- **Lokal testen:** `cd frontend && pnpm build`, dann `cd backend && DM_DATA_DIR=/tmp/dmtest uv run dm-assistant --no-browser` (Port 8765). Testdaten per `curl` gegen die API anlegen. Screenshots mit Playwright (in der Cloud-Session vorinstalliert: `require('playwright')`, `chromium.launch()` ohne Optionen). HTML5-Drag & Drop klappt dort mit `locator.dragTo(...)`. Nach dem Test den Server beenden (`pkill -f "dm-assistant --no-browser"`).
- **Ende jeder Aufgabe:** README (Funktionen), `docs/ANLEITUNG.md` (Bedienung, Tastenkürzel), `docs/ARCHITEKTUR.md` (§2 Schema, §5 Umsetzung/Abweichungen) und diese Datei (§4 Status, §7 Testzahlen) im selben PR nachziehen.

## 3. Was es schon gibt (alles auf `main`)

- **Phase 0–4:** Kampagnen, SC, NPCs mit Stat-Block, Fraktionen, Sitzungen, Begegnungsgedächtnis mit Haltungen und offenen Fäden, Orte, **Karten** (Leaflet `CRS.Simple`, Pins, Raster `grid_size_px`/`grid_offset_x/y`/`show_grid`, Art `overview`/`battlemap`, Fog of War als Rechtecke `map_reveals`), Abenteuer, Szenen mit Beteiligten, Quests, Encounter-Schwierigkeit (Regeln 2024), Sitzungsmodus `/spieltisch`.
- **Phase 5:** Regelwerk SRD 5.2.1 DE/EN (Alt+R, `#`-Verweise, Pins, Hausregeln, Kreaturen → NPC), **Initiative-Tracker** (`combats`/`combatants`, Alt+K, Alt+←/→, TP, Zustände, Spieleransicht `/api/player/initiative`), Spieleransicht v2 (Porträts, Vorlesetexte, Handouts, Quests), Tags, Zeitleiste, Beziehungsgraph, Import/Export (ZIP/JSON/Markdown).
- **Danach ergänzt:** Stimmungsmusik (Musikordner, Alt+M); kleinere Optimierungen am Tracker (Spielername „Unbekannte Gestalt“ sichtbar, Hinweis bei fehlenden TP/RK); **Stat-Vorlagen** (`/vorlagen`, NPCs verknüpft mit Abweichungen, Drag & Drop auf NPCs und Szenen, „Als Vorlage“ an SRD-Kreaturen); **Zustand je Gegnergruppe** in Szenen (`scene_npcs.hp_percent`: Verletzt ½, Elite +50 % …). „Gegner-Vorlage“ (`is_generic`) heißt in der Oberfläche jetzt **„Gegnertyp“**.
- **Updates (4.1):** Workflow „Windows-exe“ legt bei neuer `pyproject`-Version selbst Tag + Release (exe + `.sha256`) an; in der App „Über & Updates“ (Seitenleiste unten): prüfen, Notizen, „Jetzt aktualisieren“ (Download, SHA256, Backup, exe-Tausch per `update.cmd`, Neustart), Opt-in „Beim Start nach Updates suchen“ (`einstellungen.json`, Standard aus). Einzige erlaubte Netzverbindung, dokumentiert in `ARCHITEKTUR.md` §0 und `CLAUDE.md`.
- **Kampf und Komfort:** Kampfkarte `/kampf` (Battlemap mit Figuren, Lineal, Wirkungsbereichen, Nebel; Spieleransicht `battle`), Würfelfeld (Alt+W) und Würfeln aus dem Stat-Block, Kampfregeln im Tracker (Konzentration, Todesrettungswürfe, legendäre Aktionen, Reaktion), Rast, Zufallstabellen, Backup-Ordner.
- **Monster-Bibliothek:** `app/services/monster_library.py` + `app/routers/library.py` (`/api/library/*`), Frontend `components/MonsterLibrary.tsx` auf `/vorlagen`. Ordner liegt außerhalb von DB und Repo; Kopien als Vorlage mit `source_rule_id = "lib:<datei>#<name>"`.
  - Format 2 (Familien): `{"family": …, "monsters": [...]}` mit Fließtext, Tabellen, Zitaten, Hort usw.; Felder ohne eigene Spalte landen in `stat_templates.details` (JSON), Bilder werden beim Kopieren zum Porträt (`portrait_media_id`). Feldliste: `README_TEXT` in `monster_library.py` (wird als `LIESMICH.txt` in den Ordner geschrieben). `NPCOut.template_details` liefert die Details an NPC-Stat-Blöcke.
- **Gegner-Suche:** `hooks/useEnemySearch.ts` sucht NPCs/Gegnertypen, Vorlagen, Bibliothek und SRD-Kreaturen (MiniSearch-Filter `kreatur`) und entdoppelt (Vorlage mit Gegnertyp → nur NPC; kopiertes Monster → nur Vorlage). `useResolveEnemy` legt Fehlendes an (Bibliothek/SRD → Vorlage → Gegnertyp, vorhandener Gegnertyp wird wiederverwendet). UI: `components/EnemyPicker.tsx` in `ScenePage` und `InitiativeTracker` (dort mit SC als Extra-Treffern und freiem Namen).
- **Kartenbau (Phase A):** gebaute Karten (`maps.media_id` NULL + Tabelle `map_layouts`, JSON-Layout), Editor `/karten/:id/bauen` (`pages/maps/MapBuilderPage.tsx`, `components/mapkit/*`, `lib/mapkit/*`, `hooks/useLayoutEditor.ts`), Anzeige auf Kampfkarte, Kartenansicht und Spieleransicht (serverseitig gefiltert in `services/map_layout.py`). Texturen/Grafiken eigene Werke (`tools/mapkit/generate_textures.py`, `lib/mapkit/objectArt.ts`). Details: ARCHITEKTUR §5.
- **Holz-Design:** Themen „Taverne“/„Pergament“ über Tokens in `frontend/src/index.css` (`--paper-*`/`--wood-*`, `@theme inline`), Klassen `wood` (Rahmenflächen mit Maserung) und `paper` (zurücksetzen), Schriften Cinzel/Alegreya über `@fontsource`. Neue Oberflächen nur mit Theme-Tokens bauen (`bg-panel`, `text-muted`, `text-accent` …), feste Farben nur als Hell/Dunkel-Paar (`text-amber-700 dark:text-amber-400`).
- Details zu allem: `docs/ARCHITEKTUR.md` §3, §4 und §5, README.

## 4. Stand der Aufgaben und mögliche nächste Schritte

### Erledigt (alles auf `main`)

| Aufgabe | Ergebnis | Version / PR |
|---|---|---|
| Updates ohne Neu-Download | Release automatisch nach dem Merge (exe + `.sha256`), „Über & Updates“ mit „Jetzt aktualisieren“, Startprüfung als Opt-in | 0.8.0, PR #18 |
| Kampfoberfläche mit Battlemap | `/kampf`: Figuren platzieren/ziehen, Raster (1,5 m je Feld, auch diagonal), Lineal, Wirkungsbereiche, Nebel aufdecken, Spieleransicht ohne TP/verdeckte Gegner | 0.9.0–0.10.0, PR #19–#21 |
| Würfeln und Kampfregeln | Würfelfeld (Alt+W), Würfeln aus dem Stat-Block, Konzentration, Todesrettungswürfe, legendäre Aktionen, Reaktion | 0.11.0–0.12.0, PR #22–#23 |
| Komfort am Tisch | Kurze/lange Rast, öffentlicher NPC-Name überall gleich, Zufallstabellen, Backup in eigenen Ordner | 0.13.0–0.15.0, PR #24–#26 |
| Monster-Bibliothek | Lokaler JSON-Ordner (Standard `%APPDATA%\DM-Assistent\monster\`, änderbar) für alle Kampagnen, Abschnitt „Bibliothek“ unter Vorlagen; „Als Vorlage“/„Als Gegner“ kopiert in die Kampagne (mit Fred geklärt: Kopie statt Verweis) | 0.17.0 |
| Monster-Bibliothek Format 2 | Familien mit Fließtext/Tabellen/Zitaten/Hort, erweiterter Stat-Block, Bilder als Porträt, Filter, Strg+K | 0.18.0 |
| Gegner-Suche über alle Quellen | Ein Suchfeld in Szene und Tracker für Kampagne, Vorlagen, Bibliothek und SRD; Fehlendes wird automatisch angelegt | 0.19.0 |
| Dauer von Zuständen | Zustände mit Dauer laufen beim Zugwechsel ab (Server), Rettungswürfe am Zugende werden abgefragt, Konzentrationsende beendet die Wirkungen | 0.34.0 |
| Ebenenwechsel | Nur über Treppe/Leiter/Falltür/Geheimtür an der Figur; Karte und Spieleransicht folgen der Figur | 0.48.0 |
| Übergang Pflicht | Neues Stockwerk nur mit Übergang; Warnbalken im Kartenbau, Gegenstück per Klick setzen | 0.49.0 |
| Sicht zwischen Ebenen | Luftraum + Geländer; Figuren der Nachbarebene durch Öffnungen sichtbar und angreifbar, Abstand mit Höhe | 0.50.0 |
| Gegner einzeln | Szene: je Gegner TP-Zustand und Zustände zu Kampfbeginn | 0.51.0 |
| Größenbedingung | Zustände „höchstens Groß“ o. ä. nur bei passender Zielgröße vorausgewählt, Hinweis „zu groß“ | 0.52.0 |
| Abenteuer-Import | JSON-Datei → ganzes Abenteuer (Probelauf, Hinweise); Blueprint `docs/ABENTEUER-FORMAT.md`; NPC-Feld Dialoge | 0.53.0 |
| NSC an Orten | „Hier anzutreffen“ am Ort (Rolle, Anzahl, Zeit, Spielerbeschreibung, Dialoge), Anzeige im Sitzungsmodus mit „Den Spielern zeigen“; fett/kursiv/Listen in Texten | 0.54.0 |
| Vorlagen Wildnis | 7 Wildnis-Vorlagen; Plan Kartenvorlagen abgeschlossen (47 Vorlagen) | 0.47.0 |
| Vorlagen Höhlen/Dungeons/besondere Orte | 21 neue Vorlagen (u. a. Schiff mit Laderaum, Zauberturm und Wachturm mit 3 Ebenen, Arena, Zwergenhalle) | 0.46.0 |
| Vorlagen Tavernen/Läden/Siedlung | 16 neue Vorlagen, teils mehrstöckig (Dorftaverne, Gasthof, Herrenhaus, Friedhof mit Gruft) | 0.45.0 |
| Stockwerke | Ebenen über/unter einer gebauten Karte mit Umriss, Wechsel im Kartenbau und auf der Kampfkarte, Figuren je Ebene, Spieler sehen die gezeigte Ebene | 0.44.0 |
| Kartenvorlagen V2 | 31 neue Gegenstände (Läden, Werkstatt, Tempel, Friedhof, Schiff, Magie) mit eigenen Grafiken, 5 Bausteine | 0.43.0 |
| Kartenvorlagen V1 | Vorlagen-Baukasten, Dialog „Aus Vorlage“, Vorlagen als Bausteine, 4 erste Karten | 0.42.0 |
| Licht und Dunkelsicht | Umgebungslicht, Lichtquellen, getragenes Licht, Dunkelsicht aus der Spezies für „Sicht der SC“; Schatten auf der DM-Karte | 0.41.0 |
| NPC-Heilzauber | Heilzauber von NPCs mit Zaubermodifikator (Attribut zum Zauberwirken, sonst SG/HG) | 0.40.0 |
| Folgeschaden | Schaden aus dem Misserfolg des Folge-Rettungswurfs (halb bei Erfolg, Resistenzen) wird mit dem Treffer abgezogen | 0.39.0 |
| Zauberbeschreibung beim Hover | Im Aktionsfeld zeigt das Überfahren eines Zaubers Werte und ganzen Text | 0.38.0 |
| Kettenblitz springt | Erstes Ziel wählen, Sprünge im Umkreis von 9 m werden vorgeschlagen (Gegner zuerst, abwählbar), +1 je höherem Grad | 0.37.0 |
| Flächenzauber frei zielen | Bereich folgt beim Wählen der Maus, Reichweitenkreis, Klick setzt Ziele; Kegel „Selbst“ vom Zaubernden aus | 0.36.0 |
| Rettungswurf im Treffer | Treffer mit Folge-Rettungswurf (Ghul, Homunkulus …): W20 je getroffenem Ziel, Zustand nur bei Misserfolg, Dauer aus dem Misserfolgstext | 0.35.0 |
| Bereiche an Wänden (Phase D) | Wirkungsbereiche enden an Wänden, Türen, Fenstern und Fels (Zeichnung und betroffene Figuren) | 0.33.0 |
| Sichtlinien (Phase D) | „Sicht der SC“: gebaute Karten decken nach SC-Bewegung automatisch auf, was die SC sehen (Wände, Türen, Hindernisse) | 0.32.0 |
| Zauber für NPCs | „Zauberwirken“ wird zu Aktionen je Zauber (SG/Angriff aus dem Stat-Block, x/Tag, feste Version, ältere Stat-Blöcke mit Plätzen); SRD-Import behält Zauberlisten | 0.31.0 |
| Zustände setzen | Zustände aus Zauber-/Fähigkeitstext je Ziel vorgeschlagen (bei Treffer/Fehlschlag, nicht bei Immunität) und beim Anwenden gesetzt | 0.30.0 |
| Mehrfachangriff | NPC-Mehrfachangriff als eine Aktion: Zeile je Teilangriff mit eigenem Ziel, W20 und Schaden; Folge aus dem Stat-Block-Text | 0.29.0 |
| Mehrere Geschosse/Strahlen | Magisches Geschoss, Sengender Strahl, Schauriger Strahl auf Ziele verteilen, je Geschoss/Strahl eigener Wurf und Schaden, Resistenz und Konzentration je Treffer | 0.28.0 |
| Ressourcen im Kampf (E3) | Zauberplatz wählen und verbrauchen, Hochstufen aus der Zauberkarte, Konzentration setzen, NPC „x/Tag“/„Aufladung“ je Kampf, Ressourcenleiste im Aktionsfeld | 0.27.0 |
| Aktionen E2c | Ziele per Klick auf der Kampfkarte, „Bereich platzieren“ wählt Betroffene vor, Abstand/Reichweite und Deckung je Ziel | 0.26.0 |
| Aktionen E2b | Aktion im Initiative-Tracker: Ziele, W20-Eingabe mit „Treffer ab“/„geschafft ab“, Schaden mit Krit und Resistenzen, Anwenden mit Rückgängig (Alt+A) | 0.25.0 |
| Aktionen E2a | Resistenzen/Immunitäten/Anfälligkeiten an NPCs und Vorlagen strukturiert (Migration übernimmt Textangaben), Rechenkern `lib/actions.ts` | 0.24.0 |
| Charakterbogen (E1) | Voller SC-Bogen (Regeln 2024) mit Berechnung, SRD-Übernahme für Waffen/Rüstung/Zauber, Zauberplätze/Paktmagie/Ressourcen, Resistenzen; kurze/lange Rast setzen den Bogen zurück | 0.23.0 |
| Kartenbau Phase C | Schnellkarten (8 Arten, Vorschau, Neu würfeln) aus Kartenliste, Kampfkarte und Szene; Bausteine (Ausschnitt kopieren/speichern, 8 mitgelieferte) | 0.22.0 |
| Kartenbau Phase B | Weg/Bewegungskosten mit schwierigem Gelände, Warnungen, Deckung, Türen per Klick, Gelände-Werkzeug (G) auf der Kampfkarte | 0.21.0 |
| Kartenbau Phase A | Karten aus Untergründen, Wänden, Türen, Gegenständen bauen; Editor mit Rückgängig/Autosave; Kampfkarte und Spieleransicht | 0.20.0 |
| **Holz-Design** | Themen „Taverne“ (dunkel, Standard) und „Pergament“ (hell), Holz nur auf Rahmenflächen, Messing-Akzent, Cinzel/Alegreya lokal (OFL), WCAG AA per `pnpm check:contrast`, Fokus-Ringe; alle Oberflächen inkl. Kampfkarte, Würfelfeld, Zufallstabellen. Von Fred abgenommen | gemergt mit PR #8, Release 0.16.0 |

Umsetzungsdetails stehen in `docs/ARCHITEKTUR.md` (§3 Design, §5 Roadmap/Abweichungen) und im README. Screenshots: `docs/screenshots/holz-design/` (vorher/nachher) und `docs/screenshots/holz-neu-*`.

### Monster-Sammlung (erledigt)
Freds 367 Fotos sind umgewandelt (343 Familien, 503 Monster) und als ZIP mit `PRUEFLISTE.md` übergeben. Kommen neue Fotos: Werte auslesen, im Familienformat liefern, vorher gegen `app.services.monster_library.scan` prüfen, **nur als ZIP an Fred, nie ins Repo**.

### Bekannte Lücke
- Soft Delete ist da, aber es gibt keine Papierkorb-Ansicht zum späteren Wiederherstellen (nur „Rückgängig“ direkt nach dem Löschen).

### Als Nächstes geplant
- **Als Nächstes:** mit Fred klären. Vorschläge:
  1. Erstes eigenes Abenteuer per Datei importieren (mit Claude entworfen) und Lücken im Format sammeln.
  2. Abenteuer **exportieren** im selben Format (zum Teilen/Sichern einzelner Abenteuer).
  3. Sicht zwischen Stockwerken auch in der **Spieleransicht** und im automatischen Nebel („Sicht der SC“ deckt die Nachbarebene auf); Licht/Dunkelsicht über die Ebenen.
  4. **Papierkorb-Ansicht** (bekannte Lücke).
  5. Kartenbau Phase D Rest: Layout über Bildkarten, PNG-Export, eigener Asset-Ordner, Deckung durch Figuren.
- Rückmeldung von Fred am Tisch zu Vorlagen, Stockwerken und E2/E3 steht noch aus.

### Ideen für später (nur auf Freds Wunsch)
- Monster-Bibliothek in der Regelsuche (Alt+R) anzeigen; „Aus Bibliothek aktualisieren“ für schon kopierte Vorlagen.
- Musikwechsel bei Kampfbeginn, freier Vorlesetext im Sitzungsmodus, Tags als Listenfilter.
- Design: native Auswahllisten (`<select>`-Popups) folgen dem Thema nur teilweise; bei Bedarf eigene Auswahlkomponente.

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
| Design | Tokens in Holzflächen lokal umdefinieren wirkte nicht | `@theme inline` in `index.css`, damit Utilities direkt `var(--panel)` usw. lesen; in Holz verschachtelte Inhalte (Dialoge, aktiver Tab) brauchen die Klasse `paper` |
| Design | Kontrast neuer Farben | `pnpm check:contrast` (läuft in `pnpm test` mit) prüft Tokens und `rule-cat-*`; neue Farb-Tokens dort aufnehmen |
| Tests | Node-Skripte unter `frontend/scripts/` testen: `import.meta.url` ist in jsdom kein `file:` | Kopfzeile `// @vitest-environment node` (siehe `check-contrast.test.mjs`) |
| Spieleransicht | Hintergrund muss beim Schwarzbild (Alt+B, Modus `blank`) rein schwarz bleiben | `.player-stage` bleibt `#000`, nur Tafeln/Rahmen bekommen Holz |
| Begriffe | „Vorlage“ doppelt belegt | `is_generic` = **„Gegnertyp“**, Stat-Vorlagen = **„Vorlage“** |
| Bibliothek | Feld `type` wurde als `creature_type` gelesen | Alias nur, wenn `creature_type` fehlt; sonst bleibt `type` in `details` |
| Öffentliches Repo | Push mit Buch-Screenshots wurde blockiert | Screenshots/Testtexte nur mit Platzhaltern; vor Push `git diff --stat main` prüfen |
| Kartenbau | Texturen neu erzeugen | `uv run --with numpy --with pillow python tools/mapkit/generate_textures.py` (deterministisch); Gegenstände: SVG ohne `id`, 100 Einheiten je Feld |
| Kartenbau | Komponenten mit `useQuery` brechen Tests ohne QueryClient | Layout in `BattlePage` laden und als Prop an `BattleMap` geben |
| Tests | Mock der SRD-Suche muss nach Eingabe filtern, sonst falsche Trefferzahl | siehe `EnemyPicker.test.tsx` |
| Charakterbogen | Abgeleitete Werte nur im Frontend berechnen und per `pcFieldsFromSheet` in die alten SC-Spalten schreiben – Tracker, Rast und Kampfkarte lesen nur diese | `PcDetailPage.applySheet` |
| Prüfen | `pnpm typecheck` prüft die Testdateien nicht – Typfehler in `*.test.tsx` fallen erst in `pnpm build` (CI) auf | vor dem PR immer auch `pnpm build` |
| Prüfen | Shell-Kette `… && cat > body.md <<EOF … && ship.sh`: schlägt ein Schritt fehl, läuft das Skript in der nächsten Zeile trotzdem mit alter Datei | Prüfschritte getrennt ausführen und Ergebnis ansehen, erst dann PR anlegen |
| Prettier | Standardeinstellungen setzen Semikolons/doppelte Anführungszeichen und formatieren ganze Dateien um | nicht über ganze Dateien laufen lassen; notfalls `--no-semi --single-quote --print-width 220`, Diff prüfen |
| Testserver | `uvicorn` auf Port 8765 stirbt zwischendurch; nach Migrationen neu starten | `cd backend && DM_DATA_DIR=/tmp/dmtest uv run uvicorn --factory app.main:create_app --port 8765`, vorher `pnpm build` |
| Regelwerk-Import | Deutsche Komposita: „Geschicklichkeit**s**rettungswurf“, „Energie**s**chaden“ – Regex mit `s?` bzw. `/i` | `lib/character.ts` |

## 6. Wichtige Dateien

- Backend: `app/routers/{rules,combat,search,player,handouts,tags,timeline,graph,campaign_io,music,stat_templates,library,media,system}.py`, `app/services/{indexing,combat,ingame_dates,campaign_io,campaign_markdown,music,monster_library,backup,migrations}.py`, `app/models/{characters,world,adventure,combat,templates}.py`, `app/config.py` (`FROZEN`, `BUNDLE_DIR`, Datenordner), `app/desktop.py` (exe-Start, Fenster), Migrationen `alembic/versions/2026120*_*`.
- Frontend: `src/components/InitiativeTracker.tsx`, `src/components/MapViewer.tsx`, `src/pages/maps/MapPages.tsx`, `src/pages/SessionModePage.tsx`, `src/components/{PlayerView,PlayerContent,PresentButton,StatBlock,StatFields,TemplateDnD,EncounterPanel,EnemyPicker,MonsterLibrary,MonsterLore}.tsx`, `src/hooks/useEnemySearch.ts`, `src/components/battle/*`, `src/pages/BattlePage.tsx`, `src/pages/templates/*`, `src/lib/{dnd,encounter,graph,timeline,music,templates,monster,battle}.ts`, `src/api/library.ts`, `src/api/*` (generierter Client `schema.ts`), `src/rules/*`, `src/modules.ts` (Seitenleiste), `src/main.tsx` (Routen), `src/index.css` (Theme-Tokens).
- Packaging/CI: `packaging/dm-assistent.spec`, `.github/workflows/{ci,windows-exe}.yml`.
- Kartenbau/Stockwerke: `src/lib/mapkit/{catalog,edit,rules,vision,floors,levels}.ts`, `src/lib/mapkit/templates/*` (Vorlagen), `src/components/mapkit/*`, `src/pages/maps/MapBuilderPage.tsx`.
- Aktionen im Kampf: `src/lib/{actions,conditions,areas}.ts`, `src/components/combat/*`.
- Abenteuer-Import: `backend/app/adventure_format.py`, `backend/app/services/adventure_import.py`, `src/lib/adventureImport.ts`, `src/components/AdventureImportDialog.tsx`.
- Doku: `docs/ARCHITEKTUR.md` (§0 Leitprinzipien, §2 Schema, §5 Roadmap/Umsetzung), `docs/ANLEITUNG.md` (Bedienung für Fred), `docs/ABENTEUER-FORMAT.md` (Datei-Format), `docs/PLAN-KARTENVORLAGEN.md`, README, diese Datei.

## 7. Prüfen und Ausliefern

```bash
cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest -q   # 191 Tests
cd frontend && pnpm typecheck && pnpm lint && pnpm test && pnpm build                    # 649 Tests (inkl. Kontrastprüfung)
cd frontend && pnpm gen:api   # nach API-Änderungen, src/api/schema.ts mitcommitten
```

Release: Version im PR anheben (`backend/pyproject.toml` + `uv lock`) und mergen – der Workflow „Windows-exe“ legt Tag und Release mit `DM-Assistent.exe` + `.sha256` selbst an (~5 min), die App bietet das Update über „Über & Updates“ an. Kein Tag-Pushen mehr nötig; ein von Hand gepushter Tag muss zur `pyproject`-Version passen.

Regel-Repo nach Datenänderungen: `python3 tools/srd-import/import_srd.py --en <srd-en> --de <srd-de>`, `pnpm validate`, `pnpm test`, `pnpm lint`, E2E mit `PW_CHANNEL=chrome npx playwright test`; danach im DM-Assistenten `pnpm sync:rules`.
