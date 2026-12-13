// Zugriff auf die Dev-Instanz: Anmeldung mit Wegwerf-Zugangsdaten und eine kleine Websocket-Verbindung.
export const URL_BASE = process.env.HA_URL || "http://localhost:8123";
export const USER = { name: "Dev", username: "dev", password: "klimapanel-dev" };
const CLIENT = `${URL_BASE}/`;

const json = async (res) => { const t = await res.text(); try { return JSON.parse(t); } catch { return t; } };
export async function post(path, body, token) {
  const res = await fetch(URL_BASE + path, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return { ok: res.ok, status: res.status, data: await json(res) };
}
async function token(code) {
  const res = await fetch(URL_BASE + "/auth/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: CLIENT }) });
  if (!res.ok) throw new Error(`Token: ${res.status} ${await res.text()}`);
  return res.json();
}

export async function waitForHa(seconds = 180) {
  for (let i = 0; i < seconds; i++) {
    try { if ((await fetch(URL_BASE + "/auth/providers")).ok) return; } catch { /* startet noch */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Home Assistant antwortet nicht unter ${URL_BASE}`);
}

/** Meldet an (und richtet eine frische Instanz ein). Gibt { access_token, refresh_token, … } zurück. */
export async function login() {
  // Nach dem Einrichten gibt es /api/onboarding nicht mehr (404): dann wird normal angemeldet.
  const res = await fetch(URL_BASE + "/api/onboarding");
  const steps = res.ok ? await res.json() : [];
  if (steps.find((s) => s.step === "user" && !s.done)) {
    const r = await post("/api/onboarding/users", { client_id: CLIENT, language: "de", ...USER });
    if (!r.ok) throw new Error(`Onboarding: ${r.status} ${JSON.stringify(r.data)}`);
    const tok = await token(r.data.auth_code);
    await post("/api/onboarding/core_config", {}, tok.access_token);
    await post("/api/onboarding/analytics", {}, tok.access_token);
    await post("/api/onboarding/integration", { client_id: CLIENT, redirect_uri: CLIENT }, tok.access_token);
    return tok;
  }
  const flow = await post("/auth/login_flow", { client_id: CLIENT, handler: ["homeassistant", null], redirect_uri: CLIENT });
  const done = await post(`/auth/login_flow/${flow.data.flow_id}`, { username: USER.username, password: USER.password, client_id: CLIENT });
  if (done.data.type !== "create_entry") throw new Error(`Anmeldung fehlgeschlagen: ${JSON.stringify(done.data)}`);
  return token(done.data.result);
}

/** Was das Frontend in localStorage erwartet, um angemeldet zu sein. */
export const hassTokens = (tok) => ({ ...tok, hassUrl: URL_BASE, clientId: CLIENT, expires: Date.now() + tok.expires_in * 1000 });

export async function connect(accessToken) {
  const ws = new WebSocket(URL_BASE.replace(/^http/, "ws") + "/api/websocket");
  const pending = new Map();
  let id = 0;
  await new Promise((resolve, reject) => {
    ws.onerror = () => reject(new Error("Websocket-Fehler"));
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === "auth_required") ws.send(JSON.stringify({ type: "auth", access_token: accessToken }));
      else if (msg.type === "auth_ok") resolve();
      else if (msg.type === "auth_invalid") reject(new Error("Token ungültig"));
      else if (msg.type === "result" && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        msg.success ? p.resolve(msg.result) : p.reject(Object.assign(new Error(msg.error?.message || "Fehler"), { code: msg.error?.code }));
      }
    };
  });
  return {
    call: (msg) => new Promise((resolve, reject) => { pending.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, ...msg })); }),
    close: () => ws.close(),
  };
}
