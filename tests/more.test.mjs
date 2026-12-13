// Tests der reinen Funktionen hinter Raumdetail, Vergleich, Lüften, Verlauf und Karte.
import test from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass, temp, hum, co2 } from "./fake.mjs";

const { roomAdvice } = await import(LIB + "advice.js");
const { bucketize, mergeSeries, coverage, parseStatistics, parseHistory, downsample } = await import(LIB + "history.js");
const { airRows } = await import(LIB + "air.js");
const { ranking } = await import(LIB + "compare.js");
const { validThreshold, DEFAULT_THRESHOLDS } = await import(LIB + "rating.js");
const { niceRange, seriesStats, scaleRange, zones } = await import(LIB + "charts.js");
const { buildStructure, readHouse, filterRooms } = await import(LIB + "model.js");
const { DEFAULT_SETTINGS } = await import(LIB + "store.js");

function house(rooms, outside) {
  const states = {};
  const entities = {};
  const areas = {};
  for (const [id, r] of Object.entries(rooms)) {
    areas[id] = { name: r.name || id, floor_id: r.floor || null };
    if ("t" in r) { states[`sensor.${id}_t`] = temp(r.t); entities[`sensor.${id}_t`] = { area_id: id }; }
    if ("h" in r) { states[`sensor.${id}_h`] = hum(r.h); entities[`sensor.${id}_h`] = { area_id: id }; }
    if ("c" in r) { states[`sensor.${id}_c`] = co2(r.c); entities[`sensor.${id}_c`] = { area_id: id }; }
  }
  if (outside) { areas.garten = { name: "Garten" }; states["sensor.g_t"] = temp(outside.t); states["sensor.g_h"] = hum(outside.h); entities["sensor.g_t"] = { area_id: "garten" }; entities["sensor.g_h"] = { area_id: "garten" }; }
  const hass = fakeHass({ states, areas, entities, floors: { eg: { name: "EG", level: 0 }, og: { name: "OG", level: 1 } } });
  return readHouse(hass, buildStructure(hass, DEFAULT_SETTINGS), DEFAULT_SETTINGS);
}
const room = (h, id) => h.rooms.find((r) => r.id === id);

test("Empfehlung: hohes CO2 steht zuerst und nennt den Wert", () => {
  const h = house({ buero: { t: 22, h: 38, c: 1520 } });
  const adv = roomAdvice(room(h, "buero"), h.outdoor);
  assert.equal(adv[0].key, "adv_co2_air");
  assert.equal(adv[0].vars.v, 1520);
  assert.ok(adv.some((a) => a.key === "adv_hum_low"));
  assert.ok(adv.every((a, i) => i === 0 || a.level <= adv[i - 1].level));
});

test("Empfehlung: feuchter Raum, draussen trockenere Luft → lüften; draussen feuchter → nicht lüften", () => {
  const dry = house({ bad: { t: 23, h: 72 } }, { t: 2, h: 80 });
  assert.equal(roomAdvice(room(dry, "bad"), dry.outdoor).find((a) => a.key.startsWith("adv_hum_high")).key, "adv_hum_high_air");
  const wet = house({ keller: { name: "Hobbyraum", t: 16, h: 72 } }, { t: 27, h: 75 });
  assert.equal(roomAdvice(room(wet, "keller"), wet.outdoor).find((a) => a.key.startsWith("adv_hum_high")).key, "adv_hum_high_noair");
  const none = house({ bad: { t: 23, h: 72 } });
  assert.equal(roomAdvice(room(none, "bad"), none.outdoor).find((a) => a.key.startsWith("adv_hum_high")).key, "adv_hum_high");
});

test("Empfehlung: alles gut → eine positive Meldung; ohne Sensorwerte keine", () => {
  const h = house({ wohnen: { t: 21.5, h: 45, c: 600 } });
  assert.deepEqual(roomAdvice(room(h, "wohnen"), h.outdoor).map((a) => a.key), ["adv_ok"]);
});

test("Lüften: Reihenfolge nach Dringlichkeit, Aussenräume fehlen", () => {
  const h = house({ a: { name: "Aaa", t: 21, h: 45 }, b: { name: "Bbb", t: 21, h: 45, c: 1600 }, c: { name: "Ccc", t: 21, h: 75 } }, { t: 5, h: 70 });
  const rows = airRows(h);
  assert.deepEqual(rows.map((r) => r.room.id), ["b", "c", "a"]);
  assert.ok(rows.every((r) => r.room.mode !== "outdoor"));
  assert.equal(rows[1].vent.advice, "dry");
});

