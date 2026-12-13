// Bewertung der Messwerte als reine Funktionen. Stufen: 0 gut, 1 mittel, 2 schlecht, 3 sehr schlecht.
//
// Quellen der Standardschwellen (alle in den Einstellungen überschreibbar):
// - CO2: Pettenkofer-Zahl 1000 ppm; Umweltbundesamt, «Gesundheitliche Bewertung von Kohlendioxid in der
//   Innenraumluft» (2008): < 1000 unbedenklich, 1000–2000 auffällig; EN 16798-1 Kategorie I ≈ 800 ppm absolut;
//   1400 ppm: obere Grenze der SIA 382/1 (RAL 3/4) und des BAG-Schulraum-Leitfadens.
// - Relative Feuchte: BAG «Feuchtigkeit und Schimmel»: im Winter 30–50 %, dauerhaft > 60–65 % begünstigt Schimmel;
//   EN 16798-1 Komfortbereich 30–60 %.
// - Temperatur Wohnräume: SIA 180 / EN 16798-1 Kategorie II (Winter 20–24 °C); BAG empfiehlt 20–21 °C für Wohnräume.
// - PM2.5 / PM10: WHO Air Quality Guidelines 2005 (Jahresmittel 10 / 20, Tagesmittel 25 / 50 µg/m³).
//   Die Richtwerte von 2021 (5 / 15) sind strenger.
// - Radon: Strahlenschutzverordnung (StSV, SR 814.501) Art. 155: Referenzwert 300 Bq/m³; WHO-Empfehlung 100 Bq/m³.
// - TVOC (µg/m³): Umweltbundesamt, Leitwerte TVOC: < 300 unbedenklich, 300–1000 noch unbedenklich, > 1000 auffällig.
// - VOC (ppb) und IAQ-Index haben keine Norm: Herstellerskalen (Airthings: 250 / 2000 ppb; Bosch BSEC IAQ: 100 / 200).

export const LEVEL = { GOOD: 0, MEDIUM: 1, BAD: 2, VERY_BAD: 3 };
export const LEVEL_KEYS = ["good", "medium", "bad", "verybad"];

/**
 * type "max": gut unter `good`, mittel bis und mit `medium`, darüber schlecht, über `verybad` sehr schlecht.
 * type "band": gut von goodMin bis goodMax, mittel von okMin bis okMax (je inklusive), sonst schlecht.
 */
export const DEFAULT_THRESHOLDS = Object.freeze({
  co2: { type: "max", good: 800, medium: 1000, verybad: 1400 },
  humidity: { type: "band", goodMin: 40, goodMax: 60, okMin: 30, okMax: 65 },
  temperature: { type: "band", goodMin: 20, goodMax: 23, okMin: 18, okMax: 25 },
  pm25: { type: "max", good: 10, medium: 25 },
  pm10: { type: "max", good: 20, medium: 50 },
  radon: { type: "max", good: 100, medium: 300 },
  voc: { type: "max", good: 300, medium: 1000 },
  voc_parts: { type: "max", good: 250, medium: 2000 },
  aqi: { type: "max", good: 100, medium: 200 },
});

/** Grössen, die bewertet werden (PM1 und Luftdruck haben keinen Richtwert). */
export const RATED_KINDS = Object.keys(DEFAULT_THRESHOLDS);

const num = (v) => typeof v === "number" && Number.isFinite(v);

/** Standardschwellen mit Überschreibungen (pro Grösse einzelne Felder). Ungültige Werte werden ignoriert. */
export function mergeThresholds(...overrides) {
  const out = {};
  for (const kind of RATED_KINDS) out[kind] = { ...DEFAULT_THRESHOLDS[kind] };
  for (const o of overrides) {
    if (!o || typeof o !== "object") continue;
    for (const kind of RATED_KINDS) {
      for (const [k, v] of Object.entries(o[kind] || {})) {
        if (k !== "type" && k in DEFAULT_THRESHOLDS[kind] && num(v)) out[kind][k] = v;
      }
    }
  }
  return out;
}

/**
 * Bewertet einen Wert. Rückgabe { level, dir } mit dir "low" | "high" | null (Richtung der Abweichung),
 * oder null, wenn die Grösse nicht bewertet wird oder der Wert fehlt (nie als 0 behandelt).
 */
export function rate(kind, value, thresholds = DEFAULT_THRESHOLDS) {
  const th = thresholds?.[kind];
  if (!th || !num(value)) return null;
  if (th.type === "band") {
    if (value >= th.goodMin && value <= th.goodMax) return { level: LEVEL.GOOD, dir: null };
    const dir = value < th.goodMin ? "low" : "high";
    if (value >= th.okMin && value <= th.okMax) return { level: LEVEL.MEDIUM, dir };
    return { level: LEVEL.BAD, dir };
  }
  if (value < th.good) return { level: LEVEL.GOOD, dir: null };
  if (value <= th.medium) return { level: LEVEL.MEDIUM, dir: "high" };
  if (num(th.verybad) && value > th.verybad) return { level: LEVEL.VERY_BAD, dir: "high" };
  return { level: LEVEL.BAD, dir: "high" };
}

/**
 * Bewertet einen Raum. `values` ist { grösse: zahl | null }, `mode` "heated" | "unheated" | "outdoor":
 * aussen wird nichts bewertet, in unbeheizten Räumen die Temperatur nicht.
 * Rückgabe { level, worst: [grössen mit der schlechtesten Stufe], ratings: { grösse: { level, dir } } };
 * level ist null, wenn nichts bewertet werden konnte. Gesamtbewertung = schlechteste Einzelbewertung.
 */
export function rateRoom(values, { mode = "heated", thresholds = DEFAULT_THRESHOLDS } = {}) {
  const ratings = {};
  if (mode !== "outdoor") {
    for (const kind of RATED_KINDS) {
      if (mode === "unheated" && kind === "temperature") continue;
      const r = rate(kind, values?.[kind], thresholds);
      if (r) ratings[kind] = r;
    }
  }
  const kinds = Object.keys(ratings);
  if (!kinds.length) return { level: null, worst: [], ratings };
  const level = Math.max(...kinds.map((k) => ratings[k].level));
  return { level, worst: level === LEVEL.GOOD ? [] : kinds.filter((k) => ratings[k].level === level), ratings };
}

/** Ob Schwellen einer Grösse in sich stimmig sind (aufsteigend). Für die Eingabe in den Einstellungen. */
export function validThreshold(th) {
  if (!th) return false;
  const seq = th.type === "band" ? [th.okMin, th.goodMin, th.goodMax, th.okMax] : [th.good, th.medium, ...(num(th.verybad) ? [th.verybad] : [])];
  return seq.every(num) && seq.every((v, i) => i === 0 || v >= seq[i - 1]);
}
