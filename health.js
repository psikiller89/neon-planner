"use strict";
const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const { shell, safeStorage } = require("electron");

const AUTH_URL = process.env.NEON_OAUTH_AUTH || "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = process.env.NEON_OAUTH_TOKEN || "https://oauth2.googleapis.com/token";
const API = process.env.NEON_HEALTH_API || "https://health.googleapis.com/v4/users/me/dataTypes";
const SCOPES = ["activity_and_fitness", "nutrition"].map(s => `https://www.googleapis.com/auth/googlehealth.${s}.readonly`);
const ROLLUPS = { "total-calories": "totalCalories", "nutrition-log": "nutritionLog", "steps": "steps", "active-minutes": "activeMinutes" };

const b64url = buf => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const civil = d => ({ date: { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() } });
const dateKey = c => c?.date ? `${c.date.year}-${pad(c.date.month)}-${pad(c.date.day)}` : null;

class GoogleHealth {
  constructor(file) { this.file = file; this.store = this.read(); }
  read() {
    try {
      const raw = fs.readFileSync(this.file);
      const txt = raw.subarray(0, 4).toString() === "enc:" ? safeStorage.decryptString(raw.subarray(4)) : raw.toString("utf8");
      return JSON.parse(txt);
    } catch { return {}; }
  }
  write() {
    const txt = JSON.stringify(this.store);
    const buf = safeStorage.isEncryptionAvailable() ? Buffer.concat([Buffer.from("enc:"), safeStorage.encryptString(txt)]) : Buffer.from(txt);
    fs.writeFileSync(this.file, buf, { mode: 0o600 });
  }
  status() { return { connected: !!this.store.refresh, clientId: this.store.clientId || "", hasSecret: !!this.store.clientSecret }; }

