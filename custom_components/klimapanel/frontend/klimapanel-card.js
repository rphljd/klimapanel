// KlimaPanel als Lovelace-Karte: `type: custom:klimapanel-card`. Ohne weitere Angaben zeigt sie alle Räume.
//   view:  tiles (Standard) | room | heatmap
//   area:  Bereichs-ID oder Liste davon     floor: Etagen-ID oder Liste davon
//   title: Überschrift (optional)           filter: all | temperature | humidity | co2 | pm25 (nur tiles)
import { acquireEngine, releaseEngine } from "./lib/core.js";
import { Overview, FILTERS } from "./lib/overview.js";
import { Compare } from "./lib/compare.js";
import { RoomPopup } from "./lib/roompop.js";
import { setLanguage, t } from "./lib/i18n.js";
import { STYLES, HOST_AUTO, loadFont, lookClasses, accentOf } from "./lib/styles.js";
import { h, put } from "./lib/util.js";
import { filterRooms, asList } from "./lib/model.js";

const BASE = new URL("./", import.meta.url).href;
const UPDATE_MS = 400;
const SPARK_REFRESH_MS = 10 * 60e3;
export const VIEWS = ["tiles", "room", "heatmap"];

class KlimaPanelCard extends HTMLElement {
  static getConfigElement() { return document.createElement("klimapanel-card-editor"); }

  static getStubConfig() { return { view: "tiles" }; }

  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("KlimaPanel: ungültige Konfiguration");
    if (config.view && !VIEWS.includes(config.view)) throw new Error(`KlimaPanel: view muss ${VIEWS.join(", ")} sein`);
    this._config = { view: "tiles", ...config };
    this._device = { filter: FILTERS.includes(config.filter) ? config.filter : "all", criticalFirst: false, compareKind: null };
    this._view = null;
    if (this._ready) this._update(true);
  }

  getCardSize() {
    return this._config?.view === "room" ? 10 : 5;
  }

  getGridOptions() {
    return { columns: "full", min_columns: 6, rows: "auto" };
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._started && this.isConnected) return void this._start();
    if (!this._ready || this._timer) return;
    this._timer = setTimeout(() => { this._timer = null; this._update(); }, UPDATE_MS);
  }
  get hass() { return this._hass; }

  connectedCallback() {
    if (this._hass && !this._started) this._start();
  }

  disconnectedCallback() {
    clearTimeout(this._timer);
    this._timer = null;
    clearInterval(this._sparkTimer);
    this._closePop();
    if (this._listener) releaseEngine(this._listener);
    this._listener = null;
    this._started = false;
    this._ready = false;
  }

  async _start() {
    this._started = true;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    loadFont(BASE);
    this.root = h("div", { class: "kp card" });
    put(this.shadowRoot, h("style", {}, STYLES + HOST_AUTO), h("ha-card", {}, this.root));
    this._listener = () => { if (this._ready) { this._view = null; this._update(true); } };
    const shared = acquireEngine(this._hass, this._listener);
    this.engine = shared.engine;
    await shared.ready;
    if (!this._started) return;
    this._ready = true;
    this._sparkTimer = setInterval(() => this._loadSparks(true), SPARK_REFRESH_MS);
    this._update(true);
  }

  _ctx() {
    return {
      hass: () => this._hass,
      narrow: () => false,
      device: this._device,
      setDevice: (patch) => { Object.assign(this._device, patch); this._update(true); },
      series: (id) => this.engine.series[id] || null,
      sparkVersion: () => this.engine.sparkVersion,
      openRoom: (id) => this._openRoom(id),
      moreInfo: (entityId) => this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true })),
      refresh: () => this._update(true),
      toggleMenu: () => {},
    };
  }

  _look(extra) {
    const dark = this._hass?.themes?.darkMode ?? window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;
    return lookClasses(this.engine.settings.s.look, dark, extra);
  }

  _update(force = false) {
    const hass = this._hass;
    if (!hass || !this._ready) return;
    const cfg = this._config || { view: "tiles" };
    const lang = setLanguage(this.engine.settings.language, hass);
    if (lang !== this._lang) { this._lang = lang; this._view = null; }
    this.engine.compute(hass, force);
    const house = this.engine.house;
    const look = this._look("card");
    if (!force && house === this._house && look === this._lookKey) return;
    this._house = house;
    this._lookKey = look;
    this.root.className = look;
    this.root.style.setProperty("--kp-accent", accentOf(this.engine.settings.s.look));

    const title = cfg.title ? h("h2", { class: "kp-card-title" }, String(cfg.title)) : null;
    const rooms = filterRooms(house.rooms, cfg);
    const part = { ...house, rooms };
    if (!this._view) {
      const ctx = this._ctx();
      if (cfg.view === "room") {
        const id = asList(cfg.area)[0] || null;
        this._view = id ? new RoomPopup(ctx, id, { inline: true }) : { el: h("p", { class: "kp-note" }, t("card_pick_area")), update() {} };
      } else if (cfg.view === "heatmap") this._view = new Compare(ctx, { only: true });
      else this._view = new Overview(ctx, { embedded: true });
      put(this.root, title, this._view.el);
    }
    if (cfg.view === "room") this._view.update(house);
    else this._view.update(this.engine.structure, part);
    this._pop?.pop.update(house);
    this._loadSparks(false);
  }

  async _loadSparks(all) {
    if (!this._ready || !this._view?.sparkSensors) return;
    if (await this.engine.loadSparks(this._hass, this._view.sparkSensors(), all) && this._ready) this._update(true);
  }

  /** Der Raumdialog hängt direkt am Dokument, damit ihn kein Dashboard-Layout beschneidet. */
  _openRoom(id) {
    this._closePop();
    const opener = this.shadowRoot.activeElement;
    const host = h("div", { class: "klimapanel-dialog" });
    const root = h("div", { class: this._look("float") });
    root.style.setProperty("--kp-accent", accentOf(this.engine.settings.s.look));
    host.attachShadow({ mode: "open" }).append(h("style", {}, STYLES + HOST_AUTO), root);
    const pop = new RoomPopup({
      hass: () => this._hass,
      moreInfo: (entityId) => { this._closePop(); this._ctx().moreInfo(entityId); },
      onClose: () => { host.remove(); this._pop = null; if (opener?.isConnected) opener.focus(); },
    }, id);
    root.append(pop.el);
    document.body.append(host);
    this._pop = { host, pop };
    pop.update(this.engine.house);
    pop.dialog.focus();
  }

  _closePop() {
    this._pop?.pop.close();
    this._pop = null;
  }
}

