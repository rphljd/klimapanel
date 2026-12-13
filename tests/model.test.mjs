import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass, temp, hum, co2 } from "./fake.mjs";

const { classify, normalize, parseState, buildStructure, readHouse, groupRooms, roomMode, UNASSIGNED } = await import(LIB + "model.js");
const house = (hass, settings = {}, now) => { const s = buildStructure(hass, settings); return { s, m: readHouse(hass, s, settings, now) }; };
const room = (m, id) => m.rooms.find((r) => r.id === id);
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test("Sensoren werden über device_class und Einheit erkannt, nicht über den Namen", () => {
  const c = (device_class, unit, state = "5") => classify({ entity_id: "sensor.x", state, attributes: { device_class, unit_of_measurement: unit } });
  assert.equal(c("temperature", "°C"), "temperature");
  assert.equal(c("humidity", "%"), "humidity");
  assert.equal(c("carbon_dioxide", "ppm"), "co2");
  assert.equal(c("volatile_organic_compounds", "µg/m³"), "voc");
  assert.equal(c("volatile_organic_compounds_parts", "ppb"), "voc_parts");
  assert.equal(c("aqi", undefined), "aqi");
  assert.equal(c("pm25", "µg/m³"), "pm25");
  assert.equal(c("atmospheric_pressure", "hPa"), "pressure");
  assert.equal(c("pressure", "hPa", "970.4"), "pressure");
  assert.equal(c("pressure", "bar", "2.4"), null, "Reifendruck ist kein Luftdruck");
  assert.equal(c(undefined, "Bq/m³"), "radon");
  assert.equal(c("battery", "%"), null);
  assert.equal(c("moisture", "%"), null);
  assert.equal(classify({ entity_id: "sensor.wohnzimmer_temperatur", state: "21", attributes: {} }), null, "Name allein reicht nicht");
  assert.equal(classify({ entity_id: "sensor.keller_radon", state: "80", attributes: {} }), "radon", "Radon: Name als Fallback");
});

test("Einheiten werden normalisiert", () => {
  near(normalize("temperature", 68, "°F"), 20);
  near(normalize("temperature", 293.15, "K"), 20);
  assert.equal(normalize("temperature", 21.4, "°C"), 21.4);
  assert.equal(normalize("voc_parts", 0.5, "ppm"), 500);
  assert.equal(normalize("voc", 0.3, "mg/m³"), 300);
  near(normalize("radon", 2.7, "pCi/L"), 99.9, 0.1);
  near(normalize("pressure", 97040, "Pa"), 970.4);
  assert.equal(normalize("temperature", NaN, "°C"), null);
});

test("unavailable, unknown und Text sind keine Daten, nie 0", () => {
  for (const s of ["unavailable", "unknown", "", null, undefined, "abc", "none"]) assert.equal(parseState(s), null, String(s));
  assert.equal(parseState("0"), 0);
  assert.equal(parseState("-0.2"), -0.2);
  const { m } = house(fakeHass({
    areas: { buero: { name: "Büro" } },
    states: { "sensor.t": temp("unavailable"), "sensor.h": hum(45) },
    entities: { "sensor.t": { area_id: "buero" }, "sensor.h": { area_id: "buero" } },
  }));
  assert.equal(room(m, "buero").values.temperature, null);
  assert.equal(room(m, "buero").values.humidity, 45);
  assert.equal(room(m, "buero").rating.ratings.temperature, undefined, "kein Wert, keine Bewertung");
});

test("Entität → Gerät → Bereich → Etage; der Bereich der Entität schlägt den des Geräts", () => {
  const hass = fakeHass({
    floors: { og: { name: "Obergeschoss", level: 1 }, ug: { name: "Untergeschoss", level: -1 } },
    areas: { buero: { name: "Büro", floor_id: "og" }, wasch: { name: "Waschküche", floor_id: "ug" } },
    devices: { d1: { area_id: "wasch" } },
    states: { "sensor.a_t": temp(21), "sensor.b_t": temp(23), "sensor.c_h": hum(40) },
    entities: {
      "sensor.a_t": { device_id: "d1", area_id: "buero" },
      "sensor.b_t": { device_id: "d1" },
      "sensor.c_h": { device_id: "d1", area_id: null },
    },
  });
  const { s, m } = house(hass);
  assert.equal(room(m, "buero").values.temperature, 21);
  assert.equal(room(m, "wasch").values.temperature, 23);
  assert.equal(room(m, "wasch").values.humidity, 40);
  const groups = groupRooms(s, m.rooms);
  assert.deepEqual(groups.map((g) => g.name), ["Obergeschoss", "Untergeschoss"], "oberste Etage zuerst");
  assert.deepEqual(groups[0].rooms.map((r) => r.name), ["Büro"]);
});

