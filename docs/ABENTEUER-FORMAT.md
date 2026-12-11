# Abenteuer-Format (Blueprint)

Mit diesem Format legst du **ein ganzes Abenteuer per Datei** in einer Kampagne an: Abenteuer mit Aufhängern, Fraktionen, Orte und Räume mit Vorlesetexten, NSC mit Dialogen und Werten, Karten aus den Kartenvorlagen, Szenen mit Gegnern und Verzweigungen, Quests, Handouts und Zufallstabellen.

- **Datei:** JSON (UTF-8), Endung `.json`. Formatkennung `"format": "dm-assistent/abenteuer"`, `"version": 1`.
- **Import:** Abenteuer → „Importieren“ → Datei wählen. Die App macht zuerst einen **Probelauf** und zeigt, was entsteht, und welche Hinweise es gibt. Erst „Importieren“ speichert – alles oder nichts.
- **Maschinenlesbar:** JSON-Schema in `docs/abenteuer-format.schema.json`, vollständiges Beispiel in `docs/beispiel-abenteuer.json` (beides auch im Import-Dialog herunterladbar).

## 1. Ein Abenteuer von Claude (oder einer anderen KI) entwerfen lassen

Gib der KI diese Datei (ABENTEUER-FORMAT.md) und am besten das Beispiel mit und schreibe dazu etwa:

> Entwirf ein Abenteuer für den DM-Assistenten im Format aus ABENTEUER-FORMAT.md (Beispiel: beispiel-abenteuer.json).
> Thema: … · Gruppe: 4 Charaktere, Stufe 3 · Länge: ein Spielabend · Ton: düster mit etwas Humor.
> Mit Raumbeschreibungen als Vorlesetext, 2–3 Dialogsituationen je wichtigem NSC, Gegnern mit Werten (Regeln 2024),
> passenden Kartenvorlagen und Szenen mit Verzweigungen. Gib nur das JSON aus, ohne Kommentare.

Tipps:
- Lass die KI für Gegner nach Möglichkeit `creature` mit dem Namen einer Kreatur aus dem SRD 5.2.1 setzen (z. B. „Goblin-Krieger“, „Skelett“, „Wolf“, englisch geht auch) – die App übernimmt deren Werte und Aktionen. Eigene Werte in der Datei haben Vorrang.
- Karten am einfachsten über `template` (Liste in §5). Eigene Layouts sind möglich, aber aufwendig.
- Zu lange Dateien teilt man besser in mehrere Abenteuer.
- Nur eigene Inhalte verwenden – keine Texte aus Büchern abschreiben.

## 1b. Export aus der App

Jedes Abenteuer lässt sich in der App über „Exportieren“ in genau diesem Format speichern (seit 0.71.0). Das eignet sich als Vorlage für neue Dateien und zum Übertragen in andere Kampagnen. Schlüssel werden dabei aus den Namen gebildet (`greta`, `burg-in-den-grenzlanden`, bei Gleichstand `-2`), Werte stehen direkt in der Datei statt über `creature`, und gebaute Karten kommen mit `cols`/`rows`/`data` statt `template`. Bilder sind nicht enthalten.

## 2. Grundregeln

- **Schlüssel (`key`):** Jeder Eintrag, auf den etwas verweist, hat einen eigenen Schlüssel: Kleinbuchstaben, Ziffern, `-` und `_`, beginnt mit Buchstabe/Ziffer, höchstens 60 Zeichen (z. B. `schwester-ilka`). Je Art eindeutig.
- **Verweise** (z. B. `"faction": "glockenorden"`, `"npc": "skelett"`) nennen den Schlüssel aus der Datei. Gibt es ihn dort nicht, sucht die App in der Kampagne einen Eintrag mit **genau diesem Namen** (Groß-/Kleinschreibung egal) – so lassen sich vorhandene NSC oder Orte einbinden. Nicht gefunden → Hinweis, der Verweis entfällt.
- **Texte** sind einfacher Text mit Hervorhebungen: fett `**…**`, kursiv `_…_`, Listenzeilen `- …` (mehr Markdown wie Überschriften oder Tabellen zeigt die App nicht an). Verweise im Text: `[[npc:schlüssel|Anzeige]]`, ebenso `location`, `faction`, `scene`, `quest`, `handout`, `map`, `random_table`; das Abenteuer selbst heißt `[[adventure:abenteuer|…]]`. Regelbegriffe wie gewohnt `[[regel:slug]]`.
- **Unbekannte Felder** stoppen den Import nicht, sie erscheinen als Hinweis („Unbekanntes Feld … – ignoriert“).
- **Fehler** (falsches Format, doppelter Schlüssel, ungültige Werte) brechen ab, es wird nichts angelegt.
- Nicht im Format: Bilder/Porträts, Spielercharaktere, Sitzungen, Bildkarten. Die lassen sich danach in der App ergänzen.

