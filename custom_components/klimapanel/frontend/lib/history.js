// Verlauf aus Home Assistant: Statistik (5-Minuten-Werte, sonst Stundenwerte), sonst der rohe Verlauf.
// Parser und Downsampling sind rein; nur fetchSeries spricht mit dem Websocket.

const ms = (v) => (typeof v === "number" ? (v < 1e11 ? v * 1000 : v) : Date.parse(v));

/** Antwort von recorder/statistics_during_period → { id: [{ t, v }] } */
export function parseStatistics(result) {
  const out = {};
  for (const [id, rows] of Object.entries(result || {})) {
    out[id] = (rows || []).map((r) => ({ t: ms(r.start), v: typeof r.mean === "number" ? r.mean : null })).filter((p) => Number.isFinite(p.t));
  }
  return out;
}

/** Antwort von history/history_during_period (kompakt: s, lu; oder lang: state, last_updated) → { id: [{ t, v }] } */
export function parseHistory(result) {
  const out = {};
  for (const [id, rows] of Object.entries(result || {})) {
    out[id] = (rows || []).map((r) => {
      const v = Number(r.s ?? r.state);
      return { t: ms(r.lu ?? r.lc ?? r.last_updated ?? r.last_changed), v: Number.isFinite(v) && String(r.s ?? r.state).trim() !== "" ? v : null };
    }).filter((p) => Number.isFinite(p.t));
  }
  return out;
}

/** Fasst auf höchstens `n` Punkte zusammen (Mittel pro Zeitfenster). Fenster ohne Werte bleiben Lücken. */
export function downsample(points, n) {
  if (!points || points.length <= n) return points || [];
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const step = (t1 - t0) / n || 1;
  const buckets = Array.from({ length: n }, () => ({ sum: 0, count: 0 }));
  for (const p of points) {
    if (typeof p.v !== "number" || !Number.isFinite(p.v)) continue;
    const b = buckets[Math.min(n - 1, Math.floor((p.t - t0) / step))];
    b.sum += p.v;
    b.count++;
  }
  return buckets.map((b, i) => ({ t: t0 + (i + 0.5) * step, v: b.count ? b.sum / b.count : null }));
}

/**
 * Feste Zeitfenster von `start` bis `end`: `n` Werte (Mittel pro Fenster, null ohne Daten). Für die Heatmap,
 * in der alle Räume dieselben Spalten brauchen.
 */
export function bucketize(points, start, end, n) {
  const step = (end - start) / n;
  const b = Array.from({ length: n }, () => ({ sum: 0, count: 0 }));
  for (const p of points || []) {
    if (typeof p.v !== "number" || !Number.isFinite(p.v) || p.t < start || p.t > end) continue;
    const x = b[Math.min(n - 1, Math.floor((p.t - start) / step))];
    x.sum += p.v;
    x.count++;
  }
  return b.map((x, i) => ({ t: start + i * step, v: x.count ? x.sum / x.count : null }));
}

const count = (series) => (series || []).filter((p) => p.v !== null).length;

/** Zeitspanne, die eine Reihe abdeckt (ms). */
export const coverage = (series) => (count(series) < 2 ? 0 : series[series.length - 1].t - series[0].t);

/**
 * Fügt eine grobe und eine feine Reihe zusammen: die feine gilt, wo es sie gibt, davor füllt die grobe auf.
 * So zeigt ein Sensor, dessen 5-Minuten-Werte erst seit kurzem laufen, trotzdem den ganzen Zeitraum.
 */
export function mergeSeries(coarse, fine) {
  if (count(fine) < 1) return coarse || [];
  if (count(coarse) < 1) return fine;
  const from = fine[0].t;
  return [...coarse.filter((p) => p.t < from), ...fine];
}

/**
 * Verlauf mehrerer Entitäten über die letzten `hours` Stunden, auf höchstens `points` Werte verdichtet.
 * Bis 48 h: 5-Minuten-Statistik; deckt sie weniger als 80 % des Zeitraums ab, füllt die Stundenstatistik
 * auf. Ein Sensor ohne Statistik (kein state_class) kommt aus dem Verlauf des Recorders.
 */
export async function fetchSeries(hass, ids, hours = 24, points = 48) {
  const out = {};
  ids = [...new Set(ids)];
  if (!ids.length) return out;
  const end = new Date();
  const start = new Date(end.getTime() - hours * 3600e3);
  const window = hours * 3600e3;
  const stats = async (statistic_ids, period) => {
    try {
      return parseStatistics(await hass.callWS({
        type: "recorder/statistics_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
        statistic_ids, period, types: ["mean"], units: { temperature: "°C", pressure: "hPa" },
      }));
    } catch {
      return {}; // ohne Recorder gibt es keinen Verlauf
    }
  };
  const raw = {};
  if (hours <= 48) Object.assign(raw, await stats(ids, "5minute"));
  const thin = ids.filter((id) => coverage(raw[id]) < window * 0.8);
  if (thin.length) {
    const hourly = await stats(thin, "hour");
    for (const id of thin) raw[id] = mergeSeries(hourly[id], raw[id]);
  }
  const missing = ids.filter((id) => count(raw[id]) < 2);
  if (missing.length) {
    try {
      const hist = parseHistory(await hass.callWS({
        type: "history/history_during_period", start_time: start.toISOString(), end_time: end.toISOString(),
        entity_ids: missing, minimal_response: true, no_attributes: true, significant_changes_only: false,
      }));
      for (const id of missing) if (count(hist[id]) >= 2) raw[id] = hist[id];
    } catch { /* dito */ }
  }
  for (const id of ids) if (count(raw[id]) >= 2) out[id] = downsample(raw[id], points);
  return out;
}
