// Eigene Linien-Icons (24er-Raster, Pfade im Stil von Feather, MIT). Keine Abhängigkeit zu ha-icon,
// damit Panel, Karte und Tests ohne Home Assistants Icon-Lader auskommen.
import { h } from "./util.js";

const P = {
  thermometer: ["M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"],
  droplet: ["M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"],
  wind: ["M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"],
  check: ["M20 6L9 17l-5-5"],
  "check-circle": ["M22 11.08V12a10 10 0 1 1-5.93-9.14", "M22 4L12 14.01l-3-3"],
  "alert-circle": ["M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", "M12 8v4", "M12 16h.01"],
  "alert-triangle": ["M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z", "M12 9v4", "M12 17h.01"],
  "alert-octagon": ["M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86L7.86 2z", "M12 8v4", "M12 16h.01"],
  "minus-circle": ["M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", "M8 12h8"],
  menu: ["M3 12h18", "M3 6h18", "M3 18h18"],
  home: ["M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M9 22V12h6v10"],
  cloud: ["M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"],
  snow: ["M12 2v20", "M4.93 6l14.14 12", "M19.07 6L4.93 18"],
  flame: ["M12 3c2 3 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 .5-3-.5-5.5 1-8.5z"],
  window: ["M4 3h16v18H4z", "M12 3v18", "M4 12h16"],
  layers: ["M12 2L2 7l10 5 10-5-10-5z", "M2 17l10 5 10-5", "M2 12l10 5 10-5"],
  sort: ["M11 5h10", "M11 9h7", "M11 13h4", "M3 17l3 3 3-3", "M6 18V4"],
  x: ["M18 6L6 18", "M6 6l12 12"],
  sliders: ["M4 21v-7", "M4 10V3", "M12 21v-9", "M12 8V3", "M20 21v-5", "M20 12V3", "M1 14h6", "M9 8h6", "M17 16h6"],
  chevron: ["M9 18l6-6-6-6"],
};

/** Ein Icon als SVG. Dekorativ (aria-hidden); die Aussage steht immer zusätzlich als Text daneben. */
export function icon(name, size = 18) {
  return h("svg", { class: "kp-icon", viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
    (P[name] || P["minus-circle"]).map((d) => h("path", { d })));
}

/** Das Icon einer Bewertungsstufe: jede Stufe hat eine eigene Form, nicht nur eine eigene Farbe. */
export const LEVEL_ICONS = ["check-circle", "alert-circle", "alert-triangle", "alert-octagon"];
