# Plan: Mitgelieferte Kartenvorlagen (Standardkarten)

Stand: 2026-12-04 · Auftrag von Fred (2026-12-04, 10:51): Mit den Assets des Karteneditors einen Satz **fertiger Standardkarten** bauen – Gebäude, Läden, Tavernen, Höhlen, Wälder, Dungeons und was man am Tisch sonst braucht.
**Entscheidungen Fred (2026-12-04, 13:31):** fehlende Orte ergänzen und fehlende Assets **im gleichen Stil** zeichnen; **Stockwerke** nach oben und unten entwickeln (statt Obergeschoss als lose Karte); Vorlagen **auch als Bausteine** einsetzbar; **nach jedem PR bei grüner CI mergen**.
Grundlage: `docs/PLAN-KARTENBAU.md` §5.2 („Mitgelieferte Beispielvorlagen“) – war bisher offen. Einstieg: `CLAUDE.md`, `docs/HANDOVER.md`, dann diese Datei.

## 0. Ziel und Abgrenzung

Fred will am Tisch in wenigen Klicks eine **passende, gut aussehende, sofort spielbare Karte** haben, ohne sie zu bauen:

| Was | Gibt es schon | Neu |
|---|---|---|
| **Schnellkarte** (`lib/mapkit/generators.ts`) | Zufallskarte aus 8 Arten, „Neu würfeln“ | – |
| **Bausteine** (`lib/mapkit/stamps.ts`) | 8 kleine Ausschnitte (Lagerfeuer, Brunnen …) zum Einsetzen | weitere Bausteine nebenbei (Marktstand, Schmiede-Ecke …) |
| **Vorlagen** | – | **handgebaute, feste Karten** (immer gleich, sorgfältig gestaltet), auswählbar nach Kategorie, mit Vorschaubild; danach normal im Editor anpassbar |

Vorlagen sind Code im Repo (wie Bausteine): offline, versioniert, testbar. **Nur eigene Entwürfe** – Repo ist öffentlich, keine Karten aus Kaufabenteuern oder Büchern nachbauen, keine fremden Namen/Orte.

## 1. Technik

### 1.1 Datenform
Neuer Ordner `frontend/src/lib/mapkit/templates/`:

```ts
// templates/index.ts
export type TemplateCategory = 'siedlung' | 'laden' | 'taverne' | 'hoehle' | 'dungeon' | 'wildnis' | 'befestigung'
export type MapTemplate = {
  key: string            // stabil, z. B. 'tavern_village'
  name: string           // „Dorftaverne“
  category: TemplateCategory
  hint: string           // eine Zeile: was drin ist
  cols: number; rows: number
  fog: boolean           // Nebel beim Anlegen an (Höhlen/Dungeons ja)
  ambient: 'bright' | 'dim' | 'dark'
  build: (d: Draft) => void   // baut deterministisch mit Draft (Rng mit fester Saat)
}
export const MAP_TEMPLATES: MapTemplate[]
export function templateLayout(t: MapTemplate): Layout   // Draft → Layout, ambient setzen, gecacht
```

- Je Kategorie eine Datei (`templates/taverns.ts`, `shops.ts`, `caves.ts` …), damit Diffs klein bleiben.
- Gebaut wird mit der vorhandenen `Draft`-API (`room`, `wall`, `door`, `autoWalls`, `place`, `scatter`, `label`, `fill`). Fehlende Hilfen dort ergänzen (z. B. `rect`-Wände ohne Boden, `path` für Wege/Flüsse, `ring` für Höhlenränder) – mit Tests.
- **Feste Saat** je Vorlage → jedes Mal identisch. Kein `Math.random`.
- Raumnamen als **DM-Labels** (`dm_only: true`): „Schankraum“, „Küche“, „Lager“, „Zellen“ …
- Licht: `ambient` je Vorlage (Häuser innen `bright`, Höhle/Krypta/Mine `dark`, Wald nachts optional nicht – bleibt `bright`), Lichtquellen sinnvoll setzen (Kamin, Kerzenleuchter, Lagerfeuer, neue Wandfackel/Kohlebecken, s. §2).

