# DM-Assistent (5E-kompatibel)

Lokale Arbeitsumgebung für Dungeon Master (deutsch, 5E-kompatibel, Regeln 2024): Spielercharaktere, NPCs, Begegnungsgedächtnis, Orte & Karten mit Pins, Abenteuer- und Encounter-Planung – plus umschaltbare Spieleransicht. Läuft komplett offline.

**Stack:** Python/FastAPI · SQLite · React/TypeScript/Vite · Tailwind · Leaflet

**Bedienungsanleitung:** [docs/ANLEITUNG.md](docs/ANLEITUNG.md) · Übergabe für neue Entwicklungs-Sessions: [docs/HANDOVER.md](docs/HANDOVER.md)

Architektur, Datenbankschema und Roadmap: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md)

## Per Doppelklick starten (Windows)
1. Auf GitHub unter **Releases** (oder **Actions → Windows-exe → Artefakte**) `DM-Assistent.exe` herunterladen.
2. Doppelklick – die App öffnet sich in einem eigenen Fenster. Kein Python, Node oder Terminal nötig, läuft offline.
3. Beim ersten Start warnt Windows SmartScreen (die exe ist nicht signiert): **Weitere Informationen → Trotzdem ausführen**.

Deine Daten liegen in `%APPDATA%\DM-Assistent` (Datenbank, Bilder, Backups, Logdatei) – getrennt von der exe.

### Backup in einen eigenen Ordner
„Über & Updates“ → **Backup**: Ordner eintragen oder im App-Fenster mit „Wählen“ aussuchen (z. B. OneDrive oder USB-Stick). Beim Start, bei „Sitzung abschließen“, vor Updates und mit „Jetzt sichern“ landet dann zusätzlich eine Kopie der Datenbank dort; es bleiben jeweils die letzten Sicherungen. Ist der Ordner nicht erreichbar (Stick abgezogen), sichert die App wie gewohnt nur lokal. Bilder sind nicht enthalten – für alles zusammen gibt es den **Komplett-Export**.

**Komplett-Export und Umzug auf ein anderes Gerät** (Übersicht): eine ZIP-Datei mit allen Kampagnen, Bildern und Einstellungen, wahlweise Musik, Monster-Bibliothek und eigene Grafiken. Auf dem anderen Gerät (z. B. Laptop) „Sicherung einspielen…“: Die App prüft die Datei, zeigt den Inhalt und ersetzt nach Bestätigung alle Kampagnen dort (vorher automatisches Backup); Bilder, Musik, Monster und Grafiken werden ergänzt, Ordnerpfade bleiben die des Geräts. Ältere Sicherungen werden beim Einspielen aktualisiert.

### Updates
Seitenleiste unten → **„Über & Updates“** → „Nach Updates suchen“. Gibt es eine neuere Version, zeigt die App die Release-Notizen; **„Jetzt aktualisieren“** lädt die neue exe, prüft ihre SHA256-Prüfsumme, legt ein Datenbank-Backup an, tauscht die exe aus und startet neu. Deine Daten bleiben unverändert. Optional: „Beim Start nach Updates suchen“ (Standard aus). Das ist der **einzige Netzzugriff** der App – nur auf Klick bzw. nach deinem Opt-in; ohne Internet läuft alles weiter.
Liegt die exe in einem schreibgeschützten Ordner (z. B. `C:\Programme`), bietet die App stattdessen „Im Browser herunterladen“ an – dann die exe von Hand austauschen.

