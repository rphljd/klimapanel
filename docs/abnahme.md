# Abnahmebericht KlimaPanel 0.1.0

Stand 13.12.2026. «Echt» = gegen eine laufende Home-Assistant-Instanz (Core 2026.12.2 aus PyPI in einem Python-venv,
Demo-Haus mit 3 Etagen, 14 Bereichen, 32 Sensoren). «Mock» = simuliertes `hass`-Objekt ohne Home Assistant.

| Anforderung | Test | Ergebnis |
|---|---|---|
| Sensorerkennung über `device_class` und Einheit, Einheiten-Umrechnung | `npm test` (model, Mock) | bestanden |
| Zuordnung Entität → Gerät → Bereich → Etage, «nicht zugeordnet» | `npm test` (Mock); E2E «Räume nach Etagen gruppiert» (echt) | bestanden |
| Primärsensor-Heuristik, manuelle Wahl, nie mitteln | `npm test` (Mock) | bestanden |
| Nicht verfügbar / veraltet = «keine Daten», nie 0 | `npm test` (Mock) | bestanden |
| Bewertung nach Grenzwerten, Überschreibung je Haus / Raum | `npm test` (Mock); E2E «geänderter Grenzwert wirkt» (echt) | bestanden |
| Taupunkt, absolute Feuchte, Schimmelrisiko, Lüftungsrat | `npm test` (psychro, advice, air; Mock) | bestanden |
| Verlauf: Statistik / Rohverlauf lesen, Raster, Lücken | `npm test` (Mock); E2E Raumdetail 24 h und 7 Tage, Heatmap ≥ 22 von 24 Stunden gefüllt (echt) | bestanden |
| Übersetzungen de / en vollständig und gleich | `npm test` (i18n) | bestanden |
| Config Flow ohne Pflichtfelder | pytest (HA 2026.10.4); `dev/setup.mjs` über REST (echt, 2026.12.2) | bestanden |
| Zweite Einrichtung verhindert | pytest | bestanden |
| Panel registriert, Frontend-Dateien ausgeliefert, Karte als Zusatzmodul | pytest; E2E (echt) | bestanden |
| Options Flow (Name, Icon, Sprache, nur Admins) | pytest | bestanden; in der Oberfläche nicht von Hand durchgeklickt |
| Einstellungen speichern / laden, überleben Neustart | pytest; E2E «überleben Reload» (echt, Browser-Reload) | bestanden; Neustart von Home Assistant nur über pytest-Storage simuliert |
| Schreibrecht nur für Admins, eigene Kopie je Benutzer | pytest | bestanden; im Browser nicht mit einem Nicht-Admin geprüft |
| Änderungen erreichen andere offene Bildschirme | pytest (subscribe) | bestanden; nicht mit zwei Browsern geprüft |
| Laden und Entladen des Eintrags | pytest | bestanden |
| Panel lädt ohne Konsolenfehler | E2E, 390×844, 1024×768, 1920×1080, je hell und dunkel (echt) | bestanden |
| Farbschema folgt Home Assistant | E2E (echt) | bestanden |
| Filter-Chips, Raumdetail, Vergleich, Lüften, Einstellungen | E2E (echt) | bestanden |
| Raum aus- und einblenden, ungültiger Grenzwert abgelehnt | E2E (echt) | bestanden |
| Lovelace-Karte in normalem Dashboard: Kacheln, Raum, Heatmap, Dialog | E2E, hell und dunkel (echt) | bestanden |
| Visueller Karten-Editor | E2E prüft nur Registrierung (`getConfigElement`, `window.customCards`) | **nicht getestet** (Editor-Formular nie in der Oberfläche geöffnet) |
| Barrierefreiheit | axe-core 4, WCAG 2 A/AA, alle Hauptansichten hell und dunkel (echt); Escape schliesst Dialog | bestanden; Lighthouse **nicht ausgeführt**; kein Test mit Screenreader |
| Performance 50 Räume × 5 Sensoren, erster Aufbau < 1 s | `tests/e2e/perf.mjs` (Mock): 82–95 ms, mit 4-fach gedrosselter CPU rund 305 ms | bestanden |
| Gedrosselte Aktualisierung | `perf.mjs`: 200 Zustandsänderungen → 12 DOM-Änderungen, Anzeige korrekt | bestanden |
| hassfest | lokal aus dem Core-Quellcode 2026.12.2: «Invalid integrations: 0» | bestanden (vor der letzten kleinen Änderung am Options Flow; danach nicht wiederholt) |
| HACS-Validierung | Workflow `.github/workflows/validate.yml` | **nicht getestet** (läuft nur als GitHub Action) |
| GitHub-Workflow insgesamt | – | **nicht getestet** (kein Repository auf GitHub) |
| Installation über HACS | – | **nicht getestet** |
| Docker-Dev-Umgebung `dev/docker-compose.yml` | – | **nicht getestet** (Images in der Sandbox nicht ladbar) |
| Home Assistant 2024.7 (Mindestversion) | Backend-APIs im Wheel 2024.7.0 nachgeschlagen | **nicht ausgeführt**; Frontend dort ungeprüft |
| °F-Instanz, echte Sensor-Hardware, Safari / iOS, altes Wandtablet | – | **nicht getestet** (Unit-Test der Umrechnung vorhanden; Browser war nur Chromium) |
| Quellen der Grenzwerte | – | **nicht geprüft** (aus dem Gedächtnis zitiert) |

Zahlen: 48 Unit-Tests, 12 Backend-Tests, 50 E2E-Prüfungen, 2 Performance-Läufe – alle bestanden.
