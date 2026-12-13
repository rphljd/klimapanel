// KlimaPanel: Raumklima und Luftqualität des ganzen Hauses, automatisch aus Bereichen, Etagen und Sensoren.
import { Engine } from "./lib/core.js";
import { Overview } from "./lib/overview.js";
import { Compare } from "./lib/compare.js";
import { Air } from "./lib/air.js";
import { SettingsView } from "./lib/settings.js";
import { RoomPopup } from "./lib/roompop.js";
import { renderNav } from "./lib/shell.js";
import { setLanguage, t } from "./lib/i18n.js";
import { STYLES, loadFont, lookClasses, accentOf } from "./lib/styles.js";
import { h } from "./lib/util.js";

const BASE = new URL("./", import.meta.url).href;
const UPDATE_MS = 400; // höchstens so oft wird neu gerechnet, egal wie viele Zustände sich ändern
const SPARK_REFRESH_MS = 10 * 60e3;

class KlimaPanelElement extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.engine = new Engine(() => this._changed());
    this._narrow = false;
    this._config = {};
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) return void this._start();
    if (!this._ready || this._timer) return;
    // Home Assistant reicht bei jeder Zustandsänderung ein neues hass herein: gerechnet wird gedrosselt.
    this._timer = setTimeout(() => { this._timer = null; this._update(); }, UPDATE_MS);
  }
  get hass() { return this._hass; }

  set narrow(v) { this._narrow = !!v; if (this._ready) this._update(true); }
  set panel(p) { this._config = p?.config || {}; }
  set route(_) {}

  connectedCallback() {
    this._media = window.matchMedia("(prefers-color-scheme: dark)");
    this._onMedia = () => this._applyLook();
    this._media.addEventListener?.("change", this._onMedia);
    if (this._ready) this._update(true);
  }

  disconnectedCallback() {
    this._media?.removeEventListener?.("change", this._onMedia);
    clearTimeout(this._timer);
    this._timer = null;
    clearInterval(this._sparkTimer);
    this._sparkTimer = null;
    this.engine.stop();
    this._ready = false;
    this._hass = null;
  }

  async _start() {
    loadFont(BASE);
    setLanguage(this._config.language, this._hass);
    this.root = h("div", { class: "kp" }, h("div", { class: "kp-wrap" }, h("p", { class: "kp-note" }, t("loading"))));
    this.shadowRoot.replaceChildren(h("style", {}, STYLES), this.root);
    this._applyLook();
    await this.engine.start(this._hass);
    if (!this._hass) return; // inzwischen wieder entfernt
    this._lang = setLanguage(this._language(), this._hass);
    const settings = this.engine.settings;
    this.ctx = {
      hass: () => this._hass,
      narrow: () => this._narrow,
      device: settings.device,
      settings,
      version: this._config.version || "",
      setDevice: (patch) => settings.setDevice(patch),
      series: (id) => this.engine.series[id] || null,
      sparkVersion: () => this.engine.sparkVersion,
      openRoom: (id) => this._openRoom(id),
      refresh: () => this._update(true),
      moreInfo: (entityId) => this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true })),
      toggleMenu: () => this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })),
    };
    this.views = {};
    this.viewBox = h("div", { class: "kp-view" });
    this.shell = h("div", { class: "kp-shell" });
    this.root.replaceChildren(this.shell);
    this._ready = true;
    this._showTab("house");
    this._sparkTimer = setInterval(() => this._loadSparks(true), SPARK_REFRESH_MS);
  }

  _language() {
    return this.engine.settings.language || this._config.language;
  }

  _view(tab) {
    const make = { house: () => new Overview(this.ctx), compare: () => new Compare(this.ctx), air: () => new Air(this.ctx), settings: () => new SettingsView(this.ctx) };
    return (this.views[tab] ||= (make[tab] || make.house)());
  }

  _showTab(tab) {
    this.tab = tab;
    this.view = this._view(tab);
    this.viewBox.replaceChildren(this.view.el);
    this.shell.replaceChildren(renderNav(tab, (id) => { this._showTab(id); this.root.scrollTop = 0; }), this.viewBox);
    this._update(true);
  }

  _openRoom(id) {
    this.pop?.el.remove();
    const opener = this.shadowRoot.activeElement;
    this.pop = new RoomPopup({ hass: () => this._hass, moreInfo: this.ctx.moreInfo, onClose: () => { this.pop = null; if (opener?.isConnected) opener.focus(); } }, id);
    this.root.append(this.pop.el);
    this.pop.update(this.engine.house);
    this.pop.dialog.focus();
  }

  _changed() {
    if (!this._ready) return;
    this.ctx.device = this.engine.settings.device;
    this._applyLook();
    this._update(true);
  }

  _applyLook() {
    if (!this.root) return;
    const { device, s } = this.engine.settings;
    const dark = device.theme === "dark" || (device.theme !== "light" && (this._hass?.themes?.darkMode ?? this._media?.matches ?? true));
    this.root.className = lookClasses(s.look, dark);
    this.root.style.setProperty("--kp-accent", accentOf(s.look));
  }

  _update(force = false) {
    const hass = this._hass;
    if (!hass || !this._ready) return;
    const lang = setLanguage(this._language(), hass);
    if (lang !== this._lang) {
      // Andere Sprache: alle Ansichten neu aufbauen.
      this._lang = lang;
      this.views = {};
      return void this._showTab(this.tab);
    }
    if ((hass.themes?.darkMode ?? null) !== this._lastDark) { this._lastDark = hass.themes?.darkMode ?? null; this._applyLook(); }
    if (!this.engine.compute(hass, force)) return;
    this.view.update(this.engine.structure, this.engine.house);
    this.pop?.update(this.engine.house);
    this._loadSparks(false);
  }

  async _loadSparks(all) {
    if (this.tab !== "house" || !this._ready) return;
    if (await this.engine.loadSparks(this._hass, this.view.sparkSensors(), all) && this._ready) this._update(true);
  }
}

if (!customElements.get("klimapanel-panel")) customElements.define("klimapanel-panel", KlimaPanelElement);
