# Anleitung – DM-Assistent

Stand: Version 0.71.0 · Für dich als DM: was die App kann und wie du sie am Spieltisch und bei der Vorbereitung benutzt.
Technische Details stehen im [README](../README.md), die Übergabe für neue Claude-Sessions in [HANDOVER.md](HANDOVER.md).

**Inhalt:**
1. [Starten, Updates, Sicherung](#1-starten-updates-sicherung)
2. [Grundbedienung](#2-grundbedienung)
3. [Kampagne aufbauen](#3-kampagne-aufbauen)
4. [Gegner vorbereiten](#4-gegner-vorbereiten)
5. [Abenteuer und Szenen](#5-abenteuer-und-szenen)
6. [Am Spieltisch](#6-am-spieltisch)
7. [Kampf](#7-kampf)
8. [Spieleransicht](#8-spieleransicht)
9. [Regeln, Würfeln, Zufallstabellen, Musik](#9-regeln-würfeln-zufallstabellen-musik)
10. [Nach der Sitzung](#10-nach-der-sitzung)
11. [Tastenkürzel](#11-tastenkürzel)
12. [Häufige Fragen](#12-häufige-fragen)

---

## 1. Starten, Updates, Sicherung

- **Starten:** `DM-Assistent.exe` doppelklicken. Die App läuft offline in einem eigenen Fenster. Beim allerersten Start warnt Windows: „Weitere Informationen → Trotzdem ausführen“.
- **Deine Daten** liegen in `%APPDATA%\DM-Assistent` (Datenbank, Bilder, Backups, Musik, Monster) – getrennt von der exe. Die exe kannst du also austauschen oder verschieben, ohne etwas zu verlieren.
- **Updates:** Seitenleiste unten → **Über & Updates** → „Nach Updates suchen“ → **„Jetzt aktualisieren“**. Die App lädt die neue Version, prüft sie, sichert die Datenbank und startet neu. Bis 0.54.0 konnte der Neustart mit „Failed to load Python DLL“ scheitern – dann die App einfach von Hand starten, das Update ist trotzdem installiert. Ab dem Update von 0.54.1 auf die nächste Version ist das behoben. Optional: „Beim Start nach Updates suchen“. Das ist der einzige Internetzugriff der App. Kommt „Keine Verbindung zu GitHub“, steht dahinter in Klammern der Grund (z. B. Zeitüberschreitung, DNS, Firewall, Zertifikat); notfalls „Im Browser herunterladen“ und die exe von Hand austauschen (Daten bleiben erhalten).
- **Backups:** automatisch beim Start, bei „Sitzung abschließen“ und vor jedem Update. Unter **Über & Updates → Backup** kannst du einen zweiten Ordner eintragen (OneDrive, USB-Stick), dorthin geht dann zusätzlich eine Kopie. Für alles inklusive Bilder: **Komplett-Export** auf der Übersicht (siehe nächster Punkt).
- **Umzug auf ein anderes Gerät (z. B. Laptop), 0.56.0:** Auf dem alten Gerät **Übersicht → „Export, Import und Umzug“ aufklappen → „Komplett-Export und Umzug auf ein anderes Gerät“** → „Komplett-Export herunterladen“. Die ZIP-Datei enthält alle Kampagnen, Bilder und Einstellungen; Musik, Monster-Bibliothek und eigene Grafiken (ab 0.64.0) sind angehakt und lassen sich abwählen (die Größe steht dabei). Die Datei z. B. per USB-Stick oder OneDrive auf den Laptop bringen, dort die exe starten, **Übersicht → „Sicherung einspielen…“** → Datei wählen. Die App prüft die Datei und zeigt, was drin ist (Datum, Version, Kampagnen, Dateien). **„Jetzt einspielen“ ersetzt alle Kampagnen auf diesem Gerät** – vorher legt sie automatisch ein Backup des alten Stands an (`backups/dm-…-vor-wiederherstellen.sqlite`). Bilder, Musik und Monster-Dateien werden ergänzt, nichts wird gelöscht; Musik und Monster landen im dort eingestellten Ordner. Ordnerpfade (Backup-, Musik-, Monster-Ordner) bleiben die des Laptops. Eine Sicherung aus einer älteren Version wird beim Einspielen aktualisiert; eine aus einer neueren Version lehnt die App ab – dann zuerst den Laptop aktualisieren (Über & Updates). Gleiches gilt für den Rückweg vom Laptop zum PC.
- **Gelöscht ist nicht weg:** Einträge wandern in den Papierkorb (bleiben in der Datenbank). Direkt nach dem Löschen holt **„Rückgängig“** in der Meldung sie zurück.

## 2. Grundbedienung

- **Übersicht als Cockpit (0.68.0):** Die Startseite zeigt, wo du weitermachst:
  - **Sitzung:** die letzte Sitzung mit Zusammenfassung, dazu der Knopf „Zum Spieltisch“.
  - **Abenteuer:** das laufende, sonst das zuletzt bearbeitete geplante, mit Ziel, den nächsten geplanten Szenen und „Weiter vorbereiten“.
  - **Offene Fäden** und **Zuletzt bearbeitet:** NPCs, Orte, Szenen, Abenteuer und Handouts.
  - Beschreibung und Kalender sowie „Export, Import und Umzug“ sind zum Aufklappen. Die Modul-Kacheln sind weg, alle Bereiche stehen in der Seitenleiste.
- **Seitenleiste links (0.65.0 neu geordnet):** oben Kampagne und Suche, dann **Übersicht** und vier Gruppen: **Am Tisch** (Spieltisch, Kampfkarte, Spieleransicht F9, Spielerfenster, Musik, Würfeln), **Vorbereitung** (Abenteuer, Orte, NPCs, Fraktionen, Karten, Handouts, Quests, Spielercharaktere), **Nachschlagen** (Regeln, Vorlagen, Zufallstabellen) und **Archiv** (Sitzungen, Begegnungen, Zeitleiste, Beziehungen, Tags, Papierkorb). Ein Klick auf die Überschrift klappt eine Gruppe ein oder aus (merkt sich die App); Nachschlagen und Archiv sind anfangs eingeklappt, die Gruppe der geöffneten Seite ist immer offen. Von Vorbereitung, Nachschlagen und Archiv ist immer nur eine offen (seit 0.69.0), damit die Leiste auf dem Laptop nicht scrollt. Ganz unten: Über & Updates und der Knopf für Taverne (dunkel) / Pergament (hell).
- **Tabs oben:** geöffnete Einträge bleiben als Tabs offen, wie im Browser.
- **Kontextpanel rechts:** zu einem geöffneten Eintrag Tags, Rückverweise („Erwähnt in“), Regelverweise, Haltungen und offene Fäden. Auf breiten Bildschirmen ist es offen, auf dem Laptop (unter 1500 px Breite) zu – der Knopf oben rechts in der Tab-Leiste öffnet und schließt es, eine Zahl daran zeigt, wie viele Verweise drinstehen. Leere Bereiche stehen nur als eine Zeile da, der Hinweis dazu erscheint beim Darüberfahren.
- **Papierkorb (0.70.0):** Seitenleiste → Archiv → **Papierkorb**. Dort steht alles, was in dieser Kampagne gelöscht wurde: Abenteuer, Szenen, NPCs, Orte, Karten, Sitzungen und mehr, die zuletzt gelöschten zuerst. Ein Filter wählt die Art. **Wiederherstellen** holt einen Eintrag zurück. Endgültig gelöscht wird nichts; Gelöschtes stört nur nicht mehr in Listen und Auswahlfeldern.
- **Begriffe:** *Spieltisch* = die Seite für den laufenden Abend; *Spieleransicht* = was die Spieler sehen, in diesem Fenster per F9; *Spielerfenster* = dieselbe Ansicht in einem eigenen Fenster für Beamer oder zweiten Bildschirm; *NPC* = Nichtspielercharakter.
- **Lesen und Bearbeiten (0.66.0):**
  - NPCs, Orte, Szenen und Abenteuer öffnen als **Leseansicht**, oben steht das Wichtigste für den Tisch:
    - NPC: Stimme, Motivation, Dialoge, daneben Geheimnisse und Werte.
    - Ort: Vorlesetext, Details, versteckte Hinweise, wer anzutreffen ist.
    - Szene: Beschreibung, Ablauf, Beteiligte, wie es weitergeht.
    - Abenteuer: Ziel, Zusammenfassung, Ausgänge, Aufhänger.
  - Verweise sind Links, leere Abschnitte fehlen. Hinweise („entdeckt“) und Aufhänger („genutzt“) hakst du direkt in der Leseansicht ab.
  - **E** oder „Bearbeiten“ schaltet ins Formular; ein **Doppelklick** auf einen Abschnitt springt direkt in dieses Feld. **Esc** verlässt erst das Feld, ein zweites Esc (oder „Fertig“) geht zurück zur Leseansicht. Gespeichert wird wie immer automatisch.
  - Neue oder fast leere Einträge öffnen gleich im Formular.
- **Alles speichert sich selbst** (Autosave). Es gibt keinen Speichern-Knopf.
- **Neu anlegen:** in jeder Liste **Alt+N**.
- **Suchen:** **Strg+K** durchsucht alles – NPCs, Orte, Szenen, Notizen, Regeln, Monster-Bibliothek – und springt direkt hin.
- **Verweise im Text:** In Langtextfeldern `@` tippen und einen Namen wählen → verlinkt NPC, Ort, Quest usw. `#` tippen → verlinkt eine Regel (z. B. `#liegend`). Ein Klick darauf öffnet den Eintrag bzw. die Regelkarte.
- **Geheimes bleibt geheim:** Alles in Tabs wie „Geheimnisse & DM-Notizen“ sehen die Spieler nie – auch nicht in der Spieleransicht.

## 3. Kampagne aufbauen

| Bereich | Wofür | Tipps |
|---|---|---|
| **Spielercharaktere** | SC mit **Charakterbogen** (Regeln 2024), TP, Story, Porträt | Bogen einmal anlegen: RK, Initiative, Rettungswürfe, Fertigkeiten und passive Werte rechnet die App; Waffen, Rüstung und Zauber aus dem Regelwerk übernehmen |
| **NPCs** | Rollenspiel (Auftreten, Stimme, Ziele), Stat-Block mit Resistenzen/Immunitäten/Anfälligkeiten (anklickbar, geerbte kursiv), Begegnungen & Haltung, Geheimnisse, „Für Spieler“ | „Öffentlicher Name“ = was die Spieler sehen (sonst „Unbekannte Gestalt“) |
| **Fraktionen** | Gruppen, Ziele, Mitglieder | NPCs einer Fraktion zuordnen → erscheint im Graph |
| **Orte** | Baum Welt → Region → Stadt → Gebäude → Raum; **„Hier anzutreffen“**: Wache, Ladenbesitzerin, Wirtin … mit Rolle, Anzahl, Zeit, Beschreibung für die Spieler und Dialog-Optionen | Hinweise mit SG (z. B. Wahrnehmung 14), abhakbar wenn entdeckt |
| **Karten** | Übersichtskarten und Battlemaps – hochladen oder **selbst bauen** | Pins setzen (P), Nebel aufdecken (A); für Kämpfe Raster einstellen („Feld (px)“); gebaute Karten haben das Raster schon |
| **Quests** | Haupt-/Nebenquests mit Verlauf und Belohnungen | können in der Spieleransicht gezeigt werden |
| **Handouts** | Briefe, Bilder, Aushänge | per Klick den Spielern zeigen |
| **Begegnungen** | Wer hat wen wann wo getroffen, Haltung, offene Fäden | schnell erfassen mit **Alt+I** |
| **Zeitleiste** | Ereignisse nach In-Game-Datum | Sitzungen und Begegnungen erscheinen automatisch |
| **Beziehungen** | Graph aus Haltungen, Fraktionen, Erwähnungen | rein zum Anschauen, pflegt sich selbst |
| **Tags** | Schlagwörter für alles | vergeben im Kontextpanel |

**NPCs an Orten (0.54.0):** Am Ort unter „Hier anzutreffen“ trägst du ein, wen man dort trifft – über das Suchfeld (Kampagne, Vorlagen, Bibliothek, Regelwerk; fehlende NPCs legt die App an). Je Eintrag: Rolle („Torwache“, „Ladenbesitzerin“), Zeit („tagsüber“, „nachts“), Anzahl, **„Was die Spieler sehen“** und **„Dialog-Optionen hier“** (nur für dich). Ein Gegnertyp wie „Stadtwache“ kann an vielen Orten stehen. Auf der NPC-Seite steht oben „Anzutreffen: …“ mit allen Orten. Am Spieltisch erscheinen die Einträge bei jeder Szene an diesem Ort (siehe §6).

**Wo ein NPC zu finden ist (0.66.1):** Statt drei Feldern („Ansässig in“, „Hält sich gerade auf in“, „Anzutreffen“) gibt es auf der NPC-Seite einen Block **„Wo zu finden“**. Er enthält die Orte mit Rolle und Tageszeit (wie „Hier anzutreffen“ am Ort) und darunter **„Gerade (vorübergehend) in“**, z. B. gefangen oder auf Reisen. Dort erscheint der NPC als „gerade hier“: am Ort, am Spieltisch und in der Szene. Der bisherige Wohnort wurde beim Update automatisch ein Eintrag **„wohnt hier“**; gab es für Ort und NPC schon einen Eintrag, blieb der unverändert. Die Liste „Ansässig“ am Ort entfällt, alle stehen jetzt unter „Hier anzutreffen“.

**Hervorhebungen in Texten:** `**fett**`, `_kursiv_` und Zeilen mit `- ` (Liste) werden in der Anzeige formatiert, z. B. in Dialogen: `**Begrüßung**` und darunter `- „Ihr seid nicht von hier.“`. Spieler sehen die Texte ohne Sternchen.

### Angriffe und Zauber mit Zielen (Tracker)
Im Initiative-Tracker hat jede Zeile den Knopf **⚔ Aktion** (für den Teilnehmer am Zug auch **Alt+A**).
1. **Aktion wählen:** Waffen und vorbereitete Zauber kommen vom Charakterbogen, Angriffe und Fähigkeiten mit SG vom NPC-Stat-Block.
2. **Ziele wählen:** über die Namen im Aktionsfeld oder mit dem Fadenkreuz ◎ links in der Liste.
3. **Würfeln und eintragen:** Je Ziel stehen „Treffer ab …“ (RK − Bonus) bzw. „geschafft ab …“ (SG − Rettungswurfbonus des Ziels) da. Du trägst nur den W20-Wert ein, bei Vorteil/Nachteil beide. Rettungswürfe der SC würfeln die Spieler; für NPCs gibt es „Rettungswürfe der NPCs würfeln“. Der Würfel-Knopf lässt jeweils die App würfeln.
4. **Schaden:** einmal für alle Ziele die Würfelaugen eintragen (z. B. „4+6“), Boni rechnet die App. Bei einem kritischen Treffer erscheint ein Feld für die zusätzlichen Würfel.
5. **Resistenzen** greifen automatisch (vom Bogen bzw. Stat-Block) und lassen sich je Ziel umstellen. Halber Schaden bei geschafftem Rettungswurf wird abgerundet.
6. **Anwenden** zieht die TP ab (bzw. heilt), inklusive Konzentrations-Hinweis und Todesrettungswürfen. Der Hinweis unten bietet „Rückgängig“.

**Zauberplätze und Ressourcen:** Oben im Aktionsfeld stehen die freien Zauberplätze, Paktmagie und Ressourcen vom Bogen (−1 verbraucht eine Nutzung). Bei einem Zauber ab Grad 1 wählst du den Platz – ein höherer Platz stuft den Zauber hoch (der zusätzliche Schaden kommt aus der Zauberkarte, z. B. Feuerball +1W6 je Grad; sonst steht der Hinweis da). „Anwenden“ verbraucht den Platz auf dem Bogen. Konzentrationszauber setzen beim Zaubernden „Konzentration“; ein neuer beendet den alten. Zauber ohne Wurf (z. B. Segnen) lassen sich auch ohne Ziel anwenden. NPC-Fähigkeiten mit „(3/Tag)“ oder „(Aufladung 5–6)“ zählen mit; ist eine Aufladung verbraucht, steht „leer“ dran und „… aufladen“ würfelt den W6. Alles lässt sich mit „Rückgängig“ zurücknehmen.

**Mehrere Geschosse oder Strahlen** (Magisches Geschoss, Sengender Strahl, Schauriger Strahl ab Stufe 5): Die App verteilt sie zunächst gleichmäßig auf die gewählten Ziele; mit −/+ am Ziel änderst du die Verteilung („3 von 3 vergeben“ muss stimmen). Jeder Wurfpfeil bzw. Strahl hat eine eigene Zeile: bei Strahlen ein eigener Angriffswurf, dann der Schaden je Treffer (Boni rechnet die App), bei einer 20 ein Feld für die Krit-Würfel. „Fehlende würfeln“ füllt alle leeren Felder. Ein höherer Zauberplatz gibt mehr Pfeile/Strahlen. Resistenz und Konzentrationsproben zählen je Treffer.

**Mehrfachangriff (NPCs):** steht als erste Aktion mit der Folge, z. B. „Biss + 2× Tentakel“. Jeder Teilangriff ist eine eigene Zeile: Aktion umstellbar (für „… oder …“ und „kann einen Angriff ersetzen“), Ziel je Zeile (bei mehreren gewählten Zielen), eigener W20 mit „Treffer ab …“ und eigener Schaden nur bei Treffer. „Fehlende würfeln“ füllt die leeren Felder. Treffer auf dasselbe Ziel werden beim Anwenden zusammengezählt.

**Zustände:** Steht im Zauber oder in der Fähigkeit ein Zustand (z. B. „ist vergiftet“, „hat den Zustand Liegend“, „wird gepackt“), erscheint je Ziel ein Chip „+Vergiftet“. Bei Treffer bzw. misslungenem Rettungswurf ist er vorausgewählt, bei Zustandsimmunität nicht; ein Klick schaltet um. „Anwenden“ setzt die gewählten Zustände beim Ziel (Rückgängig nimmt sie zurück). Hängt ein Zustand an einer weiteren Bedingung (eigener Rettungswurf, Größe), wählst du ihn bei Bedarf ab.

**Dauer von Zuständen:** Setzt eine Aktion einen Zustand, merkt sich die App die Dauer aus dem Text – „bis zum Ende deines nächsten Zugs“, „bis zum Beginn deines nächsten Zugs“, „für die Wirkungsdauer“ (z. B. 1 Minute = 10 Runden) – und entfernt ihn beim Zugwechsel von selbst. Solche Zustände tragen im Tracker ein ⏳ mit der Runde; der Hinweis beim Darüberfahren zeigt Quelle und Dauer. Muss das Ziel „am Ende jedes seiner Züge“ einen Rettungswurf wiederholen (z. B. Person festhalten), fragt die App nach seinem Zug: „WEI-Rettungswurf SG 15 … geschafft ab …“ – „geschafft“ beendet den Zustand. Endet die Konzentration des Zaubernden (Probe verloren, neuer Konzentrationszauber, Ablauf), enden auch die Zustände, die sein Zauber verursacht hat. Von Hand gesetzte Zustände bleiben wie bisher, bis du sie entfernst.

**Rettungswurf im Treffer:** Manche Angriffe lösen bei einem Treffer einen zweiten Wurf aus – z. B. Ghul-Klauen: „Konstitutionsrettungswurf: SG 10. Misserfolg: … bis zum Ende seines nächsten Zugs gelähmt“. Trifft der Angriff, zeigt das Aktionsfeld beim Ziel ein Feld „KON SG 10 (+Bonus)“ mit W20 (eintragen oder 🎲). Erst danach lässt sich anwenden. Misslingt der Wurf, ist der Zustand vorausgewählt (abwählbar) und bekommt die Dauer aus dem Misserfolgstext; gelingt er, passiert nichts weiter. Nennt der Misserfolg Schaden („… erleidet 9 (2W8) Giftschaden“), kommen nach dem Wurf Würfelfelder für diesen Schaden dazu (eintragen oder 🎲); steht „bei Erfolg die Hälfte“ bzw. „Erfolg: Halber Schaden“ da, gilt bei Erfolg die Hälfte. Resistenzen zählen, und beim Anwenden zieht die App Treffer- und Folgeschaden zusammen ab. Das gilt auch für die Zeilen eines Mehrfachangriffs.

**Zauber von NPCs:** Hat ein NPC „Zauberwirken“, erscheint jeder Zauber der Liste als eigene Aktion mit dem SG bzw. Angriffsbonus aus dem Stat-Block. „Je 2-mal täglich“ zählt mit (z. B. „Feuerball (Grad 4) (2/Tag)“ – die feste Version ist schon eingerechnet). Ältere Stat-Blöcke mit Zauberplätzen („1. Grad (4 Plätze)“) zeigen oben die freien Plätze; beim Wirken wählst du den Platz, er wird für diesen Kampf verbraucht. Unbekannte Zauber (nicht im Regelwerk) stehen als Aktion ohne Wurf da, damit die Nutzung trotzdem zählt. Hinweis: Bei Heilzaubern von NPCs addiert die App den Zaubermodifikator nicht – ggf. in den Augen mitzählen.

**Bereiche an Wänden (gebaute Karten):** Wirkungsbereiche (Feuerball, Kegel, Linie …) enden an Wänden, geschlossenen Türen, Fenstern und massivem Fels – die Felder dahinter sind in der Zeichnung ausgespart, und Figuren dort zählen nicht als betroffen. Offene Türen, Vorhänge und Fallgitter lassen die Wirkung durch; Gegenstände (Tische, Fässer) halten sie nicht auf.

**Sicht der SC (gebaute Karten):** Ist der Nebel an, erscheint daneben „Sicht der SC“. Eingeschaltet deckt die App nach jeder Bewegung eines Spielercharakters automatisch auf, was die SC sehen können: Wände, geschlossene Türen, Vorhänge, massiver Fels und große Hindernisse (Bäume, große Felsen, Säulen, Zelte) verdecken die Sicht; offene Türen und Fenster nicht. Öffnest du eine Tür, wird der Raum dahinter sichtbar. Einmal Gesehenes bleibt aufgedeckt. Licht und Dunkelsicht zählen mit (siehe unten). „Alles verdecken“ setzt zurück.

**Karte aus Vorlage:** In der Kartenliste „Aus Vorlage“ (oder in jeder Schnellkarte der Reiter „Vorlage“, auch auf der Kampfkarte und in der Szene) zeigt fertige, handgebaute Karten nach Kategorie (Tavernen, Höhlen, Dungeons, Wildnis …); das Suchfeld sucht über alle. Rechts siehst du die Vorschau, darunter Größe und Licht. „Anlegen“ legt die Karte an – danach frei im Kartenbau änderbar. Räume sind nur für dich beschriftet; Fallen, Geheimtüren und versteckte Schätze sehen die Spieler nicht. Mehrstöckige Vorlagen (z. B. Dorftaverne mit Gästezimmern und Keller, Herrenhaus, Friedhof mit Gruft) zeigen unter der Vorschau „3 Stockwerke (OG 1, EG, UG 1)“ und legen beim Anlegen alle Stockwerke an. Im Kartenbau stehen alle Vorlagen auch unter Bausteine → „Ganze Vorlagen“ (nur das Erdgeschoss), um sie in eine größere Karte einzusetzen.

**Eigene Grafiken (0.64.0):** Eigene Bilder, z. B. gekaufte Tilesets oder eigene Zeichnungen am besten mit durchsichtigem Hintergrund, setzt du im Kartenbau wie die mitgelieferten Gegenstände. Lege PNG-, WebP- oder JPG-Dateien in den Ordner `grafiken` im Datenordner. Unterordner werden zu eigenen Gruppen wie „Möbel“ oder „Pflanzen“. Im Kartenbau unter Werkzeug „Gegenstand“ stehen sie unter den mitgelieferten Gegenständen. Darunter findest du: „Ordner öffnen“, „Neu einlesen“ nach Änderungen und „Einstellungen“. Dort stellst du einen eigenen Ordner ein und die Pixel je Feld (Standard 200). Die Größe in Feldern nimmt die App aus dem Dateinamen („Tisch_2x1.png“, „Teppich (3x2).webp“), sonst aus der Bildgröße. Drehen, Verbergen und Beschriften funktionieren wie bei jedem Gegenstand. Kampfkarte, Spieleransicht und „Als Bild speichern“ zeigen die Grafiken. Sie haben aber keine Regelwirkung: keine Deckung, kein Hindernis. Dafür nimmst du die mitgelieferten Gegenstände oder Wände. Die Dateien bleiben auf deinem Rechner und landen nie im Repo; der Komplett-Export nimmt sie auf Wunsch mit. Fehlt eine Grafik auf einem anderen Gerät, erscheint dort ein brauner Platzhalter.

**Layout über Bildkarten (0.63.0):** Auch auf einer hochgeladenen Battlemap kannst du Wände, Türen, Gegenstände und Licht einzeichnen. Stell zuerst das Raster der Karte passend ein (Raster anzeigen, Feldgröße, Versatz), dann in der Karte „Wände & Gegenstände darüberlegen“ → „Layout anlegen und Kartenbau öffnen“. Der Kartenbau zeigt das Bild unter den Feldern; der Untergrund ist zunächst durchsichtig, du malst nur, wo du willst (der Radierer macht ihn wieder durchsichtig). Auf der Kampfkarte gelten dann Wege, Deckung (auch durch Gegenstände), Türen, Licht, „Sicht der SC“ und Nebel wie auf gebauten Karten. Danach liegt das Raster der Karte fest. „Als Bild speichern“ speichert bei solchen Karten das Bild ohne Layout.

**Stockwerke (0.44.0):** Gebaute Karten können mehrere Ebenen haben. Im Kartenbau oben neben der Größe: „darüber“ legt ein Stockwerk über dem obersten an, „darunter“ einen Keller unter dem untersten. Das neue Stockwerk übernimmt den Umriss: darüber Holzboden über allen Innenräumen, die Wände (Außentüren werden Wand), darunter Fels mit Kellerboden unter dem Gebäude, dunkel. Treppen und Leitern stehen schon als Gegenstück an derselben Stelle (Treppe aufwärts → oben Treppe abwärts, Falltür → unten Leiter). Die Knöpfe „OG 1 | EG | UG 1“ wechseln zwischen den Ebenen; „… durchscheinen“ blendet die Ebene darunter halbtransparent ein, zum Abpausen. Auf der Kampfkarte stehen dieselben Knöpfe neben der Kartenauswahl: Jede Figur steht auf einem Stockwerk. Wechseln kann sie nur über einen Übergang: Steht die ausgewählte Figur auf oder direkt neben einer Treppe, Leiter, Falltür oder an einer Geheimtür, zeigt der Bereich „Stockwerk“ die Knöpfe „↑ OG 1“ bzw. „↓ UG 1“ (Treppe aufwärts nur hoch, Treppe abwärts und Falltür nur runter, Leiter und Geheimtür beides); sonst steht dort „kein Übergang in der Nähe“. Nach dem Wechsel zeigt die Kampfkarte – und damit auch die Spieleransicht – die neue Ebene. Figuren auf anderen Ebenen erscheinen in der Leiste „Auf anderen Stockwerken“ – Klick wechselt dorthin. Neu platzierte Figuren stehen auf der gezeigten Ebene. Spieler sehen nur die gezeigte Ebene; Nebel, Sicht und Wirkungsbereiche gelten je Ebene.

**Sicht und Fernkampf zwischen Stockwerken (0.50.0):** Male auf dem oberen Stockwerk dort, wo kein Boden ist (Galerie über einer Halle, Loch in der Decke), den Untergrund „Luftraum (Blick nach unten)“ (Untergründe → Besonderes; „… durchscheinen“ hilft beim Abpausen). Die Kante sicherst du mit der Wandart „Geländer“: Es hält Figuren auf, lässt aber durchsehen und gibt halbe Deckung. Auf der Kampfkarte siehst du dann Figuren der Ebene darunter bzw. darüber halbtransparent mit „↓ EG“ oder „↑ OG 1“, sobald eine Figur der gezeigten Ebene sie durch die Öffnung sehen kann – wer direkt unter der Galerie steht, bleibt verborgen; wer weit hinten auf der Galerie steht, sieht nur den fernen Teil der Halle. Ein Klick darauf wählt die Figur bzw. setzt sie als Ziel der laufenden Aktion. Im Aktionsfeld zählt der Abstand mit Höhe (ein Stockwerk = 3 m; gilt der größere Wert von waagerecht und senkrecht), dahinter steht die Ebene des Ziels; ohne Blick durch eine Öffnung steht „kein Blick (anderes Stockwerk)“, hinter einem Geländer oben „halb (+2)“. Licht und Dunkelsicht zählen zwischen den Ebenen nicht, und die Spieleransicht zeigt Figuren anderer Ebenen nur, wenn ein SC sie sieht (siehe unten).

**Spieleransicht über Stockwerke (0.61.0):** Kann ein SC auf der gezeigten Ebene eine Figur der Ebene darüber oder darunter durch eine Öffnung sehen (Galerie, Luftraum), zeigt die Spieleransicht sie jetzt auch – halbtransparent, gestrichelt umrandet und mit „↓ EG“ bzw. „↑ OG 1“ darüber. Es zählt nur, was SC sehen, nicht was Gegner sehen; verborgene Figuren bleiben verborgen, und zwei Ebenen weit reicht der Blick nicht. Die Sicht berechnet deine Kampfseite und aktualisiert sie nach jedem Zug von selbst – sie muss dafür offen sein.

**Übergang ist Pflicht (0.49.0):** Ein neues Stockwerk lässt sich erst anlegen, wenn auf der Ausgangsebene ein Übergang steht – für „darüber“ eine Treppe aufwärts oder Leiter, für „darunter“ eine Treppe abwärts, Falltür oder Leiter (eine Geheimtür zählt immer). Fehlt er, erscheint ein Hinweis statt des neuen Stockwerks. Hat eine Karte mehrere Stockwerke, zeigt der Kartenbau oben einen roten Balken, solange eine Ebene keine Verbindung zur Nachbarebene hat („Kein Übergang nach OG 1 …“) oder einem Übergang das Gegenstück an derselben Stelle fehlt. Für fehlende Gegenstücke gibt es zwei Knöpfe: „… auf OG 1 setzen“ setzt es auf der anderen Ebene, „… hier setzen“ auf der aktuellen.

**Neue Gegenstände (0.43.0):** In der Palette des Kartenbaus gibt es zusätzlich „Läden & Werkstatt“ (Esse, Amboss, Werkbank, Waffen- und Rüstungsständer, Vitrine, Kessel, Alchemietisch, Übungspuppe) und „Schiff & Magie“ (Mast, Steuerrad, Kanone, Hängematte, Teleskop, Zauberkreis), außerdem Bücherregal, Schreibtisch, Kirchenbank, Säcke, Wandfackel, Kohlebecken, Laternenpfahl, Lore, Marktstand, Heuballen, Tränke, Grabstein, offenes Grab, Menhir, toter Baum und Schilf. Wandfackel, Kohlebecken, Laternenpfahl, Esse, Schreibtischkerze und Zauberkreis geben Licht. Neue Bausteine: Marktstände, Schmiede-Ecke, Altar mit Kohlebecken, Gefängniszelle, Grabreihe.

**Licht und Dunkelsicht (gebaute Karten):** Oben neben „Gelände“ stellst du das Umgebungslicht ein: hell, dämmrig oder dunkel. Bei dämmrig/dunkel verdunkelt die Kampfkarte für dich die Felder (dunkel kräftig, dämmrig leicht). Licht geben Lagerfeuer und Kamin (6 m hell, weitere 6 m dämmrig) und Kerzenleuchter (1,5 m); im Kartenbau kannst du jedem Gegenstand unter „Licht“ einen eigenen Radius geben oder es ausschalten. Wände und massive Hindernisse werfen Schatten. Getragenes Licht stellst du bei der ausgewählten Figur ein (Kerze, Fackel, Licht-Zauber, Laterne). „Sicht der SC“ deckt dann im Dunkeln nur auf, was beleuchtet ist oder in der Dunkelsicht eines SC liegt – die kommt aus der Spezies (Zwerg und Ork 36 m, Elf, Gnom, Tiefling, Drachenblütiger 18 m) und lässt sich bei der Figur überschreiben. Die Spieleransicht zeigt keine Schatten, nur den Nebel.

**Auf der Kampfkarte** läuft dieselbe Aktion: Solange sie offen ist, schaltet ein Klick auf eine Figur sie als Ziel an/aus (rotes Fadenkreuz; Ziehen bewegt weiterhin). Wählst du einen Zauber mit Bereich (z. B. Feuerball), zielst du sofort: Der Bereich folgt der Maus, die Anzeige nennt die Zahl der Betroffenen, ein gestrichelter Kreis zeigt die Reichweite des Zaubers um den Zaubernden (liegt der Ursprung weiter weg, steht „außer Reichweite“ da). Klick setzt den Bereich – alle Figuren darin (auch eigene, auch der Zaubernde) sind danach Ziele, einzelne lassen sich abwählen. Kegel und Linien mit Reichweite „Selbst“ (z. B. Brennende Hände) gehen vom Zaubernden aus; du zeigst nur die Richtung und klickst. Mit Esc brichst du ab, „Bereich platzieren“ im Banner startet das Zielen erneut.

**Heilzauber von NPCs:** Wunden heilen & Co. rechnen bei NPCs den Zaubermodifikator dazu (z. B. 2W8+3). Er kommt aus dem Attribut zum Zauberwirken im Stat-Block ("mit Weisheit als Attribut zum Zauberwirken") und den Werten des NPC; fehlt das, aus SG und Herausforderungsgrad.

**Zauberbeschreibung:** Fährst du im Aktionsfeld mit der Maus über einen Zauber (oder eine Waffe mit Regelkarte), erscheint nach kurzer Zeit die Karte mit Zeitaufwand, Reichweite, Komponenten, Wirkungsdauer und dem ganzen Zaubertext. Bei NPC-Aktionen ohne Regelkarte zeigt der Hinweis den Text aus dem Stat-Block.

**Kettenblitz und ähnliche Sprungzauber:** Wähle nur das erste Ziel. Die App schlägt die Sprünge selbst vor – bis zu drei weitere Ziele (höherer Platz: je Grad eins mehr) im Umkreis von 9 m um das erste Ziel, Gegner des Zaubernden zuerst, dann die nächsten. Bei jedem Sprungziel steht „Sprung von …: x m“ (rot, wenn weiter als 9 m). Vorschläge kannst du abwählen oder andere Ziele dazunehmen; der Hinweis warnt, wenn es zu viele sind. Rettungswurf und Schaden laufen wie bei jedem Zauber je Ziel. Im Aktionsfeld stehen dann je Ziel der Abstand (rot = außer Reichweite, gelb = große Entfernung mit Nachteil) und die Deckung (halb +2, ¾ +5 auf RK und GES-Rettung). Auf gebauten Karten kommt die Deckung bei Angriffen von der Karte; bei Flächenzaubern stellst du sie von Hand ein, weil sie dort vom Ursprung des Bereichs zählt.

### Charakterbogen
Am Spielercharakter ist **„Charakterbogen“** der erste Reiter. Ohne Bogen: „Charakterbogen anlegen“ – Trefferwürfel, geübte Rettungswürfe, Zauberattribut und Zauberplätze kommen aus Klasse und Stufe (unter „Stammdaten“ eintragen).
- **Attribute** eintragen, Haken bei „RW“ = geübter Rettungswurf. Übungsbonus, Modifikatoren, Rettungswürfe, Fertigkeiten, Initiative und passive Werte rechnet die App.
- **Fertigkeiten:** Klick auf das Zeichen schaltet ○ ungeübt → ● geübt → ◆ Expertise → ◐ halbe Übung (Alleskönner).
- **RK:** Rüstung im Suchfeld aus dem Regelwerk wählen (oder Art/Grund-RK von Hand), Schild, magischer Bonus, sonstiger Bonus; Berechnung auch für Barbar/Mönch (ungerüstet) und natürliche Rüstung. „RK fest“ überschreibt alles.
- **TP:** „Ø … übernehmen“ setzt das Maximum auf den Durchschnitt (Stufe 1 voller Würfel, danach Durchschnitt + KON). Trefferwürfel als Punkte zum Abhaken.
- **Waffen und Zauber:** über das Suchfeld aus dem Regelwerk (Enter übernimmt den ersten Treffer) oder „Eigener Eintrag“. Angriffsbonus, Schaden, Zauberangriff und SG stehen direkt daneben. Zauber erkennen Rettungswurf, Schaden, Bereich und Konzentration selbst – unter „bearbeiten“ korrigierbar.
- **Zauberplätze, Paktmagie, Ressourcen:** Punkte anklicken = verbraucht. „Plätze aus Klasse“ übernimmt die Tabelle für Klasse und Stufe.
- **Resistenzen, Immunitäten, Anfälligkeiten** per Klick auf die Schadensarten (werden im Kampf später automatisch verrechnet).
- Mit Bogen sind RK, Initiative, passive Wahrnehmung und Bewegung oben nur Anzeige; Rettungswürfe und Fertigkeiten unter „Stammdaten“ entfallen. Stufe ändern rechnet alles neu.

### Karten bauen (Kartenbau)

Karten → **„Karte bauen“** → Name, Größe und Start-Untergrund wählen → „Anlegen und bauen“. Typischer Ablauf für ein Gebäude:

1. **Raum (O)**: Untergrund rechts wählen (z. B. Holzdielen), Rechteck aufziehen – Boden und Wände entstehen zusammen. Mehrere Räume nebeneinander teilen sich die Wand.
2. **Tür (D)**: rechts die Art wählen und auf eine Wandkante klicken. Nochmal klicken schaltet weiter (offen → verschlossen → Geheimtür → Fenster …).
3. **Gegenstand (G)**: rechts suchen und auswählen, auf der Karte klicken. **Q/E** dreht vor dem Setzen.
4. Draußen mit **Pinsel (P)**, **Fläche (R)** oder **Füllen (F)** Gras, Wege, Wasser malen.
5. **Text (T)** für Beschriftungen; „nur für mich“ ist voreingestellt.

Gegenstände nachträglich mit **Auswahl (V)** anklicken und ziehen; rechts lassen sie sich drehen, entfernen, **verbergen** (z. B. Falle) und mit einer Notiz versehen. **Radierer (X)**: an einer Kante die Wand, sonst Text, Gegenstand, Untergrund. **Strg+Z / Strg+Y** jederzeit. Verschieben: Leertaste oder rechte Maustaste ziehen, Mausrad zoomt.

**Schnell eine Karte für den Kampf:** „Schnellkarte“ (in Karten, auf der Kampfkarte oder in der Szene neben der Kartenauswahl) → Art (Taverne, Dungeon, Höhle, Wald, Feld, Dorf, Stadt, Burg), Größe und Dichte wählen, **R** würfelt neu, übernehmen. Auf der Kampfkarte danach „Alle platzieren“.

**Bausteine:** **A** (Ausschnitt) Rechteck ziehen → Strg+C / Strg+X / Entf oder rechts „Als Baustein speichern“. **B** (Baustein) wählen und klicken – auch die mitgelieferten (Lagerfeuer, Marktstand, Altarraum …). **Strg+V** setzt die Zwischenablage.

Fertige Karte einer Szene zuordnen – beim Kampfbeginn liegt sie auf der Kampfkarte, rechts die Initiative. Mit **„Kopieren“** wird eine Karte zur Vorlage für die nächste Taverne.

**Karte als Bild speichern (0.59.0):** In der Kartenansicht rechts „Als Bild speichern (PNG)“ bzw. im Kartenbau oben „Als Bild“. Für gebaute Karten wählst du:
- **Version:** **Spieler** (Standard) lässt weg, was Spieler nicht sehen sollen – Geheimtüren werden zu Wand, verschlossene Türen zu normalen Türen, versteckte Gegenstände/Fallen, Notizen an Gegenständen und DM-Beschriftungen fehlen. **DM (alles)** zeigt alles wie im Kartenbau.
- **Größe:** **Bildschirm** (70 Pixel je Feld, für Discord/Beamer) oder **Druck** (150 Pixel je Feld = 2,54 cm bei 150 dpi, passend für Miniaturen; beim Drucken „Tatsächliche Größe“ wählen).
- **Stockwerke:** nur das aktuelle oder alle (je ein Bild).
- **Raster** ein- oder ausblenden.

Sehr große Karten in Druckgröße verkleinert die App automatisch und sagt Bescheid. Bei **Bildkarten** (hochgeladenes Bild) speichert die App das Bild in Originalgröße – auf Wunsch mit dem eingestellten Raster eingezeichnet. Nebel spielt dabei keine Rolle: das Bild zeigt die ganze Karte.

## 4. Gegner vorbereiten

Drei Begriffe, die man auseinanderhalten sollte:

- **Vorlage** = ein Stat-Block zum Wiederverwenden (z. B. „Wache“). Liegt unter **Vorlagen** und gilt **in allen Kampagnen** (seit 0.55.0) – einmal angelegt, überall nutzbar.
- **Gegnertyp** = ein NPC-Eintrag für namenlose Gegner („Goblin“), der auf einer Vorlage beruht. Den setzt du in Szenen beliebig oft ein (Anzahl).
- **NPC** = eine benannte Figur (z. B. „Hauptmann Varga“), kann ebenfalls eine Vorlage nutzen.

Woher Werte kommen:

1. **Regelwerk (SRD):** Alt+R → Kreatur suchen → „Als Vorlage“ oder „Als NPC“.
2. **Monster-Bibliothek:** deine eigene Sammlung als JSON-Dateien in `%APPDATA%\DM-Assistent\monster\` (änderbar unter **Vorlagen → Bibliothek → „Ordner wählen“**). Gilt für alle Kampagnen. Mit Filtern nach Typ, Größe, Habitat, HG; Bilder und Fließtexte werden mit angezeigt. „Als Vorlage“ / „Als Gegner“ kopiert in die Kampagne. Nach neuen Dateien **„Neu einlesen“**.
3. **Selbst anlegen:** Vorlagen → Alt+N, oder an einem fertigen NPC „Als Vorlage speichern“.

**Am schnellsten:** Du musst nichts vorher in die Kampagne holen. Das Suchfeld unter **„Beteiligte & Gegner“** in einer Szene (und „Teilnehmer hinzufügen“ im Tracker) sucht in **Kampagne, Vorlagen, Bibliothek und Regelwerk gleichzeitig**. Namen tippen, Anzahl wählen, Enter – fehlt der Gegner in der Kampagne, legt die App Vorlage und Gegnertyp automatisch an. Rechts am Treffer steht die Quelle (Kampagne / Vorlage / Bibliothek / Regelwerk).

**Vorlage wählen (0.55.0):** Im Stat-Block eines NPCs ist „Vorlage wählen“ immer da. Das Suchfeld findet deine Vorlagen, Monster aus der Bibliothek und Kreaturen aus dem Regelwerk; ein Klick auf einen Treffer aus Bibliothek oder Regelwerk legt ihn als Vorlage an und wendet ihn an.

**Werte anpassen:** Ein NPC mit Vorlage erbt alle Werte (kursiv). Änderst du ein Feld, gilt das nur für ihn; ↺ setzt zurück. „Lösen“ macht die Werte fest.

**Stärker oder schwächer machen:** In der Szene je Gegnergruppe einen Zustand wählen – Angeschlagen (¾ TP), Verletzt (½), Schwer verletzt (¼), Gestärkt (+25 %), Elite (+50 %).

**Gegner einzeln (0.51.0):** „Einzeln“ neben der Gruppe klappt eine Zeile je Gegner auf (Bandit 1, Bandit 2 …): Jeder bekommt seinen eigenen TP-Zustand und, über „+ Zustand“, Zustände zu Kampfbeginn (z. B. Bandit 2 verletzt und bewusstlos, Bandit 1 als Elite-Anführer). Änderst du die Anzahl, wächst bzw. schrumpft die Liste mit. Beim Kampfstart übernimmt der Tracker genau diese Werte; im Spieltisch steht die Kurzfassung („Elite, 2× Verletzt“), die TP-Summe im Encounter-Panel rechnet je Gegner. Noch einmal „Einzeln“ → wieder alle wie die Gruppe.

**Zustände mit Größenbedingung (0.52.0):** Verhängt eine Aktion einen Zustand nur bis zu einer Größe („Wenn das Ziel eine Kreatur von höchstens großer Größe ist, wird es gepackt“, „Medium or smaller“, „höchstens eine Größe größer als du“), prüft das Aktionsfeld die Größe jedes Ziels: Bei zu großen Zielen ist der Zustand nicht vorausgewählt, der Chip zeigt „(zu groß)“ und daneben steht „Ziel zu groß – nur höchstens Groß“. Du kannst ihn trotzdem per Klick setzen. Das gilt auch für Zustände aus dem Rettungswurf nach einem Treffer und im Mehrfachangriff. Die Größe kommt vom Teilnehmer im Tracker (unbekannt = mittelgroß).

## 5. Abenteuer und Szenen

- **Abenteuer** = ein Handlungsbogen mit Aufhängern, beteiligten Fraktionen und Szenen.
- **Szene** = ein Abschnitt am Spieltisch: Ort, Vorlesetext, Beteiligte & Gegner, Taktik, Karte, Stimmungsmusik und Verzweigungen („Wenn die Gruppe X tut → Szene Y“).
- **Encounter-Schwierigkeit** (Regeln 2024) rechnet die Szene selbst aus den Gegnern und der Gruppe aus.
- **Battlemap verknüpfen:** In der Szene eine Karte mit Raster wählen – dann startet der Kampf direkt auf dieser Karte.
- **Musik verknüpfen:** Unter „Stimmungsmusik“ eine Stimmung wählen – sie startet, wenn die Szene am Spieltisch aktiv wird.

**Abenteuer importieren (0.53.0):** In der Abenteuerliste „Importieren“ → „Datei wählen…“. Eine JSON-Datei im Abenteuer-Format legt in der aktiven Kampagne ein ganzes Abenteuer an: Fraktionen, Orte und Räume mit Vorlesetexten und Geheimnissen, NPCs mit Dialogen und Werten (auch aus Kreaturen des Regelwerks), Karten aus den Kartenvorlagen samt Stockwerken, Szenen mit Gegnern (auch einzeln eingestellt), Verzweigungen und Belohnungen, Quests, Handouts und Zufallstabellen. Zuerst zeigt ein Probelauf, was entsteht, und listet Hinweise (z. B. unbekannte Felder oder Verweise, die es nicht gibt); erst „Importieren“ speichert – alles oder nichts. „Format-Blueprint“ und „Beispiel-Abenteuer“ laden die Beschreibung (`docs/ABENTEUER-FORMAT.md`) und ein Beispiel herunter – beides kannst du Claude geben, um ein Abenteuer in genau diesem Format entwerfen zu lassen (Vorlage für die Anfrage im Blueprint, §1). Verweise auf Einträge, die es in der Kampagne schon gibt, gehen über den Namen.

**Abenteuer exportieren (0.71.0):** Im Abenteuer oben **„Exportieren“** erzeugt eine JSON-Datei im selben Format, zum Sichern, Teilen oder für eine andere Kampagne. Dort importierst du sie in der Abenteuerliste mit „Importieren“.
- **Was mitkommt:** Szenen und Quests des Abenteuers, ihre Orte samt Gebäuden und Räumen darin, wer dort anzutreffen ist, Beteiligte und Gegner mit Werten (auch aus Vorlagen), Fraktionen samt Mitgliedern, gebaute Karten mit Stockwerken und alles, worauf Texte verweisen.
- **Zum Dazuwählen:** Einträge ohne jeden Bezug, z. B. ein Handout, auf das kein Text verweist, hakst du im Dialog unter „Zusätzlich mitnehmen?“ an.
- **Was nicht mitkommt:** Bilder, also Porträts, Bildkarten und Handout-Bilder. Die Szenen verweisen nach dem Import dann auf keine Karte.

**Dialoge bei NPCs:** Im NPC unter „Rollenspiel“ steht das Feld „Dialoge & typische Sätze“ (nur für dich). Im Spieltisch erscheint es bei NPCs, die nicht Gegner sind, unter Stimme und Motivation.

## 6. Am Spieltisch

Seitenleiste → **Spieltisch**. Alles für den laufenden Abend auf einer Seite:

- **Aufgeräumt (0.67.0):**
  - Oben stehen nur noch drei Hauptknöpfe: **Kampf** (Alt+K), **Begegnung** (Alt+I) und **Zeigen ▾** mit Quests zeigen, Schwarzbild (Alt+B) und Spielerfenster öffnen.
  - Unter **Mehr ▾** findest du: Kurze Rast, Lange Rast (zweiter Klick bestätigt), Neue Sitzung und Sitzung abschließen.
  - **Szene** und **Ort** stehen groß darunter.
  - Am Ende der Szene stehen Knöpfe **„→ nächste Szene“**: die Verzweigungen der Szene (mit Bedingung) oder sonst die nächste geplante Szene des Abenteuers. Ein Klick markiert die aktuelle Szene als gespielt und macht die nächste aktiv.
  - Leere Kästen verschwinden: Regeln stehen als eine Zeile da, solange nichts angeheftet ist, und „Offene Fäden“ erscheinen nur, wenn es welche gibt. „Begegnungen dieser Sitzung“ ist zum Aufklappen.

- **Sitzung** oben wählen. Die anwesenden SC stehen mit RK, passiver Wahrnehmung, Initiative und TP darunter. TP ändern: Zahl tippen, **Enter = Schaden**, **Umschalt+Enter = Heilung**.
- **Aktive Szene** wählen → Vorlesetext, Beteiligte, Taktik und Stat-Blöcke sind da. „Vorlesetext zeigen“ / „Porträt zeigen“ schickt es an die Spieler.
- **Aktueller Ort (0.57.0):** Unter der Szene wählst du, wo die Gruppe gerade ist – auch ganz ohne Szene, wenn sie spontan in einen Laden geht. Angezeigt werden Vorlesetext (mit „Vorlesetext zeigen“), „Auf den zweiten Blick“, die Geheimnisse mit Fertigkeit und SG zum Abhaken, DM-Notizen, wer hier anzutreffen ist und die Karten des Orts (öffnen oder den Spielern zeigen). Mit „Hinein:“ gehst du in Räume darunter, mit den Brotkrümeln oder „nach oben“ zurück (z. B. auf die Straße). Wählst du eine Szene, springt der Ort auf ihren Ort. Der Ort bleibt je Kampagne gespeichert, auch nach dem Neuladen.
- **NPCs an Orten von der NPC-Seite (0.60.0):** Auf der NPC-Seite (Bearbeiten) unter „Wo zu finden:“ – „+ Ort“ ordnet den NPC einem Ort zu (Ort, Rolle – vorbelegt mit dem Titel –, wann), das × entfernt ihn dort wieder. Beschreibung für die Spieler und Dialog-Optionen für diesen Ort pflegst du am Ort.
- **Tageszeit (0.58.0):** Über dem aktuellen Ort wählst du „Alle · Morgen · Tag · Abend · Nacht“. „Hier anzutreffen“ (bei der Szene und beim Ort) zeigt dann nur, wer zu dieser Zeit da ist – die App liest das Feld „wann“: „tagsüber“, „mittags“, „Öffnungszeiten“ = Tag; „abends“, „Schankzeit“ = Abend; „nachts“, „Nachtwache“ = Nacht; „morgens“, „früh“ = Morgen; „morgens bis abends“ oder „abends – morgens“ zählt alles dazwischen. „immer“ oder leer = immer da; Unbekanntes („bei Vollmond“) wird sicherheitshalber immer gezeigt. Wer gerade nicht da ist, steht zugeklappt unter „+N zu anderen Zeiten“. Am Ort schlägt das Feld „wann“ passende Werte vor.
- **Hier anzutreffen:** Unter der Szene stehen alle NPCs, die am Ort der Szene anzutreffen sind – auch aus den Räumen darunter und aus dem Gebäude, in dem ein Raum liegt. Aufklappen zeigt „Was die Spieler sehen“, die Dialoge für diesen Ort und die allgemeinen Dialoge des NPCs. **„Den Spielern zeigen“** schickt Porträt, öffentlichen Namen und die Beschreibung für die Spieler in die Spieleransicht.
- **Offene Fäden** und **Begegnungen dieser Sitzung** im Blick; neue Begegnung mit **Alt+I**.
- **Schnellnotiz:** kurz tippen, landet mit Uhrzeit in der Sitzung.
- **Rast (unter „Mehr“):** „Kurze Rast“ setzt Paktmagie und Ressourcen „kurze Rast“ der Anwesenden zurück (Trefferwürfel hakst du am Bogen ab); „Lange Rast“ füllt TP, Zauberplätze, Ressourcen und Trefferwürfel auf und senkt Erschöpfung um 1.
- **Ungeplanter Kampf:** einfach **Alt+K** – der Tracker startet mit den anwesenden SC; Gegner über das Suchfeld dazu (auch ganz ohne Werte als freier Name).

## 7. Kampf

**Initiative-Tracker** (Alt+K am Spieltisch):
- Teilnehmer per Suchfeld hinzufügen (SC, Kampagne, Vorlagen, Bibliothek, Regelwerk, freier Name). Initiative eintragen; „NPCs würfeln“ würfelt für alle Gegner ohne Wert.
- **Alt+→ / Alt+←** = nächster / vorheriger Zug.
- TP, Zustände (mit Regelkarte per Klick), Konzentrationsprüfung, Todesrettungswürfe, legendäre Aktionen und Reaktion werden mitgeführt.
- „Spielern zeigen“ → Reihenfolge in der Spieleransicht, ohne Gegner-TP.

**Kampfkarte** (Seitenleiste „Kampfkarte“ oder Alt+K bei Szene mit Battlemap):

- **Werkzeugleiste (0.69.0):**
  - Sichtbar bleiben Lineal (M), Bereich (B), Aufdecken (N), Nebel, Sicht der SC und Zurück.
  - Unter **„Karte ▾“** liegen Gelände ändern (G), Licht, Raster ein-/ausblenden, Alles verdecken (zweiter Klick bestätigt) und Im Kartenbau bearbeiten.
  - Der Tastatur-Knopf rechts neben dem Zoom zeigt alle **Tastenkürzel**.
- Figuren aus „Nicht auf der Karte“ auf die Karte ziehen; Ziehen zeigt die Strecke (jedes Feld 1,5 m, auch diagonal).
- **M** Lineal, **B** Wirkungsbereich (Kegel, Kugel, Linie …, zeigt Betroffene), **N** Nebel aufdecken, **Strg+Z** Bewegung zurück.
- „Spielern zeigen“ – Spieler sehen die Karte live, aber keine TP und keine verborgenen Figuren.
- Schadenswürfe aus dem Würfelfeld lassen sich direkt auf eine Figur anwenden.
- **Gebaute Karten** rechnen mit: Beim Ziehen siehst du den Weg und die Kosten inkl. schwierigem Gelände (rot = zu weit, „kein Weg (Wand)“, „nicht betretbar“ – ablegen darfst du trotzdem). Figur wählen und auf ein Ziel zeigen → Abstand und **Deckung**. Seit 0.62.0 gibt auch eine andere Kreatur zwischen Angreifer und Ziel halbe Deckung (Regeln 2024), angezeigt mit ihrem Namen, z. B. „halbe Deckung (Goblin 1)“. Das gilt im Aktionsfeld genauso (+2 RK). Figuren bei 0 TP und Figuren auf anderen Stockwerken zählen nicht; Wände und Gegenstände mit stärkerer Deckung haben Vorrang. **Türen** per Klick öffnen/schließen (auch verschlossene und Geheimtüren). **G** = Gelände ändern: Hindernis, Untergrund, Wand, Entfernen. Alles mit **Strg+Z** zurück.
- „Bearbeiten“ führt in den Kartenbau für größere Umbauten.

## 8. Spieleransicht

Zwei Wege, den Spielern etwas zu zeigen:

- **F9** schaltet das eigene Fenster zwischen DM- und Spieleransicht um (z. B. zweiter Bildschirm gespiegelt).
- **Spielerfenster** (Seitenleiste) öffnet ein zweites Fenster nur für die Spieler – das ziehst du auf den Fernseher/Beamer und arbeitest im ersten weiter.

Gezeigt wird, was du freigibst: Vorlesetext, Porträt, Handout, Karte mit Nebel, Kampfkarte, Initiative, Quests. **Alt+B** = Schwarzbild. DM-Daten (Geheimnisse, Notizen, Stat-Blöcke, TP der Gegner) kommen dort technisch nie an.

## 9. Regeln, Würfeln, Zufallstabellen, Musik

- **Regeln (Alt+R):** SRD 5.2.1 auf Deutsch und Englisch – Zustände, Aktionen, Zauber, Ausrüstung, Kreaturen, Klassen, Spezies, Talente. Präfixe filtern (z. B. `z: liegend` für Zustände, `zb: feuer` für Zauber). Regeln anpinnen für den Spieltisch; eigene **Hausregeln** pro Kampagne.
- **Würfeln (Alt+W):** `2W6+3`, `1d20+5`, `4W6kh3`, Vorteil/Nachteil. In jedem Stat-Block sind Angriffsbonus und Schaden anklickbar (Krit bei 20).
- **Zufallstabellen:** eigene Tabellen (eine Zeile pro Eintrag, Gewicht mit „3×“ vorne). Würfeln per Klick, Ergebnis „Als Schnellnotiz“.
- **Musik (Alt+M):** eigene Tracks in `%APPDATA%\DM-Assistent\musik\<Stimmung>\`. Alt+1…9 wechselt die Stimmung, Alt+0 blendet aus, Alt+. nächster Titel, Alt+↑/↓ Lautstärke.

## 10. Nach der Sitzung

- Am Spieltisch **„Sitzung abschließen“** → Zusammenfassung schreiben, gespielte Szenen und Quests werden festgehalten, ein Backup entsteht.
- Begegnungen und Haltungen nachtragen, offene Fäden schließen.
- Zum Teilen oder Archivieren: Übersicht → „Export, Import und Umzug“ → **Kampagne exportieren** (ZIP mit Bildern, JSON oder Markdown). Import einer ZIP stellt eine Kampagne komplett wieder her.

## 11. Tastenkürzel

| Kürzel | Wirkung | Wo |
|---|---|---|
| Strg+K | Alles durchsuchen und hinspringen | überall |
| Alt+N | Neuen Eintrag anlegen | in Listen |
| Alt+I | Begegnung schnell erfassen | überall |
| Alt+R | Regelsuche | überall |
| Alt+W | Würfelfeld | überall |
| Alt+K | Kampf beginnen / Spieltisch ↔ Kampfkarte | Spieltisch, Kampfkarte |
| Alt+→ / Alt+← | Nächster / vorheriger Zug | Initiative-Tracker |
| F9 | Spieleransicht an/aus | überall |
| Alt+B | Schwarzbild für die Spieler | überall |
| Alt+M | Musik Start/Pause | überall |
| Alt+1…9 / Alt+0 | Stimmung wählen / Musik aus | überall |
| Alt+. / Alt+↑ / Alt+↓ | Nächster Titel / lauter / leiser | überall |
| V / P / A | Verschieben / Pin setzen / Aufdecken | Karte |
| M / B / N / G | Lineal / Wirkungsbereich / Nebel aufdecken / Gelände | Kampfkarte |
| Pfeiltasten (Umschalt) | Figur 1 (2) Felder bewegen | Kampfkarte |
| Strg+Z | Letzte Bewegung oder Kartenänderung zurück | Kampfkarte |
| Entf | Gewählten Wirkungsbereich löschen | Kampfkarte |
| Enter / Umschalt+Enter | Schaden / Heilung | TP-Feld am Spieltisch |
| V / P / R / F / O | Auswahl / Pinsel / Fläche / Füllen / Raum | Kartenbau |
| W / D / G / T / X | Wand / Tür / Gegenstand / Text / Radierer | Kartenbau |
| [ / ] | Pinsel kleiner / größer | Kartenbau |
| Q / E | Gegenstand links / rechts drehen | Kartenbau |
| Strg+Z / Strg+Y | Rückgängig / Wiederholen | Kartenbau |
| Strg+D / Entf | Auswahl verdoppeln / löschen | Kartenbau |
| A / B | Ausschnitt / Baustein | Kartenbau |
| Strg+C / Strg+X / Strg+V | Ausschnitt kopieren / ausschneiden / einsetzen | Kartenbau |
| R | Neu würfeln | Schnellkarte |
| Leertaste + Ziehen | Karte verschieben | Kartenbau |
| Esc | Abbrechen, Auswahl aufheben | überall |

## 12. Häufige Fragen

**Wo kommen neue Monster rein?** Als JSON-Datei in den Monster-Ordner (Vorlagen → Bibliothek → „Ordner öffnen“), dann „Neu einlesen“. Das Format steht in der `LIESMICH.txt` dort. Die Sammlung bleibt nur auf deinem Rechner.

**Ein Gegner fehlt mitten im Kampf?** Im Tracker unter „Teilnehmer hinzufügen“ den Namen tippen – auch ohne Treffer kannst du ihn mit Enter als freien Namen anlegen und TP/RK von Hand eintragen.

**Die Spieler sehen den Kampf nicht?** Im Tracker bzw. auf der Kampfkarte „Spielern zeigen“ einschalten. Ohne Freigabe bleibt die Spieleransicht schwarz – das ist gewollt.

**Ich habe etwas gelöscht.** Sofort „Rückgängig“ in der Meldung klicken. Später: Gelöschtes ist nur in den Papierkorb verschoben und noch in der Datenbank – eine Wiederherstellungs-Ansicht gibt es noch nicht (Claude kann das nachrüsten). Im Notfall liegt in `%APPDATA%\DM-Assistent\backups` eine ältere Datenbank.

**Ich will eine neue Funktion.** Neue Claude-Session starten und sagen: „Lies `docs/HANDOVER.md` und setze … um.“