/** Visueller Editor: ein ha-form mit den vier Angaben. */
class KlimaPanelCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    setLanguage(undefined, this._hass);
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => t(`ed_${s.name}`);
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const config = { ...ev.detail.value };
        for (const k of ["area", "floor", "title", "filter"]) if (config[k] === "" || config[k] === null || config[k] === undefined || (k === "filter" && config[k] === "all")) delete config[k];
        this._config = config;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      });
      this.append(this._form);
    }
    const view = this._config.view || "tiles";
    this._form.hass = this._hass;
    this._form.data = { view, ...this._config };
    this._form.schema = [
      { name: "view", required: true, selector: { select: { mode: "dropdown", options: VIEWS.map((v) => ({ value: v, label: t(`ed_${v}`) })) } } },
      { name: "area", selector: { area: {} } },
      ...(view === "room" ? [] : [{ name: "floor", selector: { floor: {} } }]),
      ...(view === "tiles" ? [{ name: "filter", selector: { select: { mode: "dropdown", options: FILTERS.map((f) => ({ value: f, label: t(`filter_${f}`) })) } } }] : []),
      { name: "title", selector: { text: {} } },
    ];
  }
}

if (!customElements.get("klimapanel-card")) customElements.define("klimapanel-card", KlimaPanelCard);
if (!customElements.get("klimapanel-card-editor")) customElements.define("klimapanel-card-editor", KlimaPanelCardEditor);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "klimapanel-card")) {
  window.customCards.push({ type: "klimapanel-card", name: "KlimaPanel", description: "Raumklima und Luftqualität: Kacheln, Raumdetail oder Heatmap. / Room climate and air quality.", preview: true, documentationURL: "https://github.com/rphljd/klimapanel" });
}
