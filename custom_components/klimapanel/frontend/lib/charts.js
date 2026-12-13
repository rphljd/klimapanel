// Schlanke SVG-Diagramme ohne Bibliothek. Die Geometrie ist rein (testbar), das SVG baut util.h.
import { h } from "./util.js";

/**
 * Linie und Fläche einer Sparkline. `points` ist [{ t, v }] (t in ms, aufsteigend). Lücken (v null) unterbrechen
 * die Linie. Rückgabe { line, area, min, max } oder null bei weniger als zwei Werten.
 */
export function sparkPaths(points, width, height, pad = 2) {
  const valid = (points || []).filter((p) => typeof p.v === "number" && Number.isFinite(p.v));
  if (valid.length < 2) return null;
  const t0 = valid[0].t;
  const t1 = valid[valid.length - 1].t;
  let min = Math.min(...valid.map((p) => p.v));
  let max = Math.max(...valid.map((p) => p.v));
  // Eine fast flache Kurve soll flach aussehen, nicht wie ein Gebirge: Mindestspanne.
  const span = Math.max(max - min, Math.abs(max) * 0.02, 0.5);
  const mid = (max + min) / 2;
  const lo = mid - span / 2;
  const x = (t) => pad + ((t - t0) / (t1 - t0 || 1)) * (width - 2 * pad);
  const y = (v) => height - pad - ((v - lo) / span) * (height - 2 * pad);
  const r = (n) => Math.round(n * 10) / 10;
  let line = "";
  let area = "";
  let segStart = null;
  let last = null;
  const close = () => { if (segStart !== null && last !== null) area += `L${r(x(last.t))} ${height}L${r(x(segStart.t))} ${height}Z`; };
  for (const p of points) {
    if (typeof p.v !== "number" || !Number.isFinite(p.v)) { close(); segStart = null; last = null; continue; }
    const cmd = segStart === null ? "M" : "L";
    line += `${cmd}${r(x(p.t))} ${r(y(p.v))}`;
    area += `${cmd}${r(x(p.t))} ${r(y(p.v))}`;
    if (segStart === null) segStart = p;
    last = p;
  }
  close();
  return { line, area, min, max };
}

