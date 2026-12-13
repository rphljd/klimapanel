import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";

const { saturationPressure, dewPoint, absoluteHumidity, surfaceHumidity, mouldRisk, ventilation } = await import(LIB + "psychro.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≉ ${b}`);

test("Sättigungsdampfdruck gegen Tabellenwerte", () => {
  near(saturationPressure(0), 6.11, 0.02);
  near(saturationPressure(20), 23.37, 0.1);
  near(saturationPressure(30), 42.43, 0.2);
});

test("Taupunkt und absolute Feuchte gegen Referenzwerte", () => {
  near(dewPoint(20, 50), 9.3, 0.1, "20 °C / 50 %");
  near(absoluteHumidity(20, 50), 8.6, 0.1, "20 °C / 50 %");
  near(dewPoint(25, 60), 16.7, 0.1, "25 °C / 60 %");
  near(absoluteHumidity(0, 100), 4.85, 0.05, "0 °C gesättigt");
  near(dewPoint(21, 100), 21, 0.001, "gesättigt: Taupunkt = Temperatur");
});

test("fehlende Werte ergeben null, nie 0", () => {
  for (const f of [dewPoint, absoluteHumidity, surfaceHumidity]) {
    assert.equal(f(null, 50), null);
    assert.equal(f(20, undefined), null);
    assert.equal(f(NaN, 50), null);
    assert.equal(f(20, -5), null);
  }
  assert.equal(dewPoint(20, 0), null);
  assert.equal(mouldRisk(null, 50), null);
  assert.equal(ventilation(20, 50, null, 80), null);
});

test("Schimmelrisiko an einer 3 K kälteren Wand", () => {
  // 20 °C / 72 %: an 17 °C sind das rund 87 %
  const r = mouldRisk(20, 72);
  near(r.surface, 86.9, 0.3);
  assert.equal(r.risk, true);
  assert.equal(mouldRisk(21, 45).risk, false);
  assert.equal(surfaceHumidity(20, 99), 100, "nie über 100 %");
  // Grenze: 80 % an der Wand entsprechen bei 20 °C rund 66 % im Raum
  assert.equal(mouldRisk(20, 67).risk, true);
  assert.equal(mouldRisk(20, 65).risk, false);
});

test("Lüften: Vergleich der absoluten Feuchte", () => {
  // Winter: draussen 90 % relativ, absolut aber viel trockener
  const winter = ventilation(21, 55, 0, 90);
  assert.equal(winter.advice, "dry");
  assert.ok(winter.diff > 5);
  // Schwüler Sommertag: Lüften bringt Feuchte in den kühlen Keller
  assert.equal(ventilation(16, 60, 28, 70).advice, "humid");
  assert.equal(ventilation(21, 50, 21, 50).advice, "neutral");
});