### 1.2 Oberfläche
- **Dialog „Aus Vorlage“** (`components/mapkit/TemplateDialog.tsx`): Kategorien links (Reiter), Kacheln mit `MapThumb`-Vorschau, Name, Größe, Hinweis; Suche über Name/Hinweis; Name der neuen Karte vorbelegt; „Nebel an“ vorbelegt aus `fog`.
- Anlegen wie bei der Schnellkarte: `useCreateBuiltMap(cid).mutateAsync({ name, cols, rows, data, fog_enabled, location_id })` – **kein Backend-Umbau nötig**.
- Einstiege (gleiche Stellen wie `QuickMapDialog`):
  1. Kartenliste (`pages/maps/MapPages.tsx`): Knopf „Aus Vorlage“ neben „Schnellkarte“ → danach Editor öffnen.
  2. Kampfkarte (`pages/BattlePage.tsx`): im Schnellkarten-Bereich zweiter Reiter „Vorlage“ → Karte anlegen und dem Kampf zuweisen.
  3. Szene (`pages/adventures/ScenePage.tsx`): wie Schnellkarte.
- Optional (wenn Zeit): im Editor „Vorlage als Baustein einsetzen“ ist **nicht** nötig – die Bausteine-Palette bleibt für kleine Teile.

### 1.3 Tests (Pflicht je Vorlage, automatisch über alle)
`templates/templates.test.ts` läuft über `MAP_TEMPLATES`:
- Layout baut ohne Fehler, Größe = `cols × rows`, `terrain.length === cols*rows`, Palette ≤ 64, Wände innerhalb der Karte, Wände waagerecht/senkrecht/45° (Regeln wie `LayoutIO` im Backend).
- `Draft.connected()` bzw. Erreichbarkeit: alle begehbaren Bereiche zusammenhängend (Ausnahmen markieren, z. B. abgeschlossene Schatzkammer hinter Geheimtür – Geheimtür zählt als Durchgang).
- Jeder Gegenstandstyp existiert in `OBJECT_BY_ID`, jeder Untergrund in `TERRAIN_BY_ID`.
- Kein Gegenstand auf Wasser/Abgrund/Fels, sofern nicht gewollt (Boot, Brücke).
- Mindestens ein Label je Vorlage (Erdgeschoss). Lichtquellen in dunklen Vorlagen sind erwünscht, aber nicht Pflicht.
- `key` eindeutig, Name eindeutig, Hinweis ≤ 80 Zeichen.
- Backend-Gegenprobe: ein pytest (`tests/test_map_layouts.py`), der eine aus dem Frontend exportierte Stichprobe (JSON-Fixture, per Skript erzeugt) über `PUT /api/maps/{id}/layout` speichert → 200. Skript: `pnpm templates:export` schreibt `backend/tests/fixtures/templates.json` (wird committet, CI prüft beide Seiten).
- Dialog-Test (vitest): Kategorie wählen, Vorschau sichtbar, „Anlegen“ ruft `create` mit Layout der Vorlage.
- **Sichtprüfung mit Playwright**: alle Vorlagen einmal im Editor öffnen und als Screenshot ablegen (`docs/screenshots/vorlagen/<key>.png`, hell und dunkel je eine Stichprobe). Vor dem PR jede Karte ansehen: Türen an Wänden, nichts überlappt, Wege frei, sieht nach dem Ort aus.

## 2. Fehlende Assets (zuerst, eigener PR)

Für Läden, Schmiede, Tempel usw. fehlen Gegenstände. Neu in `lib/mapkit/catalog.ts` mit Grafik in `lib/mapkit/objectArt.ts` (eigene SVG, Stil wie vorhandene), Wirkung (`blocksMove`, `cover`, `blocksSight`, `light`) und Test in `rules.test.ts`:

| id | Name | Kategorie | Größe | Wirkung |
|---|---|---|---|---|
| `torch_wall` | Wandfackel | einrichtung | 1×1 | Licht 6 m |
| `brazier` | Kohlebecken | dungeon | 1×1 | blockiert Bewegung, Licht 3 m, Gefahr Feuer |
| `lamp_post` | Laternenpfahl | draussen | 1×1 | Licht 9 m |
| `anvil` | Amboss | einrichtung | 1×1 | blockiert, halbe Deckung |
| `forge` | Esse | einrichtung | 2×2 | blockiert, Licht 3 m, Gefahr Feuer |
| `workbench` | Werkbank | einrichtung | 2×1 | blockiert, halbe Deckung |
| `weapon_rack` | Waffenständer | einrichtung | 2×1 | blockiert |
| `armor_stand` | Rüstungsständer | einrichtung | 1×1 | blockiert |
| `display_case` | Auslage/Vitrine | einrichtung | 2×1 | blockiert, halbe Deckung |
| `market_stall` | Marktstand | draussen | 2×2 | blockiert, ¾-Deckung |
| `cauldron` | Kessel | einrichtung | 1×1 | blockiert |
| `bookshelf` | Bücherregal | einrichtung | 2×1 | blockiert, blockiert Sicht |
| `desk` | Schreibtisch | einrichtung | 2×1 | halbe Deckung |
| `pew` | Kirchenbank | einrichtung | 3×1 | halbe Deckung |
| `hay` | Heuballen | draussen | 1×1 | halbe Deckung |
| `trough` | Tränke | draussen | 2×1 | blockiert |
| `gravestone` | Grabstein | draussen | 1×1 | halbe Deckung |
| `grave` | Grab (offen) | draussen | 1×2 | schwieriges Gelände |
| `cell_bars` | – | – | – | **kein Gegenstand**: Zellen mit Wandart `portcullis` (Gitter, sichtdurchlässig) bauen |
| `mine_cart` | Lore | dungeon | 1×1 | halbe Deckung |
| `tree_dead` | Toter Baum | natur | 1×1 | blockiert, halbe Deckung |
| `reeds` | Schilf | natur | 1×1 | schwieriges Gelände, leicht verschleiert (nur Hinweis) |

Neue Untergründe (nur falls nötig): `farmland` (Acker), `wood_deck` (Steg/Planken außen) – sonst vorhandene nutzen. Dazu weitere **Bausteine**: Marktstand-Reihe, Schmiede-Ecke, Altar mit Kohlebecken, Gefängniszelle, Grabreihe.

## 3. Vorlagenliste (Ziel: ~32 Karten, Größe in Feldern à 1,5 m)

Jede Zeile = eine Vorlage. „DM-Labels“ in Klammern. Größen sind Richtwerte; die Karte soll kampftauglich sein (Deckung, Engstellen, mehrere Wege).

### Tavernen und Gasthäuser
| key | Name | Größe | Inhalt |
|---|---|---|---|
| `tavern_village` | Dorftaverne | 24×18 | Schankraum mit Theke, Tischen, Kamin; Küche; Vorratslager mit Fässern; Hintertür zum Hof mit Brunnen (Schankraum, Küche, Lager, Hof) |
| `inn_rooms` | Gasthaus (2 Stockwerke + Keller) | 22×16 je Ebene | EG Schankraum, OG Flur mit 6 Gästezimmern, Keller mit Vorräten – als Stockwerke |
| `inn_stable` | Gasthof mit Stall | 30×22 | Gasthaus klein + Stall mit Heu, Tränke, Wagen im Hof, Zaun, Tor zur Straße |
| `harbor_tavern` | Hafenkneipe | 24×18 | enger Schankraum, Hinterzimmer (Glücksspiel), Steg mit Boot, Wasser |

### Läden und Werkstätten
| key | Name | Größe | Inhalt |
|---|---|---|---|
| `shop_general` | Gemischtwarenladen | 16×12 | Verkaufsraum mit Theke, Regalen, Kisten; Lager; Wohnstube hinten |
| `shop_smithy` | Schmiede | 18×14 | offene Werkstatt mit Esse, Amboss, Waffenständer; Verkaufsraum; Hof mit Tränke |
| `shop_alchemist` | Alchemist/Kräuterladen | 14×12 | Theke, Regale, Kessel, Arbeitstisch, Kräuterbeete draußen |
| `shop_arms` | Waffen- und Rüstungsladen | 16×12 | Auslagen, Waffenständer, Rüstungsständer, gesicherter Lagerraum (verschlossene Tür) |
| `shop_magic` | Magieladen | 14×12 | Vitrinen, Bücherregale, Kerzenleuchter, Hinterzimmer mit Geheimtür |
| `warehouse` | Lagerhaus | 24×18 | Kistenreihen (viel Deckung), Galerie-Andeutung, Ladetor, Büro |