Neue Version veröffentlichen: Version in `backend/pyproject.toml` anheben (+ `uv lock`) und mergen. Der Workflow „Windows-exe“ legt nach dem Merge selbst Tag `v<version>` und Release mit `DM-Assistent.exe` + `DM-Assistent.exe.sha256` an (ca. 5 min). Reine Doku-PRs ohne Versionssprung erzeugen kein Release.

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
- [x] Phase 5 – Vollausbau: Regelwerk (SRD 5.2.1 DE/EN inkl. Klassen, Spezies, Hintergründe, Talente) mit Suche (Alt+R), Initiative-Tracker (Alt+K) mit Spieleransicht, #-Regelverweisen, Regel-Pins am Spieltisch, Hausregeln pro Kampagne, Kreaturen als NPC, Spieleransicht v2 (Porträts, Vorlesetexte, Handouts, Quests), Tags, Zeitleiste der In-Game-Daten, Beziehungsgraph, Kampagnen-Import/-Export (ZIP/JSON) und Markdown-Export, Stimmungsmusik (Alt+M), Stat-Vorlagen für NPCs/Monster (auf NPCs ziehen, Werte erben und einzeln anpassen), Abenteuer-Import aus einer JSON-Datei (Format: `docs/ABENTEUER-FORMAT.md`), NSC an Orten („Hier anzutreffen“ mit Rolle, Spielerbeschreibung und Dialogen, im Sitzungsmodus bei der Szene) und Zustände wie „Verletzt“ oder „Elite“ je Gegnergruppe in Szenen; offen nur die optionalen KI-Hilfen
- [x] Updates ohne Neu-Download: automatische Releases nach dem Merge, „Über & Updates“ in der App (Aktualisieren per Knopf mit Prüfsumme und Backup)
- [x] Backup zusätzlich in einen eigenen Ordner (OneDrive, USB)
- [x] Zufallstabellen mit Gewichten, Würfeln per Klick und Schnellnotiz
- [x] Rast-Knöpfe im Sitzungsmodus; einheitliche Spielernamen für NPCs (öffentlicher Name überall)
- [x] Kampfregeln im Tracker: Konzentration, Todesrettungswürfe, legendäre Aktionen, Reaktion
- [x] Würfelfeld (Alt+W) und Würfeln aus dem Stat-Block mit Krit und „Schaden anwenden“
- [x] Kampfkarte mit Battlemap: Figuren platzieren und ziehen, Raster, Lineal, Spieleransicht der Karte, Wirkungsbereiche und Nebel aufdecken
- [x] Kartenbau (Phase A): Karten und Kampfgebiete aus Untergründen, Wänden, Türen und Gegenständen selbst bauen, direkt als Kampfkarte nutzen (Plan und weitere Phasen: `docs/PLAN-KARTENBAU.md`)
- [x] Eigene Grafiken im Kartenbau: PNG/WebP/JPG (z. B. gekaufte Tilesets) aus einem lokalen Ordner (`<Datenordner>/grafiken`, Unterordner = Gruppen) als Gegenstände setzen; Größe aus dem Dateinamen („Tisch_2x1.png“) oder der Bildgröße; bleiben auf dem Rechner, auf Wunsch im Komplett-Export
- [x] Layout über Bildkarten: Wände, Türen, Gegenstände und Licht auf eine hochgeladene Battlemap legen – Sicht, Licht, Deckung, Wege und Nebel gelten dann auch dort
- [x] Karte als Bild (PNG): Spieler- oder DM-Version, mit/ohne Raster, Bildschirm- oder Druckgröße (2,54 cm je Feld), einzelne oder alle Stockwerke; Bildkarten mit eingezeichnetem Raster
- [x] Stockwerke: gebaute Karten mit Ebenen darüber und darunter (Umriss und Treppen übernommen), Wechsel im Kartenbau und auf der Kampfkarte, Figuren je Ebene; Übergang zwischen den Ebenen ist Pflicht; Galerien (Luftraum, Geländer) mit Sicht, Abstand und Deckung über die Ebenen – auch in der Spieleransicht, wenn ein SC hinsieht
- [x] Kartenvorlagen: fertige Standardkarten zum Auswählen – „Aus Vorlage“ in der Kartenliste bzw. Reiter „Vorlage“ in der Schnellkarte, nach Kategorie oder per Suche; auch als Baustein im Kartenbau. 47 Vorlagen: Tavernen (Dorftaverne mit Obergeschoss und Keller, Gasthof mit Stall, Hafenkneipe), Läden (Gemischtwaren, Schmiede, Alchemist, Waffen, Magie, Lagerhaus), Siedlung (Marktplatz, Stadttor, Kapelle, Wachstube, Bauernhof, Herrenhaus mit Obergeschoss, Friedhof mit Gruft, Gasse), Höhlen (Unterschlupf, unterirdischer See, Abgrund, Spinnenhöhle, Mine, Lavahöhle), Dungeons (Krypta, Verlies, Tempelruine, Schatzkammer, Abwasserkanal), Befestigung (Wachturm mit 3 Ebenen, Thronsaal), besondere Orte (Schiff mit Laderaum, Hafen, Zauberturm mit 3 Ebenen, Arena, Bibliothek, Steinkreis, Zwergenhalle, Kaserne, Badehaus), Wildnis (Waldlichtung, Waldweg mit Hinterhalt, Fluss mit Furt, Banditenlager, Sumpf mit Hexenhütte, Bergpass, Ruine im Wald, Winterwald); mehrstöckige Vorlagen legen alle Stockwerke an (Plan: `docs/PLAN-KARTENVORLAGEN.md`)
- [x] Kartenbau (Phase C): Schnellkarten per Zufall (Taverne, Dungeon, Höhle, Wald, Feld, Dorf, Stadt, Burg mit Hof) aus Kartenliste, Kampfkarte und Szene; Bausteine (Ausschnitte speichern und einsetzen)
- [x] Kartenbau (Phase B): Regelwirkung auf der Kampfkarte – Weg mit schwierigem Gelände, Warnung bei Wand/Hindernis, Deckung, Türen per Klick, Gelände mitten im Kampf ändern (G)

