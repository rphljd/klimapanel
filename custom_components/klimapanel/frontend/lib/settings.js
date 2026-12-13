// Einstellungen: Darstellung, Aussenklima, Grenzwerte, Räume. Gespeichert wird sofort bei jeder Änderung.
import { h, put } from "./util.js";
import { t } from "./i18n.js";
import { KINDS, UNITS, roomMode } from "./model.js";
import { DEFAULT_THRESHOLDS, RATED_KINDS, mergeThresholds, validThreshold } from "./rating.js";
import { ACCENTS } from "./styles.js";
import { pageHead, chips } from "./shell.js";

const FIELDS = { band: ["okMin", "goodMin", "goodMax", "okMax"], max: ["good", "medium", "verybad"] };
const ROOM_KINDS = ["temperature", "humidity", "co2"];
const MODES = ["auto", "heated", "unheated", "outdoor"];

const clean = (o) => { const out = {}; for (const [k, v] of Object.entries(o || {})) if (v !== undefined && v !== null && v !== "" && !(typeof v === "object" && !Object.keys(v).length)) out[k] = v; return out; };

export class SettingsView {
  constructor(ctx) {
    this.ctx = ctx;
    this.el = h("div", { class: "kp-wrap kp-settings" });
    this.key = null;
    this.message = null;
  }

  update(structure) {
    const st = this.ctx.settings;
    const hass = this.ctx.hass();
    const rooms = structure.rooms.filter((r) => Object.keys(r.sensors).length || r.climate.length);
    const key = JSON.stringify([st.s, st.device, st.canEdit, st.personal, this.ctx.narrow(), rooms.map((r) => [r.id, r.name, r.sensors]), this.message]);
    if (key === this.key) return;
    this.key = key;
    this.structure = structure;
    const ro = !st.canEdit;
    const active = this.el.getRootNode().activeElement?.getAttribute?.("data-key");
    put(this.el,
      pageHead(this.ctx, t("tab_settings")),
      ro ? h("p", { class: "kp-banner" }, t("set_readonly")) : null,
      this.message ? h("p", { class: "kp-banner bad", role: "alert" }, this.message) : null,
      this._look(st, ro), this._outdoor(st, hass, structure, ro), this._thresholds(st, structure, ro), this._rooms(st, hass, rooms, ro), this._data(st, ro));
    if (active) this.el.querySelector(`[data-key="${CSS.escape(active)}"]`)?.focus();
  }

  async _put(key, value) {
    try {
      this.message = null;
      await this.ctx.settings.put(this.ctx.hass(), key, value);
    } catch (err) {
      this.message = t("set_error", { msg: err?.message || String(err) });
      this.key = null;
      this.ctx.refresh();
    }
  }

  _section(title, hint, ...body) {
    return h("section", { class: "kp-panel" }, h("h2", {}, title), hint ? h("p", { class: "kp-note" }, hint) : null, body);
  }

  _row(label, control, note) {
    return h("label", { class: "kp-row" }, h("span", {}, label, note ? h("small", {}, note) : null), control);
  }

  _switch(key, checked, onChange, disabled) {
    return h("input", { type: "checkbox", role: "switch", class: "kp-switch", "data-key": key, checked: checked || null, disabled: disabled || null, onchange: (e) => onChange(e.target.checked) });
  }

  _select(key, options, value, onChange, disabled) {
    return h("select", { class: "kp-input", "data-key": key, disabled: disabled || null, onchange: (e) => onChange(e.target.value) },
      options.map(([v, label]) => h("option", { value: v, selected: v === value || null }, label)));
  }

