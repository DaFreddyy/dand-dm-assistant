# Plan: Kartenbau – Kampfgebiete und Orte selbst bauen

Stand: 2026-12-04 · **Phasen A–C umgesetzt (0.20.0–0.22.0)**, Phase D: Sichtlinien (0.32.0), Bereiche an Wänden (0.33.0) und Licht/Dunkelsicht (0.41.0) umgesetzt, Rest offen. Umsetzungsdetails: `docs/ARCHITEKTUR.md` §5 „Kartenbau Phase A“.
Einstieg für die Umsetzung: erst `CLAUDE.md`, `docs/HANDOVER.md`, `docs/ARCHITEKTUR.md` (§2, §5 Kampfkarte) lesen, dann diese Datei.

## 0. Ziel

Fred will Karten und Kampfgebiete **in der App bauen** statt nur Bilder hochzuladen:

- aus **Untergründen** (Stein, Gras, Erde, Wasser, Holzboden, Sand, Schnee, Lava …),
- **Wänden und Türen** (auf den Rasterlinien),
- **Gegenständen und Hindernissen** (Bäume, Felsen, Kisten, Fässer, Tische, Säulen, Truhen, Lagerfeuer, Treppen …),
- für **Höhlen, Gebäude, Felder/Wälder, Straßen, Dungeons** usw.

Zwei Arbeitsweisen:
1. **Vorbereiten** – in Ruhe im Editor bauen, als Karte der Kampagne speichern, Szenen zuordnen.
2. **Ad hoc** – am Tisch in Sekunden eine Karte erzeugen (Generator „Schnellkarte“, Vorlagen, Bausteine) und direkt im laufenden Kampf nutzen.

## 1. Grundentscheidungen (Vorschlag)

| Thema | Vorschlag | Begründung |
|---|---|---|
| Darstellung | **Vektor-/Rasterdaten als JSON**, live als SVG gerendert (DM-Kampfkarte und Spieleransicht) | `BattleMap.tsx` ist schon SVG mit eigenem Pan/Zoom; Daten bleiben editierbar, Regeln (schwieriges Gelände, Wände) sind auswertbar |
| Speicherort | Neue Tabelle `map_layouts` (1:1 zu `maps`), `maps.media_id` wird **nullable** | gebaute Karte braucht kein Bild; Bildkarten können zusätzlich ein Layout als Überlagerung bekommen (Wände/Objekte auf eine gemalte Karte) |
| Raster | Gebaute Karten haben immer ein Raster (1 Feld = 1,5 m), virtuelle Feldgröße z. B. 70 px | `gridOf()` und alle Kampfkarten-Logik funktionieren unverändert |
| Grafiken | **Eigene SVG-Symbole und prozedurale Muster** im Code, passend zum Holz-Design | offline, lizenzfrei, Repo ist öffentlich; keine fremden Asset-Packs ins Repo |
| Eigene Grafiken | später: **lokaler Asset-Ordner** außerhalb des Repos (wie Monster-Bibliothek) für gekaufte Tilesets | Fred kann eigene Assets nutzen, ohne sie zu veröffentlichen |
| Wände blockieren? | Nur **Hinweis/Warnung**, DM darf alles | passt zu „nur der DM bewegt“ |
| Spieler-Sicherheit | Geheimtüren, verborgene Objekte, DM-Notizen **serverseitig** aus `/api/player/*` filtern | Projektregel aus `CLAUDE.md` |

## 2. Datenmodell

### 2.1 Migration
- `maps.media_id` → nullable (SQLite: `batch_alter_table(recreate="always")`, Datentest in `tests/test_migrations.py` – siehe Fallstricke in HANDOVER §5).
- `MAP_KINDS` bleibt (`overview`, `battlemap`); gebaute Karten sind `battlemap`.
- `GameMap.width/height`: ohne Bild aus Layout berechnen (`cols * cell_px`).
- Neue Tabelle `map_layouts`:

| Spalte | Typ | Hinweis |
|---|---|---|
| `map_id` | PK, FK `maps` (CASCADE) | 1:1 |
| `cols`, `rows` | int | CHECK 1–150 |
| `data` | Text (JSON) | siehe 2.2, serverseitig mit Pydantic validiert |
| `version` | int | Formatversion des JSON (Start 1) |
| `updated_at` | Zeit | über `TimestampMixin` |