## Kampfkarte (Battlemap)
Am Spieltisch eine Szene mit Battlemap aktivieren und mit **Alt+K** den Kampf beginnen – die App wechselt auf die **Kampfkarte** (`/kampf`, auch über die Seitenleiste). Die Karte der Szene ist schon eingestellt; oben lässt sie sich wechseln. Die Karte braucht ein Raster (Karten → Karte öffnen → „Feld (px)“).

- Figuren aus der Leiste „Nicht auf der Karte“ auf die Karte ziehen (Doppelklick: in die Mitte, „Alle platzieren“: alle auf einmal). Große Kreaturen belegen 2×2, riesige 3×3, gigantische 4×4 Felder – die Größe kommt aus dem NPC bzw. der Vorlage (SRD-Kreaturen bringen sie mit) und lässt sich an der Figur ändern.
- Ziehen rastet am Raster ein und zeigt die Strecke und die Bewegungsrate („6 / 9 m“). Regeln 2024: **jedes Feld 1,5 m, auch diagonal**.
- Die ausgewählte Figur zeigt den Abstand zum Mauszeiger (von Kante zu Kante).
- Rechts der Initiative-Tracker; ein Klick auf den Namen wählt die Figur auf der Karte. Am Zug ist, wer den farbigen Ring trägt.
- Der Ring um eine Figur zeigt die TP (nur für dich); blau = Spielercharakter, rot = NPC, gestrichelt = verborgen.
- **„Spielern zeigen“** schickt die Kampfkarte in die Spieleransicht (F9 / Präsentationsfenster), Bewegungen kommen live an. Die Spieler sehen keine TP-Zahlen und keine verborgenen Figuren; bei Gegnern steht höchstens „schwer verletzt“ (ab der Hälfte der TP). Unbekannte NPCs erscheinen als „Unbekannte Gestalt“ ohne Porträt.
- **Nebel** (Knopf in der Werkzeugleiste): an = Spieler sehen nur aufgedeckte Bereiche und die Gegner darin, ihre eigenen Charaktere immer. **Aufdecken** (N): Rechteck über die Felder ziehen; für dich ist der verdeckte Teil abgedunkelt. „Alles verdecken“ setzt den Nebel zurück.
- **Wirkungsbereiche** (B): Form wählen (Kegel, Kugel, Linie, Würfel, Zylinder), Größe in Metern, Farbe, optional Name und „nur für mich“. Klicken setzt den Ursprung (rastet auf Feldecken und -mitten), Ziehen dreht (15°-Schritte). Betroffene Figuren leuchten gelb, die Anzeige nennt ihre Zahl – betroffen ist, wer mit dem Mittelpunkt eines seiner Felder im Bereich steht. Bereiche bleiben liegen, bis du sie anklickst und mit Entf entfernst (mit Rückgängig). Spieler sehen sie mit, außer „nur für mich“.

| Kürzel | Wirkung |
|---|---|
| Alt+K | Spieltisch ↔ Kampfkarte (am Spieltisch ohne Kampf: Kampf beginnen) |
| Pfeiltasten | ausgewählte Figur ein Feld bewegen (Umschalt = 2 Felder) |
| Strg+Z | letzte Bewegung zurück |
| M | Lineal an/aus (oder mit der rechten Maustaste ziehen) |
| B | Wirkungsbereich platzieren |
| N | Nebel aufdecken (bei aktivem Nebel) |
| Entf | gewählten Wirkungsbereich entfernen |
| Esc | Ziehen/Lineal/Bereich abbrechen, Auswahl aufheben |
| Mausrad / Ziehen auf freier Fläche | zoomen / Karte verschieben |

## Kartenbau
Karten → **„Karte bauen“**: Name, Größe (Klein 15×12, Mittel 25×20, Groß 40×30 oder eigene bis 150×150 Felder) und Start-Untergrund wählen – der Editor öffnet sich (`/karten/<id>/bauen`). Eine gebaute Karte hat immer ein Raster (1 Feld = 1,5 m) und funktioniert überall wie eine hochgeladene Battlemap: Szene zuordnen, Kampfkarte, Spieleransicht, Nebel, Pins.

