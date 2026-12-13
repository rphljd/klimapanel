// End-to-End-Tests gegen die laufende Dev-Instanz (dev/README). Aufruf: node tests/e2e/run.mjs [screenshot-ordner]
// Optional: AXE=/pfad/zu/axe.min.js für die Barrierefreiheitsprüfung.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync, existsSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const auth = JSON.parse(readFileSync(new URL("../../dev/.auth.json", import.meta.url)));
const out = process.argv[2] || "docs/screenshots";
mkdirSync(out, { recursive: true });
const axeSource = process.env.AXE && existsSync(process.env.AXE) ? readFileSync(process.env.AXE, "utf8") : null;

const results = [];
async function check(name, fn) {
  try {
    const note = await fn();
    results.push([name, "bestanden", note || ""]);
  } catch (err) {
    results.push([name, "FEHLGESCHLAGEN", String(err.message || err).split("\n")[0]]);
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

const P = "klimapanel-panel ";
const browser = await chromium.launch();

async function open(width, height, scheme, path = "/klimapanel") {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: 2, locale: "de-CH" });
  await ctx.addInitScript((tokens) => {
    localStorage.setItem("hassTokens", JSON.stringify(tokens));
    localStorage.setItem("selectedLanguage", '"de"');
  }, auth);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(auth.hassUrl + path);
  return { ctx, page, errors };
}

async function axe(page, selector) {
  if (!axeSource) return null;
  await page.evaluate(axeSource);
  const res = await page.locator(selector).first().evaluate((el) => window.axe.run(el, { runOnly: ["wcag2a", "wcag2aa"] }));
  return res.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0].html.slice(0, 90)}`);
}

const VIEWPORTS = [["phone", 390, 844], ["tablet", 1024, 768], ["desktop", 1920, 1080]];

// 1. Panel in allen Viewports, hell und dunkel
for (const [vp, w, hgt] of VIEWPORTS) {
  for (const scheme of ["dark", "light"]) {
    const name = `${vp}-${scheme}`;
    const { ctx, page, errors } = await open(w, hgt, scheme);
    await check(`Panel lädt ohne Konsolenfehler (${name})`, async () => {
      await page.locator(P + ".kp-tile").first().waitFor({ timeout: 30000 });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${out}/${name}.png` });
      expect(!errors.length, errors.join(" | "));
    });
    await check(`Farbschema folgt Home Assistant (${name})`, async () => {
      const cls = await page.locator(P + ".kp").first().getAttribute("class");
      expect(cls.split(" ").includes(scheme), `Klassen: ${cls}`);
    });
    await check(`Kein horizontales Scrollen (${name})`, async () => {
      const over = await page.locator(P + ".kp").first().evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(over <= 1, `${over}px zu breit`);
    });
    if (axeSource) await check(`axe WCAG 2 A/AA, Übersicht (${name})`, async () => {
      const v = await axe(page, "klimapanel-panel");
      expect(!v.length, v.join(" | "));
    });

    if (name === "desktop-dark" || name === "phone-light") {
      await check(`Räume nach Etagen gruppiert (${name})`, async () => {
        const groups = await page.locator(P + ".kp-group").evaluateAll((els) => els.map((g) => [g.querySelector("h2").textContent, [...g.querySelectorAll(".kp-tile")].map((x) => x.dataset.room)]));
        const eg = groups.find((g) => g[0] === "Erdgeschoss");
        expect(groups.length >= 3, `nur ${groups.length} Gruppen`);
        expect(eg && eg[1].includes("buro") && eg[1].includes("wohnzimmer"), JSON.stringify(groups));
        return groups.map((g) => `${g[0]}: ${g[1].length}`).join(", ");
      });
      await check(`Bewertung sichtbar als Text und Farbe (${name})`, async () => {
        const tile = page.locator(P + '.kp-tile[data-room="buro"]');
        const cls = await tile.getAttribute("class");
        const badge = (await tile.locator(".kp-badge").textContent()).trim();
        expect(/\bl3\b/.test(cls), `Büro (1520 ppm) hat Klasse ${cls}`);
        expect(/CO₂/.test(badge), `Badge: ${badge}`);
        const good = await page.locator(P + '.kp-tile[data-room="wohnzimmer"]').getAttribute("class");
        expect(/\bl0\b/.test(good), `Wohnzimmer: ${good}`);
        return `Büro: «${badge}»`;
      });
      await check(`Filter-Chip CO₂ stellt Kacheln um (${name})`, async () => {
        await page.locator(P + '[data-filter="co2"]').click();
        await page.waitForTimeout(800);
        const txt = await page.locator(P + '.kp-tile[data-room="buro"] .kp-big').textContent();
        expect(/ppm/.test(txt), `Grosswert: ${txt}`);
        expect(await page.locator(P + '[data-filter="co2"]').getAttribute("aria-pressed") === "true", "aria-pressed fehlt");
        await page.screenshot({ path: `${out}/${name}-co2.png` });
        await page.locator(P + '[data-filter="all"]').click();
      });
      await check(`Raumdetail öffnet mit Verlauf (${name})`, async () => {
        await page.locator(P + '.kp-tile[data-room="buro"]').click();
        await page.locator(P + ".kp-chart-line").waitFor({ timeout: 15000 });
        expect((await page.locator(P + ".kp-pop h2").textContent()) === "Büro", "falscher Titel");
        await page.locator(P + '[data-range="168"]').click();
        await page.waitForTimeout(1500);
        await page.locator(P + ".kp-chart-line").waitFor({ timeout: 15000 });
        await page.screenshot({ path: `${out}/${name}-room.png` });
        if (axeSource) { const v = await axe(page, "klimapanel-panel"); expect(!v.length, "axe: " + v.join(" | ")); }
        await page.keyboard.press("Escape");
        expect(await page.locator(P + ".kp-pop").count() === 0, "Escape schliesst nicht");
      });
      for (const [tab, sel] of [["compare", ".kp-heat-row[data-room]"], ["air", ".kp-panel, .kp-air"], ["settings", '[data-accent="blue"]']]) {
        await check(`Ansicht «${tab}» (${name})`, async () => {
          await page.locator(P + `[data-tab="${tab}"]`).click();
          await page.locator(P + sel).first().waitFor({ timeout: 15000 });
          await page.waitForTimeout(tab === "compare" ? 2500 : 600);
          if (tab === "compare") {
            const filled = await page.locator(P + '.kp-heat-row[data-room="buro"] .kp-cell:not(.none)').count();
            expect(filled >= 22, `Heatmap Büro: nur ${filled} von 24 Stunden`);
          }
          const text = await page.locator(P + ".kp-view").textContent();
          expect(!/null|undefined|NaN|\[object/.test(text), "Platzhaltertext in der Ansicht");
          await page.screenshot({ path: `${out}/${name}-${tab}.png` });
          if (axeSource) { const v = await axe(page, "klimapanel-panel"); expect(!v.length, "axe: " + v.join(" | ")); }
        });
      }
      await check(`Keine Konsolenfehler nach allen Ansichten (${name})`, async () => expect(!errors.length, errors.join(" | ")));
    }
    await ctx.close();
  }
}