Neue Tabelle `map_stamps` (Phase C, „Bausteine“): `id`, `campaign_id` NULL = global, `name`, `category`, `data` (JSON-Ausschnitt), Papierkorb.

### 2.2 Layout-JSON (Version 1)
```json
{
  "version": 1,
  "palette": ["stone_floor", "grass", "water_shallow"],
  "terrain": [0, 0, 1, 1, 2, ...],          // cols*rows Indizes in palette, -1 = leer
  "walls": [ {"id": "w1", "x1": 3, "y1": 2, "x2": 8, "y2": 2, "kind": "wall"} ],
  "objects": [ {"id": "o1", "type": "tree_oak", "col": 5, "row": 7, "w": 2, "h": 2, "rot": 0, "hidden": false, "label": null} ],
  "labels": [ {"id": "l1", "col": 2, "row": 1, "text": "Altar", "dm_only": true} ]
}
```
- Wände liegen auf **Rasterpunkten** (Ecken), nur waagerecht/senkrecht/diagonal 45°.
- `wall.kind`: `wall`, `door`, `door_open`, `door_locked`, `secret_door` (Spieler sehen Wand), `window`, `portcullis`, `curtain`.
- `objects[].hidden`: nur DM sieht es (Falle, versteckte Truhe).
- Grenzen in Pydantic: max. 150×150, max. 2 000 Wände, 3 000 Objekte, Label ≤ 200 Zeichen.

### 2.3 Katalog (nur Frontend, `lib/mapkit/catalog.ts`)
Jeder Eintrag: `id`, `label` (deutsch), `category`, Zeichnung (Muster/Symbol), **Regelwirkung**:

| Flag | Bedeutung (Regeln 2024) |
|---|---|
| `difficult` | Schwieriges Gelände: jedes Feld kostet 3 m statt 1,5 m |
| `blocksMove` | Feld nicht betretbar (Fels, Säule, tiefes Loch) |
| `blocksSight` | blockiert Sicht (Wand, dichter Busch) |
| `cover` | `half` / `three_quarters` / `total` |
| `swim` | Schwimmen (Wasser, tief) |
| `hazard` | Hinweis (Lava, Feuer) – nur Anzeige |

Startumfang:
- **Untergrund (~20):** Steinboden, Fliesen, Holzdielen, Erde, Gras, hohes Gras (schwierig), Sand, Schnee, Eis, Schlamm (schwierig), Wasser flach (schwierig), Wasser tief (schwimmen), Lava, Höhlenboden, Geröll (schwierig), Teppich, Straße/Pflaster, Abgrund/Loch (blockiert), Moos, Brücke.
- **Objekte (~35):** Baum (klein/groß), Busch, Fels (klein/groß), Säule, Statue, Kiste, Fass, Tisch, Stuhl, Bank, Bett, Regal, Truhe, Altar, Thron, Lagerfeuer, Kamin, Treppe auf/ab, Leiter, Falltür, Zelt, Wagen, Zaun, Brunnen, Stalagmit, Pilze, Spinnennetz, Knochenhaufen, Kerzenständer, Theke, Fässerregal, Leiche, Falle (DM).

## 3. Backend

- `app/models/world.py`: `MapLayout` (+ später `MapStamp`), `GameMap.layout` (relationship, `lazy="selectin"`).
- `app/schemas.py`: `MapLayoutData` (Pydantic, validiert Struktur/Grenzen), `MapLayoutOut/In`, `MapOut.has_layout`.
- Router `app/routers/world.py` (oder neu `map_layouts.py`):
  - `POST /api/campaigns/{id}/maps/built` – neue gebaute Karte (Name, cols, rows, optional Start-Layout vom Generator).
  - `GET /api/maps/{id}/layout`, `PUT /api/maps/{id}/layout` (ganzes JSON, Autosave mit Entprellung; `If-Match`/`version` gegen Überschreiben aus zweitem Fenster).
  - `POST /api/maps/{id}/duplicate` – Karte kopieren („als Vorlage nutzen“).