test("Sensoren ohne Bereich landen in «Nicht zugeordnet», versteckte gar nicht", () => {
  const { s, m } = house(fakeHass({
    areas: { buero: { name: "Büro" } },
    states: { "sensor.los": temp(5), "sensor.yaml": co2(600), "sensor.versteckt": temp(40), "sensor.ok": temp(21), "sensor.batterie": { state: "80", attributes: { device_class: "battery" } } },
    entities: { "sensor.los": {}, "sensor.versteckt": { area_id: "buero", hidden: true }, "sensor.ok": { area_id: "buero" } },
  }));
  assert.deepEqual(s.unassigned.map((u) => u.id), ["sensor.los", "sensor.yaml"]);
  assert.deepEqual(s.unassigned.map((u) => u.kind), ["temperature", "co2"]);
  assert.equal(room(m, "buero").values.temperature, 21);
  assert.equal(room(m, "buero").sensors.temperature.count, 1);
  assert.equal(UNASSIGNED, "_unassigned");
});

test("mehrere Sensoren: einer wird gewählt, nie gemittelt", () => {
  const base = {
    areas: { wohnen: { name: "Wohnzimmer" } },
    states: { "sensor.b_fenster": temp(17), "sensor.a_cpu_temperatur": temp(55), "sensor.c_raum": temp(21.5), "sensor.d_diag": temp(30) },
    entities: { "sensor.b_fenster": { area_id: "wohnen" }, "sensor.a_cpu_temperatur": { area_id: "wohnen" }, "sensor.c_raum": { area_id: "wohnen" }, "sensor.d_diag": { area_id: "wohnen", entity_category: "diagnostic" } },
  };
  let { m } = house(fakeHass(base));
  let t = room(m, "wohnen").sensors.temperature;
  assert.equal(t.id, "sensor.b_fenster", "erster normaler Sensor im Alphabet; CPU und Diagnose hinten");
  assert.equal(t.value, 17);
  assert.equal(t.count, 4);
  // Home Assistants eigener Bereichssensor gewinnt
  ({ m } = house(fakeHass({ ...base, areas: { wohnen: { name: "Wohnzimmer", temperature_entity_id: "sensor.c_raum" } } })));
  assert.equal(room(m, "wohnen").sensors.temperature.id, "sensor.c_raum");
  // die manuelle Wahl gewinnt über alles
  ({ m } = house(fakeHass({ ...base, areas: { wohnen: { name: "Wohnzimmer", temperature_entity_id: "sensor.c_raum" } } }), { rooms: { wohnen: { sensors: { temperature: "sensor.d_diag" } } } }));
  assert.equal(room(m, "wohnen").sensors.temperature.id, "sensor.d_diag");
  assert.equal(room(m, "wohnen").sensors.temperature.fallback, false);
});

test("fällt der bevorzugte Sensor aus, liefert der nächste, und das ist sichtbar", () => {
  const { m } = house(fakeHass({
    areas: { bad: { name: "Bad" } },
    states: { "sensor.a": hum("unavailable"), "sensor.b": hum(72) },
    entities: { "sensor.a": { area_id: "bad" }, "sensor.b": { area_id: "bad" } },
  }));
  const h = room(m, "bad").sensors.humidity;
  assert.equal(h.id, "sensor.b");
  assert.equal(h.fallback, true);
});

test("°F wird intern zu °C, auch beim Thermostaten", () => {
  const { m } = house(fakeHass({
    unit: "°F",
    areas: { a: { name: "Office" }, b: { name: "Den" } },
    states: { "sensor.t": temp(68, "°F"), "climate.den": { state: "heat", attributes: { current_temperature: 71.6, temperature: 69.8, hvac_action: "heating" } } },
    entities: { "sensor.t": { area_id: "a" }, "climate.den": { area_id: "b" } },
  }));
  near(room(m, "a").values.temperature, 20);
  near(room(m, "b").values.temperature, 22, 0.01);
  near(room(m, "b").climate.target, 21, 0.01);
  assert.equal(room(m, "b").sensors.temperature.fromClimate, true);
  assert.equal(room(m, "b").climate.action, "heating");
});

test("veraltete Werte sind keine Daten", () => {
  const now = Date.parse("2026-01-10T12:00:00Z");
  const hass = fakeHass({
    areas: { a: { name: "Büro" } },
    states: { "sensor.alt": { ...temp(21), last_updated: "2026-01-08T12:00:00Z" }, "sensor.neu": { ...hum(45), last_updated: "2026-01-10T11:00:00Z" } },
    entities: { "sensor.alt": { area_id: "a" }, "sensor.neu": { area_id: "a" } },
  });
  const { m } = house(hass, {}, now);
  assert.equal(room(m, "a").values.temperature, null);
  assert.equal(room(m, "a").sensors.temperature.stale, true);
  assert.equal(room(m, "a").values.humidity, 45);
  assert.equal(room(house(hass, { staleHours: 72 }, now).m, "a").values.temperature, 21);
});

