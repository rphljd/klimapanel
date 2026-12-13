# Entscheidungen

Kurz notiert, wo die Vorgabe Spielraum liess oder die Umgebung etwas erzwang.

| Nr. | Thema | Entscheidung | Grund |
|---|---|---|---|
| 1 | Anzeige-Einheit | Temperaturen immer in °C, auch wenn Home Assistant auf °F steht. Intern wird normalisiert. | Vorgabe «SI-Einheiten, °C»; die Schwellen sind in °C definiert. |
| 2 | Mehrere Sensoren pro Raum | Rangfolge: manuelle Wahl → Temperatur-/Feuchtesensor des Bereichs in Home Assistant → normale Entitäten vor Diagnose-Entitäten → Geräte-/Prozessortemperaturen zuletzt → Alphabet. Es wird nie gemittelt. | Deterministisch und nachvollziehbar. |
| 3 | Bevorzugter Sensor fällt aus | Der nächste Sensor mit gültigem Wert liefert, markiert als Ersatz (`fallback`). | Lieber ein gekennzeichneter Ersatzwert als ein leerer Raum. |
| 4 | Veraltete Werte | Älter als 24 h (`staleHours`) gilt als «keine Daten». Massgebend ist `last_updated`. | Ein Sensor, der stabil denselben Wert meldet, aktualisiert `last_updated` nicht immer; 24 h ist deshalb bewusst grosszügig. |
| 5 | Aussen / unbeheizt | Aus dem Bereichsnamen geraten (Garten, Balkon, Aussen … / Keller, Wintergarten, Garage …), pro Raum überschreibbar. Aussen wird nichts bewertet, unbeheizt die Temperatur nicht. | Sonst steht im Winter dauerhaft «zu kalt». Die Namenserkennung ist eine Heuristik. |
| 6 | Räume ohne Klimasensoren | Ausgeblendet, mit Hinweiszeile «n Bereiche ohne Klimasensoren». | Leere Kacheln sind Rauschen. |
| 7 | Sensoren ohne Bereich | Eigene, eingeklappte Liste «Sensoren ohne Bereich» statt eines Pseudo-Raums. | Ein Pseudo-Raum müsste unter fremden Sensoren einen «primären» wählen. |
| 8 | Handlungsbedarf | Zählt Räume mit Bewertung schlecht oder sehr schlecht, nicht «mittel». | Sonst ist der Chip fast immer rot. |
| 9 | VOC, IAQ | Keine Norm für ppb und IAQ-Index: Herstellerskalen (Airthings, Bosch BSEC) als Standard. PM1 und Luftdruck werden nicht bewertet. | Ehrlicher als erfundene Grenzwerte. |
| 10 | Icons | Eigene Linien-Icons als Inline-SVG statt `ha-icon`. | Panel, Karte und Tests laufen ohne Home Assistants Icon-Lader. |
| 11 | Dev-Instanz | Hier lief Home Assistant Core 2026.12.2 direkt aus PyPI in einem venv, nicht im Container. `dev/docker-compose.yml` ist geschrieben, aber **nicht ausgeführt**. | Die Sandbox konnte die Images nicht laden (ghcr-Blob-Host gesperrt, Docker Hub 429). |
| 12 | Verlauf der Demo | 30 Tage Stundenwerte über `recorder/import_statistics`. Die Sparkline fragt 5-Minuten-Statistik, dann Stundenstatistik, dann den Rohverlauf. | Eine frische Instanz hat keinen Verlauf; im echten Haus greift die 5-Minuten-Statistik. |
| 13 | Lovelace-Karte | Alle Karten einer Seite teilen sich einen Rechenkern (`acquireEngine`). Der Raumdialog der Karte hängt direkt an `document.body`. | Einmal laden und rechnen statt je Karte; kein Dashboard-Layout kann den Dialog beschneiden. |
| 14 | Sprache der Karte | Die Sprachwahl der Integration kommt über `klimapanel/settings/get` mit, nicht nur über die Panel-Konfiguration. | Die Karte hat keinen Zugriff auf die Panel-Konfiguration. |
| 15 | Marken-Icon | `custom_components/klimapanel/brand/icon.png` (eigene Grafik). | Home Assistant liefert Icons eigener Integrationen aus diesem Ordner (im Quellcode von 2026.12 geprüft); ältere Versionen zeigen ein Platzhalter-Icon. |
| 16 | E2E in der CI | Der Workflow fährt Unit-Tests, pytest, hassfest und HACS-Validierung, aber keine Playwright-Tests. | Die brauchen eine laufende Instanz mit Demo-Haus; lokal mit `dev/` ausführbar. |
| 17 | Python-Tests | `pytest-homeassistant-custom-component` bringt eine eigene Home-Assistant-Version mit (hier 2026.10.4), die Dev-Instanz lief mit 2026.12.2. | Beide Versionen sind damit abgedeckt; 2024.7 (Mindestversion) wurde **nicht** ausgeführt. |