- Spieleransicht: `services/map_layout.py` → `to_player_layout(layout)`: entfernt `hidden`-Objekte, `dm_only`-Labels, wandelt `secret_door` in `wall`, `door_locked` in `door`. Ausliefern in `PlayerMap` (Kampfmodus) und Kartenmodus. **Test:** nichts Verborgenes in der Player-Antwort.
- Nebel: bestehende `map_reveals` (normierte Rechtecke) funktionieren unverändert, da Rasterbasiert.
- `campaign_io` (ZIP/JSON-Export/Import) und Papierkorb/Soft Delete der Karte berücksichtigen `map_layouts`.
- Optional Phase D: `GET /api/maps/{id}/render.png` (serverseitiges Rendern für Druck/Export) – nur wenn Fred es will.

## 4. Frontend

### 4.1 Gemeinsamer Renderer
- `components/mapkit/LayoutLayer.tsx`: zeichnet Untergrund, Wände/Türen, Objekte, Labels als SVG-Gruppe; wird in `BattleMap.tsx` **unter den Figuren** und in `PlayerBattleView.tsx` eingehängt (bekommt dort das gefilterte Layout).
- Performance: Untergrund nicht als 22 500 einzelne `<rect>`, sondern **zusammengefasst** (gleiche Felder zu Rechtecken mergen, „greedy meshing“) oder einmal in ein Offscreen-Canvas rendern und als Bild einhängen. Ziel: 100×100 flüssig.
- Muster: `<pattern>`-Definitionen pro Untergrund (prozedural: Rauschen, Fugen, Halme), Übergänge an Rändern weich (leichter Schatten/Kante). Farben nur über Theme-Tokens bzw. Hell/Dunkel-Paare.

### 4.2 Editor `/karten/:id/bauen` (`pages/maps/MapBuilderPage.tsx`)
Aufbau: links Werkzeugleiste, Mitte Karte (Pan/Zoom wie Kampfkarte), rechts Palette (Untergründe/Objekte mit Suche, Kategorien, zuletzt benutzt).

| Werkzeug | Taste | Funktion |
|---|---|---|
| Auswahl | V | Objekte/Wände wählen, verschieben, Mehrfachauswahl (Rahmen, Umschalt) |
| Pinsel | P | Untergrund malen, Größe 1/3/5 (`[`/`]`) |
| Rechteck | R | Fläche füllen |
| Füllen | F | Flutfüllung zusammenhängender Fläche |
| Raum | O | Rechteck ziehen → Boden + umlaufende Wände in einem Schritt |
| Wand | W | entlang Rasterlinien ziehen, Doppelklick beendet |
| Tür | D | Klick auf Wandsegment → Tür; erneut = Art wechseln (offen/verschlossen/geheim) |
| Objekt | G | aus Palette platzieren, `Q`/`E` drehen, Größe am Griff |
| Text | T | Beschriftung, Schalter „nur DM“ |
| Radierer | X | Schicht wählbar |

- Strg+Z / Strg+Y (Befehlsstapel ≥ 100 Schritte, nur Frontend), Strg+C/V/D (Kopieren/Einfügen/Duplizieren), Entf.
- Ebenen ein-/ausblenden und sperren: Untergrund, Wände, Objekte, Labels.
- Kartengröße ändern (Ränder anfügen/abschneiden in jede Richtung).
- Autosave entprellt (z. B. 800 ms) + Statusanzeige „gespeichert“; vor dem Verlassen `flush()`.
- Logik rein und testbar in `lib/mapkit/` (`grid.ts`, `paint.ts`, `floodFill.ts`, `walls.ts`, `history.ts`, `mesh.ts`), Hooks in `hooks/` (oxlint-Regel `only-export-components`).
- Einstieg: Kartenliste → „Karte bauen“ (leer oder Generator), Karte öffnen → „Bearbeiten“.

