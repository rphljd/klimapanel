// Richtet die Dev-Instanz ein: Benutzer, Etagen, Bereiche, Zuordnung der Demo-Sensoren, KlimaPanel, 30 Tage Verlauf.
// Mehrfach ausführbar. Aufruf: node dev/setup.mjs
import { writeFileSync } from "node:fs";
import { FLOORS, ROOMS, sensors, areaId, valueAt } from "./demo.mjs";
import { waitForHa, login, connect, post, hassTokens } from "./ha.mjs";

await waitForHa();
const tok = await login();
writeFileSync(new URL("./.auth.json", import.meta.url), JSON.stringify(hassTokens(tok)));
const ws = await connect(tok.access_token);

const floors = await ws.call({ type: "config/floor_registry/list" });
for (const f of FLOORS) {
  if (!floors.find((x) => x.name === f.name)) await ws.call({ type: "config/floor_registry/create", name: f.name, level: f.level });
}
const floorId = Object.fromEntries((await ws.call({ type: "config/floor_registry/list" })).map((f) => [f.name, f.floor_id]));
const areas = await ws.call({ type: "config/area_registry/list" });
for (const r of ROOMS) {
  const floor = r.floor ? floorId[FLOORS.find((f) => f.id === r.floor).name] : null;
  const have = areas.find((a) => a.name === r.name);
  // Home Assistant legt beim Einrichten selbst Wohnzimmer, Küche und Schlafzimmer an: die bekommen nur ihre Etage.
  if (have && (have.floor_id || null) !== (floor || null)) await ws.call({ type: "config/area_registry/update", area_id: have.area_id, floor_id: floor || null });
  if (!have) await ws.call({ type: "config/area_registry/create", name: r.name, ...(floor ? { floor_id: floor } : {}) });
}
const areaByName = Object.fromEntries((await ws.call({ type: "config/area_registry/list" })).map((a) => [a.name, a.area_id]));

const registry = new Set((await ws.call({ type: "config/entity_registry/list" })).map((e) => e.entity_id));
const assign = async (entity_id, room) => {
  if (!registry.has(entity_id)) throw new Error(`Entität fehlt: ${entity_id} (Abweichung zwischen demo.mjs und Home Assistant)`);
  await ws.call({ type: "config/entity_registry/update", entity_id, area_id: areaByName[room] });
};
const all = sensors();
for (const s of all) if (s.area) await assign(s.entity_id, s.area);
for (const r of ROOMS) {
  if (r.climate) await assign(`climate.${areaId(r.name)}_thermostat`, r.name);
  if ("window" in r) await assign(`binary_sensor.${areaId(r.name)}_fenster`, r.name);
}

// Wie im echten Haus: der Bereich nennt seinen Temperatursensor, sonst gewänne die Fensterbank (Alphabet).
await ws.call({ type: "config/area_registry/update", area_id: areaByName.Wohnzimmer, temperature_entity_id: "sensor.wohnzimmer_temperatur" });

const entries = await ws.call({ type: "config_entries/get", domain: "klimapanel" });
if (!entries.length) {
  const flow = await post("/api/config/config_entries/flow", { handler: "klimapanel" }, tok.access_token);
  if (flow.data.type !== "form") throw new Error(`Config Flow: ${JSON.stringify(flow.data)}`);
  const done = await post(`/api/config/config_entries/flow/${flow.data.flow_id}`, {}, tok.access_token);
  if (done.data.type !== "create_entry") throw new Error(`Config Flow: ${JSON.stringify(done.data)}`);
}

// Ein gewöhnliches Dashboard mit der Lovelace-Karte in allen drei Ansichten (für die E2E-Tests).
const boards = await ws.call({ type: "lovelace/dashboards/list" });
if (!boards.some((b) => b.url_path === "klima-karte")) {
  await ws.call({ type: "lovelace/dashboards/create", url_path: "klima-karte", title: "Klima-Karte", icon: "mdi:card-text-outline", mode: "storage", show_in_sidebar: true, require_admin: false });
}
const eg = Object.entries(floorId).find(([name]) => name === FLOORS.find((f) => f.id === "eg").name)[1];
await ws.call({
  type: "lovelace/config/save", url_path: "klima-karte",
  config: { views: [{ title: "Klima", path: "klima", type: "panel", cards: [{ type: "vertical-stack", cards: [
    { type: "custom:klimapanel-card", floor: eg, title: "Erdgeschoss" },
    { type: "horizontal-stack", cards: [
      { type: "custom:klimapanel-card", view: "room", area: areaByName["Büro"] },
      { type: "vertical-stack", cards: [
        { type: "custom:klimapanel-card", view: "heatmap", floor: eg, title: "Verlauf Erdgeschoss" },
        { type: "entities", title: "Normale Karte", entities: ["sensor.wohnzimmer_temperatur"] }] }] }] }] }] },
});

// Verlauf: Stundenwerte der letzten 30 Tage als Langzeitstatistik (der Recorder der Instanz ist ja neu).
const UNIT = { temperature: "°C", humidity: "%", co2: "ppm", pm25: "μg/m³", voc_parts: "ppb", radon: "Bq/m³", pressure: "hPa" };
const UNIT_CLASS = { temperature: "temperature", humidity: "unitless", co2: "unitless", pm25: "concentration", voc_parts: "unitless", radon: "radiation_concentration", pressure: "pressure" };
const hour = 3600e3;
const end = Math.floor(Date.now() / hour) * hour - hour;
let imported = 0;
for (const s of all.filter((x) => !x.na)) {
  const stats = [];
  for (let t = end - 30 * 24 * hour; t <= end; t += hour) {
    const mean = valueAt(s, t);
    stats.push({ start: new Date(t).toISOString(), mean, min: mean - s.swing * 0.2, max: mean + s.swing * 0.2 });
  }
  await ws.call({
    type: "recorder/import_statistics",
    metadata: { statistic_id: s.entity_id, source: "recorder", mean_type: 1, has_sum: false, unit_of_measurement: UNIT[s.kind], unit_class: UNIT_CLASS[s.kind], name: s.name },
    stats,
  });
  imported++;
}
ws.close();
console.log(`Fertig: ${Object.keys(floorId).length} Etagen, ${Object.keys(areaByName).length} Bereiche, ${all.length} Sensoren, Verlauf für ${imported} Sensoren.`);
console.log("Anmelden unter http://localhost:8123 mit dev / klimapanel-dev → Seitenleiste «KlimaPanel».");
