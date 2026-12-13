import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { LIB } from "./fake.mjs";

const { LANGS, t, plural, setLanguage } = await import(LIB + "i18n.js");

test("Deutsch und Englisch haben dieselben Schlüssel, keiner ist leer", () => {
  assert.deepEqual(Object.keys(LANGS.en).sort(), Object.keys(LANGS.de).sort());
  for (const [lang, dict] of Object.entries(LANGS)) for (const [k, v] of Object.entries(dict)) assert.ok(typeof v === "string" && v.trim(), `${lang}.${k}`);
});

test("Schweizer Rechtschreibung: kein Eszett in den deutschen Texten", () => {
  for (const [k, v] of Object.entries(LANGS.de)) assert.ok(!v.includes("ß"), k);
});

test("jeder im Code benutzte feste Schlüssel existiert", () => {
  const dir = new URL(LIB);
  const files = [...readdirSync(dir).filter((f) => f.endsWith(".js")).map((f) => new URL(f, dir)), new URL("../klimapanel.js", dir)];
  const used = new Set();
  for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/\b(?:t|plural)\("([a-z0-9_]+)"/g)) used.add(m[0].startsWith("plural") ? `${m[1]}_one` : m[1]);
  assert.ok(used.size > 20);
  for (const k of used) assert.ok(k in LANGS.de, `fehlt: ${k}`);
});

test("Sprache folgt Home Assistant, Option gewinnt; Platzhalter und Mehrzahl", () => {
  assert.equal(setLanguage("auto", { locale: { language: "de-CH" } }), "de");
  assert.equal(setLanguage("auto", { locale: { language: "fr" } }), "en");
  assert.equal(setLanguage("en", { locale: { language: "de" } }), "en");
  assert.equal(plural("action", 3), "3 rooms need attention");
  assert.equal(setLanguage(undefined, {}), "de");
  assert.equal(plural("action", 1), "1 Raum mit Handlungsbedarf");
  assert.equal(t("target", { v: "21,5°" }), "Soll 21,5°");
  assert.equal(t("gibt_es_nicht"), "gibt_es_nicht");
});