### 4.3 Kampf-Integration (`/kampf`)
- **Schwieriges Gelände** in `lib/battle.ts`: Bewegungskosten beim Ziehen und im Lineal berücksichtigen („Bewegung 7,5 / 9 m“). Kürzester Weg per A* über Felder (Diagonale 1,5 m, schwierig ×2, blockiert/Wand = nicht passierbar) – Anzeige des Pfads beim Ziehen.
- **Wände/Hindernisse:** Warnung, wenn Zug durch Wand/blockiertes Feld geht; DM darf trotzdem.
- **Deckung (Phase B):** Bei Auswahl Angreifer → Ziel Anzeige halbe / drei Viertel / volle Deckung (Linien von Angreifer-Ecke zu Zielfeld gegen Wände/Deckungsobjekte, vereinfachte Regel – genaue Regel vor Umsetzung mit Regelkarte `srd521:rule/cover` abgleichen).
- **Türen im Kampf öffnen/schließen:** Klick auf Tür in der Kampfkarte (kleiner PATCH aufs Layout), Spieler sehen das live.
- **Schnell ändern im Kampf:** kleines „Gelände“-Menü in der Kampfkarte (Objekt setzen, Wand ziehen, Untergrund-Pinsel) ohne Editor zu verlassen – z. B. für Steinwand-Zauber oder umgestürzte Säule.
- Wirkungsbereiche: Wände begrenzen Bereiche vorerst **nicht** (später optional).

## 5. Ad hoc: Schnellkarten, Vorlagen, Bausteine

### 5.1 Generator „Schnellkarte“ (Dialog, Taste Alt+G o. ä. – Kürzel vorher auf Konflikte prüfen)
Eingaben: **Art**, **Größe** (S 15×15, M 25×25, L 40×30), **Dichte** (wenig/mittel/viel Hindernisse), optional Seed; Vorschau, „Neu würfeln“, „Übernehmen“. Reine Funktionen mit **Seed-Zufall** (deterministisch → testbar) in `lib/mapkit/generators/`:

| Art | Verfahren (Skizze) |
|---|---|
| Höhle | Zellulärer Automat (45 % Wand, 4–5 Iterationen), größte Höhle behalten, Stalagmiten/Wasserlachen streuen |
| Dungeon | BSP-Räume + Gänge, Türen an Raumübergängen, Säulen/Truhen/Fallen (versteckt) |
| Gebäude / Taverne | Außenmauer, Räume teilen, Türen, Einrichtung nach Raumtyp (Schankraum: Tische/Theke/Kamin; Lager: Kisten/Fässer) |
| Wald / Lichtung | Rauschen für Baumdichte, freie Lichtung in der Mitte, Büsche als schwieriges Gelände |
| Feld / Straße | Grasfläche, Weg (Zufallslauf), Zäune, Wagen, Felsen |
| Fluss / Brücke | Fluss als Band (flach/tief), Brücke, Ufer mit Schilf |
| Lager | Zelte, Lagerfeuer, Palisade, Kisten |
| Dorfplatz / Stadt | Pflaster, Brunnen, Marktstände, Häuserblöcke mit Gassen |
| Burg mit Hof | Ringmauer mit Türmen und Tor, Innenhof (Pflaster/Erde), Bergfried, Stallungen, Brunnen |

- Alle Generatoren liefern ein normales Layout → danach frei im Editor änderbar.
- Ergebnis: neue Karte der Kampagne (Name „Schnellkarte Höhle 14:32“, umbenennbar).

### 5.2 Vorlagen
- Jede gebaute Karte → „Als Vorlage speichern“ (Duplikat mit Markierung) bzw. „Karte kopieren“.
- Mitgelieferte Beispielvorlagen (eigene, im Repo, ohne fremde Inhalte): Taverne, Wachturm, kleine Höhle, Waldweg, Krypta. **Ausgearbeitet in `docs/PLAN-KARTENVORLAGEN.md`** (~32 Vorlagen, Phasen V1–V5, Stand 2026-12-04).

### 5.3 Bausteine (Stamps)
- Auswahl im Editor → „Als Baustein speichern“ (z. B. „Lagerfeuer mit 3 Zelten“, „Altarraum“). Palette-Reiter „Bausteine“, platzieren wie ein Objekt (drehbar).
- Global (alle Kampagnen) oder je Kampagne.