- **Werkzeuge** links: Auswahl (V), Pinsel (P, Größe mit `[` `]`), Fläche (R), Füllen (F), **Raum** (O – Rechteck ziehen = Boden + Wände rundum), Wand (W – von Rasterpunkt zu Rasterpunkt, gerade oder 45°), Tür (D – Klick auf eine Kante; erneut klicken schaltet weiter: offen, verschlossen, Geheimtür, Fenster, Fallgitter, Vorhang), Gegenstand (G, Q/E drehen), Text (T), Radierer (X).
- **21 Untergründe** (Steinplatten, Fliesen, Holzdielen, Teppich, Pflaster, Höhlenboden, Gras, hohes Gras, Waldboden, Erde, Feldweg, Sand, Schlamm, Schnee, Eis, flaches/tiefes Wasser, Lava, Abgrund …) und **40 Gegenstände** (Bäume, Felsen, Tische, Theke, Fässer, Kisten, Truhe, Säulen, Statuen, Altar, Sarkophag, Treppen, Falltür, Falle, Lagerfeuer, Zelt, Wagen, Brunnen, Boot …). Die Palette nennt die Regelwirkung (schwieriges Gelände, Deckung, nicht betretbar); auf der Kampfkarte ausgewertet wird sie ab Phase B.
- **Nur für dich:** verborgene Gegenstände (z. B. Falle), Notizen an Gegenständen, Beschriftungen „nur für mich“, verschlossene Türen und Geheimtüren. Die Spieleransicht bekommt die Karte serverseitig gefiltert – Geheimtüren als Wand, verschlossene Türen als Tür, mit Nebel nur aufgedeckte Felder.
- Automatisch gespeichert; Strg+Z / Strg+Y, Entf, Strg+D (verdoppeln), Größe ändern (Rand oben/links anfügen), „Kopieren“ (z. B. als Vorlage). Hat ein zweites Fenster inzwischen gespeichert, fragt der Editor, welcher Stand gelten soll.
- Auf der Kampfkarte führt „Bearbeiten“ direkt in den Kartenbau.

**Schnellkarte** (Kartenliste, Kampfkarte oder Szene → „Schnellkarte“): Art wählen – Gebäude/Taverne, Dungeon, Höhle, Wald, Feld/Weide, Dorf, Stadt, Burg mit Hof –, Größe (Klein/Mittel/Groß) und wie viele Hindernisse und Einrichtung. Die Vorschau zeigt das Ergebnis, **„Neu würfeln“ (R)** erzeugt eine andere Variante. Übernehmen legt eine normale gebaute Karte an: aus der Kampfkarte wird sie sofort die Karte des Kampfs (Figuren mit „Alle platzieren“ aufstellen – nicht betretbare Felder werden ausgelassen), aus der Szene die Karte der Szene. Dungeon und Höhle haben Nebel voreingestellt; Fallen, Schätze und Geheimtüren sind nur für dich sichtbar. Alle Generatoren prüfen, dass jedes begehbare Feld erreichbar ist (Türen gelten dabei als zu öffnen).

**Bausteine:** Im Editor mit **Ausschnitt (A)** ein Rechteck ziehen → kopieren (Strg+C), ausschneiden (Strg+X), leeren (Entf) oder **als Baustein speichern** (für alle Kampagnen oder nur diese). Mit **Baustein (B)** einsetzen: Zwischenablage (Strg+V), eigene Bausteine oder acht mitgelieferte (Lagerfeuer mit Zelten, Marktstand, Altarraum, Wachstube, Brunnenplatz, Kleiner Teich, Felsgruppe, Grabnische). Leere Felder eines Bausteins lassen den Untergrund stehen.

**Auf der Kampfkarte** (gebaute Karten):
- **Weg und Bewegung:** Beim Ziehen zeigt die Karte den günstigsten Weg und die echten Kosten – schwieriges Gelände (Geröll, Schlamm, Eis, flaches Wasser, hohes Gras, Büsche, Tische …) und Schwimmen kosten je Feld 1,5 m extra. Rot = mehr als die Bewegungsrate, „kein Weg (Wand)“ oder „nicht betretbar“. Ablegen ist trotzdem immer möglich (nur Warnung).
- **Deckung:** Figur auswählen und mit der Maus über ein Ziel fahren – angezeigt werden Abstand und Deckung (halbe +2, Dreiviertel +5, volle) durch Wände, Gegenstände und andere Kreaturen (Ecken-Methode; Kreaturen geben halbe Deckung).
- **Türen:** Mit der Maus auf eine Tür zeigen und klicken = öffnen/schließen; verschlossene Türen und Geheimtüren gehen auf. Strg+Z nimmt es zurück.
- **Gelände (G):** Hindernis setzen (Fels, Schutt, Kiste, Säule, Spinnennetz, Falle …), Untergrund malen (Geröll, Schlamm, Eis, Wasser, Abgrund, Lava …), Wand ziehen (z. B. für einen Steinwall-Zauber) oder entfernen. Wird sofort gespeichert und erscheint bei den Spielern.

Die Texturen und Gegenstandsgrafiken sind eigene Werke: Texturen erzeugt `tools/mapkit/generate_textures.py` (nahtlos, deterministisch: `uv run --with numpy --with pillow python tools/mapkit/generate_textures.py`), die Gegenstände sind SVG in `frontend/src/lib/mapkit/objectArt.ts`. Stil angelehnt an frei lizenzierte (CC0) Battlemap-Vorlagen, aber ohne deren Dateien.

