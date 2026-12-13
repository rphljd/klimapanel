// Das Designsystem: Farben, Typografie, Glas-Karten. Hell und dunkel über Variablen am Wurzelelement.
export const FONT_FAMILY = "KlimaPanel Outfit";

/** Lädt die lokal eingebettete Schrift einmal ins Dokument (im Shadow DOM allein greift @font-face nicht). */
export function loadFont(base) {
  if (typeof document === "undefined" || document.getElementById("klimapanel-font")) return;
  const style = document.createElement("style");
  style.id = "klimapanel-font";
  style.textContent = ["latin", "latin-ext"].map((sub) => `@font-face{font-family:"${FONT_FAMILY}";font-style:normal;font-weight:100 900;font-display:swap;src:url("${base}fonts/outfit-${sub}.woff2") format("woff2");unicode-range:${sub === "latin" ? "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD" : "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"}}`).join("");
  document.head.append(style);
}

export const ACCENTS = { teal: "#2dd4bf", blue: "#60a5fa", violet: "#a78bfa", orange: "#fb923c", rose: "#fb7185", green: "#4ade80" };

/** Die Klassen des Wurzelelements aus den Look-Einstellungen. */
export function lookClasses(look = {}, dark = true, extra = "") {
  return ["kp", dark ? "dark" : "light", look.glass === false ? "noglass" : "", look.lite ? "lite" : "", look.corners === "sharp" ? "sharp" : look.corners === "round" ? "round" : "", extra].filter(Boolean).join(" ");
}
export const accentOf = (look = {}) => ACCENTS[look.accent] || (/^#[0-9a-f]{6}$/i.test(look.accent || "") ? look.accent : ACCENTS.teal);

export const STYLES = /* css */ `
:host { display: block; height: 100vh; height: 100dvh; }
.kp {
  --kp-accent: #2dd4bf;
  --kp-radius: 22px;
  --kp-radius-s: 14px;
  --kp-bg: #0b0f14;
  --kp-bg-glow-a: rgba(45, 212, 191, 0.13);
  --kp-bg-glow-b: rgba(96, 165, 250, 0.12);
  --kp-card: rgba(255, 255, 255, 0.055);
  --kp-card-solid: #171c24;
  --kp-border: rgba(255, 255, 255, 0.10);
  --kp-text: #f1f5f9;
  --kp-muted: #a7b1c0;
  --kp-track: rgba(255, 255, 255, 0.10);
  --kp-l0: #5be3a1; --kp-l1: #ffd166; --kp-l2: #ff8a8a; --kp-l3: #ff7ac0; --kp-ln: #a7b1c0;
  --kp-cold: #60a5fa; --kp-warm: #fb923c;
  --kp-shadow: 0 10px 30px rgba(0, 0, 0, 0.28);
  --kp-blur: blur(18px) saturate(140%);
  box-sizing: border-box; height: 100%; overflow-y: auto; color: var(--kp-text);
  font-family: "KlimaPanel Outfit", "Outfit", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: 15px; line-height: 1.35; -webkit-font-smoothing: antialiased;
  background:
    radial-gradient(900px 520px at 8% -10%, var(--kp-bg-glow-a), transparent 60%),
    radial-gradient(900px 600px at 100% 0%, var(--kp-bg-glow-b), transparent 60%),
    var(--kp-bg);
  background-attachment: local;
}
.kp.light {
  --kp-bg: #eef2f7;
  --kp-bg-glow-a: rgba(45, 212, 191, 0.22);
  --kp-bg-glow-b: rgba(96, 165, 250, 0.20);
  --kp-card: rgba(255, 255, 255, 0.72);
  --kp-card-solid: #ffffff;
  --kp-border: rgba(15, 23, 42, 0.09);
  --kp-text: #0f172a;
  --kp-muted: #475569;
  --kp-track: rgba(15, 23, 42, 0.10);
  --kp-l0: #0b6b3a; --kp-l1: #7a4f00; --kp-l2: #b42318; --kp-l3: #9d174d; --kp-ln: #475569;
  --kp-cold: #2563eb; --kp-warm: #ea580c;
  --kp-shadow: 0 10px 28px rgba(15, 23, 42, 0.08);
}
.kp.noglass, .kp.lite { --kp-card: var(--kp-card-solid); --kp-blur: none; }
.kp.lite { --kp-shadow: none; background: var(--kp-bg); }
.kp.lite * { transition: none !important; animation: none !important; }
.kp.sharp { --kp-radius: 10px; --kp-radius-s: 8px; }
.kp.round { --kp-radius: 30px; --kp-radius-s: 18px; }
.kp *, .kp *::before, .kp *::after { box-sizing: border-box; }
.kp-icon { flex: none; display: block; }
button { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--kp-accent); outline-offset: 2px; }

.kp-wrap { max-width: 1680px; margin: 0 auto; padding: 20px clamp(14px, 2.4vw, 32px) 48px; display: flex; flex-direction: column; gap: 18px; }
.kp-head { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; }
.kp-title { display: flex; align-items: center; gap: 10px; margin-right: auto; }
.kp-title h1 { margin: 0; font-size: clamp(26px, 3vw, 36px); font-weight: 600; letter-spacing: -0.02em; }
.kp-iconbtn { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 14px; border: 1px solid var(--kp-border); background: var(--kp-card); cursor: pointer; }
.kp-stats { display: flex; flex-wrap: wrap; gap: 10px; }
.kp-stat { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 8px 16px 8px 12px; border-radius: 999px; border: 1px solid var(--kp-border); background: var(--kp-card); backdrop-filter: var(--kp-blur); -webkit-backdrop-filter: var(--kp-blur); }
.kp-stat-ico { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--kp-track); color: var(--kp-accent); }
.kp-stat-label { font-size: 12px; color: var(--kp-muted); }
.kp-stat-value { font-size: 16px; font-weight: 600; white-space: nowrap; }
.kp-stat.l0 .kp-stat-ico { color: var(--kp-l0); }
.kp-stat.l2 .kp-stat-ico { color: var(--kp-l2); }
.kp-stat.l2 { border-color: color-mix(in srgb, var(--kp-l2) 55%, transparent); }

.kp-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
.kp-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-right: auto; }
.kp-chip { min-height: 44px; padding: 0 16px; display: inline-flex; align-items: center; gap: 8px; border-radius: 999px; border: 1px solid var(--kp-border); background: var(--kp-card); cursor: pointer; font-weight: 500; transition: background 0.15s, border-color 0.15s; }
.kp-chip[aria-pressed="true"] { background: var(--kp-text); color: var(--kp-bg); border-color: var(--kp-text); }
.kp-chip.toggle[aria-pressed="true"] { background: color-mix(in srgb, var(--kp-accent) 22%, var(--kp-card-solid)); color: var(--kp-text); border-color: var(--kp-accent); }

.kp-layout { display: flex; align-items: flex-start; gap: 22px; }
.kp-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 26px; }
.kp-side { display: none; }
.kp-group { display: flex; flex-direction: column; gap: 12px; scroll-margin-top: 16px; }
.kp-group-head { display: flex; align-items: baseline; gap: 10px; }
.kp-group-head h2 { margin: 0; font-size: 19px; font-weight: 600; }
.kp-group-head span { color: var(--kp-muted); font-size: 13px; }
.kp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(212px, 1fr)); gap: 14px; }

.kp-tile {
  --tint: transparent;
  position: relative; overflow: hidden; text-align: left; cursor: pointer; padding: 16px 16px 0; min-height: 204px;
  display: flex; flex-direction: column; gap: 6px; border-radius: var(--kp-radius);
  border: 1px solid var(--kp-border); color: var(--kp-text);
  background: linear-gradient(145deg, color-mix(in srgb, var(--tint) 30%, transparent), transparent 62%), var(--kp-card);
  backdrop-filter: var(--kp-blur); -webkit-backdrop-filter: var(--kp-blur); box-shadow: var(--kp-shadow);
  transition: transform 0.18s ease, border-color 0.18s ease;
}
.kp-tile:hover { transform: translateY(-2px); }
.kp-tile.l1 { border-color: color-mix(in srgb, var(--kp-l1) 45%, var(--kp-border)); }
.kp-tile.l2 { border-color: color-mix(in srgb, var(--kp-l2) 65%, var(--kp-border)); }
.kp-tile.l3 { border-color: color-mix(in srgb, var(--kp-l3) 80%, var(--kp-border)); }
.kp-tile.dim { opacity: 0.55; }
.kp-name { font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.kp-status { display: flex; }
.kp-badge { max-width: 100%; display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px 4px 7px; border-radius: 14px; font-size: 12.5px; font-weight: 600; line-height: 1.25; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); border: 1px solid color-mix(in srgb, var(--c) 38%, transparent); }
.kp-badge.l0 { --c: var(--kp-l0); }
.kp-badge.l1 { --c: var(--kp-l1); } .kp-badge.l2 { --c: var(--kp-l2); } .kp-badge.l3 { --c: var(--kp-l3); } .kp-badge.ln { --c: var(--kp-ln); }
.kp-big { display: flex; align-items: baseline; gap: 4px; font-size: 46px; font-weight: 600; letter-spacing: -0.03em; line-height: 1.05; font-variant-numeric: tabular-nums; }
.kp-big small { font-size: 18px; font-weight: 500; color: var(--kp-muted); letter-spacing: 0; }
.kp-val.on { color: var(--kp-warm); }
.kp-vals { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 14px; color: var(--kp-muted); min-height: 20px; }
.kp-val { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.kp-val b { font-weight: 600; color: var(--kp-text); font-variant-numeric: tabular-nums; }
.kp-val.l1 b { color: var(--kp-l1); } .kp-val.l2 b { color: var(--kp-l2); } .kp-val.l3 b { color: var(--kp-l3); }
.kp-spark { display: block; width: calc(100% + 32px); height: 44px; margin: auto -16px 0; color: color-mix(in srgb, var(--tint) 70%, var(--kp-muted)); }
.kp-spark-line { stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.kp-spark-area { fill: currentColor; opacity: 0.13; }

.kp-note { color: var(--kp-muted); font-size: 14px; }
.kp-loose { border: 1px solid var(--kp-border); background: var(--kp-card); border-radius: var(--kp-radius-s); padding: 4px 16px; }
.kp-loose summary { min-height: 44px; display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 500; list-style: none; }
.kp-loose summary::-webkit-details-marker { display: none; }
.kp-loose[open] summary .kp-icon { transform: rotate(90deg); }
.kp-loose p { margin: 0 0 10px; color: var(--kp-muted); font-size: 14px; }
.kp-loose ul { margin: 0 0 12px; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 4px 20px; }
.kp-loose li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px solid var(--kp-border); }
.kp-loose li span:last-child { font-weight: 600; white-space: nowrap; }
.kp-empty { margin: 8vh auto; max-width: 520px; text-align: center; padding: 32px; border-radius: var(--kp-radius); border: 1px solid var(--kp-border); background: var(--kp-card); }
.kp-empty h2 { margin: 12px 0 8px; font-size: 22px; }
.kp-empty p { margin: 0; color: var(--kp-muted); }

.kp-shell { min-height: 100%; display: flex; flex-direction: column; }
.kp-view { flex: 1; }
.kp-nav { position: sticky; top: 0; z-index: 5; display: flex; gap: 6px; padding: 10px clamp(14px, 2.4vw, 32px); max-width: 1680px; width: 100%; margin: 0 auto; }
.kp-nav-btn { min-height: 44px; padding: 0 16px; display: inline-flex; align-items: center; gap: 8px; border-radius: 999px; border: 1px solid transparent; background: none; cursor: pointer; font-weight: 500; color: var(--kp-muted); }
.kp-nav-btn:hover { color: var(--kp-text); background: var(--kp-track); }
.kp-nav-btn[aria-current="page"] { color: var(--kp-text); background: var(--kp-card-solid); border-color: var(--kp-border); box-shadow: var(--kp-shadow); }
.kp-nav-btn[aria-current="page"] .kp-icon { color: var(--kp-accent); }
.kp-nav + .kp-view .kp-wrap { padding-top: 6px; }
.kp-panel { padding: 18px; border-radius: var(--kp-radius); border: 1px solid var(--kp-border); background: var(--kp-card); backdrop-filter: var(--kp-blur); -webkit-backdrop-filter: var(--kp-blur); display: flex; flex-direction: column; gap: 14px; }
.kp-panel h2, .kp-history h3 { margin: 0; font-size: 18px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
.kp-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 18px; }
.kp-facts.wide { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
.kp-fact { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.kp-fact span { font-size: 12.5px; color: var(--kp-muted); }
.kp-fact b { font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
.kp-fact small { font-size: 12px; color: var(--kp-muted); }

.kp-pop-back { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; padding: 16px; background: rgba(4, 8, 14, 0.62); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.kp-pop { width: min(880px, 100%); max-height: min(92vh, 100%); overflow-y: auto; border-radius: calc(var(--kp-radius) + 4px); border: 1px solid var(--kp-border); background: var(--kp-card-solid); box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45); animation: kp-in 0.2s ease; }
@keyframes kp-in { from { opacity: 0; transform: translateY(12px) scale(0.985); } }
.kp-pop-body { padding: 22px; display: flex; flex-direction: column; gap: 20px; }
.kp-pop-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.kp-pop-head > div { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; }
.kp-pop-head h2 { margin: 0; font-size: 28px; font-weight: 600; letter-spacing: -0.02em; }
.kp-hero { display: flex; flex-wrap: wrap; align-items: center; gap: 20px 32px; }
.kp-ringbox { position: relative; width: 210px; flex: none; margin: 0 auto; }
.kp-ring { display: block; width: 100%; height: auto; }
.kp-ring-track { stroke: var(--kp-track); stroke-width: 14; stroke-linecap: round; }
.kp-ring-value { stroke: var(--kp-accent); stroke-width: 14; stroke-linecap: round; }
.kp-ring-dot { fill: var(--kp-card-solid); stroke: var(--kp-accent); stroke-width: 5; }
.kp-ring-target { stroke: var(--kp-warm); stroke-width: 4; stroke-linecap: round; }
.kp-ring-text { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
.kp-ring-big { font-size: 46px; font-weight: 600; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; }
.kp-ring-big small { font-size: 18px; font-weight: 500; color: var(--kp-muted); margin-left: 2px; }
.kp-ring-sub { display: inline-flex; align-items: center; gap: 4px; font-size: 13.5px; color: var(--kp-muted); }
.kp-ring-sub.on { color: var(--kp-warm); }
.kp-hero .kp-facts { flex: 1 1 280px; }
.kp-advice { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.kp-advice li { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: var(--kp-radius-s); border: 1px solid color-mix(in srgb, var(--c) 40%, transparent); background: color-mix(in srgb, var(--c) 10%, transparent); line-height: 1.4; }
.kp-advice li .kp-icon { color: var(--c); margin-top: 1px; }
.kp-advice .l0 { --c: var(--kp-l0); } .kp-advice .l1 { --c: var(--kp-l1); } .kp-advice .l2 { --c: var(--kp-l2); } .kp-advice .l3 { --c: var(--kp-l3); }
.kp-gauges { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px 22px; }
.kp-gauge-row { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; min-height: 44px; text-align: left; border: 1px solid transparent; border-radius: var(--kp-radius-s); background: none; cursor: pointer; }
.kp-gauge-row:hover { border-color: var(--kp-border); background: var(--kp-track); }
.kp-gauge-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.kp-gauge-head span { color: var(--kp-muted); font-size: 14px; }
.kp-gauge-head em { font-style: normal; font-size: 12px; }
.kp-gauge-head b { font-weight: 600; font-size: 16px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.kp-gauge-head b small { font-weight: 500; font-size: 12.5px; }
.kp-gauge-head .l1 { color: var(--kp-l1); } .kp-gauge-head .l2 { color: var(--kp-l2); } .kp-gauge-head .l3 { color: var(--kp-l3); }
.kp-gauge { position: relative; height: 16px; }
.kp-gauge-track { position: absolute; inset: 5px 0; display: flex; gap: 2px; }
.kp-gauge-track i { border-radius: 3px; min-width: 2px; opacity: 0.75; }
.kp-gauge-track .l0 { background: var(--kp-l0); } .kp-gauge-track .l1 { background: var(--kp-l1); } .kp-gauge-track .l2 { background: var(--kp-l2); } .kp-gauge-track .l3 { background: var(--kp-l3); } .kp-gauge-track .ln { background: var(--kp-track); opacity: 1; }
.kp-gauge-mark { position: absolute; top: 0; width: 6px; height: 16px; margin-left: -3px; border-radius: 3px; background: var(--kp-text); box-shadow: 0 0 0 2px var(--kp-card-solid); }
.kp-gauge-scale { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--kp-muted); }
.kp-history { display: flex; flex-direction: column; gap: 12px; }
.kp-chartbox { min-height: 232px; }
.kp-chart { display: grid; grid-template-columns: auto 1fr; gap: 6px 10px; }
.kp-chart-y { display: flex; flex-direction: column; justify-content: space-between; text-align: right; font-size: 12px; color: var(--kp-muted); font-variant-numeric: tabular-nums; }
.kp-chart-plot { height: 200px; }
.kp-chart-svg { display: block; width: 100%; height: 100%; overflow: visible; }
.kp-chart-grid { stroke: var(--kp-track); stroke-width: 1; }
.kp-chart-limit { stroke-width: 1.5; stroke-dasharray: 5 5; fill: none; }
.kp-chart-limit.l1 { stroke: var(--kp-l1); } .kp-chart-limit.l2 { stroke: var(--kp-l2); } .kp-chart-limit.l3 { stroke: var(--kp-l3); }
.kp-chart-line { stroke: var(--kp-accent); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.kp-chart-area { fill: var(--kp-accent); opacity: 0.12; }
.kp-chart-x { grid-column: 2; display: flex; justify-content: space-between; font-size: 12px; color: var(--kp-muted); }
.kp-chart-stats { display: flex; flex-wrap: wrap; gap: 6px 22px; margin-top: 10px; font-size: 14px; color: var(--kp-muted); }
.kp-chart-stats b { color: var(--kp-text); font-weight: 600; }

.kp-airgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
.kp-air { text-align: left; cursor: pointer; padding: 16px; display: flex; flex-direction: column; gap: 12px; border-radius: var(--kp-radius); border: 1px solid var(--kp-border); background: var(--kp-card); backdrop-filter: var(--kp-blur); -webkit-backdrop-filter: var(--kp-blur); box-shadow: var(--kp-shadow); }
.kp-air-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.kp-air-head .kp-name { font-size: 18px; }
.kp-air-head .kp-val { color: var(--kp-muted); font-size: 13.5px; }
.kp-air-badges { display: flex; flex-wrap: wrap; gap: 6px; }

.kp-ranks { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.kp-rank { text-align: left; cursor: pointer; padding: 14px 16px; min-height: 44px; display: flex; flex-direction: column; gap: 2px; border-radius: var(--kp-radius-s); border: 1px solid var(--kp-border); background: var(--kp-card); }
.kp-rank span { font-size: 12.5px; color: var(--kp-muted); }
.kp-rank b { font-size: 17px; font-weight: 600; }
.kp-rank em { font-style: normal; font-size: 15px; color: var(--kp-muted); font-variant-numeric: tabular-nums; }
.kp-heatscroll { overflow-x: auto; margin: 0 -6px; padding: 0 6px 4px; }
.kp-heat { display: flex; flex-direction: column; gap: 4px; min-width: 760px; }
.kp-heat-row { display: grid; grid-template-columns: 132px repeat(24, minmax(0, 1fr)); gap: 3px; align-items: center; }
.kp-heat-row > button { min-height: 34px; padding: 0 6px 0 0; border: 0; background: none; cursor: pointer; text-align: left; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kp-heat-row.head span { font-size: 11.5px; color: var(--kp-muted); }
.kp-cell { height: 34px; display: grid; place-items: center; border-radius: 6px; font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--kp-text); overflow: hidden; }
.kp-cell.none { background: repeating-linear-gradient(135deg, var(--kp-track) 0 4px, transparent 4px 8px); }
.kp-cell.ln { background: var(--kp-track); }
.kp-cell.l0 { background: color-mix(in srgb, var(--kp-l0) 26%, var(--kp-track)); }
.kp-cell.l1 { background: color-mix(in srgb, var(--kp-l1) 42%, var(--kp-track)); }
.kp-cell.l2 { background: color-mix(in srgb, var(--kp-l2) 55%, var(--kp-track)); }
.kp-cell.l3 { background: color-mix(in srgb, var(--kp-l3) 70%, var(--kp-track)); }
.kp-legend { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; color: var(--kp-muted); }
.kp-legend span { display: inline-flex; align-items: center; gap: 7px; }
.kp-legend i { width: 18px; height: 18px; }
.kp-embed { display: flex; flex-direction: column; gap: 14px; }

@media (max-width: 600px) {
  .kp-nav { position: fixed; top: auto; bottom: 0; left: 0; right: 0; z-index: 10; padding: 6px 8px calc(6px + env(safe-area-inset-bottom)); gap: 2px; background: var(--kp-card-solid); border-top: 1px solid var(--kp-border); }
  .kp-nav-btn { flex: 1; flex-direction: column; gap: 2px; padding: 6px 2px; min-height: 52px; font-size: 11.5px; border-radius: 14px; justify-content: center; }
  .kp-nav-btn[aria-current="page"] { box-shadow: none; background: var(--kp-track); }
  .kp-view { padding-bottom: 76px; }
  .kp-nav + .kp-view .kp-wrap { padding-top: 12px; }
  .kp-pop-back { padding: 0; place-items: end stretch; }
  .kp-pop { max-height: 94vh; border-radius: 26px 26px 0 0; }
  .kp-pop-body { padding: 18px 16px 28px; }
  .kp-airgrid { grid-template-columns: 1fr; }
  .kp-cell { font-size: 0; }
  .kp-th { grid-template-columns: 1fr; }
  .kp-rooms { grid-template-columns: 1fr; }
  .kp-heat { min-width: 620px; }
  .kp-heat-row { grid-template-columns: 104px repeat(24, minmax(0, 1fr)); }
}

.kp-settings { max-width: 980px; }
.kp-banner { margin: 0; padding: 12px 16px; border-radius: var(--kp-radius-s); border: 1px solid var(--kp-border); background: var(--kp-card); }
.kp-banner.bad { border-color: var(--kp-l2); color: var(--kp-l2); }
.kp-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; min-height: 48px; }
.kp-row > span { display: flex; flex-direction: column; min-width: 0; font-weight: 500; }
.kp-row > span small { font-weight: 400; font-size: 12.5px; color: var(--kp-muted); }
.kp-row .kp-chips { margin-right: 0; }
.kp-input { min-height: 44px; max-width: 100%; padding: 0 12px; border-radius: 12px; border: 1px solid var(--kp-border); background: var(--kp-card-solid); color: var(--kp-text); font: inherit; }
.kp-input.num { width: 86px; text-align: right; font-variant-numeric: tabular-nums; }
.kp-input.changed { border-color: var(--kp-accent); }
.kp-input:disabled, .kp-switch:disabled, .kp-swatch:disabled, .kp-iconbtn:disabled { opacity: 0.5; cursor: not-allowed; }
select.kp-input { max-width: min(360px, 100%); }
.kp-switch { appearance: none; -webkit-appearance: none; flex: none; width: 52px; height: 30px; margin: 7px 0; border-radius: 999px; background: var(--kp-track); border: 1px solid var(--kp-border); position: relative; cursor: pointer; transition: background 0.15s; }
.kp-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: var(--kp-muted); transition: transform 0.15s, background 0.15s; }
.kp-switch:checked { background: color-mix(in srgb, var(--kp-accent) 45%, var(--kp-card-solid)); border-color: var(--kp-accent); }
.kp-switch:checked::after { transform: translateX(22px); background: var(--kp-text); }
.kp-swatches { display: flex; flex-wrap: wrap; gap: 6px; }
.kp-swatch { width: 44px; height: 44px; border-radius: 50%; border: 3px solid var(--kp-card-solid); cursor: pointer; box-shadow: 0 0 0 1px var(--kp-border); }
.kp-swatch[aria-pressed="true"] { box-shadow: 0 0 0 3px var(--kp-text); }
.kp-chip.small { min-height: 44px; padding: 0 12px; font-size: 13.5px; }
.kp-iconbtn.small { font-size: 18px; line-height: 1; }
.kp-th { display: grid; grid-template-columns: minmax(150px, 1fr) auto 124px; align-items: end; gap: 10px 16px; padding: 10px 0; border-top: 1px solid var(--kp-border); }
.kp-th-name { align-self: center; font-weight: 500; display: flex; flex-direction: column; }
.kp-th-name small { font-weight: 400; font-size: 12.5px; color: var(--kp-muted); }
.kp-th-fields { display: flex; flex-wrap: wrap; gap: 8px 12px; }
.kp-th-fields label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--kp-muted); }
.kp-rooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 12px; }
.kp-roomrow { padding: 12px 14px; border-radius: var(--kp-radius-s); border: 1px solid var(--kp-border); display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.kp-roomrow-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.kp-roomrow-head b { font-size: 17px; font-weight: 600; }
.kp-roomrow-ctl { display: flex; gap: 6px; }
.kp-details summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; color: var(--kp-muted); font-weight: 500; }

@media (min-width: 1280px) {
  .kp-side { display: flex; flex-direction: column; gap: 6px; position: sticky; top: 16px; width: 232px; flex: none; padding: 14px; border-radius: var(--kp-radius); border: 1px solid var(--kp-border); background: var(--kp-card); backdrop-filter: var(--kp-blur); -webkit-backdrop-filter: var(--kp-blur); }
  .kp-side h2 { margin: 2px 8px 6px; font-size: 13px; font-weight: 600; color: var(--kp-muted); text-transform: uppercase; letter-spacing: 0.08em; }
  .kp-side button { min-height: 44px; display: flex; align-items: center; gap: 10px; padding: 0 10px; border: 0; background: none; border-radius: 12px; cursor: pointer; text-align: left; font-weight: 500; }
  .kp-side button:hover { background: var(--kp-track); }
  .kp-side button span:first-of-type { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kp-side .cnt { color: var(--kp-muted); font-size: 13px; }
  .kp-side .l0 { color: var(--kp-l0); } .kp-side .l1 { color: var(--kp-l1); } .kp-side .l2 { color: var(--kp-l2); } .kp-side .l3 { color: var(--kp-l3); } .kp-side .ln { color: var(--kp-ln); }
}
@media (max-width: 600px) {
  .kp-wrap { padding: 12px 12px 40px; gap: 14px; }
  .kp-grid { grid-template-columns: 1fr; gap: 10px; }
  .kp-stats { width: 100%; gap: 8px; }
  .kp-stat { flex: 1 1 calc(50% - 4px); min-width: 0; padding: 6px 12px 6px 8px; }
  .kp-stat:last-child { flex-basis: 100%; }
  .kp-stat-value { font-size: 15px; }
  .kp-chips { flex-wrap: nowrap; overflow-x: auto; margin: 0 -12px; padding: 2px 12px; scrollbar-width: none; width: calc(100% + 24px); }
  .kp-chip { flex: none; }
  .kp-tile { min-height: 0; padding-top: 14px; }
  .kp-big { font-size: 42px; }
}
@media (prefers-reduced-motion: reduce) {
  .kp * { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
}

/* Lovelace-Karte und ihr Dialog: kein eigener Seitenhintergrund, Höhe nach Inhalt */
.kp.card, .kp.float { height: auto; overflow: visible; background: none; }
.kp.card { padding: 16px; }
.kp-card-title { margin: 0 0 12px; font-size: 20px; font-weight: 600; letter-spacing: -0.01em; }
.kp-pop-inline .kp-pop-body { padding: 0; }
.kp.card .kp-grid { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
`;

/** Zusatz für Karte und Dialog-Träger: der Host nimmt nicht die Fensterhöhe ein. */
export const HOST_AUTO = ":host { height: auto; }";