### 5.4 Aus dem Kampf heraus
- In `/kampf` ohne Karte bzw. im Kartenwähler: **„Schnellkarte erzeugen“** → Generator → Karte wird gleich `combat.map_id`; Figuren werden mit `freeCellNear` auf freien Feldern platziert.
- Am Spieltisch bei einer Szene: „Karte bauen/erzeugen“ setzt `scenes.map_id`.

## 6. Umsetzung in Phasen (je ein PR, Version anheben, mergen erst nach Freds „merge“)

| Phase | Inhalt | Version |
|---|---|---|
| **A – Fundament** ✅ | Migration (`media_id` nullable, `map_layouts`), API, Pydantic-Validierung, Player-Filter + Tests; Renderer `LayoutLayer`; Editor mit Pinsel/Rechteck/Füllen/Raum/Wand/Tür/Objekt/Radierer, Undo, Autosave; ~10 Untergründe, ~15 Objekte; Anzeige in `/kampf` und Spieleransicht | 0.20.0 |
| **B – Regeln & Katalog** ✅ | Katalog voll (~20/~35), Drehen/Größe, Labels (DM-only), Ebenen; schwieriges Gelände in Bewegung + A*-Pfad, Wand-Warnung, Türen im Kampf schalten, Deckungsanzeige, „Gelände“-Menü in der Kampfkarte | 0.21.0 |
| **C – Ad hoc** ✅ | Generatoren (Höhle, Dungeon, Gebäude, Wald, Feld, Fluss, Lager, Dorf), Dialog mit Vorschau, Vorlagen + Beispielvorlagen, Bausteine (`map_stamps`), „Schnellkarte“ in Kampf und Szene | 0.22.0 |
| **D – Komfort (nur auf Wunsch)** | Layout über Bildkarten legen, PNG-Export/Druck, lokaler Asset-Ordner für eigene Tilesets, ~~Sichtlinien/dynamischer Nebel aus Wänden~~ ✅ 0.32.0, ~~Wirkungsbereiche an Wänden kappen~~ ✅ 0.33.0, Stockwerke über verlinkte Karten (Treppe → andere Karte) | 0.23.0+ |

Jede Phase schließt mit: Tests grün (HANDOVER §7), README, `ANLEITUNG.md` (Bedienung + Tastenkürzel), `ARCHITEKTUR.md` (§2 Schema, §5 Umsetzung/Abweichungen), `HANDOVER.md` (§3/§4/§7), Screenshots (hell/dunkel) unter `docs/screenshots/kartenbau/`.

## 7. Tests

- **Backend:** Migration mit Bestandsdaten (Bildkarten bleiben intakt), Layout-Validierung (Grenzen, kaputtes JSON → 422), Player-Filter (keine `hidden`/`dm_only`/`secret_door`), Duplizieren, Export/Import mit Layout, Soft Delete.
- **Frontend (vitest):** Flutfüllung, Raum-Werkzeug, Wand-Segmente zusammenführen/teilen, Undo/Redo, Meshing, A*-Kosten (diagonal, schwierig, blockiert), Deckung, jeder Generator mit festem Seed (Snapshot: Größe, Erreichbarkeit aller Räume, keine Objekte in Wänden).
- **Komponenten:** Editor-Werkzeuge per Maus-/Tastatur-Events, `LayoutLayer` in `BattleMap` und `PlayerBattleView`.
- **E2E/Screenshot** (Playwright): Karte bauen → Kampf starten → Spieleransicht zeigt keine Geheimtür.
- `pnpm check:contrast` für neue Farb-Tokens.

## 8. Mit Fred geklärt (2026-12-03)

- **Optik:** Grafiken selbst erzeugen – Texturen per Skript (`tools/mapkit/generate_textures.py`), Gegenstände als eigene SVGs; frei lizenzierte (CC0) Quellen wie Poly Haven, ambientCG, Kenney nur als Stilvorbild. Eigener Asset-Ordner für gekaufte Tilesets bleibt Phase D.
- **Wände blockieren:** nur Warnung.
- **Sichtlinien/dynamischer Nebel:** Phase D.
- **Generatoren (Phase C), alle gewünscht:** Gebäude/Taverne, Wald/Feld, Dungeon (Räume + Gänge), Höhle, **Stadt/Dorf/Burg mit Hof**.
- Ohne Rückfrage übernommen (Vorschläge): eine Ebene pro Karte, max. 150×150 Felder, Änderungen im Kampf nach dem Speichern sofort bei den Spielern (außer Verborgenem).

