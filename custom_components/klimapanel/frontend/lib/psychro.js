// Feuchte-Rechnung als reine Funktionen: Taupunkt, absolute Feuchte, Schimmelrisiko, Lüftungsvergleich.
// Magnus-Formel über Wasser mit den Koeffizienten nach Sonntag (1990), wie sie die WMO (Guide No. 8)
// und der DWD verwenden: gültig etwa von -45 bis +60 °C.

const A = 6.112; // hPa
const B = 17.62;
const C = 243.12; // °C

const num = (v) => typeof v === "number" && Number.isFinite(v);

/** Sättigungsdampfdruck in hPa bei der Temperatur t (°C). */
export function saturationPressure(t) {
  if (!num(t)) return null;
  return A * Math.exp((B * t) / (C + t));
}

/** Dampfdruck in hPa bei t (°C) und relativer Feuchte rh (%). */
export function vapourPressure(t, rh) {
  if (!num(t) || !num(rh) || rh < 0) return null;
  return (saturationPressure(t) * Math.min(rh, 100)) / 100;
}

/** Taupunkt in °C. null bei 0 % oder fehlenden Werten. */
export function dewPoint(t, rh) {
  const e = vapourPressure(t, rh);
  if (e === null || e <= 0) return null;
  const l = Math.log(e / A);
  return (C * l) / (B - l);
}

/** Absolute Feuchte in g/m³ (ideales Gas: 216.7 · e / T). */
export function absoluteHumidity(t, rh) {
  const e = vapourPressure(t, rh);
  if (e === null) return null;
  return (216.7 * e) / (273.15 + t);
}

/**
 * Relative Feuchte an einer Oberfläche, die `delta` Kelvin kälter ist als die Raumluft (höchstens 100 %).
 * Das ist eine Näherung: die wahre Wandtemperatur hängt von Dämmung, Wärmebrücken und Aussentemperatur ab.
 */
export function surfaceHumidity(t, rh, delta = 3) {
  const e = vapourPressure(t, rh);
  if (e === null || !num(delta)) return null;
  return Math.min(100, (e / saturationPressure(t - delta)) * 100);
}

/**
 * Schimmelrisiko: Oberflächenfeuchte ≥ `limit` % (80 % über längere Zeit gilt als Grenze für Schimmelwachstum,
 * DIN 4108-2 / SIA 180). Annahme: Wandoberfläche = Raumtemperatur − `delta` K.
 */
export function mouldRisk(t, rh, { delta = 3, limit = 80 } = {}) {
  const surface = surfaceHumidity(t, rh, delta);
  if (surface === null) return null;
  return { surface, risk: surface >= limit, delta, limit };
}

/**
 * Lüftungsvergleich über die absolute Feuchte. advice: "dry" (Lüften entfeuchtet), "humid" (Lüften würde
 * befeuchten), "neutral" (Unterschied kleiner als `margin` g/m³). null, wenn ein Wert fehlt.
 */
export function ventilation(inT, inRh, outT, outRh, margin = 1) {
  const inside = absoluteHumidity(inT, inRh);
  const outside = absoluteHumidity(outT, outRh);
  if (inside === null || outside === null) return null;
  const diff = inside - outside;
  return { inside, outside, diff, advice: diff >= margin ? "dry" : diff <= -margin ? "humid" : "neutral" };
}
