// Einstellungen: gemeinsam für alle Bildschirme in Home Assistant (.storage), dazu die Wahl dieses Geräts.
const DEVICE_KEY = "klimapanel.device";

export const DEFAULT_SETTINGS = {
  thresholds: {}, // Überschreibungen der Standardschwellen, pro Grösse einzelne Felder
  rooms: {}, // pro Bereich: { hidden, mode, sensors: { grösse: entity_id }, thresholds }
  order: [], // Reihenfolge der Bereiche (leer = alphabetisch)
  outdoor: {}, // { temperature: entity_id, humidity: entity_id }
  staleHours: 24,
  look: { accent: "teal", glass: true, corners: "soft", lite: false },
};
export const DEFAULT_DEVICE = { filter: "all", criticalFirst: false, theme: "auto" };

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
export function merge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) out[k] = isObj(v) && isObj(base[k]) ? { ...base[k], ...v } : v;
  return out;
}

export class Settings {
  constructor(onChange) {
    this.onChange = onChange;
    this.s = merge(DEFAULT_SETTINGS, {});
    this.device = this._loadDevice();
    this.canEdit = false;
    this.personal = false;
    this.revision = 0;
  }

  _loadDevice() {
    try {
      return merge(DEFAULT_DEVICE, JSON.parse(localStorage.getItem(DEVICE_KEY) || "{}"));
    } catch {
      return { ...DEFAULT_DEVICE };
    }
  }

  setDevice(patch) {
    this.device = { ...this.device, ...patch };
    try { localStorage.setItem(DEVICE_KEY, JSON.stringify(this.device)); } catch { /* privater Modus */ }
    this.onChange("device");
  }

  /** Lädt die Einstellungen und hört auf Änderungen anderer Bildschirme. Ohne Backend bleiben die Standardwerte. */
  async load(hass) {
    try {
      const res = await hass.callWS({ type: "klimapanel/settings/get" });
      this._take(res);
      this._unsub = await hass.connection?.subscribeMessage?.((ev) => {
        if (ev.revision === this.revision) return;
        this._take(ev);
        this.onChange("remote");
      }, { type: "klimapanel/settings/subscribe" });
    } catch (err) {
      console.warn("KlimaPanel: Einstellungen nicht geladen, es gelten die Standardwerte.", err);
    }
  }

  _take(res) {
    this.s = merge(DEFAULT_SETTINGS, res.settings || {});
    this.revision = res.revision ?? this.revision;
    if ("can_edit" in res) this.canEdit = !!res.can_edit;
    if ("personal" in res) this.personal = !!res.personal;
    if ("language" in res) this.language = res.language;
  }

  async save(hass, patch) {
    this.s = merge(this.s, patch);
    this.onChange("local");
    const res = await hass.callWS({ type: "klimapanel/settings/save", settings: this.s });
    this.revision = res.revision;
  }

  /** Ersetzt einen Schlüssel der obersten Ebene ganz (so lassen sich Einträge auch wieder entfernen). */
  async put(hass, key, value) {
    this.s = { ...this.s, [key]: value };
    this.onChange("local");
    const res = await hass.callWS({ type: "klimapanel/settings/save", settings: this.s });
    this.revision = res.revision;
  }

  /** Eigene Einstellungen dieses Benutzers ein- oder ausschalten. */
  async setPersonal(hass, enabled) {
    this._take(await hass.callWS({ type: "klimapanel/settings/personal", enabled }));
    this.onChange("remote");
  }

  disconnect() {
    this._unsub?.();
    this._unsub = null;
  }
}
