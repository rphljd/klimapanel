// Ein kleiner Ersatz für das hass-Objekt von Home Assistant, genug für die Logik von KlimaPanel.
export const LIB = new URL("../custom_components/klimapanel/frontend/lib/", import.meta.url).href;

/** fakeHass({ states: { "sensor.x": { state, attributes } }, areas, floors, devices, entities }) */
export function fakeHass({ states = {}, areas = {}, floors = {}, devices = {}, entities = {}, unit = "°C", updated = new Date().toISOString() } = {}) {
  const st = {};
  for (const [id, v] of Object.entries(states)) {
    const s = typeof v === "string" ? { state: v, attributes: {} } : { attributes: {}, ...v };
    st[id] = { entity_id: id, last_updated: updated, ...s, attributes: { friendly_name: id.split(".")[1].replace(/_/g, " "), ...s.attributes } };
  }
  const reg = Object.fromEntries(Object.entries(entities).map(([id, e]) => [id, { entity_id: id, ...e }]));
  const withId = (o, key) => Object.fromEntries(Object.entries(o).map(([id, v]) => [id, { [key]: id, ...v }]));
  return {
    states: st, areas: withId(areas, "area_id"), floors: withId(floors, "floor_id"), devices, entities: reg,
    language: "de", locale: { language: "de", number_format: "language" },
    config: { unit_system: { temperature: unit } },
  };
}

export const temp = (v, unit = "°C") => ({ state: String(v), attributes: { device_class: "temperature", unit_of_measurement: unit } });
export const hum = (v) => ({ state: String(v), attributes: { device_class: "humidity", unit_of_measurement: "%" } });
export const co2 = (v) => ({ state: String(v), attributes: { device_class: "carbon_dioxide", unit_of_measurement: "ppm" } });
