// Die Übersicht «Haus»: Kopfzeile mit Status-Chips, Filter, Raumkacheln nach Etage. Rendert diffbasiert:
// eine Kachel wird nur ersetzt, wenn sich ihr Inhalt geändert hat.
import { h, put, formatNumber } from "./util.js";
import { icon, LEVEL_ICONS } from "./icons.js";
import { t, plural } from "./i18n.js";
import { groupRooms, UNITS, DIGITS, classify, normalize, parseState } from "./model.js";
import { tileView, renderTile } from "./tiles.js";
import { pageHead } from "./shell.js";

export const FILTERS = ["all", "temperature", "humidity", "co2", "pm25"];

/** Räume mit Handlungsbedarf: Bewertung schlecht oder sehr schlecht. */
export const needsAction = (rooms) => rooms.filter((r) => (r.rating.level ?? 0) >= 2);

function pair(hass, temperature, humidity) {
  const parts = [];
  if (temperature !== null) parts.push(`${formatNumber(hass, temperature, 1)} °C`);
  if (humidity !== null) parts.push(`${formatNumber(hass, humidity, 0)} %`);
  return parts.join(" · ");
}

function stat(ico, label, value, cls = "") {
  return h("div", { class: `kp-stat ${cls}` }, h("div", { class: "kp-stat-ico" }, icon(ico, 18)),
    h("div", {}, h("div", { class: "kp-stat-label" }, label), h("div", { class: "kp-stat-value" }, value)));
}

export class Overview {
  /** ctx: { hass(), narrow(), device, setDevice(patch), series(id), sparkVersion(), openRoom(id), toggleMenu() } */
  constructor(ctx, { embedded = false } = {}) {
    this.ctx = ctx;
    this.embedded = embedded; // Lovelace-Karte: nur die Kacheln, ohne Kopf, Filter und Etagenleiste
    this.el = h("div", { class: embedded ? "kp-embed" : "kp-wrap" });
    this.tiles = new Map();
    this.layoutKey = null;
  }

  update(structure, house) {
    const { device } = this.ctx;
    const hass = this.ctx.hass();
    const filter = FILTERS.includes(device.filter) ? device.filter : "all";
    const groups = groupRooms(structure, house.rooms, { criticalFirst: device.criticalFirst });
    const kinds = FILTERS.filter((f) => f === "all" || house.rooms.some((r) => f in r.sensors));
    const action = needsAction(house.rooms).length;
    const head = {
      narrow: this.ctx.narrow(), out: pair(hass, house.outdoor.temperature, house.outdoor.humidity), outSrc: house.outdoor.source,
      avg: pair(hass, house.average.temperature, house.average.humidity), action, filter, crit: device.criticalFirst, kinds,
      without: house.roomsWithoutSensors,
      loose: structure.unassigned.map((u) => [u.id, hass.states[u.id]?.state]),
    };
    const layout = JSON.stringify([head, groups.map((g) => [g.id, g.rooms.map((r) => r.id)])]);
    if (layout !== this.layoutKey) {
      this.layoutKey = layout;
      this._build(structure, house, groups, head, filter);
      return;
    }
    for (const r of house.rooms) this._tile(r, filter, true);
    this._side(groups);
  }

  _tile(room, filter, replace) {
    const view = tileView(this.ctx.hass(), room, filter, this.ctx.sparkVersion());
    const key = JSON.stringify(view);
    const old = this.tiles.get(room.id);
    if (old && old.key === key) return old.el;
    const el = renderTile(view, view.sensor ? this.ctx.series(view.sensor) : null, this.ctx.openRoom);
    if (old && replace) old.el.replaceWith(el);
    this.tiles.set(room.id, { key, el, sensor: view.sensor });
    return el;
  }

  /** Die Sensoren, deren Verlauf die Kacheln gerade zeigen. */
  sparkSensors() {
    return [...this.tiles.values()].map((x) => x.sensor).filter(Boolean);
  }