// 2. Einstellungen speichern und überleben einen Reload
{
  const { ctx, page, errors } = await open(1280, 900, "dark");
  const settings = async () => { await page.locator(P + '[data-tab="settings"]').click(); await page.locator(P + '[data-accent="blue"]').waitFor({ timeout: 20000 }); };
  await check("Einstellungen: Akzentfarbe und Grenzwert überleben Reload", async () => {
    await settings();
    await page.locator(P + '[data-accent="blue"]').click();
    const field = page.locator(P + '[data-key="house-co2-good"]');
    await field.fill("500");
    await field.blur();
    await page.waitForTimeout(800);
    await page.reload();
    await settings();
    expect(await page.locator(P + '[data-accent="blue"]').getAttribute("aria-pressed") === "true", "Akzent nicht gespeichert");
    expect(await page.locator(P + '[data-key="house-co2-good"]').inputValue() === "500", "Grenzwert nicht gespeichert");
    const accent = await page.locator(P + ".kp").first().evaluate((el) => el.style.getPropertyValue("--kp-accent"));
    expect(accent === "#60a5fa", `Akzent: ${accent}`);
  });
  await check("Einstellungen: geänderter Grenzwert wirkt auf die Bewertung", async () => {
    await page.locator(P + '[data-tab="house"]').click();
    const cls = await page.locator(P + '.kp-tile[data-room="wohnzimmer"]').getAttribute("class");
    expect(/\bl1\b/.test(cls), `Wohnzimmer (CO₂ über 500 ppm, gut < 500): ${cls}`);
  });
  await check("Einstellungen: ungültiger Grenzwert wird abgelehnt", async () => {
    await settings();
    const field = page.locator(P + '[data-key="house-co2-good"]');
    await field.fill("5000");
    await field.blur();
    await page.locator(P + '.kp-banner.bad').waitFor({ timeout: 5000 });
    expect(await page.locator(P + '[data-key="house-co2-good"]').inputValue() === "500", "ungültiger Wert übernommen");
  });
  await check("Einstellungen: Raum ausblenden und wieder einblenden", async () => {
    await page.locator(P + '[data-key="show-keller"]').uncheck();
    await page.waitForTimeout(500);
    await page.locator(P + '[data-tab="house"]').click();
    await page.locator(P + ".kp-tile").first().waitFor();
    expect(await page.locator(P + '.kp-tile[data-room="keller"]').count() === 0, "Keller noch sichtbar");
    await settings();
    await page.locator(P + '[data-key="show-keller"]').check();
    await page.waitForTimeout(500);
  });
  await check("Einstellungen: zurücksetzen", async () => {
    await page.locator(P + '[data-key="house-co2-reset"]').click();
    await page.locator(P + '[data-accent="teal"]').click();
    await page.waitForTimeout(800);
    await page.reload();
    await settings();
    expect(await page.locator(P + '[data-key="house-co2-good"]').inputValue() === "800", "Reset nicht gespeichert");
    expect(await page.locator(P + '[data-accent="teal"]').getAttribute("aria-pressed") === "true", "Akzent nicht zurück");
    expect(!errors.length, errors.join(" | "));
  });
  await ctx.close();
}

