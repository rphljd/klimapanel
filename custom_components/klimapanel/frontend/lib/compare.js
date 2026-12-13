// Vergleich: Heatmap Räume × Zeit (24 h) für eine Grösse, dazu die Rangliste.
import { h, put, formatNumber } from "./util.js";
import { t } from "./i18n.js";
import { DIGITS } from "./model.js";
import { rate } from "./rating.js";
import { fetchSeries, bucketize } from "./history.js";
import { tempTint } from "./tiles.js";
import { pageHead, valueText, timeLabel, chips } from "./shell.js";

export const COMPARE_KINDS = ["temperature", "humidity", "co2", "pm25", "voc_parts", "voc", "radon"];
const HOURS = 24;
const REFRESH_MS = 10 * 60e3;

/** Rangliste als Daten (rein): [{ key, room, kind, value }] */
export function ranking(rooms) {
  const out = [];
  const pick = (key, kind, dir, pool = rooms) => {
    const list = pool.filter((r) => r.values[kind] !== null);
    if (list.length < 2) return;
    const best = list.reduce((a, b) => (dir * (b.values[kind] - a.values[kind]) > 0 ? b : a));
    out.push({ key, room: best, kind, value: best.values[kind] });
  };
  const inside = rooms.filter((r) => r.mode !== "outdoor");
  pick("rank_warmest", "temperature", 1, inside);
  pick("rank_coldest", "temperature", -1, inside);
  pick("rank_co2", "co2", 1, inside);
  pick("rank_humid", "humidity", 1, inside);
  pick("rank_dry", "humidity", -1, inside);
  return out;
}

export class Compare {
  constructor(ctx, { only = null } = {}) {
    this.ctx = ctx;
    this.only = only; // Lovelace-Karte: nur die Heatmap, ohne Kopf und Rangliste
    this.el = h("div", { class: only ? "kp-embed" : "kp-wrap" });
    this.series = {};
    this.loaded = {};
    this.key = null;
  }

  update(structure, house) {
    const hass = this.ctx.hass();
    const kinds = COMPARE_KINDS.filter((k) => house.rooms.some((r) => r.sensors[k] && !r.sensors[k].fromClimate));
    let kind = this.ctx.device.compareKind;
    if (!kinds.includes(kind)) kind = kinds[0] || null;
    this.kind = kind;
    const rows = kind ? house.rooms.filter((r) => r.sensors[kind] && !r.sensors[kind].fromClimate) : [];
    this.ids = rows.map((r) => r.sensors[kind].id);
    const key = JSON.stringify([this.ctx.narrow(), kind, kinds, rows.map((r) => [r.id, r.values[kind]]), this.version, ranking(house.rooms).map((x) => [x.key, x.room.id, x.value]), hass.locale?.number_format]);
    if (key !== this.key) {
      this.key = key;
      this._render(hass, house, kinds, kind, rows);
    }
    this._load();
  }

  _render(hass, house, kinds, kind, rows) {
    const end = Math.ceil(Date.now() / 3600e3) * 3600e3;
    const start = end - HOURS * 3600e3;
    const pickKind = kinds.length > 1 ? chips(kinds.map((k) => [k, k === "temperature" ? t("kind_temperature") : t(`short_${k}`)]), kind, (k) => this.ctx.setDevice({ compareKind: k }), "data-ckind") : null;
    let map;
    if (!rows.length) map = h("p", { class: "kp-note" }, t("compare_empty"));
    else {
      const cols = Array.from({ length: HOURS }, (_, i) => start + i * 3600e3);
      map = h("div", { class: "kp-heatscroll" }, h("div", { class: "kp-heat", role: "table", "aria-label": t("heat_label", { kind: t(`kind_${kind}`) }) },
        h("div", { class: "kp-heat-row head", role: "row" }, h("span", { role: "columnheader" }, ""),
          cols.map((c, i) => h("span", { role: "columnheader" }, i % 3 === 0 ? timeLabel(c, 24).slice(0, 2) : ""))),
        rows.map((room) => {
          const data = this.series[room.sensors[kind].id];
          const cells = data ? bucketize(data, start, end, HOURS) : cols.map((c) => ({ t: c, v: null }));
          return h("div", { class: "kp-heat-row", role: "row", "data-room": room.id },
            h("button", { type: "button", role: "rowheader", onclick: () => this.ctx.openRoom(room.id) }, room.name),
            cells.map((c) => {
              if (c.v === null) return h("span", { class: "kp-cell none", role: "cell", title: `${timeLabel(c.t, 24)} · ${t("no_data")}` }, "");
              const text = valueText(hass, kind, c.v);
              let cls = "kp-cell";
              let style = null;
              if (kind === "temperature") {
                const [color, strength] = tempTint(c.v);
                style = { background: `color-mix(in srgb, ${color} ${Math.round(18 + strength * 62)}%, var(--kp-track))` };
              } else {
                const r = rate(kind, c.v, room.thresholds);
                cls += r ? ` l${r.level}` : " ln";
              }
              return h("span", { class: cls, role: "cell", style, title: `${timeLabel(c.t, 24)} · ${text}` }, formatNumber(hass, c.v, kind === "temperature" ? 0 : DIGITS[kind]));
            }));
        })));
    }
    if (this.only) return void put(this.el, pickKind, map);
    const ranks = ranking(house.rooms);
    put(this.el, pageHead(this.ctx, t("tab_compare")),
      ranks.length ? h("div", { class: "kp-ranks" }, ranks.map((x) => h("button", { class: "kp-rank", type: "button", "data-rank": x.key, onclick: () => this.ctx.openRoom(x.room.id) },
        h("span", {}, t(x.key)), h("b", {}, x.room.name), h("em", {}, valueText(hass, x.kind, x.value))))) : null,
      h("section", { class: "kp-panel" },
        h("div", { class: "kp-bar" }, h("h2", { style: { "margin-right": "auto" } }, t("heat_title")), pickKind),
        map,
        kind && kind !== "temperature" ? h("div", { class: "kp-legend" }, [0, 1, 2, 3].map((l) => h("span", {}, h("i", { class: `kp-cell l${l}` }), t(`level_${l}`)))) : null));
  }

  async _load() {
    const kind = this.kind;
    if (!kind || this.busy) return;
    if (this.loaded[kind] && Date.now() - this.loaded[kind] < REFRESH_MS && this.ids.every((id) => id in this.series)) return;
    this.busy = true;
    try {
      Object.assign(this.series, Object.fromEntries(this.ids.map((id) => [id, this.series[id] || null])), await fetchSeries(this.ctx.hass(), this.ids, HOURS, 288));
      this.loaded[kind] = Date.now();
      this.version = (this.version || 0) + 1;
    } finally {
      this.busy = false;
    }
    this.ctx.refresh();
  }
}
