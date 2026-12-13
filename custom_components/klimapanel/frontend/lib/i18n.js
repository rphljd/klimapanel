// Texte. Die Sprache folgt Home Assistant (oder der Option der Integration); Deutsch ist der Standard.
import de from "./lang/de.js";
import en from "./lang/en.js";

export const LANGS = { de, en };
let current = de;
let code = "de";

/** Wählt die Sprache: "auto" folgt hass (alles ausser Deutsch wird Englisch). */
export function setLanguage(option, hass) {
  const wanted = option && option !== "auto" ? option : hass?.locale?.language || hass?.language || "de";
  code = String(wanted).toLowerCase().startsWith("de") ? "de" : "en";
  current = LANGS[code];
  return code;
}
export const language = () => code;

/** t("action_many", { n: 3 }) */
export function t(key, vars) {
  let s = current[key] ?? de[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}

/** Einzahl/Mehrzahl: plural("rooms", 3) nimmt rooms_one oder rooms_many. */
export const plural = (key, n) => t(n === 1 ? `${key}_one` : `${key}_many`, { n });