### Ursprüngliche Fragen

1. **Optik:** stilisiert/flach mit eigenen Mustern (Vorschlag) oder später gekaufte Tilesets über lokalen Ordner?
2. **Wände blockieren** nur als Warnung (Vorschlag) oder hart?
3. **Sichtlinien/dynamischer Nebel** aus Wänden: jetzt oder erst Phase D (Vorschlag: D)?
4. **Stockwerke:** eine Ebene pro Karte + Verlinkung (Vorschlag) oder echte Ebenen in einer Karte?
5. **Maximale Kartengröße:** 150×150 Felder ausreichend?
6. **Änderungen im Kampf** sofort bei den Spielern sichtbar (Vorschlag: ja, außer Verborgenem)?
7. Welche **Generator-Arten zuerst** (Vorschlag: Höhle, Gebäude/Taverne, Wald/Feld)?

## 8a. Danach: Feature „Angriffe und Zauber mit Zielauswahl“ (eigener Plan, nach Kartenbau)

Wunsch von Fred (2026-12-03): Beim Teilnehmer, der am Zug ist, die verfügbaren **Angriffe und Zauber** auswählen, **Ziele bestimmen** (im Tracker rechts *und* auf der Karte, besonders für Flächenzauber) und dann nur noch die **gewürfelten Ergebnisse eintragen**. Treffer, Schaden, Rettungswürfe und TP rechnet die App aus.

Ablauf (Skizze):
1. Aktion wählen (Angriff/Zauber aus Stat-Block bzw. Charakter).
2. Ziele wählen: Klick auf Figuren in Tracker oder Karte; bei Flächenzaubern Bereich platzieren → betroffene Figuren automatisch vorausgewählt (`lib/areas.ts` → `affected`), abwählbar.
3. **Würfeln: Standard = Fred würfelt selbst (echte Würfel) und trägt die Ergebnisse ein**; optional pro Wurf Knopf „App würfelt“ (bestehende `lib/dice.ts`). **Entschieden (Fred, 2026-12-03): Eingabe = reiner Würfelwert** (z. B. W20 = 12, Schadenswürfel = 4+6). Die App zeigt dabei sichtbar an: **Bonus** (z. B. „+5“), das **benötigte Würfelergebnis** (Angriff: „Treffer ab 13“ = RK − Bonus; Rettungswurf je Ziel: „geschafft ab 11“ = SG − Rettungsbonus des Ziels) und danach die Rechnung („12 + 5 = 17 → Treffer“). Natürliche 20/1 und Vorteil/Nachteil (zwei W20-Felder) berücksichtigen. Ergebnisse eintragen: Angriffswurf je Ziel (gegen RK → Treffer/Krit/Fehlschlag) bzw. Rettungswurf je Ziel gegen SG (halber Schaden bei Erfolg, wenn der Zauber das vorsieht); Schaden einmal eintragen oder würfeln lassen.
4. Vorschau „Goblin 1: −12 TP, Goblin 2: −6 TP (Rettung geschafft)“ → Bestätigen → TP, Konzentrationsproben, Todesrettungswürfe über bestehende `damagePatch`/`combatRules.ts`; Rückgängig möglich.

Bekannte Lücken, die das Feature schließen muss:
- **SC haben bisher keine gespeicherten Angriffe/Zauber** (nur `NPCAction` mit `save_dc`/`save_ability` bei NPCs) → Datenmodell für SC-Aktionen (Angriffsbonus, Schaden + Schadensart, SG/Rettungsattribut, Bereich, „halb bei Erfolg“, Konzentration) – Eingabe am SC, optional Übernahme aus SRD-Zauberkarten.
- Schadensart, Resistenzen/Immunitäten/Anfälligkeiten bei NPCs/Vorlagen strukturiert auswerten (prüfen, was es schon gibt).
- Zauberplätze/Ressourcen verbrauchen? → mit Fred klären.

