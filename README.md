# KlimaPanel

Wichtig: Dieses Repository wurde KI-generiert und ist für mich gedacht.
Raumklima und Luftqualität des ganzen Hauses als eigenes Panel in Home Assistant – ohne Konfiguration.
KlimaPanel liest Bereiche, Etagen und Sensoren aus Home Assistant, ordnet sie den Räumen zu, bewertet die Werte
und zeigt, wo gelüftet werden sollte.

[English version](README.en.md)

![Übersicht dunkel](docs/screenshots/desktop-dark.png)

| Raumdetail | Vergleich (Heatmap) | Lüften |
|---|---|---|
| ![Raumdetail](docs/screenshots/desktop-dark-room.png) | ![Vergleich](docs/screenshots/desktop-dark-compare.png) | ![Lüften](docs/screenshots/desktop-dark-air.png) |

| Hell | Handy | Lovelace-Karte |
|---|---|---|
| ![Hell](docs/screenshots/desktop-light.png) | ![Handy](docs/screenshots/phone-light.png) | ![Karte](docs/screenshots/card-dark.png) |

## Was es kann

- **Übersicht «Haus»**: eine Kachel pro Raum, nach Etagen gruppiert, mit Temperatur, Bewertung in Text und Farbe,
  Nebenwerten (Feuchte, CO₂, Feinstaub, VOC, Radon), Solltemperatur, offenem Fenster und 24-h-Verlauf.
  Filter färben alle Kacheln nach einer Grösse ein; «Kritische zuerst» sortiert nach Handlungsbedarf.
- **Raumdetail**: Temperaturring, Skalen je Messgrösse, Taupunkt, absolute Feuchte, Verlauf über 24 h / 7 Tage / 30 Tage
  und Empfehlungen in Klartext.
- **Vergleich**: Heatmap Räume × 24 Stunden und Rangliste (wärmster, kältester, feuchtester Raum, höchstes CO₂).
- **Lüften**: vergleicht die absolute Feuchte innen und aussen und sagt je Raum, ob Lüften entfeuchtet.
  Dazu eine Näherung für das Schimmelrisiko an kalten Wänden.
- **Lovelace-Karte** `custom:klimapanel-card` für normale Dashboards (Kacheln, Raumdetail oder Heatmap).
- Hell und dunkel (folgt Home Assistant), Handy / Tablet / Desktop, Deutsch und Englisch, Lite-Modus für schwache Tablets.
- Keine Cloud, keine Telemetrie, keine externen Schriften, kein Build-Schritt.

## Installation mit HACS

