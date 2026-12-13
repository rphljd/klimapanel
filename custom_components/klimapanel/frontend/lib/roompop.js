// Raumdetail als Dialog: Temperaturring, Skalen je Grösse, Verlauf, Empfehlungen.
import { h, put, formatNumber } from "./util.js";
import { icon, LEVEL_ICONS } from "./icons.js";
import { t } from "./i18n.js";
import { KINDS, DIGITS } from "./model.js";
import { ring, gaugeBar, lineChart, seriesStats, zones, scaleRange } from "./charts.js";
import { fetchSeries } from "./history.js";
import { roomAdvice } from "./advice.js";
import { tileStatus, ratingText } from "./tiles.js";
import { valueText, timeLabel, chips } from "./shell.js";

const RANGES = [[24, "range_24h"], [168, "range_7d"], [720, "range_30d"]];

export class RoomPopup {
  /** ctx: { hass(), moreInfo(entityId), onClose() } */
  constructor(ctx, roomId, { inline = false } = {}) {
    this.inline = inline; // Lovelace-Karte: fest eingebettet, ohne Hintergrund und Schliessen-Knopf
    this.ctx = ctx;
    this.roomId = roomId;
    this.kind = null;
    this.hours = 24;
    this.cache = {};
    this.body = h("div", { class: "kp-pop-body" });
    this.dialog = h("div", { class: "kp-pop", role: "dialog", "aria-modal": "true", tabindex: "-1" }, this.body);
    this.el = h("div", { class: "kp-pop-back", onclick: (e) => { if (e.target === this.el) this.close(); } }, this.dialog);
    if (inline) {
      this.dialog = h("div", { class: "kp-pop-inline", role: "group", tabindex: "-1" }, this.body);
      this.el = this.dialog;
    }
    this.el.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); this.close(); } });
    this.key = null;
  }

  close() {
    if (this.inline) return;
    this.el.remove();
    this.ctx.onClose();
  }

  update(house) {
    const room = house.rooms.find((r) => r.id === this.roomId);
    if (!room) return this.inline ? put(this.body, h("p", { class: "kp-note" }, t("card_no_room"))) : this.close();
    this.room = room;
    this.outdoor = house.outdoor;
    const kinds = KINDS.filter((k) => room.sensors[k] && !room.sensors[k].fromClimate);
    if (!this.kind || !kinds.includes(this.kind)) this.kind = kinds[0] || null;
    const hass = this.ctx.hass();
    const key = JSON.stringify([room.values, room.rating, room.climate, room.openWindows, this.kind, this.hours, this.chartVersion, hass.locale?.number_format]);
    if (key === this.key) return;
    this.key = key;
    this._render(room, kinds, hass);
    this._load();
  }

  _render(room, kinds, hass) {
    const status = tileStatus(room);
    const lvl = status.level === null ? "ln" : `l${status.level}`;
    const v = room.values;
    // Beim Neuaufbau bleibt der Fokus auf demselben Bedienelement (sonst griffe Escape nicht mehr).
    const active = this.body.getRootNode().activeElement;
    let focus = null;
    if (active && this.body.contains(active)) {
      const attr = ["data-hkind", "data-range", "data-kind"].find((a) => active.hasAttribute(a));
      focus = attr ? `[${attr}="${active.getAttribute(attr)}"]` : active.classList.contains("kp-pop-close") ? ".kp-pop-close" : "";
    }
    this.dialog.setAttribute("aria-label", room.name);
    const head = h("div", { class: "kp-pop-head" },
      h("div", {}, h("h2", {}, room.name),
        h("span", { class: `kp-badge ${lvl}` }, icon(status.level === null ? "minus-circle" : LEVEL_ICONS[status.level], 14), status.text)),
      this.inline ? null : h("button", { class: "kp-iconbtn kp-pop-close", type: "button", "aria-label": t("close"), onclick: () => this.close() }, icon("x", 20)));

    const hero = h("div", { class: "kp-hero" },
      h("div", { class: "kp-ringbox" }, ring(v.temperature, { target: room.climate?.target ?? null }),
        h("div", { class: "kp-ring-text" },
          h("div", { class: "kp-ring-big" }, formatNumber(hass, v.temperature, 1), h("small", {}, "°C")),
          room.climate && typeof room.climate.target === "number" ? h("div", { class: `kp-ring-sub${room.climate.action === "heating" ? " on" : ""}` }, room.climate.action === "heating" ? icon("flame", 14) : null, t("target", { v: `${formatNumber(hass, room.climate.target, 1)}°` })) : null,
          room.mode !== "heated" ? h("div", { class: "kp-ring-sub" }, t(`mode_${room.mode}`)) : null)),
      h("div", { class: "kp-facts" },
        this._fact(t("dew_point"), valueText(hass, "temperature", room.dewPoint, 1)),
        this._fact(t("abs_humidity"), room.absHumidity === null ? "–" : `${formatNumber(hass, room.absHumidity, 1)} g/m³`),
        room.mould ? this._fact(t("wall_humidity"), `${formatNumber(hass, room.mould.surface, 0)} %`, t("wall_note", { delta: room.mould.delta })) : null,
        room.windows ? this._fact(t("windows"), room.openWindows ? t("window_open") : t("windows_closed")) : null));

    const gauges = h("div", { class: "kp-gauges" }, KINDS.filter((k) => room.sensors[k] && k !== "pressure").map((k) => {
      const s = room.sensors[k];
      const r = room.rating.ratings[k];
      const th = room.thresholds[k];
      const [min, max] = scaleRange(k, v[k]);
      return h("button", { class: "kp-gauge-row", type: "button", "data-kind": k, title: s.id, onclick: () => this.ctx.moreInfo(s.id) },
        h("div", { class: "kp-gauge-head" },
          h("span", {}, t(`kind_${k}`), s.fallback ? h("em", {}, ` · ${t("fallback")}`) : null, s.stale ? h("em", {}, ` · ${t("stale")}`) : null),
          h("b", { class: r ? `l${r.level}` : "" }, valueText(hass, k, v[k]), r && r.level > 0 ? h("small", {}, ` · ${ratingText(k, r)}`) : null)),
        gaugeBar(k, v[k], k === "temperature" && room.mode !== "heated" ? null : th),
        zones(th, min, max).length ? h("div", { class: "kp-gauge-scale" }, h("span", {}, formatNumber(hass, min, 0)), h("span", {}, formatNumber(hass, max, 0))) : null);
    }), room.sensors.pressure ? h("div", { class: "kp-note" }, `${t("kind_pressure")}: ${valueText(hass, "pressure", v.pressure)}`) : null);

    const advice = roomAdvice(room, this.outdoor);
    const tips = advice.length ? h("ul", { class: "kp-advice" }, advice.map((a) =>
      h("li", { class: `l${a.level}` }, icon(LEVEL_ICONS[a.level], 18), h("span", {}, t(a.key, Object.fromEntries(Object.entries(a.vars).map(([k, x]) => [k, typeof x === "number" ? formatNumber(hass, x, Number.isInteger(x) ? 0 : 1) : x])))))) ) : null;

    this.chartBox = h("div", { class: "kp-chartbox" });
    const history = kinds.length ? h("section", { class: "kp-history" },
      h("h3", {}, t("history")),
      h("div", { class: "kp-bar" },
        chips(kinds.map((k) => [k, k === "temperature" ? t("kind_temperature") : t(`short_${k}`)]), this.kind, (k) => { this.kind = k; this.update({ rooms: [this.room], outdoor: this.outdoor }); }, "data-hkind"),
        chips(RANGES.map(([hrs, label]) => [hrs, t(label)]), this.hours, (hrs) => { this.hours = hrs; this.update({ rooms: [this.room], outdoor: this.outdoor }); }, "data-range")),
      this.chartBox) : null;

    put(this.body, head, hero, tips, gauges, history);
    this._chart();
    if (focus !== null) ((focus && this.body.querySelector(focus)) || this.dialog).focus();
  }

  _fact(label, value, note) {
    return h("div", { class: "kp-fact" }, h("span", {}, label), h("b", {}, value), note ? h("small", {}, note) : null);
  }

  _chart() {
    if (!this.chartBox || !this.kind) return;
    const hass = this.ctx.hass();
    const id = this.room.sensors[this.kind].id;
    const points = this.cache[`${id}|${this.hours}`];
    if (points === undefined) return void put(this.chartBox, h("p", { class: "kp-note" }, t("loading_history")));
    const stats = seriesStats(points);
    if (!stats || points.filter((p) => p.v !== null).length < 2) return void put(this.chartBox, h("p", { class: "kp-note" }, t("no_history")));
    const th = this.room.thresholds[this.kind];
    const lines = !th || (this.kind === "temperature" && this.room.mode !== "heated") ? [] : th.type === "band"
      ? [{ v: th.goodMin, level: 1 }, { v: th.goodMax, level: 1 }, { v: th.okMin, level: 2 }, { v: th.okMax, level: 2 }]
      : [{ v: th.good, level: 1 }, { v: th.medium, level: 2 }, ...(th.verybad ? [{ v: th.verybad, level: 3 }] : [])];
    const d = DIGITS[this.kind];
    const t0 = points[0].t;
    const t1 = points[points.length - 1].t;
    put(this.chartBox, 
      lineChart(points, { lines, fmt: (x) => formatNumber(hass, x, Math.abs(x) < 100 && !Number.isInteger(x) ? 1 : 0), labels: [t0, (t0 + t1) / 2, t1].map((x) => timeLabel(x, this.hours)) }),
      h("div", { class: "kp-chart-stats" }, [["min", stats.min], ["mean", stats.mean], ["max", stats.max]].map(([k, x]) =>
        h("span", {}, t(`stat_${k}`), " ", h("b", {}, valueText(hass, this.kind, x, d))))));
  }

  async _load() {
    if (!this.kind) return;
    const id = this.room.sensors[this.kind].id;
    const key = `${id}|${this.hours}`;
    if (key in this.cache) return;
    this.cache[key] = undefined;
    const hours = this.hours;
    const res = await fetchSeries(this.ctx.hass(), [id], hours, hours <= 24 ? 96 : hours <= 168 ? 168 : 240);
    this.cache[key] = res[id] || [];
    this.chartVersion = (this.chartVersion || 0) + 1;
    if (this.el.isConnected) this._chart();
  }
}