### 8b. Entscheidungen zu §8a (Fred, 2026-12-03) und Phasen

- **Spielercharaktere bekommen einen vollen Charakterbogen** (Regeln 2024): Attribute, Übungsbonus, Rettungswürfe und Fertigkeiten mit Übung/Expertise, RK aus Rüstung/Schild/Formel, TP und Trefferwürfel, Bewegung, Initiative, Waffen (Angriff und Schaden berechnet), Zauberwirken (Attribut, Zauberangriff, SG), Zauberplätze, Zauberliste, Ressourcen („x/Rast“), Resistenzen/Immunitäten/Anfälligkeiten, Ausrüstung, Geld, Merkmale. Die bisherigen Felder (RK, Initiative, Rettungswürfe, passive Werte, Fertigkeiten) werden aus dem Bogen berechnet. Waffen, Rüstungen und Zauber lassen sich aus dem SRD-Regelwerk übernehmen.
- **Zauberplätze und Ressourcen zählen bei allen** (SC und NPC): Verbrauch beim Wirken, Rast füllt auf.
- **Resistenzen automatisch + änderbar:** Schadensart an der Aktion, Resistenzen am Ziel (SC-Bogen, NPC/Vorlage), pro Ziel umstellbar.
- **Rettungswürfe der SC würfeln die Spieler**, Fred trägt den Würfelwert ein; die App zeigt Bonus und „geschafft ab …“.

| Phase | Inhalt | Version |
|---|---|---|
| **E1 – Charakterbogen** ✅ | `pcs.sheet` (JSON), Berechnung in `lib/character.ts`, Bogen-Reiter am SC mit SRD-Übernahme für Waffen/Rüstung/Zauber, Zauberplätze/Ressourcen pflegen, lange/kurze Rast füllt auf | 0.23.0 |
| **E2 – Aktionen mit Zielauswahl** ✅ | Aktion wählen (SC-Bogen bzw. NPC-Stat-Block), Ziele im Tracker/auf der Karte (Bereiche wählen Betroffene vor), Würfelwerte eintragen, Treffer/Rettung/Schaden inkl. Resistenzen, Vorschau, anwenden; NPC-Resistenzen strukturiert | 0.24.0–0.26.0 |
| **E3 – Ressourcen im Kampf** ✅ | Zauberplätze/„x/Tag“ beim Wirken verbrauchen (SC und NPC), Hochstufen, Konzentration setzen | 0.27.0 |

E2 wird in drei Teile zerlegt und einzeln gemergt: E2a Datenbasis/Rechenkern (0.24.0 ✅), E2b Tracker (0.25.0 ✅), E2c Kampfkarte (0.26.0 ✅) – Details in `docs/HANDOVER.md`, Abschnitt „Nachtauftrag“.

## 9. Betroffene Dateien (Überblick)

- Backend: `app/models/world.py`, `app/schemas.py`, `app/routers/world.py` (+ ggf. `map_layouts.py`), `app/routers/player.py`, `app/services/map_layout.py` (neu), `app/services/combat.py` (Player-Karte), `app/services/campaign_io.py`, `alembic/versions/2026xxxx_kartenbau.py`, `tests/test_map_layouts.py`, `tests/test_migrations.py`, `tests/test_player.py`.
- Frontend: `src/lib/mapkit/*` (neu), `src/lib/battle.ts` (Kosten/Pfad), `src/components/mapkit/*` (neu: `LayoutLayer`, `Palette`, `Toolbar`, `QuickMapDialog`), `src/components/battle/BattleMap.tsx`, `src/components/battle/PlayerBattleView.tsx`, `src/pages/maps/MapPages.tsx`, `src/pages/maps/MapBuilderPage.tsx` (neu), `src/pages/BattlePage.tsx`, `src/main.tsx` (Route), `src/api/*` (`pnpm gen:api`), `src/index.css` (Tokens für Gelände).
- Doku: README, `docs/ANLEITUNG.md`, `docs/ARCHITEKTUR.md`, `docs/HANDOVER.md`.