  connect(clientId, clientSecret) {
    clientId = (clientId || this.store.clientId || "").trim(); clientSecret = (clientSecret || this.store.clientSecret || "").trim();
    if (!clientId || !clientSecret) return Promise.reject(new Error("Enter your Client ID and Client secret first."));
    const verifier = b64url(crypto.randomBytes(32)), state = b64url(crypto.randomBytes(16));
    const challenge = b64url(crypto.createHash("sha256").update(verifier).digest());
    return new Promise((resolve, reject) => {
      let redirect = "", done = false;
      const finish = (err, val) => { if (done) return; done = true; clearTimeout(timer); server.close(); err ? reject(err) : resolve(val); };
      const server = http.createServer(async (req, res) => {
        const u = new URL(req.url, redirect);
        if (u.pathname !== "/") { res.writeHead(404); return res.end(); }
        const page = msg => { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(`<!doctype html><body style="background:#120826;color:#eae6ff;font:20px sans-serif;text-align:center;padding-top:80px"><h1 style="color:#ff2e97">Neon Planner</h1><p>${msg}</p></body>`); };
        if (u.searchParams.get("state") !== state) { page("Sign-in didn't match. Try again from Neon Planner."); return finish(new Error("Sign-in state mismatch.")); }
        if (u.searchParams.get("error")) { page("Google Health wasn't connected. You can close this tab."); return finish(new Error(`Google said: ${u.searchParams.get("error")}`)); }
        try {
          const tok = await this.tokenRequest({ grant_type: "authorization_code", code: u.searchParams.get("code"), code_verifier: verifier, redirect_uri: redirect, client_id: clientId, client_secret: clientSecret });
          if (!tok.refresh_token) throw new Error("Google didn't return a refresh token. Remove Neon Planner from your Google Account's third-party access and connect again.");
          Object.assign(this.store, { clientId, clientSecret, refresh: tok.refresh_token, access: tok.access_token, expires: Date.now() + (tok.expires_in - 60) * 1000, scope: tok.scope || "" });
          this.write(); page("Google Health is connected. You can close this tab and go back to Neon Planner."); finish(null, this.status());
        } catch (e) { page("Connecting failed. Check the Client ID and secret in Neon Planner."); finish(e); }
      });
      const timer = setTimeout(() => finish(new Error("Sign-in timed out. Try again.")), 5 * 60000);
      server.listen(0, "127.0.0.1", () => {
        redirect = `http://127.0.0.1:${server.address().port}`;
        const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: "code", scope: SCOPES.join(" "), code_challenge: challenge, code_challenge_method: "S256", state, access_type: "offline", prompt: "consent" });
        shell.openExternal(`${AUTH_URL}?${q}`);
      });
    });
  }
  disconnect() {
    const t = this.store.refresh;
    if (t) fetch(`${TOKEN_URL.replace(/\/token$/, "/revoke")}?token=${encodeURIComponent(t)}`, { method: "POST" }).catch(() => {});
    delete this.store.refresh; delete this.store.access; delete this.store.expires; this.write(); return this.status();
  }
  async tokenRequest(params) {
    const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_description || j.error || `Token request failed (${r.status})`); e.code = j.error; throw e; }
    return j;
  }
  async token() {
    if (!this.store.refresh) throw new Error("Google Health isn't connected.");
    if (this.store.access && Date.now() < this.store.expires) return this.store.access;
    try {
      const tok = await this.tokenRequest({ grant_type: "refresh_token", refresh_token: this.store.refresh, client_id: this.store.clientId, client_secret: this.store.clientSecret });
      Object.assign(this.store, { access: tok.access_token, expires: Date.now() + (tok.expires_in - 60) * 1000 }); this.write();
      return tok.access_token;
    } catch (e) {
      if (e.code === "invalid_grant") { this.disconnect(); throw new Error("Google Health access expired. Connect again in Settings."); }
      throw e;
    }
  }
  async call(path, body) {
    const r = await fetch(`${API}/${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${await this.token()}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || `Google Health error ${r.status}`);
    return j;
  }
  async rollup(type, start, end) {
    const out = []; let pageToken;
    do {
      const j = await this.call(`${type}/dataPoints:dailyRollUp`, { range: { start: civil(start), end: civil(end) }, windowSizeDays: 1, pageSize: 14, ...(pageToken ? { pageToken } : {}) });
      out.push(...(j.rollupDataPoints || [])); pageToken = j.nextPageToken;
    } while (pageToken);
    return out;
  }
  async exercises(start, end) {
    const out = []; let pageToken;
    const filter = `exercise.interval.civil_start_time >= "${ymd(start)}" AND exercise.interval.civil_start_time < "${ymd(end)}"`;
    do {
      const q = new URLSearchParams({ filter, pageSize: "25", ...(pageToken ? { pageToken } : {}) });
      const j = await this.call(`exercise/dataPoints?${q}`);
      out.push(...(j.dataPoints || [])); pageToken = j.nextPageToken;
    } while (pageToken);
    return out;
  }
  /* Daily totals for the last `days` days (today included) and the exercises logged on them. */
  async sync(days = 14) {
    const end = new Date(); end.setHours(0, 0, 0, 0); end.setDate(end.getDate() + 1);
    const start = new Date(end); start.setDate(start.getDate() - Math.min(days, 14));
    const result = { days: {}, exercises: {}, errors: [], syncedAt: Date.now() };
    const day = k => (result.days[k] ??= {});
    await Promise.all(Object.entries(ROLLUPS).map(async ([type, field]) => {
      try {
        for (const p of await this.rollup(type, start, end)) {
          const k = dateKey(p.civilStartTime), v = p[field]; if (!k || !v) continue;
          if (field === "totalCalories") day(k).kcalOut = Math.round(v.kcalSum || 0);
          if (field === "nutritionLog") day(k).kcalIn = Math.round(v.energy?.kcalSum || 0);
          if (field === "steps") day(k).steps = Number(v.countSum || 0);
          if (field === "activeMinutes") day(k).activeMin = (v.activeMinutesRollupByActivityLevel || []).reduce((a, x) => a + Number(x.activeMinutesSum || 0), 0);
        }
      } catch (e) { result.errors.push(`${type}: ${e.message}`); }
    }));
    try {
      for (const p of await this.exercises(start, end)) {
        const x = p.exercise; if (!x) continue;
        const iv = x.interval || {}, k = dateKey(iv.civilStartTime) || ymd(new Date(iv.startTime)); if (!k) continue;
        const t = iv.civilStartTime?.time || {}, secs = parseFloat(x.activeDuration) || (Date.parse(iv.endTime) - Date.parse(iv.startTime)) / 1000 || 0;
        (result.exercises[k] ??= []).push({ id: p.name || `${k}-${t.hours}-${t.minutes}`, type: x.exerciseType || "OTHER", name: x.displayName || "", time: `${pad(t.hours || 0)}:${pad(t.minutes || 0)}`, minutes: Math.round(secs / 60), kcal: x.metricsSummary?.caloriesKcal != null ? Math.round(x.metricsSummary.caloriesKcal) : null });
      }
      for (const l of Object.values(result.exercises)) l.sort((a, b) => a.time.localeCompare(b.time));
    } catch (e) { result.errors.push(`exercise: ${e.message}`); }
    if (result.errors.length === Object.keys(ROLLUPS).length + 1) throw new Error(result.errors[0].replace(/^[\w-]+: /, ""));
    return result;
  }
}
module.exports = { GoogleHealth };