## Zufallstabellen
Seitenleiste „Zufallstabellen“: eigene Tabellen pro Kampagne (Begegnungen, Namen, Beute, Wetter, Gerüchte, Sonstiges). Eine Zeile pro Eintrag, Gewicht vorne mit „3×“, „3x“ oder „3:“ (ohne Gewicht zählt ein Eintrag einfach), `#` am Zeilenanfang = Kommentar; Verweise wie `[[npc:…]]` funktionieren. Würfeln per Klick direkt in der Liste oder in der Tabelle; daneben stehen die Chancen in Prozent. „Als Schnellnotiz“ hängt das Ergebnis mit Uhrzeit an die Notizen der neuesten Sitzung. Tabellen sind durchsuchbar und reisen beim Kampagnen-Export mit.

## Rast
Im Sitzungsmodus oben: **Kurze Rast** setzt auf den Charakterbögen der Anwesenden Paktmagie und Ressourcen „kurze Rast“ zurück; Trefferwürfel geben die Spieler aus und du hakst sie am Bogen ab. **Lange Rast** (mit Rückfrage) füllt die TP aller anwesenden Charaktere auf, entfernt temporäre TP und setzt auf den Bögen Zauberplätze, Ressourcen und Trefferwürfel zurück; Erschöpfung sinkt um 1.

## Bereiche an Wänden
Auf gebauten Karten enden Wirkungsbereiche an Wänden, geschlossenen Türen, Fenstern und Fels – Figuren dahinter sind nicht betroffen, die Zeichnung spart die Felder aus.

## Sicht der SC
Auf gebauten Karten mit Nebel deckt „Sicht der SC“ automatisch auf, was die Spielercharaktere sehen – Wände, geschlossene Türen und große Hindernisse verdecken, offene Türen und Fenster nicht. Gesehenes bleibt aufgedeckt, die Spieleransicht wird serverseitig gefiltert.

## Angriffe und Zauber mit Zielen
Im Initiative-Tracker: ⚔ an der Zeile (oder Alt+A für den Teilnehmer am Zug) → Aktion wählen → Ziele markieren → W20-Werte eintragen. Die App zeigt „Treffer ab …“ bzw. „geschafft ab …“, rechnet Treffer, kritische Treffer, Vorteil/Nachteil, halben Schaden und Resistenzen und zieht die TP ab (mit Rückgängig). Du würfelst selbst und trägst nur die Augen ein – oder lässt die App würfeln. Auf der Kampfkarte wählst du Ziele per Klick auf die Figuren; Flächenzauber platzierst du als Bereich und alle Figuren darin werden Ziele. Abstand, Reichweite und Deckung stehen je Ziel dabei.

Zauber verbrauchen beim Anwenden einen Zauberplatz auf dem Charakterbogen (höherer Platz = hochgestuft, Schaden aus der Zauberkarte), Konzentration wird gesetzt; NPC-Fähigkeiten mit „x/Tag“ oder „Aufladung“ zählen je Kampf mit. Zustände mit Dauer („bis zum Ende deines nächsten Zugs“, „1 Minute“) laufen beim Zugwechsel von selbst ab; wiederholte Rettungswürfe fragt die App am Ende des Zugs ab, und endet die Konzentration, enden auch die Wirkungen des Zaubers. NPCs wirken ihre Zauber aus „Zauberwirken“ direkt als Aktionen (mit SG aus dem Stat-Block, „x-mal täglich“ bzw. Zauberplätzen). Auf gebauten Karten gibt es Umgebungslicht (hell/dämmrig/dunkel), Lichtquellen, getragenes Licht und Dunkelsicht für die Sicht der SC. Beim Überfahren eines Zaubers im Aktionsfeld steht seine Beschreibung da. Kettenblitz springt vom ersten Ziel von selbst auf bis zu drei weitere im Umkreis von 9 m (abwählbar). Flächenzauber zielst du direkt auf der Kampfkarte: Der Bereich folgt der Maus (mit Reichweitenkreis), ein Klick setzt ihn, und alle darin werden Ziele. Zustände aus dem Zauber- oder Fähigkeitstext (vergiftet, liegend, gepackt …) schlägt die App je Ziel vor und setzt sie beim Anwenden. Gilt ein Zustand nur bis zu einer Größe („höchstens Groß“), schlägt die App ihn bei zu großen Zielen nicht vor und weist darauf hin. Über Stockwerke hinweg zählt der Abstand die Höhe mit (ein Stockwerk = 3 m), und ohne Blick durch eine Öffnung ist kein Angriff möglich. Löst ein Treffer einen weiteren Rettungswurf aus („Konstitutionsrettungswurf: SG 10. Misserfolg: … gelähmt“), fragt die App ihn je getroffenem Ziel ab und setzt den Zustand nur bei Misserfolg – mit der Dauer aus dem Text; Schaden aus dem Misserfolg (bei Erfolg ggf. halb) rechnet sie mit. Mehrfachangriffe von NPCs laufen als eine Aktion mit einer Zeile je Angriff (Ziel und Angriff je Zeile wählbar). Magisches Geschoss, Sengender Strahl und Schaurigen Strahl verteilst du Pfeil für Pfeil bzw. Strahl für Strahl auf die Ziele, jeder mit eigenem Wurf.

