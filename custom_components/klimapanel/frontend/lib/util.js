// Kleine Helfer: DOM, Zahlenformat, Drosseln.
const SVG_NS = "http://www.w3.org/2000/svg";
const SVG_TAGS = new Set(["svg", "path", "circle", "rect", "line", "polyline", "g", "defs", "linearGradient", "stop", "text"]);

/** h("div", { class: "x", onclick: fn }, kind1, "text") */
export function h(tag, attrs, ...children) {
  const el = SVG_TAGS.has(tag) ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Ersetzt die Kinder eines Elements; null, undefined und false werden übersprungen. */
export function put(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
}

/** Das Zahlenformat, das der Benutzer in Home Assistant gewählt hat (Profil → Zahlenformat). */
export function numberLocale(hass) {
  const f = hass?.locale?.number_format;
  if (f === "comma_decimal") return ["en-US", "en"];
  if (f === "decimal_comma") return ["de", "es", "it"];
  if (f === "space_comma") return ["fr", "sv", "cs"];
  if (f === "system") return undefined;
  return hass?.locale?.language || hass?.language || "de";
}

/** Zahl mit fester Anzahl Nachkommastellen; "–" für fehlende Werte (nie 0). */
export function formatNumber(hass, value, digits = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const opts = { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: hass?.locale?.number_format !== "none" };
  try {
    return new Intl.NumberFormat(numberLocale(hass), opts).format(value);
  } catch {
    return value.toFixed(digits);
  }
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
