// Kachel-Logik, Diagramm-Geometrie und Verlaufs-Parser: alles ohne Browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB, fakeHass, temp, hum, co2 } from "./fake.mjs";

const { buildStructure, readHouse } = await import(LIB + "model.js");
const { tileView, tileStatus, tempTint, ratingText } = await import(LIB + "tiles.js");
const { sparkPaths } = await import(LIB + "charts.js");
const { parseStatistics, parseHistory, downsample } = await import(LIB + "history.js");
const { setLanguage } = await import(LIB + "i18n.js");
setLanguage("de");

const hass = fakeHass({
  areas: { buero: { name: "Büro" }, hobby: { name: "Hobbyraum" }, bad: { name: "Bad" }, garten: { name: "Garten" } },
  states: { "sensor.t": temp(22.56), "sensor.h": hum(38), "sensor.c": co2(1520), "sensor.hc": co2(560), "sensor.bt": temp(26), "sensor.bh": hum(72), "sensor.gt": temp(1.4) },
  entities: { "sensor.t": { area_id: "buero" }, "sensor.h": { area_id: "buero" }, "sensor.c": { area_id: "buero" }, "sensor.hc": { area_id: "hobby" }, "sensor.bt": { area_id: "bad" }, "sensor.bh": { area_id: "bad" }, "sensor.gt": { area_id: "garten" } },
});
const rooms = Object.fromEntries(readHouse(hass, buildStructure(hass)).rooms.map((r) => [r.id, r]));

test("Kachel: Status nennt den Grund, nicht nur die Stufe", () => {
  assert.deepEqual(tileStatus(rooms.buero), { level: 3, text: "CO₂ sehr hoch" });
  assert.deepEqual(tileStatus(rooms.bad), { level: 2, text: "Zu feucht · Zu warm" });
  assert.deepEqual(tileStatus(rooms.hobby), { level: 0, text: "Gut" });
  assert.deepEqual(tileStatus(rooms.garten), { level: null, text: "Aussen" });
  assert.equal(ratingText("humidity", { level: 1, dir: "low" }), "Etwas trocken");
  assert.equal(ratingText("radon", { level: 2, dir: "high" }), "Radon hoch");
});

test("Kachel: Filter zeigt die gewählte Grösse und ihre eigene Bewertung", () => {
  const v = tileView(hass, rooms.buero, "humidity", 0);
  assert.equal(v.big, "38");
  assert.equal(v.unit, "%");
  assert.equal(v.status, "Etwas trocken");
  assert.equal(v.level, 1);
  const none = tileView(hass, rooms.hobby, "humidity", 0);
  assert.equal(none.big, "–");
  assert.equal(none.status, "Kein Sensor");
  assert.equal(none.dim, true);
});

test("Kachel: Zahlenformat aus Home Assistant; ohne Temperatur steht gross, was der Raum misst", () => {
  const v = tileView(hass, rooms.buero, "all", 0);
  assert.equal(v.big, "22,6");
  assert.equal(v.sensor, "sensor.t");
  assert.deepEqual(v.secondary.map((s) => s.kind), ["humidity", "co2"]);
  assert.equal(v.secondary[1].text, "1.520 ppm");
  const hobby = tileView(hass, rooms.hobby, "all", 0);
  assert.equal(hobby.shown, "co2");
  assert.equal(hobby.big, "560");
  const en = tileView({ ...hass, locale: { language: "en", number_format: "comma_decimal" } }, rooms.buero, "all", 0);
  assert.equal(en.big, "22.6");
  assert.notEqual(JSON.stringify(tileView(hass, rooms.buero, "all", 1)), JSON.stringify(v), "neuer Verlauf → neue Kachel");
});

test("Farbton nach Temperatur: kalt blau, neutral, warm orange", () => {
  assert.deepEqual(tempTint(21.5), ["var(--kp-warm)", 0]);
  assert.equal(tempTint(17)[0], "var(--kp-cold)");
  assert.equal(tempTint(12)[1], 1);
  assert.equal(tempTint(24)[0], "var(--kp-warm)");
  assert.deepEqual(tempTint(null), ["transparent", 0]);
});

test("Sparkline: Pfad, Lücken, zu wenig Werte", () => {
  const p = sparkPaths([{ t: 0, v: 20 }, { t: 10, v: 22 }, { t: 20, v: 21 }], 100, 40, 0);
  assert.equal(p.line, "M0 40L50 0L100 20");
  assert.ok(p.area.endsWith("L100 40L0 40Z"));
  assert.equal(p.min, 20);
  assert.equal(p.max, 22);
  const gap = sparkPaths([{ t: 0, v: 1 }, { t: 1, v: 2 }, { t: 2, v: null }, { t: 3, v: 2 }, { t: 4, v: 1 }], 100, 40);
  assert.equal(gap.line.split("M").length - 1, 2, "eine Lücke teilt die Linie");
  assert.equal(sparkPaths([{ t: 0, v: 1 }], 100, 40), null);
  assert.equal(sparkPaths(null, 100, 40), null);
  const flat = sparkPaths([{ t: 0, v: 21 }, { t: 1, v: 21.01 }], 100, 40, 0);
  assert.ok(!flat.line.includes("L100 0"), "fast flach bleibt flach");
});

test("Verlauf: Statistik und Rohverlauf lesen, verdichten", () => {
  const stats = parseStatistics({ "sensor.t": [{ start: 1700000000000, end: 1700000300000, mean: 21.5 }, { start: "2023-11-14T22:18:20Z", mean: null }] });
  assert.equal(stats["sensor.t"][0].v, 21.5);
  assert.equal(stats["sensor.t"][1].v, null);
  const hist = parseHistory({ "sensor.t": [{ s: "21.5", lu: 1700000000.5 }, { s: "unavailable", lu: 1700000060 }, { state: "22", last_updated: "2023-11-14T22:18:20Z" }] });
  assert.equal(hist["sensor.t"][0].t, 1700000000500);
  assert.equal(hist["sensor.t"][1].v, null);
  assert.equal(hist["sensor.t"][2].v, 22);
  const many = Array.from({ length: 288 }, (_, i) => ({ t: i * 300e3, v: i < 144 ? 20 : 22 }));
  const few = downsample(many, 48);
  assert.equal(few.length, 48);
  assert.equal(few[0].v, 20);
  assert.equal(few[47].v, 22);
  assert.equal(downsample(many.slice(0, 10), 48).length, 10);
  assert.deepEqual(downsample(undefined, 48), []);
});