## 3. Aufbau

```json
{
  "format": "dm-assistent/abenteuer",
  "version": 1,
  "adventure": { … },
  "factions": [ … ],
  "locations": [ … ],
  "npcs": [ … ],
  "maps": [ … ],
  "scenes": [ … ],
  "quests": [ … ],
  "handouts": [ … ],
  "random_tables": [ … ]
}
```

Nur `adventure.title` ist Pflicht, alle Listen dürfen fehlen. Die Reihenfolge der Einträge ist egal (Szenen werden in Dateireihenfolge sortiert).

## 4. Felder

### adventure

| Feld | Bedeutung |
|---|---|
| `title` **Pflicht** | Titel |
| `summary` | Worum geht es? |
| `main_goal` | Ziel der Gruppe |
| `possible_outcomes` | Mögliche Ausgänge |
| `dm_notes` | Notizen nur für den DM |
| `status` | `planned` (Standard), `running`, `finished`, `abandoned` |
| `hooks` | Liste von Aufhängern (Text) |
| `factions` | `[{ "faction": "schlüssel", "role": "Auftraggeber" }]` |

### factions

| Feld | Bedeutung |
|---|---|
| `key`, `name` **Pflicht** | |
| `description`, `goals`, `secrets` | Text (`secrets` nur DM) |
| `known_to_players` | `true`/`false` (Standard `false`) |

### locations – Orte und Räume

Räume eines Dungeons oder Gebäudes sind eigene Orte mit `"type": "room"` und `"parent"` auf den Dungeon bzw. das Gebäude. Die **Raumbeschreibung zum Vorlesen** gehört in `read_aloud`.

| Feld | Bedeutung |
|---|---|
| `key`, `name` **Pflicht** | |
| `type` | `world`, `region`, `city`, `area`, `building`, `dungeon`, `room`, `other` (Standard) |
| `parent` | Schlüssel des übergeordneten Orts |
| `read_aloud` | Vorlesetext / Raumbeschreibung |
| `visible_details` | Was man auf den zweiten Blick sieht |
| `dm_notes` | Nur DM |
| `secrets` | `[{ "description": "…", "skill": "perception", "dc": 14 }]` – Geheimnisse mit Probe |
| `npcs` | NSC, die man hier antrifft (Wache, Ladenbesitzerin, Wirtin …), siehe unten |
| `known_to_players` | Standard `false` |

**Wer hier anzutreffen ist** (`locations[].npcs`) – so taucht die Wache am Tor oder die Ladenbesitzerin bei jeder Szene an diesem Ort (und in den Räumen darunter) im Sitzungsmodus auf:

```json
{ "npc": "stadtwache", "role": "Torwache", "count": 2, "when": "tagsüber",
  "player_description": "Zwei Wachen mit Hellebarden mustern jeden Wagen.",
  "dialogues": [{ "situation": "Zoll", "lines": ["Zwei Kupfer pro Rad, Freundchen."] }] }
```

| Feld | Bedeutung |
|---|---|
| `npc` **Pflicht** | Schlüssel des NSC (auch ein Gegnertyp wie „Stadtwache“, der an mehreren Orten steht) |
| `role` | Rolle an diesem Ort, z. B. „Torwache“, „Ladenbesitzerin“ |
| `count` | Anzahl (Standard 1) |
| `when` | Wann man ihn antrifft, z. B. „tagsüber“, „nachts“, „immer“ |
| `player_description` | Was die Spieler hier sehen – lässt sich mit dem Porträt in der Spieleransicht zeigen |
| `dialogue`, `dialogues` | Dialog-Optionen an diesem Ort (wie bei `npcs`) |

Fertigkeiten (`skill`): acrobatics, arcana, athletics, performance, intimidation, sleight_of_hand, history, medicine, stealth, animal_handling, insight, investigation, nature, religion, deception, survival, persuasion, perception.

### npcs – NSC und Gegnertypen

