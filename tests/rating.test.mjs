import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";

const { rate, rateRoom, mergeThresholds, DEFAULT_THRESHOLDS, LEVEL } = await import(LIB + "rating.js");
const lvl = (kind, v, th) => rate(kind, v, th)?.level;

test("CO2: Grenzen und Randwerte", () => {
  assert.equal(lvl("co2", 420), LEVEL.GOOD);
  assert.equal(lvl("co2", 799.9), LEVEL.GOOD);
  assert.equal(lvl("co2", 800), LEVEL.MEDIUM);
  assert.equal(lvl("co2", 1000), LEVEL.MEDIUM);
  assert.equal(lvl("co2", 1001), LEVEL.BAD);
  assert.equal(lvl("co2", 1400), LEVEL.BAD);
  assert.equal(lvl("co2", 1401), LEVEL.VERY_BAD);
});

test("Feuchte: Band mit Richtung", () => {
  assert.deepEqual(rate("humidity", 40), { level: 0, dir: null });
  assert.deepEqual(rate("humidity", 60), { level: 0, dir: null });
  assert.deepEqual(rate("humidity", 39.9), { level: 1, dir: "low" });
  assert.deepEqual(rate("humidity", 30), { level: 1, dir: "low" });
  assert.deepEqual(rate("humidity", 29.9), { level: 2, dir: "low" });
  assert.deepEqual(rate("humidity", 60.1), { level: 1, dir: "high" });
  assert.deepEqual(rate("humidity", 65), { level: 1, dir: "high" });
  assert.deepEqual(rate("humidity", 65.1), { level: 2, dir: "high" });
});

test("Temperatur, PM2.5, Radon", () => {
  assert.equal(lvl("temperature", 20), 0);
  assert.equal(lvl("temperature", 23), 0);
  assert.equal(lvl("temperature", 19.9), 1);
  assert.equal(lvl("temperature", 18), 1);
  assert.equal(lvl("temperature", 17.9), 2);
  assert.equal(lvl("temperature", 25), 1);
  assert.equal(lvl("temperature", 25.1), 2);
  assert.equal(lvl("pm25", 9.9), 0);
  assert.equal(lvl("pm25", 10), 1);
  assert.equal(lvl("pm25", 25), 1);
  assert.equal(lvl("pm25", 25.1), 2);
  assert.equal(lvl("radon", 99), 0);
  assert.equal(lvl("radon", 300), 1);
  assert.equal(lvl("radon", 301), 2, "über dem Schweizer Referenzwert");
});

test("fehlende und ungültige Werte werden nicht bewertet", () => {
  for (const v of [null, undefined, NaN, "unavailable", "21", Infinity]) assert.equal(rate("co2", v), null, String(v));
  assert.equal(rate("pressure", 1013), null, "Luftdruck hat keinen Richtwert");
  assert.equal(rate("pm1", 5), null);
  assert.equal(rate("unbekannt", 5), null);
});

test("Raum: schlechteste Einzelbewertung zählt", () => {
  const r = rateRoom({ temperature: 21, humidity: 50, co2: 1250 });
  assert.equal(r.level, LEVEL.BAD);
  assert.deepEqual(r.worst, ["co2"]);
  assert.equal(rateRoom({ temperature: 21, humidity: 50, co2: 500 }).level, LEVEL.GOOD);
  assert.deepEqual(rateRoom({ temperature: 21, humidity: 50 }).worst, []);
  const two = rateRoom({ temperature: 26, humidity: 70 });
  assert.deepEqual(two.worst.sort(), ["humidity", "temperature"]);
});

test("Raum ohne Daten hat keine Bewertung (nicht «gut»)", () => {
  assert.equal(rateRoom({}).level, null);
  assert.equal(rateRoom({ temperature: null, co2: NaN }).level, null);
  assert.equal(rateRoom(undefined).level, null);
});

test("unbeheizt: Temperatur zählt nicht; aussen: nichts zählt", () => {
  const cold = { temperature: 7.5, humidity: 57 };
  assert.equal(rateRoom(cold).level, LEVEL.BAD);
  assert.equal(rateRoom(cold, { mode: "unheated" }).level, LEVEL.GOOD);
  assert.equal(rateRoom({ temperature: 7.5, humidity: 80 }, { mode: "unheated" }).level, LEVEL.BAD);
  assert.equal(rateRoom({ temperature: -2, humidity: 95 }, { mode: "outdoor" }).level, null);
});

test("Schwellen überschreiben: einzelne Felder, Unsinn wird ignoriert", () => {
  const th = mergeThresholds({ co2: { medium: 1200, good: "x", type: "band" }, temperature: { goodMin: 17 }, quatsch: { a: 1 } }, null);
  assert.equal(th.co2.medium, 1200);
  assert.equal(th.co2.good, 800);
  assert.equal(th.co2.type, "max");
  assert.equal(lvl("co2", 1100, th), LEVEL.MEDIUM);
  assert.equal(lvl("temperature", 17.5, th), LEVEL.GOOD, "kühles Schlafzimmer");
  assert.equal(DEFAULT_THRESHOLDS.co2.medium, 1000, "Standard bleibt unverändert");
  const both = mergeThresholds({ co2: { good: 700 } }, { co2: { good: 600 } });
  assert.equal(both.co2.good, 600, "spätere Überschreibung gewinnt");
});