Voraussetzung: Home Assistant 2024.7 oder neuer und [HACS](https://hacs.xyz).

1. HACS öffnen → Menü ⋮ oben rechts → **Benutzerdefinierte Repositories**.
2. Repository-URL `https://github.com/rphljd/klimapanel` eintragen, Typ **Integration**, **Hinzufügen**.
3. In HACS nach «KlimaPanel» suchen → **Herunterladen**.
4. Home Assistant **neu starten**.
5. **Einstellungen → Geräte & Dienste → Integration hinzufügen → KlimaPanel** → **Absenden**. Es gibt keine Pflichtfelder.
6. In der Seitenleiste erscheint «KlimaPanel».

### Manuell

Den Ordner `custom_components/klimapanel` aus diesem Repository nach `<config>/custom_components/klimapanel` kopieren,
Home Assistant neu starten, dann Schritt 5 und 6 wie oben.

## Lovelace-Karte

Die Karte wird mit der Integration geladen; ein Eintrag unter «Ressourcen» ist nicht nötig.
Dashboard bearbeiten → **Karte hinzufügen** → «KlimaPanel». Alle Angaben sind freiwillig:

```yaml
type: custom:klimapanel-card
view: tiles        # tiles (Standard) | room | heatmap
floor: erdgeschoss # Etagen-ID oder Liste; ohne Angabe alle Etagen
area: buro         # Bereichs-ID oder Liste; für view: room nötig
title: Erdgeschoss
filter: all        # nur tiles: all | temperature | humidity | co2 | pm25
```

## Unterstützte Sensoren

Erkannt wird über `device_class` und Einheit, nicht über Namen.

| Messgrösse | `device_class` | Einheiten | Bewertet |
|---|---|---|---|
| Temperatur | `temperature` | °C, °F, K (Anzeige immer °C) | ja |
| Relative Feuchte | `humidity` | % | ja |
| CO₂ | `carbon_dioxide` | ppm | ja |
| Feinstaub | `pm25`, `pm10`, `pm1` | µg/m³ | PM2.5 und PM10 |
| VOC | `volatile_organic_compounds` (µg/m³, mg/m³), `volatile_organic_compounds_parts` (ppb, ppm) | | ja (Herstellerskala) |
| Luftqualitätsindex | `aqi` | – | ja (Herstellerskala) |
| Radon | Einheit Bq/m³ oder pCi/L (es gibt keine `device_class`) | | ja |
| Luftdruck | `atmospheric_pressure`, `pressure` (nur 800–1100 hPa) | hPa, mbar, Pa, kPa … | nein |
| Thermostat | Domäne `climate` | | Solltemperatur, Heizbetrieb |
| Fenster / Türen | `binary_sensor` mit `window`, `door`, `opening`, `garage_door` | | «Fenster offen» |
| Wetter | Domäne `weather` | | Aussenwerte, falls kein Aussensensor |

## Raumzuordnung

- Ein Sensor gehört zum Bereich seiner Entität, sonst zum Bereich seines Geräts. Bereiche werden nach Etagen gruppiert.
- Hat ein Raum mehrere Sensoren derselben Grösse, gilt: manuelle Wahl in den KlimaPanel-Einstellungen → der im Bereich
  hinterlegte Temperatur-/Feuchtesensor (Einstellungen → Bereiche → Bereich bearbeiten) → übrige Sensoren alphabetisch.
  Es wird **nie gemittelt**. Fällt der gewählte Sensor aus, springt der nächste ein und ist als «Ersatz» markiert.
- Nicht verfügbare oder über 24 h alte Werte gelten als «keine Daten» – nie als 0.
- Bereiche mit Namen wie Garten, Balkon, Aussen gelten als **Aussenbereich** (liefern das Aussenklima, werden nicht bewertet);
  Keller, Garage, Wintergarten als **unbeheizt** (Temperatur wird nicht bewertet). Beides lässt sich je Raum umstellen.
- Sensoren ohne Bereich stehen in der eingeklappten Liste «Sensoren ohne Bereich».

### Sensor wird nicht erkannt?

1. **Entwicklerwerkzeuge → Zustände**: hat die Entität eine `device_class` aus der Tabelle oben und eine Einheit?
   Bei Template- oder MQTT-Sensoren `device_class` und `unit_of_measurement` setzen.
2. Ist die Entität oder ihr Gerät einem **Bereich** zugeordnet?
3. Ist der Zustand eine Zahl (nicht `unavailable`/`unknown`) und jünger als 24 h? Die Frist lässt sich in den Einstellungen ändern.
4. Ist der Raum in den KlimaPanel-Einstellungen ausgeblendet?
5. Erscheint der falsche Sensor: in den Einstellungen unter «Räume» den Sensor fest wählen.

## Grenzwerte

Standardwerte, je Haus und je Raum änderbar (Einstellungen → Grenzwerte):

| Grösse | gut | mittel | schlecht |
|---|---|---|---|
| CO₂ | < 800 ppm | 800–1000 ppm | > 1000 ppm (ab 1400 ppm «sehr hoch») |
| Relative Feuchte | 40–60 % | 30–40 %, 60–65 % | < 30 %, > 65 % |
| Temperatur (Wohnräume) | 20–23 °C | 18–20 °C, 23–25 °C | < 18 °C, > 25 °C |
| PM2.5 | < 10 µg/m³ | 10–25 µg/m³ | > 25 µg/m³ |
| PM10 | < 20 µg/m³ | 20–50 µg/m³ | > 50 µg/m³ |
| Radon | < 100 Bq/m³ | 100–300 Bq/m³ | > 300 Bq/m³ |
| VOC | < 250 ppb / 300 µg/m³ | bis 2000 ppb / 1000 µg/m³ | darüber |

Herkunft: CO₂ nach Pettenkofer-Wert, Umweltbundesamt und SIA 382/1; Feuchte nach BAG «Feuchtigkeit und Schimmel»;
Temperatur nach SIA 180 / EN 16798-1; Feinstaub nach WHO-Luftqualitätsleitlinien 2005; Radon nach Strahlenschutzverordnung
(Referenzwert 300 Bq/m³) und WHO (100 Bq/m³); VOC und IAQ nach Herstellerskalen (keine Norm).
**Hinweis:** Die Quellenangaben sind aus dem Gedächtnis zitiert und nicht Wort für Wort gegen die Originaldokumente geprüft.
Die Zahlen selbst entsprechen der Vorgabe des Projekts. KlimaPanel ist ein Komfort-Werkzeug, kein Messgerät und kein Ersatz für eine Fachbeurteilung.

**Schimmelrisiko**: Näherung. Angenommen wird eine Wandoberfläche, die 3 K kälter ist als die Raumluft; erreicht die
relative Feuchte dort 80 %, wird gewarnt. Wärmebrücken (Ecken, Fensterlaibungen) können deutlich kälter sein.
Absolute Feuchte und Taupunkt werden mit der Magnus-Formel gerechnet.

## Einstellungen

Im Panel unter «Einstellungen»: Akzentfarbe, Ecken, Glas-Effekt, Lite-Modus, Aussensensoren, Grenzwerte, je Raum
ein-/ausblenden, Art (beheizt / unbeheizt / aussen), Sensorwahl, Reihenfolge, eigene Grenzwerte.
Gespeichert wird in `.storage/klimapanel.settings` (Teil jedes Home-Assistant-Backups). Die gemeinsamen Einstellungen
ändern nur Administratoren; jeder Benutzer kann sich eine eigene Kopie anlegen.
Sprache, Name und Icon des Panels: Einstellungen → Geräte & Dienste → KlimaPanel → **Konfigurieren**.

## Entwicklung und Tests

Kein Build-Schritt: die Dateien in `custom_components/klimapanel/frontend` sind ES-Module und laufen so im Browser.

```bash
npm test
```

```bash
pip install -r requirements_test.txt && pytest
```

```bash
docker compose -f dev/docker-compose.yml up -d && node dev/setup.mjs
```

```bash
node tests/e2e/run.mjs && node tests/e2e/perf.mjs
```

- `npm test`: Unit-Tests der Logik (Erkennung, Bewertung, Taupunkt, Verlauf …), Node 22, ohne Abhängigkeiten.
- `pytest`: Config Flow, Panel, Websocket-API und Rechte mit `pytest-homeassistant-custom-component`.
- `dev/`: Wegwerf-Instanz mit Demo-Haus (3 Etagen, 14 Bereiche, 32 Sensoren, 30 Tage Verlauf). Zugangsdaten `dev` / `klimapanel-dev`
  gelten nur dort. Ohne Docker: `dev/run-local.sh` startet Home Assistant aus einem Python-venv.
- `tests/e2e/run.mjs`: Playwright gegen die Dev-Instanz (Panel, Einstellungen, Lovelace-Karte, hell/dunkel, drei Viewports),
  schreibt die Bilder nach `docs/screenshots`. Mit `AXE=/pfad/axe.min.js` zusätzlich axe-core (WCAG 2 A/AA).
- `tests/e2e/perf.mjs`: 50 Räume × 5 Sensoren mit simuliertem `hass`-Objekt.

Entscheide und Abweichungen stehen in [docs/decisions.md](docs/decisions.md), der Teststand in [docs/abnahme.md](docs/abnahme.md).

## Lizenz und Dank

[MIT](LICENSE). Die Schrift «Outfit» liegt lokal bei (SIL Open Font License 1.1).

Die Idee – Integration installieren, Panel erscheint, alles ergibt sich aus den Bereichen – stammt von
[HausPanel](https://github.com/alpacalabs-de/hauspanel) (MIT). KlimaPanel übernimmt dieses Prinzip für das Raumklima,
der Code ist eigenständig geschrieben.
