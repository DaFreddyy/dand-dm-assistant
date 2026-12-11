# Plan: Nutzbarkeit für den DM

Stand: 11.12.2026 · Auftrag Fred: „als GM ist es alles sehr komplex und unübersichtlich – analysiere und mache einen Plan“.

## Befund (Laptop 1366 × 768, Beispiel-Abenteuer, 4 SC)

1. **Navigation flach und lang:**
   - 18 Module ohne Gruppen, Vorbereitung und Spiel gemischt.
   - Auf dem Laptop endete der obere Teil bei „Orte“. Abenteuer, Karten, Quests, Handouts, Regeln und Tabellen waren nur nach Scrollen in der Leiste sichtbar.
   - Die Übersicht wiederholt nur die Module als Kacheln; was als Nächstes ansteht, steht nirgends.
2. **Alles ist ein Formular:**
   - NPC, Ort, Szene und Abenteuer öffnen immer im Bearbeiten-Modus, am Tisch will man aber lesen.
   - In Textfeldern steht Roh-Markup wie `[[random_table:1|Gerüchtetabelle]]`.
3. **Das Kontextpanel frisst Platz:** Rechts sind dauerhaft 288 px belegt, meist mit Hinweistexten. Auf dem Laptop fehlte der Platz, z. B. war der Regel-Kasten im Spieltisch abgeschnitten.
4. **Doppelte Konzepte und uneinheitliche Begriffe:**
   - Ein NPC hat drei Ortsfelder: „Ansässig in“, „Hält sich gerade auf in“ und „Anzutreffen“.
   - „Sitzungsmodus“ und „Spieltisch“ meinten dieselbe Seite.
   - Für die Spieleransicht gab es mehrere Wörter: „Spieleransicht“, „Präsentationsfenster“, „Präsentation“.
   - „NPC“ und „NSC“ standen gemischt.
5. **Der Spieltisch hat keine Rangordnung:**
   - Acht gleich große Knöpfe.
   - Szene und Ort sind kleine Dropdowns.
   - Viele leere Kästen mit Erklärsätzen.
6. **Die Kampfkarte hat zu viele Knöpfe:** etwa 15 gleichrangige Knöpfe in der Werkzeugleiste.

## Phasen

Jede Phase wird ein eigener PR mit Doku, Tests und einer Prüfung bei 1366 × 768.

| Phase | Inhalt | Status |
|---|---|---|
| 1 Ordnung | Seitenleiste in einklappbaren Gruppen (Am Tisch, Vorbereitung, Nachschlagen, Archiv), passt ohne Scrollen auf den Laptop; Kontextpanel nur bei einem Eintrag, auf schmalen Bildschirmen zu (Knopf mit Zahl); leere Kontextbereiche einzeilig mit Tooltip; Begriffe: Spieltisch, Spieleransicht (F9), Spielerfenster, NPC | ✅ 0.65.0 |
| 3 Lesen statt Formular | NPC, Ort, Szene und Abenteuer öffnen als Leseansicht. Das Wichtigste steht oben, Links sind klickbar, „Bearbeiten“ (E) schaltet auf das heutige Formular. Am Spieltisch immer Leseansicht. | ✅ 0.66.0 (überall Standard; neue/fast leere Einträge im Formular; Doppelklick springt ins Feld) |
| 4 Spieltisch aufräumen | Szene und Ort groß oben, mit „Nächste Szene →“ aus dem Abenteuer. Drei Hauptknöpfe (Kampf, Begegnung, Zeigen), der Rest unter „Mehr“. Leere Kästen ausblenden, aktive Szene als Leseansicht. | ✅ 0.67.0 (nächste Szene über Verzweigungen bzw. Reihenfolge) |
| 2 Startseite als Cockpit | Nächste Sitzung, aktives Abenteuer mit nächsten Szenen, offene Fäden, zuletzt bearbeitet. Knöpfe „Sitzung starten“ und „Weiter vorbereiten“. Beschreibung einklappbar. | ✅ 0.68.0 |
| 5 Kampfkarte entschlacken | Werkzeuge gruppiert (Messen, Sicht/Nebel, „Karte bearbeiten ▾“), Seltenes ins Menü, Tastenkürzel-Übersicht unter „?“. | ✅ 0.69.0 |
| 6 NPC-Orte zusammenführen | „Wo zu finden“ (Liste mit Tageszeit; „Ansässig in“ wird Eintrag „wohnt hier“) plus „gerade hier“ als Zustand des Spieltischs. Datenmigration, OK von Fred am 11.12. | ✅ 0.66.1 |
| dauerhaft | Ein Test öffnet jede Seite bei 1366 × 768 und meldet abgeschnittene oder seitlich überstehende Inhalte. | ✅ 0.69.0 `tools/laptop-check.mjs` (lokal mit Playwright, nicht in der CI); fand gleich die scrollende Seitenleiste bei Nachschlagen/Archiv → Akkordeon |

Reihenfolge: 1 → 3 → 4 → 2 → 5 → 6.