| Feld | Bedeutung |
|---|---|
| `key`, `name` **Pflicht** | |
| `title` | z. B. „Hüterin der Kapelle“ |
| `faction`, `home_location`, `current_location` | Schlüssel (`home_location` wird beim Import ein Eintrag „wohnt hier“ am Ort, wenn der Ort den NPC nicht schon unter `npcs` führt) |
| `status` | `alive` (Standard), `missing`, `dead`, `unknown` |
| `is_generic` | `true` = Gegnertyp, der mehrfach vorkommt (Wolf, Skelett) |
| `appearance`, `voice`, `motivation`, `backstory` | Rollenspiel |
| `secrets`, `dm_notes` | Nur DM |
| `dialogue` | Dialoge als freier Markdown-Text |
| `dialogues` | Strukturiert: `[{ "situation": "Begrüßung", "note": "lügt", "lines": ["…", "…"] }]` – wird zu Markdown und an `dialogue` angehängt |
| `known_to_players`, `public_name`, `public_description` | Was die Spieler sehen dürfen |
| `creature` | Kreatur aus dem Regelwerk als Grundlage der Werte (z. B. „Skelett“) |
| `ac`, `hp_max`, `speed` („9 m“), `size` | Werte; `size`: `tiny`, `small`, `medium`, `large`, `huge`, `gargantuan` |
| `str_score` … `cha_score` | Attributswerte 1–30 |
| `challenge` | Herausforderungsgrad, z. B. „1/4“, „2“ |
| `key_bonuses` | Rettungswürfe, Fertigkeiten, Sinne, Sprachen als Text |
| `damage_resistances`, `damage_immunities`, `damage_vulnerabilities` | Listen aus `acid`, `bludgeoning`, `cold`, `fire`, `force`, `lightning`, `necrotic`, `piercing`, `poison`, `psychic`, `radiant`, `slashing`, `thunder` |
| `actions` | siehe unten |

**Aktionen** (`actions`):

```json
{ "kind": "attack", "name": "Krummsäbel", "to_hit": 4, "damage": "5 (1W6+2) Hiebschaden" }
{ "kind": "ability", "name": "Feuerodem (Aufladung 5–6)", "save_dc": 12, "save_ability": "GES", "description": "14 (4W6) Feuerschaden, bei Erfolg die Hälfte." }
```

- `kind`: `attack`, `ability`, `reaction`, `bonus`, `legendary`.
- `save_ability`: STÄ/GES/KON/INT/WEI/CHA (oder str/dex/con/int/wis/cha).
- Schaden im Stil „5 (1W6+2) Hiebschaden“ – die App würfelt daraus. Zustände im Text („hat den Zustand Liegend“, „wird gepackt (Flucht-SG 13)“) und Größenbedingungen („Wenn das Ziel eine Kreatur von höchstens großer Größe ist …“) erkennt das Aktionsfeld; ebenso den Rettungswurf nach Treffer („Konstitutionsrettungswurf: SG 12. Misserfolg: …“).

### maps – Karten

| Feld | Bedeutung |
|---|---|
| `key`, `name` **Pflicht** | |
| `location` | Schlüssel des Orts |
| `template` | Kartenvorlage (Liste unten) – mehrstöckige Vorlagen legen alle Stockwerke an |
| `fog` | Nebel: Spieler sehen nur Aufgedecktes (Standard `true`) |
| `cols`, `rows`, `data`, `floors` | Eigenes Layout statt Vorlage (Format wie die App-interne Karte, siehe JSON-Schema) |

### scenes – Szenen

| Feld | Bedeutung |
|---|---|
| `key`, `title` **Pflicht** | |
| `type` | `combat` (Standard), `social`, `exploration`, `mixed` |
| `location`, `map` | Schlüssel |
| `description` | Beschreibung / Vorlesetext |
| `tactics` | Taktik der Gegner und Ablauf (nur DM) |
| `music_mood` | Name des Musik-Unterordners (Stimmung) |
| `participants` | Beteiligte, siehe unten |
| `branches` | `[{ "condition": "Wenn die Gruppe …", "to": "szenen-schlüssel" }]` – `condition` ist Pflicht, `to` darf fehlen (offenes Ende) |
| `rewards` | `[{ "name": "…", "description": "…", "value_gp": 25 }]` |

**Beteiligte** (`participants`):

```json
{ "npc": "skelett", "role": "enemy", "count": 3, "hp_percent": 100,
  "members": [ { "hp_percent": 150 }, { "hp_percent": 50, "conditions": ["srd521:condition/prone"] } ] }
```

- `role`: `enemy` (Standard), `ally`, `neutral`, `quest_giver`.
- `hp_percent`: TP zu Kampfbeginn für die ganze Gruppe (100 = voll, 50 = „Verletzt“, 150 = „Elite“; 10–300).
- `members`: optional je Gegner (1., 2., …) eigener `hp_percent` und Zustände; fehlende Einträge nehmen den Gruppenwert.
- Zustände: `srd521:condition/` + `blinded`, `charmed`, `deafened`, `frightened`, `grappled`, `incapacitated`, `invisible`, `paralyzed`, `petrified`, `poisoned`, `prone`, `restrained`, `stunned`, `unconscious`.

