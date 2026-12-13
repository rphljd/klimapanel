// Was alle Ansichten teilen: Kopfzeile, Navigation, Zeit- und Wertformat.
import { h, formatNumber } from "./util.js";
import { icon } from "./icons.js";
import { t, language } from "./i18n.js";
import { UNITS, DIGITS } from "./model.js";

export const TABS = [
  { id: "house", icon: "home", label: "tab_house" },
  { id: "compare", icon: "layers", label: "tab_compare" },
  { id: "air", icon: "wind", label: "tab_air" },
  { id: "settings", icon: "sliders", label: "tab_settings" },
];

/** Titelzeile einer Ansicht; im schmalen Layout mit dem Knopf für Home Assistants Seitenleiste. */
export function pageHead(ctx, title, ...right) {
  return h("div", { class: "kp-head" },
    h("div", { class: "kp-title" },
      ctx.narrow() ? h("button", { class: "kp-iconbtn", type: "button", "aria-label": t("menu"), onclick: () => ctx.toggleMenu() }, icon("menu", 20)) : null,
      h("h1", {}, title)),
    right);
}

export function renderNav(current, onPick) {
  return h("nav", { class: "kp-nav", "aria-label": t("nav") }, TABS.map((tab) =>
    h("button", { type: "button", class: "kp-nav-btn", "data-tab": tab.id, "aria-current": tab.id === current ? "page" : null, onclick: () => onPick(tab.id) },
      icon(tab.icon, 20), h("span", {}, t(tab.label)))));
}

/** "21,4 °C", "1.520 ppm", "–" */
export function valueText(hass, kind, v, digits = DIGITS[kind]) {
  if (typeof v !== "number" || !Number.isFinite(v)) return "–";
  return `${formatNumber(hass, v, digits)}${UNITS[kind] ? " " + UNITS[kind] : ""}`;
}

export function timeLabel(ms, hours) {
  const opts = hours <= 48 ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "numeric" };
  try { return new Intl.DateTimeFormat(language(), opts).format(new Date(ms)); } catch { return ""; }
}

export function chips(items, current, onPick, attr = "data-pick") {
  return h("div", { class: "kp-chips", role: "group" }, items.map(([id, label]) =>
    h("button", { class: "kp-chip", type: "button", "aria-pressed": String(id === current), [attr]: id, onclick: () => onPick(id) }, label)));
}