test("Räume ohne Sensoren, ausgeblendete Räume, leeres Haus", () => {
  const { m } = house(fakeHass({
    areas: { a: { name: "Büro" }, flur: { name: "Flur" }, gast: { name: "Gast" } },
    states: { "sensor.t": temp(21), "sensor.g": temp(19), "light.flur": "on" },
    entities: { "sensor.t": { area_id: "a" }, "sensor.g": { area_id: "gast" }, "light.flur": { area_id: "flur" } },
  }), { rooms: { gast: { hidden: true } } });
  assert.deepEqual(m.rooms.map((r) => r.id), ["a"]);
  assert.equal(m.roomsWithoutSensors, 1);
  const empty = house(fakeHass());
  assert.deepEqual(empty.m.rooms, []);
  assert.equal(empty.m.average.temperature, null);
  assert.equal(empty.m.outdoor.temperature, null);
  assert.doesNotThrow(() => house({ states: {} }));
});

test("Aussen und unbeheizt: aus dem Namen, überschreibbar, nicht im Durchschnitt", () => {
  assert.equal(roomMode("Garten"), "outdoor");
  assert.equal(roomMode("Aussen Haustüre"), "outdoor");
  assert.equal(roomMode("Wintergarten"), "unheated");
  assert.equal(roomMode("Keller"), "unheated");
  assert.equal(roomMode("Wohnzimmer"), "heated");
  assert.equal(roomMode("Balkon", "unheated"), "unheated");
  const { s, m } = house(fakeHass({
    areas: { w: { name: "Wohnzimmer" }, k: { name: "Keller" }, g: { name: "Garten" } },
    states: { "sensor.w": temp(22), "sensor.k": temp(8), "sensor.g": temp(-1), "sensor.gh": hum(90) },
    entities: { "sensor.w": { area_id: "w" }, "sensor.k": { area_id: "k" }, "sensor.g": { area_id: "g" }, "sensor.gh": { area_id: "g" } },
  }));
  assert.equal(m.average.temperature, 22);
  assert.equal(room(m, "k").rating.ratings.temperature, undefined);
  assert.equal(room(m, "g").rating.level, null);
  assert.equal(m.outdoor.temperature, -1);
  assert.equal(m.outdoor.humidity, 90);
  assert.equal(m.outdoor.source, "sensor");
  assert.deepEqual(groupRooms(s, m.rooms).map((g) => g.type), ["nofloor", "outdoor"]);
});

test("Aussenklima: Einstellung vor Sensor vor Wetter", () => {
  const base = {
    areas: { w: { name: "Wohnzimmer" } },
    states: { "sensor.w": temp(22), "sensor.meteo": temp(3), "weather.home": { state: "cloudy", attributes: { temperature: 5, humidity: 70, temperature_unit: "°C" } } },
    entities: { "sensor.w": { area_id: "w" }, "sensor.meteo": {} },
  };
  let { m } = house(fakeHass(base));
  assert.equal(m.outdoor.temperature, 5);
  assert.equal(m.outdoor.humidity, 70);
  assert.equal(m.outdoor.source, "weather");
  ({ m } = house(fakeHass(base), { outdoor: { temperature: "sensor.meteo" } }));
  assert.equal(m.outdoor.temperature, 3);
  assert.equal(m.outdoor.humidity, 70, "was die Einstellung nicht liefert, kommt vom Wetter");
  assert.equal(m.outdoor.source, "setting");
});

test("Fenster, Taupunkt, Schimmel, kritische zuerst", () => {
  const { s, m } = house(fakeHass({
    areas: { bad: { name: "Bad" }, buero: { name: "Büro" } },
    states: {
      "sensor.bt": temp(20), "sensor.bh": hum(72), "binary_sensor.bf": { state: "on", attributes: { device_class: "window" } },
      "binary_sensor.bewegung": { state: "on", attributes: { device_class: "motion" } },
      "sensor.ot": temp(21), "sensor.oc": co2(1500),
    },
    entities: { "sensor.bt": { area_id: "bad" }, "sensor.bh": { area_id: "bad" }, "binary_sensor.bf": { area_id: "bad" }, "binary_sensor.bewegung": { area_id: "bad" }, "sensor.ot": { area_id: "buero" }, "sensor.oc": { area_id: "buero" } },
  }));
  const bad = room(m, "bad");
  assert.equal(bad.windows, 1);
  assert.equal(bad.openWindows, 1);
  near(bad.dewPoint, 14.8, 0.1);
  assert.equal(bad.mould.risk, true);
  assert.equal(room(m, "buero").rating.level, 3);
  assert.equal(room(m, "buero").dewPoint, null);
  assert.deepEqual(groupRooms(s, m.rooms)[0].rooms.map((r) => r.id), ["bad", "buero"]);
  assert.deepEqual(groupRooms(s, m.rooms, { criticalFirst: true })[0].rooms.map((r) => r.id), ["buero", "bad"]);
});

test("Schwellen pro Raum überschreiben die des Hauses", () => {
  const hass = fakeHass({
    areas: { s: { name: "Schlafzimmer" }, b: { name: "Büro" } },
    states: { "sensor.s": temp(17.5), "sensor.b": temp(17.5) },
    entities: { "sensor.s": { area_id: "s" }, "sensor.b": { area_id: "b" } },
  });
  const { m } = house(hass, { rooms: { s: { thresholds: { temperature: { goodMin: 16, okMin: 15 } } } } });
  assert.equal(room(m, "s").rating.level, 0);
  assert.equal(room(m, "b").rating.level, 2);
});