## Resistenzen bei NPCs und Vorlagen
Im Stat-Block von NPCs und Vorlagen wählst du Resistenzen, Immunitäten und Anfälligkeiten per Klick auf die Schadensart (ein NPC erbt sie von seiner Vorlage, kursiv angezeigt). SRD-Kreaturen und Monster aus der Bibliothek bringen sie beim Übernehmen mit. Die Kampfaktionen rechnen damit automatisch.

## Charakterbogen
Jeder Spielercharakter kann einen vollen Bogen nach Regeln 2024 bekommen (Reiter „Charakterbogen“): Attribute, Rettungswürfe und Fertigkeiten mit Übung/Expertise, RK aus Rüstung/Schild/Formel, TP und Trefferwürfel, Waffen und Zauber (aus dem SRD übernehmbar, Angriff/SG/Schaden berechnet), Zauberplätze, Paktmagie, Ressourcen, Resistenzen, Ausrüstung, Geld und Merkmale. RK, Initiative, Rettungswürfe, Fertigkeiten und passive Werte werden daraus berechnet und landen in den bisherigen Feldern – Tracker, Kampfkarte und Rast nutzen sie wie bisher.

## Kampfregeln im Initiative-Tracker (Regeln 2024)
- **Konzentration:** Bekommt eine Figur mit dem Zustand „Konzentration“ Schaden, erscheint oben im Tracker „SG … Konstitutions-Rettungswurf“ (10 oder halber Schaden, höchstens 30) mit „gehalten“/„verloren“ – „verloren“ entfernt den Zustand.
- **Todesrettungswürfe:** Ein SC auf 0 TP bekommt drei Erfolgs- und drei Fehlschlag-Punkte (anklickbar) und einen W20-Knopf (1 = zwei Fehlschläge, ab 10 Erfolg, 20 = wieder 1 TP). Schaden bei 0 TP zählt als Fehlschlag; bleibt nach 0 TP noch Schaden in Höhe des TP-Maximums übrig, ist der Charakter sofort tot. Heilung setzt die Zähler zurück. Spieler sehen nur „bewusstlos“.
- **Legendäre Aktionen:** NPCs mit Aktionen der Art „Legendär“ bekommen drei Einsätze zum Abhaken; zu Beginn ihres Zugs sind sie wieder voll.
- **Reaktion:** Blitz-Symbol in jeder Zeile – anklicken, wenn genutzt; kommt zu Beginn des eigenen Zugs zurück.

## Würfeln
**Alt+W** (oder Seitenleiste „Würfeln“) öffnet das Würfelfeld unten rechts; es bleibt offen, während du weiterarbeitest.
- Ausdrücke wie `2W6+3`, `1d20+5`, `4W6kh3` (die höchsten 3 behalten), `2W20kl1`; W und d gehen beide. Schnellknöpfe W4 … W100.
- Vorteil/Nachteil gilt für den ersten W20 eines Wurfs – auch für Angriffe aus dem Stat-Block.
- Im **Stat-Block** (NPC, Szene, Spieltisch, Kampfkarte) sind Angriffsbonus und Schaden anklickbar: der Bonus würfelt Angriff und Schaden (natürliche 20 = kritisch, Schadenswürfel doppelt; natürliche 1 = kein Schaden), der Schadenstext nur den Schaden.
- Auf der Kampfkarte lässt sich ein Schadenswurf im Verlauf direkt auf eine Figur anwenden („Schaden anwenden auf …“).
- Der Verlauf (letzte 30 Würfe) bleibt im Browser gespeichert. Gewürfelt wird mit dem Zufallsgenerator des Browsers (`crypto.getRandomValues`).

## Stimmungsmusik
Hintergrundmusik nach Stimmung (Kampf, Taverne, Dungeon, Wildnis …) – komplett offline aus einem Ordner auf deinem Rechner. **Die exe enthält keine Musik** (bleibt klein); du legst deine eigenen Tracks hinein.

