// Der gemeinsame Kern von Panel und Lovelace-Karte: Einstellungen, Struktur, Werte, Verlauf der Kacheln.
import { buildStructure, readHouse, structureSignature } from "./model.js";
import { Settings } from "./store.js";
import { fetchSeries } from "./history.js";

export class Engine {
  /** onChange(grund) wird gerufen, wenn sich Einstellungen geändert haben. */
  constructor(onChange) {
    this.settings = new Settings((why) => { this.structure = null; onChange(why); });
    this.series = {};
    this.sparkVersion = 0;
    this.structure = null;
    this.house = null;
  }

  start(hass) {
    return this.settings.load(hass);
  }

  stop() {
    this.settings.disconnect();
  }

  /**
   * Rechnet das Haus neu, wenn nötig. Gibt true zurück, wenn es neue Daten gibt. Ohne `force` passiert nichts,
   * solange sich keiner der beobachteten Zustände geändert hat (Zustandsobjekte werden ersetzt, nie verändert).
   */
  compute(hass, force = false) {
    const sig = structureSignature(hass);
    if (!this.structure || !this._sig || sig.some((x, i) => x !== this._sig[i])) {
      this._sig = sig;
      this.structure = buildStructure(hass, this.settings.s);
      this._tracked = this._trackedIds();
      force = true;
    }
    const states = this._tracked.map((id) => hass.states[id]);
    if (!force && this._states && states.every((s, i) => s === this._states[i])) return false;
    this._states = states;
    this.house = readHouse(hass, this.structure, this.settings.s);
    return true;
  }

  _trackedIds() {
    const ids = new Set(this.structure.weather);
    for (const r of this.structure.rooms) {
      for (const list of Object.values(r.sensors)) for (const id of list) ids.add(id);
      for (const id of [...r.climate, ...r.windows]) ids.add(id);
    }
    for (const u of this.structure.unassigned) ids.add(u.id);
    for (const id of Object.values(this.settings.s.outdoor || {})) if (id) ids.add(id);
    return [...ids];
  }

  /** Holt den 24-h-Verlauf: nur neue Sensoren, oder mit `all` alle. Gibt true zurück, wenn etwas dazukam. */
  async loadSparks(hass, wanted, all = false) {
    const ids = all ? wanted : wanted.filter((id) => !(id in this.series));
    if (!ids.length || this._busy) return false;
    this._busy = true;
    for (const id of ids) if (!(id in this.series)) this.series[id] = null;
    try {
      Object.assign(this.series, await fetchSeries(hass, ids, 24, 48));
      this.sparkVersion++;
    } finally {
      this._busy = false;
    }
    return true;
  }
}

// Alle Lovelace-Karten einer Seite teilen sich einen Kern: einmal Einstellungen laden, einmal rechnen.
let shared = null;

/** Meldet eine Karte an. Gibt { engine, ready } zurück; `ready` ist erfüllt, sobald die Einstellungen da sind. */
export function acquireEngine(hass, listener) {
  if (!shared) {
    const listeners = new Set();
    const engine = new Engine((why) => listeners.forEach((fn) => fn(why)));
    shared = { engine, listeners, ready: engine.start(hass) };
  }
  shared.listeners.add(listener);
  return shared;
}

export function releaseEngine(listener) {
  if (!shared) return;
  shared.listeners.delete(listener);
  if (shared.listeners.size) return;
  shared.engine.stop();
  shared = null;
}
