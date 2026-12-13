// Performance-Check ohne Home Assistant: das Panel mit simuliertem hass-Objekt, 50 Räume × 5 Sensoren.
// Misst den ersten Aufbau und eine Welle von Zustandsänderungen. Aufruf: node tests/e2e/perf.mjs
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = fileURLToPath(new URL("../../custom_components/klimapanel/frontend/", import.meta.url));
const TYPES = { ".js": "text/javascript", ".woff2": "font/woff2", ".html": "text/html" };
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0"><script type="module">
import "./klimapanel.js";
const ROOMS = 50, KINDS = [["temperature", "°C", 21], ["humidity", "%", 45], ["carbon_dioxide", "ppm", 700], ["pm25", "µg/m³", 6], ["volatile_organic_compounds_parts", "ppb", 200]];
const states = {}, entities = {}, areas = {}, floors = {};
for (let f = 0; f < 5; f++) floors["f" + f] = { floor_id: "f" + f, name: "Etage " + f, level: f };
for (let r = 0; r < ROOMS; r++) {
  const area = "raum_" + r;
  areas[area] = { area_id: area, name: "Raum " + (r + 1), floor_id: "f" + (r % 5) };
  for (const [dc, unit, base] of KINDS) {
    const id = "sensor." + area + "_" + dc;
    states[id] = { entity_id: id, state: String(base + (r % 7)), last_updated: new Date().toISOString(), attributes: { device_class: dc, unit_of_measurement: unit, friendly_name: id } };
    entities[id] = { entity_id: id, area_id: area };
  }
}
let calls = 0;
const hass = () => ({ states: { ...states }, entities, areas, floors, devices: {}, language: "de", locale: { language: "de", number_format: "language" },
  themes: { darkMode: true }, config: { unit_system: { temperature: "°C" } },
  callWS: async (msg) => { calls++; return msg.type === "klimapanel/settings/get" ? { settings: {}, revision: 0, can_edit: true, personal: false } : {}; },
  connection: { subscribeMessage: async () => () => {} } });
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const el = document.createElement("klimapanel-panel");
el.panel = { config: { version: "test" } };
document.body.append(el);
const t0 = performance.now();
el.hass = hass();
while (el.shadowRoot.querySelectorAll(".kp-tile").length < ROOMS) await new Promise((r) => setTimeout(r, 1));
await frame();
const first = performance.now() - t0;

// 200 Zustandsänderungen in schneller Folge (10 Sensoren × 20 Runden), wie Home Assistant sie hereinreicht.
let renders = 0;
new MutationObserver((list) => { renders += list.length; }).observe(el.shadowRoot, { childList: true, subtree: true });
const t1 = performance.now();
let busy = 0;
for (let round = 0; round < 20; round++) {
  for (let r = 0; r < 10; r++) {
    const id = "sensor.raum_" + r + "_temperature";
    states[id] = { ...states[id], state: String(20 + round / 10) };
    const s = performance.now();
    el.hass = hass();
    busy += performance.now() - s;
  }
  await new Promise((r) => setTimeout(r, 50));
}
await new Promise((r) => setTimeout(r, 600));
await frame();
const shown = el.shadowRoot.querySelector('.kp-tile[data-room="raum_0"] .kp-big').textContent;
const untouched = el.shadowRoot.querySelectorAll(".kp-tile").length;
window.__result = { first, setterMs: busy, renders, shown, tiles: untouched, wsCalls: calls };
</script>`;

const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path === "/") return void res.writeHead(200, { "content-type": "text/html" }).end(PAGE);
  try {
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) throw new Error("ausserhalb");
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch { res.writeHead(404).end(); }
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const out = [];
for (const [name, throttle] of [["Desktop", 1], ["4× gedrosselte CPU (schwaches Tablet)", 4]]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  if (throttle > 1) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle });
  await page.goto(url);
  await page.waitForFunction(() => window.__result, null, { timeout: 60000 });
  const r = await page.evaluate(() => window.__result);
  out.push({ name, ...r, errors });
  await page.close();
}
await browser.close();
server.close();
let ok = true;
for (const r of out) {
  // 200 Änderungen an 10 Kacheln: wenige gedrosselte Durchläufe, nie alle 50 Kacheln neu.
  const pass = r.first < 1000 && r.tiles === 50 && r.shown.startsWith("21,9") && r.renders <= 150 && !r.errors.length;
  ok &&= pass;
  console.log(`${r.name}: erster Aufbau ${r.first.toFixed(0)} ms (Ziel < 1000), 200 Zustandsänderungen: ${r.setterMs.toFixed(1)} ms im Setter, ${r.renders} DOM-Änderungen, Anzeige «${r.shown}», ${r.errors.length} Fehler → ${pass ? "bestanden" : "FEHLGESCHLAGEN"}`);
  if (r.errors.length) console.log("  " + r.errors.join("\n  "));
}
process.exit(ok ? 0 : 1);
