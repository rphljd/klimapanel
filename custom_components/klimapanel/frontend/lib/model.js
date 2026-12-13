// Baut das Hausmodell aus den Registries: Entität → Gerät → Bereich → Etage.
// Sensoren werden über device_class und Einheit erkannt, nie über den Namen (Ausnahme: Radon als Fallback).
import { rateRoom, mergeThresholds } from "./rating.js";
import { dewPoint, absoluteHumidity, mouldRisk } from "./psychro.js";

/** Alle Grössen in Anzeigereihenfolge, mit der Einheit, in der intern gerechnet wird. */
export const KINDS = ["temperature", "humidity", "co2", "voc", "voc_parts", "aqi", "pm1", "pm25", "pm10", "radon", "pressure"];
export const UNITS = { temperature: "°C", humidity: "%", co2: "ppm", voc: "µg/m³", voc_parts: "ppb", aqi: "", pm1: "µg/m³", pm25: "µg/m³", pm10: "µg/m³", radon: "Bq/m³", pressure: "hPa" };
export const DIGITS = { temperature: 1, humidity: 0, co2: 0, voc: 0, voc_parts: 0, aqi: 0, pm1: 0, pm25: 0, pm10: 0, radon: 0, pressure: 0 };

const DEVICE_CLASS = {
  temperature: "temperature", humidity: "humidity", carbon_dioxide: "co2",
  volatile_organic_compounds: "voc", volatile_organic_compounds_parts: "voc_parts", aqi: "aqi",
  pm1: "pm1", pm25: "pm25", pm10: "pm10", atmospheric_pressure: "pressure", pressure: "pressure",
};
const WINDOW_CLASSES = new Set(["window", "door", "opening", "garage_door"]);
const OUTDOOR_NAME = /(^|[\s_-])(aussen|außen|draussen|draußen|garten|balkon|terrasse|sitzplatz|outdoor|outside|garden|balcony|patio|terrace|yard)/i;
const UNHEATED_NAME = /(wintergarten|keller|garage|carport|estrich|dachboden|schopf|schuppen|ungeheizt|unbeheizt|conservatory|cellar|basement|attic|shed|unheated)/i;
// Temperaturen, die kein Raumklima sind (Prozessor, Akku, Vorlauf …): nur als letzte Wahl.
const NOT_ROOM = /(cpu|prozessor|processor|chip|soc\b|board|akku|batter|geräte?temp|device temp|vorlauf|rücklauf|boiler|flow|return)/i;
export const UNASSIGNED = "_unassigned";

const num = (v) => typeof v === "number" && Number.isFinite(v);
const norm = (u) => String(u ?? "").trim().toLowerCase().replace(/μ/g, "µ").replace(/\s+/g, "");
const PRESSURE = { hpa: 1, mbar: 1, pa: 0.01, kpa: 10, bar: 1000, cbar: 10, inhg: 33.8639, mmhg: 1.33322, psi: 68.9476 };