### Siedlung
| key | Name | Größe | Inhalt |
|---|---|---|---|
| `market_square` | Marktplatz | 30×24 | Pflaster, Brunnen, Marktstände, Häuserfronten ringsum, Gassen |
| `town_gate` | Stadttor | 26×20 | Mauer mit Tor (Fallgitter), Wachstube, Straße, Wagen |
| `temple_small` | Kapelle | 18×14 | Kirchenbänke, Altar, Kerzenleuchter, Sakristei |
| `guardhouse` | Wachstube mit Zellen | 20×16 | Wachraum, Waffenständer, 3 Zellen (Gitter), Büro |
| `farmstead` | Bauernhof | 32×24 | Wohnhaus, Scheune, Acker, Zaun, Brunnen, Heu |
| `manor` | Herrenhaus | 30×22 | Halle, Speisesaal, Bibliothek, Küche, Arbeitszimmer, Garten |
| `graveyard` | Friedhof mit Gruft | 26×20 | Gräber, Grabsteine, tote Bäume, Mauer, Gruft (Treppe abwärts) |
| `alley` | Gasse / Hinterhof | 18×14 | enge Gasse, Kisten, Fässer, Hinterhöfe – Hinterhalt |

### Höhlen
| key | Name | Größe | Inhalt |
|---|---|---|---|
| `cave_small` | Kleine Höhle (Unterschlupf) | 18×14 | 2–3 Kammern, Lagerfeuer, Schlafplätze, enger Eingang |
| `cave_lake` | Höhle mit unterirdischem See | 26×20 | flaches/tiefes Wasser, Insel, Stalagmiten, Pilze |
| `cave_chasm` | Tropfsteinhöhle mit Abgrund | 26×20 | Abgrund mit schmaler Brücke, Stalagmiten, Geröll |
| `cave_spider` | Spinnenhöhle | 22×18 | Netze (schwieriges Gelände), Knochen, Kokon-Labels |
| `mine` | Verlassene Mine | 28×20 | Stollen, Loren, Stützbalken (Säulen), Schutt, Schacht (Leiter) |
| `cave_lava` | Lavahöhle | 24×18 | Lavaflüsse, Felsinseln, Hitze-Hinweis |

### Dungeons
| key | Name | Größe | Inhalt |
|---|---|---|---|
| `crypt` | Krypta | 24×18 | Gänge, Sarkophage, Altarraum mit Kohlebecken, Geheimtür, Falle |
| `prison` | Verlies | 24×18 | Zellenblock (Gitter), Folterkammer, Wachraum |
| `temple_ruin` | Tempelruine | 26×20 | eingestürzte Säulen, Schutt, Statuen, Altar |
| `treasure_vault` | Schatzkammer mit Fallen | 18×14 | Vorraum mit Fallen, verschlossene Tür, Truhen |
| `sewer` | Abwasserkanal | 26×18 | Kanäle (flaches Wasser), Stege, Gitter, Leitern nach oben |

### Wildnis
| key | Name | Größe | Inhalt |
|---|---|---|---|
| `forest_clearing` | Waldlichtung | 24×18 | Lichtung, Baumring, Büsche, Baumstamm, Pilze |
| `forest_road` | Waldweg (Hinterhalt) | 28×16 | Weg, dichter Wald beidseits, umgestürzter Baum, Wagen |
| `river_ford` | Fluss mit Furt und Brücke | 28×20 | tiefes/flaches Wasser, Brücke, Schilf, Ufer |
| `bandit_camp` | Banditenlager | 26×20 | Zelte, Lagerfeuer, Palisade (Zaun), Wachposten, Beute |
| `swamp` | Sumpf | 24×18 | Schlamm, flaches Wasser, tote Bäume, Schilf |
| `mountain_pass` | Bergpass | 28×16 | Fels beidseits, Engstelle, Geröll, großer Fels als Deckung |
| `ruins_forest` | Ruine im Wald | 24×18 | Mauerreste (Wände mit Lücken), Säulen, Bäume |
| `winter_woods` | Winterwald | 24×18 | Schnee, Eis-Teich, Nadelbäume |

