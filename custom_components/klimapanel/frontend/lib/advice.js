// Textempfehlungen zu einem Raum als reine Funktion: [{ level, key, vars }], schlimmste zuerst.
// Die Texte selbst stehen in lang/*.js (Schlüssel adv_*).
import { ventilation } from "./psychro.js";

const r0 = (v) => Math.round(v);
const r1 = (v) => Math.round(v * 10) / 10;

/**
 * room: ein Raum aus readHouse. outdoor: { temperature, humidity } (Werte dürfen fehlen).
 * Fehlt der Aussenwert, gibt es den allgemeinen Rat statt des Vergleichs.
 */
export function roomAdvice(room, outdoor = {}) {
  const out = [];
  const v = room.values;
  const rt = room.rating.ratings;
  const add = (level, key, vars = {}) => out.push({ level, key, vars });
  if (room.mode === "outdoor") return out;

  if (rt.co2?.level >= 1) {
    const key = rt.co2.level === 1 ? "adv_co2_soon" : room.openWindows ? "adv_co2_keep" : "adv_co2_air";
    add(rt.co2.level, key, { v: r0(v.co2) });
  }
  const vent = ventilation(v.temperature, v.humidity, outdoor.temperature, outdoor.humidity);
  if (rt.humidity?.dir === "high") {
    const vars = { v: r0(v.humidity), inside: vent ? r1(vent.inside) : "", outside: vent ? r1(vent.outside) : "" };
    add(rt.humidity.level, !vent ? "adv_hum_high" : vent.advice === "dry" ? "adv_hum_high_air" : vent.advice === "humid" ? "adv_hum_high_noair" : "adv_hum_high_same", vars);
  }
  if (rt.humidity?.dir === "low") add(rt.humidity.level, "adv_hum_low", { v: r0(v.humidity) });
  if (room.mould?.risk) add(2, "adv_mould", { v: r0(room.mould.surface), delta: room.mould.delta });
  if (rt.temperature?.dir === "low") add(rt.temperature.level, "adv_temp_low", { v: r1(v.temperature) });
  if (rt.temperature?.dir === "high") add(rt.temperature.level, "adv_temp_high", { v: r1(v.temperature) });
  if (rt.radon?.level >= 1) add(rt.radon.level, rt.radon.level >= 2 ? "adv_radon_high" : "adv_radon", { v: r0(v.radon) });
  for (const kind of ["pm25", "pm10"]) if (rt[kind]?.level >= 1) { add(rt[kind].level, "adv_pm", { v: r0(v[kind]), kind: kind === "pm25" ? "PM2.5" : "PM10" }); break; }
  for (const kind of ["voc", "voc_parts", "aqi"]) if (rt[kind]?.level >= 1) { add(rt[kind].level, "adv_voc", {}); break; }
  if (room.openWindows && room.climate?.action === "heating") add(1, "adv_window_heat");
  out.sort((a, b) => b.level - a.level);
  if (!out.length && room.rating.level === 0) add(0, "adv_ok");
  return out;
}