  _side(groups) {
    if (!this.side) return;
    const key = JSON.stringify(groups.map((g) => [g.id, g.rooms.length, Math.max(-1, ...g.rooms.map((r) => r.rating.level ?? -1))]));
    if (key === this.sideKey) return;
    this.sideKey = key;
    put(this.side, h("h2", {}, t("floors")), ...groups.map((g) => {
      const worst = Math.max(-1, ...g.rooms.map((r) => r.rating.level ?? -1));
      return h("button", { type: "button", onclick: () => this.el.querySelector(`#kp-g-${CSS.escape(g.id)}`)?.scrollIntoView({ behavior: "smooth", block: "start" }) },
        h("span", {}, this._groupName(g)), h("span", { class: "cnt" }, g.rooms.length),
        h("span", { class: worst < 0 ? "ln" : `l${worst}` }, icon(worst < 0 ? "minus-circle" : LEVEL_ICONS[worst], 16)));
    }));
  }

  _groupName(g) {
    return g.type === "floor" ? g.name : t(`group_${g.type}`);
  }

  _build(structure, house, groups, head, filter) {
    const hass = this.ctx.hass();
    const { device } = this.ctx;
    this.tiles = new Map();
    this.sideKey = null;
    if (this.embedded) {
      this.side = null;
      if (!house.rooms.length) return void put(this.el, h("p", { class: "kp-note" }, t("card_empty")));
      return void put(this.el, groups.map((g) => h("section", { class: "kp-group", "data-group": g.id },
        groups.length > 1 ? h("div", { class: "kp-group-head" }, h("h2", {}, this._groupName(g)), h("span", {}, plural("rooms", g.rooms.length))) : null,
        h("div", { class: "kp-grid" }, g.rooms.map((r) => this._tile(r, filter, false))))));
    }
    if (!house.rooms.length) {
      put(this.el, pageHead(this.ctx, t("title")),
        h("div", { class: "kp-empty" }, icon("home", 36), h("h2", {}, t("empty_title")), h("p", {}, t("empty_text"))), this._loose(structure, hass));
      return;
    }
    const stats = h("div", { class: "kp-stats" },
      head.out ? stat("cloud", t(head.outSrc === "weather" ? "outdoor_from_weather" : "outdoor"), head.out) : null,
      head.avg ? stat("home", t("house_avg"), head.avg) : null,
      stat(head.action ? "alert-triangle" : "check-circle", t("title"), head.action ? plural("action", head.action) : t("action_none"), head.action ? "l2" : "l0"));
    const chips = h("div", { class: "kp-chips", role: "group", "aria-label": t("filter_label") }, head.kinds.map((f) =>
      h("button", { class: "kp-chip", type: "button", "aria-pressed": String(f === filter), "data-filter": f, onclick: () => this.ctx.setDevice({ filter: f }) }, t(`filter_${f}`))));
    const sort = h("button", { class: "kp-chip toggle", type: "button", "aria-pressed": String(!!device.criticalFirst), "data-sort": "critical", onclick: () => this.ctx.setDevice({ criticalFirst: !device.criticalFirst }) }, icon("sort", 16), t("critical_first"));
    this.side = h("nav", { class: "kp-side", "aria-label": t("floors") });
    const main = h("div", { class: "kp-main" }, groups.map((g) => h("section", { class: "kp-group", id: `kp-g-${g.id}`, "data-group": g.id },
      h("div", { class: "kp-group-head" }, h("h2", {}, this._groupName(g)), h("span", {}, plural("rooms", g.rooms.length))),
      h("div", { class: "kp-grid" }, g.rooms.map((r) => this._tile(r, filter, false))))),
      head.without ? h("div", { class: "kp-note" }, plural("without_sensors", head.without)) : null,
      this._loose(structure, hass));
    this._side(groups);
    put(this.el, pageHead(this.ctx, t("title"), stats), h("div", { class: "kp-bar" }, chips, sort), h("div", { class: "kp-layout" }, this.side, main));
  }

  _loose(structure, hass) {
    if (!structure.unassigned.length) return null;
    return h("details", { class: "kp-loose" },
      h("summary", {}, icon("chevron", 16), plural("unassigned", structure.unassigned.length)),
      h("p", {}, t("unassigned_hint")),
      h("ul", {}, structure.unassigned.map((u) => {
        const st = hass.states[u.id];
        const v = st && classify(st) === u.kind ? normalize(u.kind, parseState(st.state), st.attributes?.unit_of_measurement) : null;
        return h("li", {}, h("span", {}, st?.attributes?.friendly_name || u.id), h("span", {}, v === null ? "–" : `${formatNumber(hass, v, DIGITS[u.kind])} ${UNITS[u.kind]}`));
      })));
  }
}
