// Lüftungsassistent: absolute Feuchte innen gegen aussen, Taupunkt und Schimmelrisiko pro Raum.
import { h, put, formatNumber } from "./util.js";
import { icon, LEVEL_ICONS } from "./icons.js";
import { t } from "./i18n.js";
import { ventilation, dewPoint, absoluteHumidity } from "./psychro.js";
import { pageHead, valueText } from "./shell.js";

const ADVICE = { dry: ["air_dry", 0, "wind"], humid: ["air_humid", 2, "alert-triangle"], neutral: ["air_neutral", null, "minus-circle"] };

/** Die Räume des Assistenten als Daten (rein): dringendste zuerst. */
export function airRows(house) {
  const out = house.outdoor;
  return house.rooms.filter((r) => r.mode !== "outdoor" && (r.values.humidity !== null || (r.rating.ratings.co2?.level ?? 0) >= 1)).map((r) => {
    const vent = ventilation(r.values.temperature, r.values.humidity, out.temperature, out.humidity);
    const co2 = r.rating.ratings.co2?.level ?? null;
    const hum = r.rating.ratings.humidity;
    // Dringlichkeit: CO₂ zuerst, dann zu feucht (mit Schimmelrisiko), dann der Rest.
    const urgency = Math.max(co2 >= 1 ? co2 + 1 : 0, r.mould?.risk ? 3 : 0, hum?.dir === "high" ? hum.level : 0);
    return { room: r, vent, co2, urgency };
  }).sort((a, b) => b.urgency - a.urgency || a.room.name.localeCompare(b.room.name));
}

export class Air {
  constructor(ctx) {
    this.ctx = ctx;
    this.el = h("div", { class: "kp-wrap" });
    this.key = null;
  }

  update(structure, house) {
    const hass = this.ctx.hass();
    const rows = airRows(house);
    const o = house.outdoor;
    const key = JSON.stringify([this.ctx.narrow(), o, rows.map((x) => [x.room.id, x.room.values, x.room.openWindows, x.urgency]), hass.locale?.number_format]);
    if (key === this.key) return;
    this.key = key;
    const g = (v) => (v === null ? "–" : `${formatNumber(hass, v, 1)} g/m³`);
    const outside = o.temperature !== null || o.humidity !== null ? h("section", { class: "kp-panel kp-outside" },
      h("h2", {}, icon("cloud", 18), t(o.source === "weather" ? "outdoor_from_weather" : "outdoor")),
      h("div", { class: "kp-facts wide" },
        this._fact(t("kind_temperature"), valueText(hass, "temperature", o.temperature)),
        this._fact(t("kind_humidity"), valueText(hass, "humidity", o.humidity)),
        this._fact(t("abs_humidity"), g(absoluteHumidity(o.temperature, o.humidity))),
        this._fact(t("dew_point"), valueText(hass, "temperature", dewPoint(o.temperature, o.humidity), 1))))
      : h("p", { class: "kp-note" }, t("air_no_outdoor"));
    const cards = rows.map(({ room, vent, co2 }) => {
      const [key2, level, ico] = vent ? ADVICE[vent.advice] : ["air_unknown", null, "minus-circle"];
      const lvl = level === null ? "ln" : `l${level}`;
      return h("button", { class: "kp-air", type: "button", "data-room": room.id, onclick: () => this.ctx.openRoom(room.id) },
        h("div", { class: "kp-air-head" }, h("span", { class: "kp-name" }, room.name),
          room.openWindows ? h("span", { class: "kp-val" }, icon("window", 14), t("window_open")) : null),
        h("div", { class: "kp-air-badges" },
          room.values.humidity !== null ? h("span", { class: `kp-badge ${lvl}` }, icon(ico, 14), t(key2)) : null,
          co2 >= 1 ? h("span", { class: `kp-badge l${co2}` }, icon(LEVEL_ICONS[co2], 14), `CO₂ ${valueText(hass, "co2", room.values.co2)}`) : null,
          room.mould?.risk ? h("span", { class: "kp-badge l2" }, icon("alert-triangle", 14), t("mould_risk")) : null),
        h("div", { class: "kp-facts" },
          this._fact(t("air_inside"), `${valueText(hass, "temperature", room.values.temperature)} · ${valueText(hass, "humidity", room.values.humidity)}`),
          room.absHumidity === null ? null : this._fact(t("abs_humidity"), g(room.absHumidity), vent ? t(vent.diff >= 0 ? "air_diff_more" : "air_diff_less", { v: formatNumber(hass, Math.abs(vent.diff), 1) }) : null),
          room.dewPoint === null ? null : this._fact(t("dew_point"), valueText(hass, "temperature", room.dewPoint, 1)),
          room.mould ? this._fact(t("wall_humidity"), `${formatNumber(hass, room.mould.surface, 0)} %`) : null));
    });
    put(this.el, pageHead(this.ctx, t("tab_air")), outside,
      rows.length ? h("div", { class: "kp-airgrid" }, cards) : h("p", { class: "kp-note" }, t("air_empty")),
      h("p", { class: "kp-note" }, t("air_note")));
  }

  _fact(label, value, note) {
    return h("div", { class: "kp-fact" }, h("span", {}, label), h("b", {}, value), note ? h("small", {}, note) : null);
  }
}