  _look(st, ro) {
    const look = st.s.look || {};
    const setLook = (patch) => this._put("look", { ...look, ...patch });
    return this._section(t("set_look"), null,
      h("div", { class: "kp-row" }, h("span", {}, t("set_theme"), h("small", {}, t("set_device_only"))),
        chips([["auto", t("set_theme_auto")], ["light", t("set_theme_light")], ["dark", t("set_theme_dark")]], st.device.theme || "auto", (v) => this.ctx.setDevice({ theme: v }), "data-theme")),
      h("div", { class: "kp-row" }, h("span", {}, t("set_accent")),
        h("div", { class: "kp-swatches", role: "group", "aria-label": t("set_accent") }, Object.entries(ACCENTS).map(([name, color]) =>
          h("button", { type: "button", class: "kp-swatch", "data-accent": name, "data-key": `accent-${name}`, "aria-pressed": String((look.accent || "teal") === name), "aria-label": t(`accent_${name}`), disabled: ro || null, style: { background: color }, onclick: () => setLook({ accent: name }) })))),
      h("div", { class: "kp-row" }, h("span", {}, t("set_corners")),
        ro ? null : chips([["sharp", t("set_corners_sharp")], ["soft", t("set_corners_soft")], ["round", t("set_corners_round")]], look.corners || "soft", (v) => setLook({ corners: v }), "data-corners")),
      this._row(t("set_glass"), this._switch("glass", look.glass !== false, (v) => setLook({ glass: v }), ro)),
      this._row(t("set_lite"), this._switch("lite", !!look.lite, (v) => setLook({ lite: v }), ro), t("set_lite_note")));
  }

  _sensorOptions(hass, structure, kind) {
    const ids = [];
    for (const r of structure.rooms) for (const id of r.sensors[kind] || []) ids.push([id, r.name]);
    for (const u of structure.unassigned) if (u.kind === kind) ids.push([u.id, null]);
    return ids.map(([id, room]) => [id, `${hass.states[id]?.attributes?.friendly_name || id}${room ? ` (${room})` : ""}`]).sort((a, b) => a[1].localeCompare(b[1]));
  }

  _outdoor(st, hass, structure, ro) {
    const out = st.s.outdoor || {};
    return this._section(t("set_outdoor"), t("set_outdoor_hint"), ["temperature", "humidity"].map((kind) =>
      this._row(t(`kind_${kind}`), this._select(`outdoor-${kind}`, [["", t("set_auto")], ...this._sensorOptions(hass, structure, kind)], out[kind] || "", (v) => this._put("outdoor", clean({ ...out, [kind]: v })), ro))));
  }

  /** Eingabefelder für die Schwellen einer Grösse. `over` sind die Überschreibungen, `base` die geltenden Werte. */
  _thresholdRow(scope, kind, base, over, onChange, ro) {
    const th = base[kind];
    const fields = FIELDS[th.type].filter((f) => f in DEFAULT_THRESHOLDS[kind]);
    const set = (field, raw) => {
      const next = { ...(over || {}) };
      const v = raw === "" ? NaN : Number(raw.replace(",", "."));
      if (Number.isFinite(v)) next[field] = v; else delete next[field];
      if (!validThreshold({ ...th, ...next })) { this.message = t("set_threshold_invalid", { kind: t(`kind_${kind}`) }); this.key = null; return this.ctx.refresh(); }
      onChange(clean(next));
    };
    return h("div", { class: "kp-th", "data-th": `${scope}-${kind}` },
      h("div", { class: "kp-th-name" }, t(`kind_${kind}`), UNITS[kind] ? h("small", {}, UNITS[kind]) : null),
      h("div", { class: "kp-th-fields" }, fields.map((f) => h("label", {}, h("span", {}, t(`th_${f}`)),
        h("input", { class: `kp-input num${over && f in over ? " changed" : ""}`, type: "text", inputmode: "decimal", "data-key": `${scope}-${kind}-${f}`, value: String(th[f]), disabled: ro || null, onchange: (e) => set(f, e.target.value.trim()) })))),
      over && Object.keys(over).length && !ro ? h("button", { type: "button", class: "kp-chip small", "data-key": `${scope}-${kind}-reset`, onclick: () => onChange(undefined) }, t("set_reset")) : h("span", {}));
  }

  _thresholds(st, structure, ro) {
    const present = new Set(structure.rooms.flatMap((r) => Object.keys(r.sensors)));
    const kinds = RATED_KINDS.filter((k) => present.has(k) || k === "temperature");
    const all = st.s.thresholds || {};
    const base = mergeThresholds(all);
    return this._section(t("set_thresholds"), t("set_thresholds_hint"), kinds.map((kind) =>
      this._thresholdRow("house", kind, base, all[kind], (v) => this._put("thresholds", clean({ ...all, [kind]: v })), ro)));
  }

