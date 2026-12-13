// Die Raumkachel: Name, Bewertung (Icon + Text + Farbe), grosser Wert, Nebenwerte, Sparkline.
import { h, formatNumber, clamp } from "./util.js";
import { icon, LEVEL_ICONS } from "./icons.js";
import { t } from "./i18n.js";
import { UNITS, DIGITS } from "./model.js";
import { sparkline } from "./charts.js";

const GROUP = { co2: "co2", pm25: "pm", pm10: "pm", radon: "radon", voc: "voc", voc_parts: "voc", aqi: "aqi" };
const KIND_ICON = { temperature: "thermometer", humidity: "droplet" };
/** Nebenwerte in dieser Reihenfolge, höchstens drei pro Kachel. */
const SECONDARY = ["humidity", "co2", "pm25", "voc_parts", "voc", "aqi", "radon", "pm10", "pressure"];

/** Text zu einer Einzelbewertung, z. B. «CO₂ hoch», «Etwas kühl». */
export function ratingText(kind, r) {
  if (!r || r.level === 0) return t("level_0");
  if (kind === "temperature" || kind === "humidity") return t(`${kind}_${r.dir}_${Math.min(r.level, 2)}`);
  const key = `${GROUP[kind]}_${r.level}`;
  const text = t(key);
  return text === key ? t(`${GROUP[kind]}_2`) : text;
}

/** { level, text } für die Kachel: Gesamtbewertung, oder die Bewertung der gewählten Grösse. */
export function tileStatus(room, filter = "all") {
  if (filter !== "all") {
    const r = room.rating.ratings[filter];
    if (r) return { level: r.level, text: ratingText(filter, r) };
    if (!(filter in room.sensors)) return { level: null, text: t("no_sensor") };
    return { level: null, text: room.values[filter] === null ? t("no_data") : t(room.mode === "heated" ? "no_rating" : `mode_${room.mode}`) };
  }
  const { level, worst, ratings } = room.rating;
  if (level === null) {
    const any = Object.values(room.values).some((v) => v !== null);
    return { level: null, text: !any ? t("no_data") : t(room.mode === "heated" ? "no_rating" : `mode_${room.mode}`) };
  }
  if (level === 0) return { level, text: t("level_0") };
  const texts = worst.slice(0, 2).map((k) => ratingText(k, ratings[k]));
  return { level, text: texts.join(" · ") + (worst.length > 2 ? ` ${t("more", { n: worst.length - 2 })}` : "") };
}

/** Farbton der Kachel nach Temperatur: kalt blau, um 21.5 °C neutral, warm orange. Gibt [farbvariable, stärke 0..1]. */
export function tempTint(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return ["transparent", 0];
  const d = value - 21.5;
  return [d < 0 ? "var(--kp-cold)" : "var(--kp-warm)", clamp(Math.abs(d) / 4.5, 0, 1)];
}

const valueText = (hass, kind, v) => (v === null ? "–" : `${formatNumber(hass, v, DIGITS[kind])}${UNITS[kind] ? (kind === "temperature" ? " " : " ") + UNITS[kind] : ""}`);

/** Alles, was die Kachel zeigt, als flaches Objekt. Sein JSON ist der Schlüssel fürs Diff-Rendering. */
export function tileView(hass, room, filter, sparkVersion) {
  const main = filter === "all" ? "temperature" : filter;
  // Ohne Temperatur zeigt die Kachel gross, was der Raum hat (z. B. nur CO₂).
  const shown = room.values[main] === null && filter === "all" ? SECONDARY.find((k) => room.values[k] !== null) || main : main;
  const status = tileStatus(room, filter);
  const secondary = SECONDARY.filter((k) => k !== shown && k in room.sensors).slice(0, 3)
    .map((k) => ({ kind: k, text: valueText(hass, k, room.values[k]), level: room.rating.ratings[k]?.level ?? null, stale: !!room.sensors[k]?.stale }));
  if (shown !== "temperature" && room.values.temperature !== null) secondary.unshift({ kind: "temperature", text: valueText(hass, "temperature", room.values.temperature), level: room.rating.ratings.temperature?.level ?? null });
  return {
    id: room.id, name: room.name, mode: room.mode, shown,
    big: room.values[shown] === null ? "–" : formatNumber(hass, room.values[shown], DIGITS[shown]),
    unit: UNITS[shown], level: status.level, status: status.text,
    dim: filter !== "all" && room.values[filter] === null,
    secondary: secondary.slice(0, 3),
    target: shown === "temperature" && room.climate && typeof room.climate.target === "number" ? formatNumber(hass, room.climate.target, 1) : null,
    heating: shown === "temperature" && room.climate?.action === "heating",
    open: room.openWindows,
    tint: filter === "all" || filter === "temperature" ? tempTint(room.values.temperature) : null,
    sensor: room.sensors[shown]?.fromClimate ? null : room.sensors[shown]?.id || null,
    stale: !!room.sensors[shown]?.stale,
    spark: sparkVersion,
  };
}

export function renderTile(view, series, onOpen) {
  const lvl = view.level === null ? "ln" : `l${view.level}`;
  const [tintColor, strength] = view.tint || [view.level ? `var(--kp-l${view.level})` : "transparent", view.level ? 0.6 : 0];
  const values = [`${view.big}${view.unit ? " " + view.unit : ""}`, ...view.secondary.map((s) => `${t(`kind_${s.kind}`)} ${s.text}`)].join(", ");
  return h("button", {
    class: `kp-tile ${lvl}${view.dim ? " dim" : ""}`, type: "button", "data-room": view.id,
    style: { "--tint": strength ? `color-mix(in srgb, ${tintColor} ${Math.round(strength * 100)}%, transparent)` : "transparent" },
    "aria-label": t("tile_aria", { name: view.name, status: view.status, values }),
    onclick: () => onOpen?.(view.id),
  },
    h("div", { class: "kp-name" }, view.name),
    h("div", { class: "kp-big" }, view.big, view.unit ? h("small", {}, view.unit) : null),
    h("div", { class: "kp-status" },
      h("span", { class: `kp-badge ${lvl}` }, icon(view.level === null ? (view.mode === "outdoor" ? "cloud" : view.mode === "unheated" ? "snow" : "minus-circle") : LEVEL_ICONS[view.level], 14), view.status)),
    h("div", { class: "kp-vals" }, view.secondary.map((s) => h("span", { class: `kp-val${s.level ? ` l${s.level}` : ""}`, title: t(`kind_${s.kind}`) },
      KIND_ICON[s.kind] ? icon(KIND_ICON[s.kind], 14) : h("span", {}, t(`short_${s.kind}`)),
      h("b", {}, s.text))),
      view.target ? h("span", { class: `kp-val${view.heating ? " on" : ""}` }, view.heating ? icon("flame", 14) : null, t("target", { v: `${view.target}°` })) : null,
      view.open ? h("span", { class: "kp-val" }, icon("window", 14), t("window_open")) : null,
      view.stale ? h("span", { class: "kp-val" }, t("stale")) : null),
    sparkline(series));
}