### Besondere Orte (Freds Wunsch: fehlende Orte ergänzen)
| key | Name | Größe | Inhalt |
|---|---|---|---|
| `ship_deck` | Schiffsdeck | 30×14 | Rumpf auf tiefem Wasser, Masten, Steuerrad, Kanonen/Ballisten, Ladeluke (Stockwerk Laderaum) |
| `ship_hold` | Laderaum | 30×14 | Kisten, Fässer, Hängematten, Leiter nach oben (Stockwerk unter `ship_deck`) |
| `harbor` | Hafen mit Pier | 30×22 | Kaimauer, Stege, Boote, Lagerschuppen, Kräne/Kisten |
| `wizard_tower` | Zauberturm | 16×16 je Ebene | runder Turm über 3 Stockwerke: Eingang/Bibliothek, Labor, Observatorium mit Teleskop |
| `arena` | Arena | 30×24 | Sandfläche, Tribünen (Stufen), Tore mit Fallgittern, Zellen für Kämpfer |
| `library` | Bibliothek | 24×18 | Regalreihen (Sichtschutz), Lesetische, Galerie-Andeutung, verbotene Abteilung |
| `stone_circle` | Steinkreis / Druidenhain | 24×20 | Menhire im Kreis, Altarstein, heilige Bäume, Quelle |
| `dwarf_hall` | Zwergenhalle | 30×22 | Säulenhalle, Esse, Thron, Rinne mit Lava, Tore |
| `barracks` | Kaserne | 24×18 | Schlafsaal, Waffenkammer, Übungsplatz |
| `bathhouse` | Badehaus | 22×16 | Becken (Wasser), Umkleiden, Dampfraum |

### Befestigung
| key | Name | Größe | Inhalt |
|---|---|---|---|
| `watchtower` | Wachturm | 16×16 | runder/quadratischer Turm, Treppe, Palisade außen |
| `throne_room` | Thronsaal | 22×18 | Säulenreihen, Thron, Teppich, Kohlebecken, Seitentüren |

## 4. Umsetzung in Phasen (je ein PR, Version anheben, Doku, bei grüner CI mergen – Freigabe Fred 2026-12-04)

| Phase | Inhalt | Version | Stand |
|---|---|---|---|
| **V1** | Infrastruktur: `templates/` (Textplan → `Draft`, `build.ts`) + Tests, Vorlagen im Schnellkarten-Dialog (Reiter „Vorlage“, Kategorien, Suche) und Knopf „Aus Vorlage“ in der Kartenliste, Vorlagen als Bausteine im Kartenbau, Export-Fixture + pytest. Erste 4 Vorlagen: `tavern_village`, `cave_small`, `forest_clearing`, `crypt` | 0.42.0 | ✅ |
| **V2** | Neue Gegenstände und Grafiken aus §2 im gleichen Stil (+ Schiff, Arena, Labor, Bibliothek …), Bausteine, Licht der neuen Lichtquellen | 0.43.0 | ✅ (31 Gegenstände; `cell_bars` als Wandart Fallgitter, `farmland`/`wood_deck` nicht nötig) |
| **V3** | **Stockwerke** (§7): Karten eines Gebäudes übereinander, Wechsel per Treppe/Leiter, im Kartenbau und auf der Kampfkarte | 0.44.0 | ✅ |
| **V4** | Tavernen, Läden, Siedlung (§3) – mehrstöckige Gebäude als Stockwerke | 0.45.0 | ✅ (Dorftaverne + OG + Keller, Gasthof + OG, Herrenhaus + OG, Friedhof + Gruft; `inn_rooms` in Dorftaverne/Gasthof aufgegangen) |
| **V5** | Höhlen, Dungeons, Befestigung, besondere Orte (§3) | 0.46.0 | ✅ |
| **V6** | Wildnis + Feinschliff nach Sichtprüfung aller Vorlagen | 0.47.0 | ✅ – alle 47 Vorlagen gerendert und angesehen, Ende-zu-Ende geprüft (Zauberturm mit 3 Ebenen über den Dialog angelegt) |

**Ablauf je Phase:** Branch von `main` → umsetzen → `pnpm typecheck && pnpm lint && pnpm test`, `uv run pytest`, `ruff` → Playwright-Screenshots aller neuen Vorlagen ansehen → Doku (README Funktionen, ANLEITUNG „Karte aus Vorlage“, ARCHITEKTUR §5, HANDOVER-Tabelle, diese Datei: erledigte Vorlagen abhaken) → Version + `uv lock` → PR → CI grün → nur nach Freds „merge“ mergen (es sei denn, er erlaubt es für die Session ausdrücklich).

## 5. Gestaltungsregeln (Qualität)