// 3. Lovelace-Karte in einem gewöhnlichen Dashboard
for (const scheme of ["dark", "light"]) {
  const { ctx, page, errors } = await open(1440, 1200, scheme, "/klima-karte/klima");
  const C = "klimapanel-card ";
  await check(`Lovelace-Karte: drei Ansichten rendern (${scheme})`, async () => {
    await page.locator(C + ".kp-tile").first().waitFor({ timeout: 30000 });
    await page.locator(C + ".kp-chart-line").waitFor({ timeout: 20000 });
    await page.locator(C + ".kp-heat-row[data-room]").first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(2500);
    expect(await page.locator("klimapanel-card").count() === 3, "nicht drei Karten");
    const tiles = await page.locator(C + ".kp-tile").evaluateAll((els) => els.map((x) => x.dataset.room));
    expect(tiles.length === 4 && tiles.includes("buro"), `Kacheln (Etage EG): ${tiles}`);
    expect((await page.locator(C + ".kp-pop-inline h2").textContent()) === "Büro", "Raumansicht falsch");
    expect(await page.locator(C + ".kp-heat-row[data-room]").count() === 4, "Heatmap: nicht 4 Räume");
    expect(await page.getByText("Normale Karte").count() > 0, "normale Karte fehlt");
    const cls = await page.locator(C + ".kp").first().getAttribute("class");
    expect(cls.split(" ").includes(scheme), `Klassen: ${cls}`);
    await page.screenshot({ path: `${out}/card-${scheme}.png`, fullPage: true });
    expect(!errors.length, errors.join(" | "));
  });
  await check(`Lovelace-Karte: Kachel öffnet Raumdialog (${scheme})`, async () => {
    await page.locator(C + '.kp-tile[data-room="wohnzimmer"]').click();
    await page.locator(".klimapanel-dialog .kp-chart-line").waitFor({ timeout: 15000 });
    const box = await page.locator(".klimapanel-dialog .kp-pop").boundingBox();
    expect(box && box.width > 300 && box.y >= 0, `Dialog-Lage: ${JSON.stringify(box)}`);
    await page.screenshot({ path: `${out}/card-${scheme}-dialog.png` });
    await page.keyboard.press("Escape");
    expect(await page.locator(".klimapanel-dialog").count() === 0, "Dialog bleibt offen");
  });
  if (scheme === "dark") await check("Lovelace-Karte: im Karten-Auswahldialog registriert, Editor vorhanden", async () => {
    const info = await page.evaluate(() => ({
      listed: (window.customCards || []).some((c) => c.type === "klimapanel-card"),
      editor: customElements.get("klimapanel-card").getConfigElement().tagName,
      stub: customElements.get("klimapanel-card").getStubConfig(),
    }));
    expect(info.listed && info.editor === "KLIMAPANEL-CARD-EDITOR" && info.stub.view === "tiles", JSON.stringify(info));
  });
  await ctx.close();
}

await browser.close();
const w = Math.max(...results.map((r) => r[0].length));
for (const [name, res, note] of results) console.log(`${name.padEnd(w)}  ${res}${note ? "  – " + note : ""}`);
const failed = results.filter((r) => r[1] !== "bestanden").length;
console.log(`\n${results.length - failed} von ${results.length} bestanden${axeSource ? "" : " (ohne axe: AXE nicht gesetzt)"}`);
process.exit(failed ? 1 : 0);