**Musik hinzufügen**
1. Seitenleiste → **Musik** → **Ordner öffnen**. Standardordner: `%APPDATA%\DM-Assistent\musik` mit den Unterordnern `Kampf`, `Bosskampf`, `Taverne`, `Stadt`, `Wildnis`, `Dungeon`, `Spannung`, `Rast`.
2. Musikdateien (MP3, OGG, Opus, M4A, WAV, FLAC) in den passenden Unterordner kopieren – Unterordner darin sind erlaubt. **Jeder weitere Unterordner wird eine eigene Stimmung** (z. B. `Meer`, `Feywild`).
3. Im Musik-Feld **Neu einlesen** klicken.

Musik liegt woanders (z. B. `D:\Musik\DnD`)? → **Ordner ändern…** und den Pfad eintragen (leer = wieder Standardordner). Auch dort gilt: Unterordner = Stimmungen.

**Bedienen:** Stimmung anklicken → die Musik blendet weich über (Dauer einstellbar, 0–10 s), Titel einer Stimmung laufen gemischt hintereinander. In einer Szene lässt sich unter **Stimmungsmusik** eine Stimmung hinterlegen; wird die Szene im Sitzungsmodus aktiv, wechselt die Musik automatisch (abschaltbar: „Szenen wechseln die Musik“). Der Sitzungsmodus hat zusätzlich eine kompakte Musikleiste.

| Kürzel | Wirkung |
|---|---|
| `Alt+M` | Start / Pause (ohne laufenden Titel: zuletzt gewählte Stimmung) |
| `Alt+1` … `Alt+9` | Stimmung 1–9 (Reihenfolge wie im Musik-Feld, leere Ordner zählen nicht) |
| `Alt+0` | Musik ausblenden |
| `Alt+.` | nächster Titel |
| `Alt+↑` / `Alt+↓` | lauter / leiser |

Die Kürzel wirken überall, auch in der Spieleransicht (F9). Das Präsentationsfenster spielt keine Musik – sie kommt aus dem DM-Fenster.

**Lizenzen:** Verwende nur Musik, die du nutzen darfst – z. B. CC0/gemeinfreie Stücke (auf OpenGameArt.org oder Freesound.org nach Lizenz „CC0“ filtern) oder Musik, die du gekauft hast. Lege die Lizenz am besten als Textdatei neben die Tracks; CC-BY-Stücke nur mit Namensnennung verwenden. Mitgeliefert wird bewusst nichts, damit Lizenzlage und exe-Größe sauber bleiben.

## Vorlagen für NPCs und Monster
Unter **Vorlagen** legst du Stat-Blöcke einmal an (z. B. „Wache“, „Banditenhauptmann“). Vorlagen sind **zentral** und gelten in allen Kampagnen – selbst, aus einer Kreatur im Regelwerk („Als Vorlage“ an der Kreaturenkarte) oder aus einem bestehenden NPC („Als Vorlage speichern“).

- **Anwenden:** In der NPC-Liste eine Vorlage aus der rechten Leiste auf einen NPC ziehen, im Stat-Block eines NPCs „Vorlage wählen“ (sucht auch in Bibliothek und Regelwerk und übernimmt einen Treffer direkt als Vorlage) oder in einer Szene auf „Beteiligte & Gegner“ ziehen (legt einen neuen Gegner an).
- **Anpassen:** Der NPC erbt alle Werte (kursiv dargestellt). Änderst du ein Feld, gilt der Wert nur für diesen NPC; ↺ setzt ihn auf die Vorlage zurück. Änderungen an der Vorlage wirken auf alle verknüpften NPCs. „Lösen“ übernimmt die Werte fest.
- **Zustand im Encounter:** Je Gegnergruppe einer Szene lässt sich ein Zustand wählen – Angeschlagen (¾ TP), Verletzt (½), Schwer verletzt (¼), Gestärkt (+25 %), Elite (+50 %). Der Kampf startet mit den angepassten TP; die angezeigte Schwierigkeit bleibt die offizielle nach HG. Mit „Einzeln“ bekommt jeder Gegner der Gruppe seinen eigenen TP-Zustand und eigene Zustände zu Kampfbeginn.