### quests

| Feld | Bedeutung |
|---|---|
| `title` **Pflicht**, `key` optional | |
| `type` | `main`, `side` (Standard), `personal` |
| `giver`, `location` | Schlüssel (NSC, Ort) |
| `description`, `dm_notes` | Nur DM |
| `player_description` | So kennen die Spieler die Quest |
| `rewards` | wie bei Szenen |

### handouts

`{ "title": "…", "text": "Was die Spieler lesen", "dm_notes": "…" }` – `key` optional.

### random_tables – Zufallstabellen

`{ "key": "geruechte", "name": "Gerüchte", "category": "rumors", "entries": ["…", "2x …"], "notes": "…" }`
- `category`: `names`, `encounters`, `loot`, `weather`, `rumors`, `other`.
- `entries`: je Eintrag ein Text; „3x Text“ = dreifaches Gewicht.

## 5. Kartenvorlagen (`maps[].template`)

| Schlüssel | Name | Inhalt | weitere Stockwerke |
|---|---|---|---|
| `tavern_village` | Dorftaverne | Schankraum mit Theke und Kamin, Küche, Lager, Hof und Straße | OG 1, UG 1 |
| `inn_stable` | Gasthof mit Stall | Gaststube, Küche, Vorratsraum, Stall mit Boxen, Hof mit Wagen, Landstraße | OG 1 |
| `harbor_tavern` | Hafenkneipe | Enger Schankraum, Hinterzimmer fürs Glücksspiel, Lager, Kai mit Steg und Boot | – |
| `shop_general` | Gemischtwarenladen | Verkaufsraum mit Theke und Regalen, Lager, Wohnstube, Straße | – |
| `shop_smithy` | Schmiede | Werkstatt mit Esse und Amboss, Verkaufsraum, Hof mit Tränke, Straße | – |
| `shop_alchemist` | Alchemist und Kräuterladen | Laden mit Regalen und Vitrine, Labor mit Kessel, Kräutergarten | – |
| `shop_arms` | Waffen- und Rüstungsladen | Auslagen, Waffen- und Rüstungsständer, gesicherte Waffenkammer, Kontor | – |
| `shop_magic` | Magieladen | Vitrinen und Bücher, Hinterzimmer, geheimes Ritualzimmer mit Zauberkreis | – |
| `warehouse` | Lagerhaus am Kai | Halle mit Kistenreihen (viel Deckung), Büro, Ladetor, Kai und Wasser | – |
| `market_square` | Marktplatz | Platz mit Brunnen und Marktständen, Häuserfronten ringsum, Gassen | – |
| `town_gate` | Stadttor | Stadtmauer mit Fallgitter, Wachstube, Straße davor und dahinter | – |
| `temple_small` | Kapelle | Kirchenschiff mit Bänken und Altar, Sakristei, kleiner Friedhof | – |
| `guardhouse` | Wachstube mit Zellen | Wachraum, drei Zellen mit Gittern, Gang, Hauptmannsstube, Straße | – |
| `farmstead` | Bauernhof | Wohnhaus, Scheune mit Heu, Acker, Pferch, Brunnen | – |
| `manor` | Herrenhaus | Halle, Speisesaal, Bibliothek, Küche, Arbeitszimmer, Garten; Obergeschoss mit Gemächern | OG 1 |
| `graveyard` | Friedhof mit Gruft | Grabreihen, tote Bäume, Mauer, Mausoleum mit Treppe zur Gruft (UG) | UG 1 |
| `alley` | Gasse und Hinterhof | Enge Gasse zwischen Häusern, Kisten als Deckung, Hinterhof – für Hinterhalte | – |
| `cave_small` | Kleine Höhle (Unterschlupf) | Drei Kammern, Lagerfeuer, Schlafplatz, Wasserstelle, enger Eingang | – |
| `cave_lake` | Höhle mit unterirdischem See | Große Grotte mit See und Insel, Stalagmiten, Pilze, Bootssteg | – |
| `cave_chasm` | Tropfsteinhöhle mit Abgrund | Abgrund mit schmaler Brücke, Tropfsteine, Geröll, zweiter Ausgang | – |
| `cave_spider` | Spinnenhöhle | Netze als schwieriges Gelände, Kokons, Knochen, enge Gänge, Brutkammer | – |
| `mine` | Verlassene Mine | Stollen mit Stützpfeilern, Loren, Schutt, Förderschacht mit Leiter, Abbaukammer | – |
| `cave_lava` | Lavahöhle | Lavaflüsse mit Felsinseln, glühende Spalten, Hitze – Feuerwesen | – |
| `crypt` | Krypta | Eingangshalle, Grabhalle mit Sarkophagen, Altarraum, Geheimkammer | – |
| `prison` | Verlies | Wachraum, Zellenblock mit Gittern, Folterkammer, Schlafraum der Wachen | – |
| `temple_ruin` | Tempelruine | Eingestürzte Säulenhalle im Grünen, Statuen, Altar, verborgener Opferschatz | – |
| `treasure_vault` | Schatzkammer mit Fallen | Vorraum, Fallengang, verschlossene Kammer mit Truhen und Wächterstatuen | – |
| `sewer` | Abwasserkanal | Kanäle mit Stegen, Gitter, Leitern nach oben, Schmugglerversteck | – |
| `watchtower` | Wachturm | Turm über drei Ebenen mit Palisade, Wachstube, Schlafraum, Plattform mit Signalfeuer | OG 2, OG 1 |
| `throne_room` | Thronsaal | Säulenhalle mit Thron auf dem Podest, Teppich, Kohlebecken, Seitentüren | – |
| `ship_deck` | Schiff (Deck) | Segelschiff am Steg: Masten, Kanonen, Steuerrad, Kajüte; Laderaum darunter | UG 1 |
| `harbor` | Hafen mit Piers | Kaimauer, drei Stege mit Booten, Lagerschuppen, Kisten und Fässer | – |
| `wizard_tower` | Zauberturm | Runder Turm über drei Ebenen: Bibliothek, Labor, Observatorium mit Teleskop | OG 2, OG 1 |
| `arena` | Arena | Sandfläche mit Mauer, Tore mit Fallgittern, Tribünen, Ehrenloge, Kämpferzellen | – |
| `library` | Bibliothek | Regalreihen (Sichtschutz), Lesetische, verbotene Abteilung, Bibliothekarsstube | – |
| `stone_circle` | Steinkreis | Menhire im Kreis um einen Opferstein, Zauberkreis, heilige Bäume, Quelle | – |
| `dwarf_hall` | Zwergenhalle | Säulenhalle im Fels, Lavarinne mit Brücke, Thron, Esse, großes Tor | – |
| `barracks` | Kaserne | Schlafsaal, Waffenkammer, Speisesaal, Übungsplatz mit Puppen | – |
| `bathhouse` | Badehaus | Säulenhalle mit Becken, Umkleiden, Dampfraum | – |
| `forest_clearing` | Waldlichtung | Lichtung im dichten Wald, Pfad, umgestürzter Baum, Pilzring | – |
| `forest_road` | Waldweg (Hinterhalt) | Weg durch dichten Wald, umgestürzter Baum als Sperre, Wagen, Verstecke | – |
| `river_ford` | Fluss mit Furt und Brücke | Tiefer Fluss, flache Furt, Holzbrücke, Schilf und Ufergebüsch | – |
| `bandit_camp` | Banditenlager | Zelte ums Lagerfeuer, Palisade mit Tor, Wachposten, Beute, Fluchtweg | – |
| `swamp` | Sumpf | Schlamm und flaches Wasser, tote Bäume, Schilf, Pfad aus festem Boden, Hütte | – |
| `mountain_pass` | Bergpass | Enger Pass zwischen Felswänden, Geröll, Felsen als Deckung, Steinschlag-Hang | – |
| `ruins_forest` | Ruine im Wald | Mauerreste mit Lücken, Säulen, umgestürzte Bäume, überwucherter Hof | – |
| `winter_woods` | Winterwald | Schnee, zugefrorener Teich (Eis), Nadelbäume, Lagerplatz, Spuren | – |

## 6. Kleinstes gültiges Beispiel

```json
{
  "format": "dm-assistent/abenteuer",
  "version": 1,
  "adventure": { "title": "Ärger in der Mühle", "hooks": ["Der Müller zahlt gut für Hilfe."] },
  "npcs": [{ "key": "ratte", "name": "Riesenratte", "is_generic": true, "creature": "Riesenratte" }],
  "maps": [{ "key": "muehle", "name": "Mühle", "template": "farmstead" }],
  "scenes": [{ "key": "keller", "title": "Ratten im Keller", "map": "muehle",
               "participants": [{ "npc": "ratte", "count": 4 }] }]
}
```

Ein großes Beispiel mit allen Abschnitten steht in `docs/beispiel-abenteuer.json`.
