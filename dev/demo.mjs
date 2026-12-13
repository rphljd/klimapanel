// Das Demo-Haus: 3 Etagen, 14 Bereiche, vollständige und lückenhafte Räume.
// `node dev/demo.mjs` schreibt daraus dev/ha-config/configuration.yaml; dev/setup.mjs ordnet Bereiche zu.
import { writeFileSync, mkdirSync } from "node:fs";

export const FLOORS = [
  { id: "og", name: "Obergeschoss", level: 1 },
  { id: "eg", name: "Erdgeschoss", level: 0 },
  { id: "ug", name: "Untergeschoss", level: -1 },
];

// s: Sensoren { grösse: [Basiswert, Schwankung] }. "na" = dauerhaft nicht verfügbar.
export const ROOMS = [
  { name: "Wohnzimmer", floor: "eg", s: { temperature: [21.8, 0.4], humidity: [43, 2], co2: [720, 90], pm25: [6, 2] }, climate: true, window: false,
    extra: [{ name: "Wohnzimmer Fensterbank Temperatur", kind: "temperature", v: [18.9, 0.5] }] },
  { name: "Küche", floor: "eg", s: { temperature: [21.4, 0.5], humidity: [48, 4], voc_parts: [310, 60] } },
  { name: "Büro", floor: "eg", s: { temperature: [22.6, 0.3], humidity: [38, 2], co2: [1520, 60] }, window: false },
  { name: "Eingang", floor: "eg", s: { temperature: [19.2, 0.3] } },
  { name: "Schlafzimmer", floor: "og", s: { temperature: [19.7, 0.3], humidity: [60, 2], co2: [880, 120] } },
  { name: "Kinderzimmer", floor: "og", s: { temperature: [20.9, 0.3], humidity: "na", co2: [640, 80] }, climate: true },
  { name: "Bad", floor: "og", s: { temperature: [23.4, 0.6], humidity: [72, 4] }, window: true },
  { name: "Ankleide", floor: "og", s: {} },
  { name: "Waschküche", floor: "ug", s: { temperature: [23.2, 0.4], humidity: [33, 3] } },
  { name: "Hobbyraum", floor: "ug", s: { co2: [560, 40] } },
  { name: "Keller", floor: "ug", s: { temperature: [12.5, 0.2], humidity: [63, 2], radon: [140, 20] } },
  { name: "Technik", floor: "ug", s: {} },
  { name: "Wintergarten", floor: null, s: { temperature: [7.5, 1.5], humidity: [57, 3] } },
  { name: "Garten", floor: null, s: { temperature: [1.4, 2.5], humidity: [83, 5], pressure: [970, 2] } },
];
export const LOOSE = [{ name: "Dachboden Temperatur", kind: "temperature", v: [9.5, 1] }];

const DEF = {
  temperature: ["Temperatur", "temperature", "°C", 1],
  humidity: ["Luftfeuchtigkeit", "humidity", "%", 0],
  co2: ["CO2", "carbon_dioxide", "ppm", 0],
  pm25: ["Feinstaub PM2.5", "pm25", "μg/m³", 0],
  voc_parts: ["VOC", "volatile_organic_compounds_parts", "ppb", 0],
  radon: ["Radon", null, "Bq/m³", 0],
  pressure: ["Luftdruck", "atmospheric_pressure", "hPa", 0],
};
const slug = (s) => s.toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** Alle Demo-Sensoren: { entity_id, unique_id, name, kind, area, base, swing, na } */
export function sensors() {
  const out = [];
  const add = (name, kind, v, area) => out.push({
    entity_id: `sensor.${slug(name)}`, unique_id: `kp_${slug(name)}`, name, kind, area,
    na: v === "na", base: v === "na" ? 0 : v[0], swing: v === "na" ? 0 : v[1],
  });
  for (const r of ROOMS) {
    for (const [kind, v] of Object.entries(r.s)) add(`${r.name} ${DEF[kind][0]}`, kind, v, r.name);
    for (const e of r.extra || []) add(e.name, e.kind, e.v, r.name);
  }
  for (const l of LOOSE) add(l.name, l.kind, l.v, null);
  return out;
}

export const areaId = (name) => slug(name);

/** Wert eines Sensors zu einem Zeitpunkt: Tagesgang plus kleine Unruhe, fest pro Sensor (reproduzierbar). */
export function valueAt(s, ms) {
  const seed = [...s.unique_id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const day = Math.sin(((ms / 3600e3 + (seed % 24)) / 24) * 2 * Math.PI);
  const wobble = Math.sin(ms / 3600e3 / 2.3 + seed) * 0.35;
  return s.base + s.swing * (day + wobble);
}

function yaml() {
  const lines = [
    "# Erzeugt von dev/demo.mjs. Nicht von Hand ändern.",
    "default_config:", "", "homeassistant:", "  name: Demo-Haus", "  unit_system: metric", "  time_zone: Europe/Zurich", "  country: CH", "",
    "logger:", "  default: warning", "  logs:", "    custom_components.klimapanel: debug", "",
    "input_boolean:", "  kp_heizung_wohnzimmer:", "    name: Heizung Wohnzimmer", "  kp_heizung_kinderzimmer:", "    name: Heizung Kinderzimmer", "",
    "climate:",
  ];
  for (const r of ROOMS.filter((x) => x.climate)) {
    lines.push("  - platform: generic_thermostat", `    name: ${r.name} Thermostat`, `    unique_id: kp_thermostat_${slug(r.name)}`,
      `    heater: input_boolean.kp_heizung_${slug(r.name)}`, `    target_sensor: sensor.${slug(r.name)}_temperatur`, "    target_temp: 21.5", "    initial_hvac_mode: heat", "    min_temp: 5", "    max_temp: 28");
  }
  lines.push("", "template:", "  - sensor:");
  for (const s of sensors()) {
    const [, dc, unit, digits] = DEF[s.kind];
    // Der Wert folgt der Uhrzeit (jede Minute neu), damit das Panel echte Updates sieht.
    const expr = `{{ (${s.base} + ${s.swing} * sin(now().timestamp() / 600 + ${s.unique_id.length})) | round(${digits}) }}`;
    lines.push(`      - name: "${s.name}"`, `        unique_id: ${s.unique_id}`);
    if (dc) lines.push(`        device_class: ${dc}`);
    lines.push(`        unit_of_measurement: "${unit}"`, "        state_class: measurement", `        state: "${expr}"`);
    if (s.na) lines.push('        availability: "{{ false }}"');
  }
  lines.push("  - binary_sensor:");
  for (const r of ROOMS.filter((x) => "window" in x)) {
    lines.push(`      - name: "${r.name} Fenster"`, `        unique_id: kp_fenster_${slug(r.name)}`, "        device_class: window", `        state: "{{ ${r.window ? "true" : "false"} }}"`);
  }
  return lines.join("\n") + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = new URL("./ha-config/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL("configuration.yaml", dir), yaml());
  console.log(`configuration.yaml: ${sensors().length} Sensoren, ${ROOMS.length} Bereiche`);
}