/** Zahl aus einem State; null für unavailable, unknown, leer und alles, was keine Zahl ist. */
export function parseState(state) {
  if (state === null || state === undefined) return null;
  const s = String(state).trim();
  if (s === "" || s === "unavailable" || s === "unknown" || s === "none") return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

/** Rechnet einen Wert in die interne Einheit der Grösse um. null bei unbekannter Einheit. */
export function normalize(kind, value, unit) {
  if (!num(value)) return null;
  const u = norm(unit);
  switch (kind) {
    case "temperature":
      if (u === "°f" || u === "f") return ((value - 32) * 5) / 9;
      if (u === "k") return value - 273.15;
      return value;
    case "voc":
      return u === "mg/m³" || u === "mg/m3" ? value * 1000 : value;
    case "voc_parts":
    case "co2":
      return u === "ppb" && kind === "co2" ? value / 1000 : u === "ppm" && kind === "voc_parts" ? value * 1000 : value;
    case "radon":
      return u === "pci/l" ? value * 37 : value;
    case "pressure":
      return u in PRESSURE ? value * PRESSURE[u] : null;
    default:
      return value;
  }
}

/** Welche Grösse ein Sensor misst (über device_class und Einheit), oder null. */
export function classify(stateObj) {
  const a = stateObj?.attributes || {};
  const unit = norm(a.unit_of_measurement);
  const kind = DEVICE_CLASS[a.device_class];
  if (a.device_class === "pressure") {
    // Die Klasse "pressure" deckt auch Reifen- und Wasserdruck ab: nur Werte im Bereich des Luftdrucks zählen.
    const hpa = normalize("pressure", parseState(stateObj.state), unit);
    return num(hpa) && hpa >= 800 && hpa <= 1100 ? "pressure" : null;
  }
  if (kind) return kind;
  if (unit === "bq/m³" || unit === "bq/m3" || unit === "pci/l") return "radon";
  if (/radon/i.test(`${stateObj?.entity_id} ${a.friendly_name || ""}`) && parseState(stateObj.state) !== null && !a.device_class) return "radon";
  return null;
}

const domainOf = (id) => id.slice(0, id.indexOf("."));

/** Der Bereich einer Entität: ihr eigener, sonst der ihres Geräts. */
export function areaOf(hass, entityId) {
  const reg = hass.entities?.[entityId];
  if (!reg) return null;
  return reg.area_id || (reg.device_id ? hass.devices?.[reg.device_id]?.area_id : null) || null;
}

/** "outdoor" | "unheated" | "heated": Einstellung des Raums, sonst aus dem Namen geraten. */
export function roomMode(name, setting) {
  if (setting === "outdoor" || setting === "unheated" || setting === "heated") return setting;
  if (OUTDOOR_NAME.test(name || "")) return "outdoor";
  if (UNHEATED_NAME.test(name || "")) return "unheated";
  return "heated";
}

function rank(hass, id, kind, area, wanted) {
  if (wanted && wanted === id) return 0;
  const reg = hass.entities?.[id] || {};
  const name = `${id} ${hass.states[id]?.attributes?.friendly_name || ""}`;
  let r = 10;
  // Home Assistant kennt pro Bereich einen Temperatur- und einen Feuchtesensor (Einstellungen → Bereiche).
  if (kind === "temperature" && area?.temperature_entity_id === id) r = 1;
  if (kind === "humidity" && area?.humidity_entity_id === id) r = 1;
  if (reg.entity_category) r += 20;
  if (kind === "temperature" && NOT_ROOM.test(name)) r += 40;
  return r;
}

/**
 * Die Struktur des Hauses: welche Räume es gibt und welche Sensoren zu ihnen gehören. Sie ändert sich nur mit
 * den Registries, der Menge der Entitäten und den Einstellungen, nicht mit jedem Messwert.
 */
export function buildStructure(hass, settings = {}) {
  const rooms = new Map();
  const unassigned = [];
  const weather = [];
  const cfg = settings.rooms || {};
  const room = (areaId) => {
    if (!rooms.has(areaId)) {
      const area = hass.areas?.[areaId] || {};
      const name = area.name || areaId;
      rooms.set(areaId, {
        id: areaId, name, icon: area.icon || null, floorId: area.floor_id || null,
        mode: roomMode(name, cfg[areaId]?.mode), hidden: !!cfg[areaId]?.hidden,
        sensors: {}, climate: [], windows: [],
      });
    }
    return rooms.get(areaId);
  };
  for (const areaId of Object.keys(hass.areas || {})) room(areaId);

  for (const id of Object.keys(hass.states || {}).sort()) {
    const domain = domainOf(id);
    if (domain !== "sensor" && domain !== "climate" && domain !== "binary_sensor" && domain !== "weather") continue;
    if (domain === "weather") { weather.push(id); continue; }
    const reg = hass.entities?.[id];
    if (reg?.hidden) continue;
    const st = hass.states[id];
    const areaId = areaOf(hass, id);
    if (domain === "climate") { if (areaId) room(areaId).climate.push(id); continue; }
    if (domain === "binary_sensor") {
      if (areaId && WINDOW_CLASSES.has(st.attributes?.device_class)) room(areaId).windows.push(id);
      continue;
    }
    const kind = classify(st);
    if (!kind) continue;
    if (!areaId) { unassigned.push({ id, kind }); continue; }
    (room(areaId).sensors[kind] ||= []).push(id);
  }

  for (const r of rooms.values()) {
    const area = hass.areas?.[r.id];
    for (const kind of Object.keys(r.sensors)) {
      const wanted = cfg[r.id]?.sensors?.[kind];
      r.sensors[kind].sort((a, b) => rank(hass, a, kind, area, wanted) - rank(hass, b, kind, area, wanted) || a.localeCompare(b));
    }
  }

  const floors = Object.values(hass.floors || {})
    .map((f) => ({ id: f.floor_id, name: f.name || f.floor_id, level: num(f.level) ? f.level : null, icon: f.icon || null }))
    .sort((a, b) => (b.level ?? -99) - (a.level ?? -99) || a.name.localeCompare(b.name));
  const order = settings.order || [];
  const pos = (id) => { const i = order.indexOf(id); return i < 0 ? 1e6 : i; };
  const list = [...rooms.values()].sort((a, b) => pos(a.id) - pos(b.id) || a.name.localeCompare(b.name));
  return { rooms: list, floors, unassigned, weather };
}

const hasSensors = (r) => Object.keys(r.sensors).length > 0 || r.climate.length > 0;

function readSensor(hass, ids, kind, now, staleMs) {
  let first = null;
  for (let i = 0; i < ids.length; i++) {
    const st = hass.states[ids[i]];
    const value = st ? normalize(kind, parseState(st.state), st.attributes?.unit_of_measurement) : null;
    const updated = st ? Date.parse(st.last_updated || st.last_changed || "") : NaN;
    const stale = num(value) && Number.isFinite(updated) && now - updated > staleMs;
    const item = { id: ids[i], value: stale ? null : value, stale, fallback: i > 0, count: ids.length };
    if (item.value !== null) return item;
    first ||= item;
  }
  return first;
}

function readClimate(hass, ids) {
  for (const id of ids) {
    const st = hass.states[id];
    if (!st || st.state === "unavailable" || st.state === "unknown") continue;
    const a = st.attributes || {};
    const unit = hass.config?.unit_system?.temperature || "°C";
    return {
      id, mode: st.state, action: a.hvac_action || null,
      current: normalize("temperature", parseState(a.current_temperature), unit),
      target: normalize("temperature", parseState(a.temperature), unit),
      humidity: parseState(a.current_humidity),
    };
  }
  return null;
}

/**
 * Die aktuellen Werte zu einer Struktur. Pro Raum und Grösse genau ein Sensor (der erste mit gültigem Wert in
 * der Rangfolge; `fallback` zeigt, dass nicht der bevorzugte liefert). Es wird nie über Sensoren gemittelt.
 * Fehlende, ungültige oder veraltete Werte sind null, nie 0.
 */
export function readHouse(hass, structure, settings = {}, now = Date.now()) {
  const staleMs = (num(settings.staleHours) && settings.staleHours > 0 ? settings.staleHours : 24) * 3600e3;
  const house = mergeThresholds(settings.thresholds);
  const rooms = [];
  let without = 0;
  for (const s of structure.rooms) {
    if (s.hidden) continue;
    if (!hasSensors(s)) { without++; continue; }
    const sensors = {};
    for (const kind of KINDS) if (s.sensors[kind]) sensors[kind] = readSensor(hass, s.sensors[kind], kind, now, staleMs);
    const climate = readClimate(hass, s.climate);
    // Ohne eigenen Fühler liefert der Thermostat die Raumtemperatur.
    if (!sensors.temperature && climate && num(climate.current)) sensors.temperature = { id: climate.id, value: climate.current, stale: false, fallback: false, count: 1, fromClimate: true };
    if (!sensors.humidity && climate && num(climate.humidity)) sensors.humidity = { id: climate.id, value: climate.humidity, stale: false, fallback: false, count: 1, fromClimate: true };
    const values = {};
    for (const kind of KINDS) values[kind] = sensors[kind]?.value ?? null;
    const thresholds = settings.rooms?.[s.id]?.thresholds ? mergeThresholds(settings.thresholds, settings.rooms[s.id].thresholds) : house;
    const rating = rateRoom(values, { mode: s.mode, thresholds });
    const open = s.windows.filter((id) => hass.states[id]?.state === "on");
    rooms.push({
      id: s.id, name: s.name, icon: s.icon, floorId: s.floorId, mode: s.mode,
      sensors, values, climate, rating, thresholds,
      windows: s.windows.length, openWindows: open.length,
      dewPoint: dewPoint(values.temperature, values.humidity),
      absHumidity: absoluteHumidity(values.temperature, values.humidity),
      mould: s.mode === "outdoor" ? null : mouldRisk(values.temperature, values.humidity),
    });
  }
  return { rooms, roomsWithoutSensors: without, outdoor: pickOutdoor(hass, structure, rooms, settings), average: average(rooms) };
}

/** Durchschnitt der beheizten Räume (Aussen und Unbeheiztes zählen nicht mit). */
export function average(rooms) {
  const out = {};
  for (const kind of ["temperature", "humidity"]) {
    const v = rooms.filter((r) => r.mode === "heated" && num(r.values[kind])).map((r) => r.values[kind]);
    out[kind] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }
  return out;
}

/**
 * Aussenklima: Einstellung → Sensoren eines Aussenbereichs → Wetter-Entität. `source` sagt, woher es kommt.
 */
export function pickOutdoor(hass, structure, rooms, settings = {}) {
  const out = { temperature: null, humidity: null, source: null, ids: {} };
  const read = (id, kind) => {
    const st = hass.states[id];
    return st ? normalize(kind, parseState(st.state), st.attributes?.unit_of_measurement) : null;
  };
  for (const kind of ["temperature", "humidity"]) {
    const id = settings.outdoor?.[kind];
    if (id && num(read(id, kind))) { out[kind] = read(id, kind); out.ids[kind] = id; out.source = "setting"; }
  }
  // Der Aussenbereich mit den meisten der beiden Werte, bei Gleichstand der erste im Alphabet.
  const outside = rooms.filter((r) => r.mode === "outdoor")
    .map((r) => ({ r, n: (num(r.values.temperature) ? 1 : 0) + (num(r.values.humidity) ? 1 : 0) }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n || a.r.name.localeCompare(b.r.name))[0]?.r;
  for (const kind of ["temperature", "humidity"]) {
    if (out[kind] === null && outside && num(outside.values[kind])) {
      out[kind] = outside.values[kind]; out.ids[kind] = outside.sensors[kind].id; out.source ||= "sensor"; out.room = outside.name;
    }
  }
  for (const id of structure.weather) {
    const st = hass.states[id];
    if (!st || st.state === "unavailable") continue;
    const unit = st.attributes?.temperature_unit || hass.config?.unit_system?.temperature;
    const t = normalize("temperature", parseState(st.attributes?.temperature), unit);
    const h = parseState(st.attributes?.humidity);
    if (out.temperature === null && num(t)) { out.temperature = t; out.ids.temperature = id; out.source ||= "weather"; }
    if (out.humidity === null && num(h)) { out.humidity = h; out.ids.humidity = id; out.source ||= "weather"; }
    if (out.temperature !== null && out.humidity !== null) break;
  }
  return out;
}

/**
 * Räume in Gruppen für die Anzeige: Etagen (oberste zuerst), dann Räume ohne Etage, zuletzt Aussenbereiche.
 * Mit `criticalFirst` stehen in jeder Gruppe die schlechtesten Räume vorn.
 */
export function groupRooms(structure, rooms, { criticalFirst = false } = {}) {
  const groups = structure.floors.map((f) => ({ id: f.id, name: f.name, type: "floor", rooms: [] }));
  const none = { id: "_nofloor", name: null, type: "nofloor", rooms: [] };
  const outdoor = { id: "_outdoor", name: null, type: "outdoor", rooms: [] };
  for (const r of rooms) {
    if (r.mode === "outdoor") outdoor.rooms.push(r);
    else (groups.find((g) => g.id === r.floorId) || none).rooms.push(r);
  }
  const all = [...groups, none, outdoor].filter((g) => g.rooms.length);
  if (criticalFirst) for (const g of all) g.rooms.sort((a, b) => (b.rating.level ?? -1) - (a.rating.level ?? -1));
  return all;
}

/** Ändert sich, wenn die Struktur neu gebaut werden muss. */
export function structureSignature(hass) {
  return [hass.entities, hass.devices, hass.areas, hass.floors, Object.keys(hass.states || {}).length];
}

export const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []).map(String);

/** Die Räume einer Lovelace-Karte: nach Bereich(en) und/oder Etage(n) gefiltert; ohne Angabe alle. */
export function filterRooms(rooms, { area, floor } = {}) {
  const areas = asList(area);
  const floors = asList(floor);
  return rooms.filter((r) => (!areas.length || areas.includes(r.id)) && (!floors.length || floors.includes(r.floorId)));
}