  _rooms(st, hass, rooms, ro) {
    const cfg = st.s.rooms || {};
    const setRoom = (id, patch) => this._put("rooms", clean({ ...cfg, [id]: clean({ ...(cfg[id] || {}), ...patch }) }));
    const move = (id, dir) => {
      const order = rooms.map((r) => r.id);
      const i = order.indexOf(id);
      const j = i + dir;
      if (j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      this._put("order", order);
    };
    return this._section(t("set_rooms"), t("set_rooms_hint"), h("div", { class: "kp-rooms" }, rooms.map((r, i) => {
      const c = cfg[r.id] || {};
      const multi = KINDS.filter((k) => (r.sensors[k] || []).length > 1);
      const base = mergeThresholds(st.s.thresholds, c.thresholds);
      return h("div", { class: "kp-roomrow", "data-room": r.id },
        h("div", { class: "kp-roomrow-head" },
          h("b", {}, r.name),
          h("div", { class: "kp-roomrow-ctl" },
            h("button", { type: "button", class: "kp-iconbtn small", "data-key": `up-${r.id}`, "aria-label": t("set_up", { name: r.name }), disabled: ro || i === 0 || null, onclick: () => move(r.id, -1) }, "↑"),
            h("button", { type: "button", class: "kp-iconbtn small", "data-key": `down-${r.id}`, "aria-label": t("set_down", { name: r.name }), disabled: ro || i === rooms.length - 1 || null, onclick: () => move(r.id, 1) }, "↓"))),
        this._row(t("set_show"), this._switch(`show-${r.id}`, !c.hidden, (v) => setRoom(r.id, { hidden: v ? undefined : true }), ro)),
        this._row(t("set_mode"), this._select(`mode-${r.id}`, MODES.map((m) => [m, m === "auto" ? t("set_mode_auto", { mode: t(`set_mode_${roomMode(r.name)}`) }) : t(`set_mode_${m}`)]), c.mode || "auto", (v) => setRoom(r.id, { mode: v === "auto" ? undefined : v }), ro)),
        multi.map((k) => this._row(t("set_sensor", { kind: t(`kind_${k}`) }), this._select(`sensor-${r.id}-${k}`,
          [["", t("set_auto")], ...r.sensors[k].map((id) => [id, hass.states[id]?.attributes?.friendly_name || id])], c.sensors?.[k] || "",
          (v) => setRoom(r.id, { sensors: clean({ ...(c.sensors || {}), [k]: v }) }), ro))),
        h("details", { class: "kp-details", open: c.thresholds ? true : null },
          h("summary", { "data-key": `own-${r.id}` }, t("set_room_thresholds")),
          ROOM_KINDS.filter((k) => r.sensors[k] || (k === "temperature" && r.climate.length)).map((k) =>
            this._thresholdRow(`room-${r.id}`, k, base, c.thresholds?.[k], (v) => setRoom(r.id, { thresholds: clean({ ...(c.thresholds || {}), [k]: v }) }), ro))));
    })));
  }

  _data(st, ro) {
    return this._section(t("set_data"), null,
      this._row(t("set_stale"), h("input", { class: "kp-input num", type: "text", inputmode: "numeric", "data-key": "stale", value: String(st.s.staleHours ?? 24), disabled: ro || null,
        onchange: (e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0) this._put("staleHours", v); else { this.key = null; this.ctx.refresh(); } } }), t("set_stale_note")),
      this._row(t("set_personal"), this._switch("personal", st.personal, async (v) => {
        try { await st.setPersonal(this.ctx.hass(), v); } catch (err) { this.message = t("set_error", { msg: err?.message || String(err) }); this.key = null; this.ctx.refresh(); }
      }), t("set_personal_note")),
      h("p", { class: "kp-note" }, `KlimaPanel ${this.ctx.version || ""}`));
  }
}