- **Lesbar am Tisch:** Räume ≥ 3×3 Felder, Gänge ≥ 2 Felder breit (Höhlen auch 1 Feld als Engstelle), Türen nur in Wänden, nicht in Ecken.
- **Kampftauglich:** in jedem größeren Raum Deckung (Tisch, Kisten, Säulen), mindestens zwei Zugänge zu Haupträumen, Höhenunterschied nur angedeutet (Treppe/Leiter mit Label).
- **Glaubwürdig:** Küche neben Schankraum, Lager mit Hintertür, Kamin an Außenwand; Höhlen organisch (keine Rechtecke), Wald mit Weg und Lichtung.
- **Licht:** Innenräume `bright` mit Kamin/Kerzen als Stimmung; Höhlen/Dungeons `dark` mit wenigen Lichtquellen (Lagerfeuer der Bewohner, Kohlebecken) – damit Dunkelsicht/Fackeln am Tisch zählen.
- **Nebel:** Höhlen, Dungeons, Mine, Kanal, Verlies `fog: true`; alles Offene `false`.
- **Verstecktes:** Fallen/Geheimtüren als `hidden`-Gegenstände bzw. Wandart `secret_door`; Hinweise als DM-Label („Falle SG 13“ nur als Beispiel, keine Regeltexte kopieren).
- **Keine Namen** aus Büchern; neutrale Namen („Dorftaverne“), Fred benennt beim Anlegen.

## 6. Fragen an Fred – geklärt (2026-12-04, 13:31)

1. Fehlende Orte ergänzen, Assets im gleichen Stil selbst zeichnen → §3 „Besondere Orte“, §2.
2. Keine losen Obergeschoss-Karten, sondern **Stockwerke nach oben und unten** → §7, Phase V3.
3. Vorlagen auch als Bausteine → umgesetzt in V1 (Kartenbau → Bausteine → „Ganze Vorlagen“).
4. Nach jedem PR bei grüner CI mergen → ja.

## 7. Stockwerke (Phase V3, Entwurf)

- **Datenmodell:** Karten bekommen `building_id` (Gruppe) und `level` (0 = Erdgeschoss, +1 … oben, −1 … unten); Migration mit Daten-Test. Eine Karte ohne Gruppe bleibt einstöckig.
- **Kartenbau:** Ebenen-Leiste über der Arbeitsfläche („UG 1 | EG | OG 1“, + darüber/+ darunter). Neue Ebene übernimmt auf Wunsch Außenwände und Treppenpositionen der Nachbarebene; die Nachbarebene liegt halbtransparent darunter (Pausmodus).
- **Treppen/Leitern/Falltüren** verbinden Ebenen: `stairs_up` auf Ebene n ↔ `stairs_down` auf n+1 an derselben Stelle (Prüfung/Warnung, wenn das Gegenstück fehlt).
- **Kampfkarte:** Ebenen-Umschalter; Teilnehmer tragen ihre Ebene (Migration `combatants.level` bzw. Karte je Teilnehmer). Eine Figur auf einer Treppe kann per Klick die Ebene wechseln; Figuren anderer Ebenen werden ausgegraut/ausgeblendet. Sicht und Nebel je Ebene.
- **Spieleransicht:** zeigt die Ebene, auf der die SC stehen (bzw. die der DM freigibt); serverseitig gefiltert wie bisher.
- **Vorlagen:** `MapTemplate` mit `levels` (mehrere Pläne); „Aus Vorlage“ legt alle Ebenen als Gebäude an.
- **Umgesetzt (V3):** `building_id` + `level` an Karten; das Erdgeschoss ist die Gruppe. Wechsel der Figur über das Feld „Stockwerk“ im Inspector (kein automatischer Wechsel auf Treppen). Kampfkarte zeigt die Ebene `combat.map_id`; die Spieler sehen dieselbe. Wirkungsbereiche gehören zur Ebene, auf der sie gesetzt wurden; Fernkampf/Sicht zwischen Ebenen werden nicht berechnet. Neues Stockwerk übernimmt den Umriss des obersten/untersten (`floorOutline`).

**Nachtrag 0.49.0 (Wunsch Fred):** Bei mehreren Stockwerken ist ein Übergang Pflicht. Ein neues Stockwerk entsteht nur, wenn auf der Ausgangsebene eine passende Treppe, Leiter, Falltür oder Geheimtür steht; der Kartenbau warnt bei fehlender Verbindung oder fehlendem Gegenstück und setzt Gegenstücke per Klick.

**Nachtrag 0.50.0:** Öffnungen zwischen Stockwerken – Untergrund „Luftraum“ und Wandart „Geländer“; Sicht, Abstand und Deckung über die Ebenen (`lib/mapkit/levels.ts`).