/** Sparkline als SVG, füllt die Breite ihres Behälters. */
export function sparkline(points, { width = 200, height = 40 } = {}) {
  const p = sparkPaths(points, width, height);
  const svg = h("svg", { class: "kp-spark", viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none", "aria-hidden": "true" });
  if (p) svg.append(h("path", { class: "kp-spark-area", d: p.area }), h("path", { class: "kp-spark-line", d: p.line, fill: "none", "vector-effect": "non-scaling-stroke" }));
  return svg;
}

const num = (v) => typeof v === "number" && Number.isFinite(v);
const RANGES = { temperature: [14, 28], humidity: [20, 80], co2: [400, 2000], pm25: [0, 50], pm10: [0, 100], radon: [0, 600], voc: [0, 2000], voc_parts: [0, 3000], aqi: [0, 300] };

/** Anzeigebereich einer Grösse; wächst, damit der aktuelle Wert immer hineinpasst. */
export function scaleRange(kind, value) {
  let [min, max] = RANGES[kind] || [0, 100];
  if (num(value)) { min = Math.min(min, Math.floor(value)); max = Math.max(max, Math.ceil(value)); }
  return [min, max];
}

/** Die farbigen Bereiche einer Skala aus den Schwellen: [{ from, to, level }], lückenlos von min bis max. */
export function zones(th, min, max) {
  if (!th) return [];
  const cuts = th.type === "band"
    ? [[th.okMin, 2], [th.goodMin, 1], [th.goodMax, 0], [th.okMax, 1], [Infinity, 2]]
    : [[th.good, 0], [th.medium, 1], [num(th.verybad) ? th.verybad : Infinity, 2], [Infinity, 3]];
  const out = [];
  let from = min;
  for (const [to, level] of cuts) {
    const end = Math.min(max, to);
    if (end > from) { out.push({ from, to: end, level }); from = end; }
    if (from >= max) break;
  }
  return out;
}

/** Punkt auf einem Kreis; 0° ist oben, Winkel im Uhrzeigersinn. */
export function polar(cx, cy, r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [Math.round((cx + r * Math.cos(a)) * 100) / 100, Math.round((cy + r * Math.sin(a)) * 100) / 100];
}

/** Kreisbogen von a0 nach a1 (Grad, im Uhrzeigersinn). */
export function arcPath(cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

const SWEEP = 270;
/** Winkel (−135° … +135°) eines Werts auf dem Ring. */
export const ringAngle = (value, min, max) => -SWEEP / 2 + (Math.max(0, Math.min(1, (value - min) / (max - min))) * SWEEP);

/** Temperaturring: Bahn, gefüllter Bogen bis zum Ist-Wert, Marke für den Soll-Wert. Die Zahlen stehen als Text daneben. */
export function ring(value, { min = 10, max = 30, target = null, size = 220 } = {}) {
  const c = size / 2;
  const r = c - 14;
  const svg = h("svg", { class: "kp-ring", viewBox: `0 0 ${size} ${size}`, "aria-hidden": "true" },
    h("path", { class: "kp-ring-track", d: arcPath(c, c, r, -SWEEP / 2, SWEEP / 2), fill: "none" }));
  if (num(value)) {
    const a = ringAngle(value, min, max);
    if (a > -SWEEP / 2 + 0.5) svg.append(h("path", { class: "kp-ring-value", d: arcPath(c, c, r, -SWEEP / 2, a), fill: "none" }));
    const [x, y] = polar(c, c, r, a);
    svg.append(h("circle", { class: "kp-ring-dot", cx: x, cy: y, r: 9 }));
  }
  if (num(target)) {
    const a = ringAngle(target, min, max);
    const [x0, y0] = polar(c, c, r - 13, a);
    const [x1, y1] = polar(c, c, r + 13, a);
    svg.append(h("path", { class: "kp-ring-target", d: `M${x0} ${y0}L${x1} ${y1}` }));
  }
  return svg;
}

/** Balken mit farbigen Bereichen und einer Marke für den Wert. */
export function gaugeBar(kind, value, th) {
  const [min, max] = scaleRange(kind, value);
  const z = zones(th, min, max);
  const pos = num(value) ? ((value - min) / (max - min)) * 100 : null;
  return h("div", { class: "kp-gauge", "aria-hidden": "true" },
    h("div", { class: "kp-gauge-track" }, z.length ? z.map((s) => h("i", { class: `l${s.level}`, style: { flex: String(s.to - s.from) } })) : h("i", { class: "ln", style: { flex: "1" } })),
    pos === null ? null : h("div", { class: "kp-gauge-mark", style: { left: `${Math.max(0, Math.min(100, pos))}%` } }));
}

/** Schöne Achsengrenzen um min/max. */
export function niceRange(min, max) {
  if (!num(min) || !num(max)) return [0, 1];
  const span = Math.max(max - min, Math.abs(max) * 0.02, 0.5);
  const step = Math.pow(10, Math.floor(Math.log10(span / 2)));
  const s = span / step > 5 ? step * 2 : step;
  const lo = Math.floor(min / s) * s;
  const hi = Math.ceil(max / s) * s;
  return [lo, hi === lo ? lo + s : hi];
}

/**
 * Liniendiagramm: Pfade strecken sich mit dem Behälter, die Beschriftung ist HTML (bleibt scharf und lesbar).
 * lines: [{ v, level }] waagrechte Schwellenlinien. fmt: Zahl → Text. labels: [links, mitte, rechts].
 */
export function lineChart(points, { lines = [], fmt = String, labels = [] } = {}) {
  const W = 600;
  const H = 200;
  const valid = (points || []).filter((p) => num(p.v));
  const box = h("div", { class: "kp-chart" });
  if (valid.length < 2) return box;
  const [lo, hi] = niceRange(Math.min(...valid.map((p) => p.v)), Math.max(...valid.map((p) => p.v)));
  const t0 = valid[0].t;
  const t1 = valid[valid.length - 1].t;
  const x = (t) => Math.round(((t - t0) / (t1 - t0 || 1)) * W * 10) / 10;
  const y = (v) => Math.round((H - ((v - lo) / (hi - lo)) * H) * 10) / 10;
  let line = "";
  let area = "";
  let start = null;
  let last = null;
  const close = () => { if (start && last) area += `L${x(last.t)} ${H}L${x(start.t)} ${H}Z`; };
  for (const p of points) {
    if (!num(p.v)) { close(); start = null; last = null; continue; }
    const seg = `${start ? "L" : "M"}${x(p.t)} ${y(p.v)}`;
    line += seg; area += seg;
    start ||= p; last = p;
  }
  close();
  const svg = h("svg", { class: "kp-chart-svg", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true" },
    [0, 0.5, 1].map((f) => h("path", { class: "kp-chart-grid", d: `M0 ${f * H}L${W} ${f * H}`, "vector-effect": "non-scaling-stroke" })),
    lines.filter((l) => l.v > lo && l.v < hi).map((l) => h("path", { class: `kp-chart-limit l${l.level}`, d: `M0 ${y(l.v)}L${W} ${y(l.v)}`, "vector-effect": "non-scaling-stroke" })),
    h("path", { class: "kp-chart-area", d: area }),
    h("path", { class: "kp-chart-line", d: line, fill: "none", "vector-effect": "non-scaling-stroke" }));
  box.append(
    h("div", { class: "kp-chart-y" }, [hi, (hi + lo) / 2, lo].map((v) => h("span", {}, fmt(v)))),
    h("div", { class: "kp-chart-plot" }, svg),
    h("div", { class: "kp-chart-x" }, labels.map((l) => h("span", {}, l))));
  return box;
}

/** Kennzahlen einer Reihe: { min, max, mean } oder null. */
export function seriesStats(points) {
  const v = (points || []).map((p) => p.v).filter(num);
  if (!v.length) return null;
  return { min: Math.min(...v), max: Math.max(...v), mean: v.reduce((a, b) => a + b, 0) / v.length };
}