test("Rangliste: wärmster, kältester, höchstes CO2; braucht mindestens zwei Räume", () => {
  const h = house({ a: { t: 24, h: 40, c: 500 }, b: { t: 18, h: 60, c: 1200 } }, { t: -5, h: 80 });
  const r = Object.fromEntries(ranking(h.rooms).map((x) => [x.key, x.room.id]));
  assert.deepEqual(r, { rank_warmest: "a", rank_coldest: "b", rank_co2: "b", rank_humid: "b", rank_dry: "a" });
  assert.deepEqual(ranking(house({ a: { t: 20 } }).rooms), []);
});

test("Karte: Filter nach Bereich und Etage", () => {
  const h = house({ a: { t: 20, floor: "eg" }, b: { t: 20, floor: "og" }, c: { t: 20, floor: "og" } });
  const ids = (cfg) => filterRooms(h.rooms, cfg).map((r) => r.id).sort();
  assert.deepEqual(ids({}), ["a", "b", "c"]);
  assert.deepEqual(ids({ floor: "og" }), ["b", "c"]);
  assert.deepEqual(ids({ area: ["a", "c"] }), ["a", "c"]);
  assert.deepEqual(ids({ area: "b", floor: "eg" }), []);
});

test("Verlauf: Stundenraster mittelt, leere Stunden bleiben null (nie 0)", () => {
  const H = 3600e3;
  const cells = bucketize([{ t: 0.2 * H, v: 10 }, { t: 0.8 * H, v: 20 }, { t: 2.5 * H, v: 7 }, { t: 2.6 * H, v: null }, { t: 9 * H, v: 99 }], 0, 3 * H, 3);
  assert.deepEqual(cells.map((c) => c.v), [15, null, 7]);
});

test("Verlauf: grobe und feine Reihe ergänzen sich, die feine gewinnt", () => {
  const coarse = [{ t: 0, v: 1 }, { t: 10, v: 2 }, { t: 20, v: 3 }];
  const fine = [{ t: 15, v: 9 }, { t: 18, v: 8 }];
  assert.deepEqual(mergeSeries(coarse, fine).map((p) => p.v), [1, 2, 9, 8]);
  assert.deepEqual(mergeSeries(coarse, []), coarse);
  assert.deepEqual(mergeSeries(null, fine), fine);
  assert.equal(coverage(coarse), 20);
  assert.equal(coverage([{ t: 5, v: 1 }]), 0);
});

test("Verlauf: Antworten von Home Assistant lesen (Statistik und Zustände), unbekannt = null", () => {
  const s = parseStatistics({ "sensor.a": [{ start: 1.7e12, mean: 21.5 }, { start: 1.7e9 + 3600, mean: null }] });
  assert.deepEqual(s["sensor.a"], [{ t: 1.7e12, v: 21.5 }, { t: 1.7e12 + 3600e3, v: null }]); // Millisekunden oder Sekunden
  const hst = parseHistory({ "sensor.a": [{ s: "20.5", lu: 1 }, { s: "unavailable", lu: 2 }, { s: "", lu: 3 }] });
  assert.deepEqual(hst["sensor.a"].map((p) => p.v), [20.5, null, null]);
  assert.equal(downsample(Array.from({ length: 1000 }, (_, i) => ({ t: i, v: i })), 50).length <= 50, true);
});

test("Grenzwerte: nur aufsteigende Schwellen sind gültig", () => {
  for (const th of Object.values(DEFAULT_THRESHOLDS)) assert.equal(validThreshold(th), true);
  assert.equal(validThreshold({ ...DEFAULT_THRESHOLDS.co2, good: 5000 }), false);
  assert.equal(validThreshold({ ...DEFAULT_THRESHOLDS.humidity, goodMin: 70 }), false);
  assert.equal(validThreshold({ ...DEFAULT_THRESHOLDS.co2, good: NaN }), false);
  assert.equal(validThreshold(null), false);
});

test("Diagramm: Achsenbereich, Kennzahlen, Skalenzonen", () => {
  const [lo, hi] = niceRange(21.3, 22.4);
  assert.ok(lo <= 21.3 && hi >= 22.4 && hi - lo < 3);
  assert.deepEqual(niceRange(NaN, 1), [0, 1]);
  assert.deepEqual(seriesStats([{ v: 1 }, { v: null }, { v: 3 }]), { min: 1, max: 3, mean: 2 });
  assert.equal(seriesStats([{ v: null }]), null);
  const [min, max] = scaleRange("co2", 2600);
  assert.ok(max >= 2600);
  const z = zones(DEFAULT_THRESHOLDS.co2, min, max);
  assert.equal(z[0].from, min);
  assert.equal(z[z.length - 1].to, max);
  assert.ok(z.every((x, i) => i === 0 || x.from === z[i - 1].to));
  assert.deepEqual(z.map((x) => x.level), [0, 1, 2, 3]);
});