### Monster-Bibliothek (eigene Sammlung, für alle Kampagnen)
Eigene Monster liegen als **JSON-Dateien in einem Ordner auf deinem Rechner** – nie in der Datenbank, nie im Repo, nie online. Standard: `%APPDATA%\DM-Assistent\monster\` (beim ersten Öffnen mit `LIESMICH.txt` und Beispieldatei angelegt), unter **Vorlagen → Bibliothek → „Ordner wählen“** änderbar, z. B. auf OneDrive.

- Unterordner sind erlaubt; eine Datei enthält ein Monster, eine Liste `[…]` oder `{"monsters": […]}`.
- Felder wie bei den Vorlagen (nur `name` ist Pflicht): `creature_type`, `size`, `ac`, `hp_max`, `speed`, `str` … `cha`, `challenge`, `key_bonuses`, `notes`, `actions` (`kind`, `name`, `to_hit`, `damage`, `save_dc`, `save_ability`, `description`). Deutsche Kurzformen gehen auch (`rk`, `tp`, `hg`, `stä`/`ges`/`kon`/`int`/`wei`/`cha`, `größe: mittelgroß`, `art: angriff` …).
- **„Neu einlesen“** nach Änderungen. Fehlerhafte Einträge werden mit Datei und Grund angezeigt und übersprungen.
- **„Als Vorlage“** kopiert ein Monster in die aktuelle Kampagne, **„Als Gegner“** legt zusätzlich einen Gegnertyp an. Die Kopie merkt sich ihre Herkunft; Änderungen an der Datei wirken danach nicht zurück, Kampagnen-Export und Backups bleiben vollständig.
- **Familien-Format:** Eine Datei kann eine ganze Monsterfamilie enthalten (`{"family": …, "monsters": [...]}`) – mit Fließtext, Würfeltabellen, Zitaten, Kästen, Hort-Abschnitt, Habitat/Schätzen, Quelle mit Seite und Bild. Monster haben zusätzlich Initiative, Trefferwürfel, Rettungswürfe, Fertigkeiten, Resistenzen/Immunitäten, Sinne, Sprachen, EP, Merkmale und legendäre Aktionen. Alles optional; der Stat-Block zeigt, was da ist. Vollständige Feldliste in der `LIESMICH.txt` im Monster-Ordner.
- **Bilder** (WebP/PNG/JPG neben der JSON) erscheinen in der Bibliothek und werden beim Kopieren zum Porträt der Vorlage – und damit auch von daraus angelegten NPCs.
- **Gegner hinzufügen ohne Umweg:** Das Suchfeld unter „Beteiligte & Gegner“ (Szene) und „Teilnehmer hinzufügen“ (Initiative-Tracker) durchsucht NPCs/Gegnertypen der Kampagne, Vorlagen, die Monster-Bibliothek und die SRD-Kreaturen gleichzeitig. Was noch nicht in der Kampagne ist, wird beim Auswählen automatisch als Vorlage und Gegnertyp angelegt (ein vorhandener Gegnertyp wird wiederverwendet). Pfeiltasten + Enter; im Tracker ohne Treffer: freier Name ohne Werte.
- **Finden:** Filter nach Typ, Größe, Habitat und HG-Spanne, Sortierung nach Name (Familien gruppiert), HG oder Typ; außerdem Treffer in **Strg+K** (Gruppe „Bibliothek“).

```json
{ "name": "Moorzombie", "typ": "Mittelgroßer Untoter", "größe": "mittelgroß", "rk": 8, "tp": 22,
  "bewegung": "6 m", "stä": 13, "ges": 6, "kon": 16, "int": 3, "wei": 6, "cha": 5, "hg": "1/4",
  "aktionen": [{ "art": "angriff", "name": "Hieb", "treffer": 3, "schaden": "1W6 + 1 Wucht" }] }
```

## Design & Schriften
Zwei Themen, umschaltbar unten in der Seitenleiste: **„Taverne“** (dunkel, Standard) und **„Pergament“** (hell). Holzrahmen für Seitenleiste, Tab-Leiste und Dialogköpfe, Messing als Akzentfarbe. Farben stehen als Tokens in `frontend/src/index.css`; `cd frontend && pnpm check:contrast` prüft sie gegen WCAG AA (läuft auch in `pnpm test`). Screenshots: `docs/screenshots/holz-design/`.

Schriften (lokal gebündelt über `@fontsource`, keine Web-Fonts):
- [Cinzel](https://github.com/NDISCOVER/Cinzel-Font) – Copyright 2020 The Cinzel Project Authors, SIL Open Font License 1.1
- [Alegreya](https://github.com/huertatipografica/Alegreya) – Copyright 2011 The Alegreya Project Authors, SIL Open Font License 1.1

Die Holzmaserung (`frontend/src/assets/wood-grain-*.svg`) ist ein eigener SVG-Rauschfilter ohne fremdes Bildmaterial.

## Regeldaten & Lizenz
Das Regelwerk (Modul „Regeln“, `Alt+R`) stammt aus dem Repo [dand-rule-assistant](https://github.com/DaFreddyy/dand-rule-assistant) und wird mit `cd frontend && pnpm sync:rules <pfad-zum-regel-repo>` aktualisiert. Quellen und Bereinigungen: `frontend/src/rules/srd/QUELLEN.md`.

Dieses Werk enthält Material aus dem Systemreferenzdokument 5.2.1 („SRD 5.2.1“) von Wizards of the Coast LLC, verfügbar unter https://www.dndbeyond.com/srd. Das SRD 5.2.1 ist lizenziert gemäß Creative Commons Namensnennung 4.0 International Public License (verfügbar unter https://creativecommons.org/licenses/by/4.0/legalcode.de).
