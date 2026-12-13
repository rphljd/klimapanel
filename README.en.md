# KlimaPanel

Room climate and air quality of the whole house as its own panel in Home Assistant, with no configuration.
KlimaPanel reads areas, floors and sensors from Home Assistant, assigns them to rooms, rates the values
and shows where to ventilate.

[Deutsche Version](README.md)

![Overview](docs/screenshots/desktop-dark.png)

## Features

- **House**: one tile per room, grouped by floor: temperature, rating as text and colour, secondary values
  (humidity, CO₂, particulates, VOC, radon), target temperature, open window, 24 h trend. Filters colour all tiles by one quantity.
- **Room detail**: temperature ring, a scale per quantity, dew point, absolute humidity, history for 24 h / 7 days / 30 days, plain-text advice.
- **Compare**: heatmap rooms × 24 hours and a ranking.
- **Ventilation**: compares absolute humidity inside and outside and says per room whether airing dries the room; mould risk approximation.
- **Lovelace card** `custom:klimapanel-card` for normal dashboards (tiles, room detail or heatmap).
- Light and dark (follows Home Assistant), phone / tablet / desktop, German and English, lite mode.
- No cloud, no telemetry, no external fonts, no build step.

## Installation with HACS

Requires Home Assistant 2024.7 or newer and [HACS](https://hacs.xyz).

1. HACS → menu ⋮ → **Custom repositories**.
2. Add `https://github.com/rphljd/klimapanel`, type **Integration**.
3. Search for "KlimaPanel" in HACS → **Download**.
4. **Restart** Home Assistant.
5. **Settings → Devices & services → Add integration → KlimaPanel** → **Submit**. There are no required fields.
6. "KlimaPanel" appears in the sidebar.

Manual: copy `custom_components/klimapanel` to `<config>/custom_components/klimapanel`, restart, continue with step 5.

## Lovelace card

Loaded with the integration; no entry under "Resources" is needed. All options are optional:

```yaml
type: custom:klimapanel-card
view: tiles        # tiles (default) | room | heatmap
floor: ground      # floor id or list
area: office       # area id or list; needed for view: room
title: Ground floor
filter: all        # tiles only: all | temperature | humidity | co2 | pm25
```

## Supported sensors

Detection uses `device_class` and unit, not names: `temperature` (°C, °F, K; shown in °C), `humidity`, `carbon_dioxide`,
`pm25`, `pm10`, `pm1`, `volatile_organic_compounds`, `volatile_organic_compounds_parts`, `aqi`,
`atmospheric_pressure` / `pressure` (800–1100 hPa only), radon by unit (Bq/m³, pCi/L), `climate` entities (target, heating),
window/door `binary_sensor`s and `weather` entities as outdoor fallback.

A sensor belongs to the area of its entity, else of its device. With several sensors of one kind in a room the order is:
manual choice in the KlimaPanel settings → the area's temperature/humidity sensor set in Home Assistant → alphabetical.
Values are never averaged. Unavailable values or values older than 24 h count as "no data", never as 0.

**Sensor not detected?** Check `device_class` and unit under Developer tools → States, the area of the entity or its device,
that the state is numeric and recent, and that the room is not hidden in the KlimaPanel settings.

## Thresholds

| Quantity | good | medium | bad |
|---|---|---|---|
| CO₂ | < 800 ppm | 800–1000 ppm | > 1000 ppm (≥ 1400 ppm "very high") |
| Relative humidity | 40–60 % | 30–40 %, 60–65 % | < 30 %, > 65 % |
| Temperature (living rooms) | 20–23 °C | 18–20 °C, 23–25 °C | < 18 °C, > 25 °C |
| PM2.5 | < 10 µg/m³ | 10–25 µg/m³ | > 25 µg/m³ |
| Radon | < 100 Bq/m³ | 100–300 Bq/m³ | > 300 Bq/m³ |

All thresholds can be changed per house and per room. The source references in the code (SIA, Swiss FOPH, UBA, WHO) are
quoted from memory and have not been checked word for word against the original documents. Mould risk is an approximation
(wall surface 3 K colder than room air, warning at 80 % relative humidity there). KlimaPanel is a comfort tool, not a measuring instrument.

## Development

See the German README for details: `npm test`, `pytest`, the demo instance in `dev/` and the Playwright tests in `tests/e2e/`.

## Licence and credits

[MIT](LICENSE). The font "Outfit" is bundled (SIL Open Font License 1.1).
The idea – install, a panel appears, everything follows from your areas – comes from
[HausPanel](https://github.com/alpacalabs-de/hauspanel) (MIT). The code of KlimaPanel was written independently.
