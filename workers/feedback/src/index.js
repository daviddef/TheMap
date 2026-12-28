/* RECORD ATLAS FEEDBACK: "was this what you wanted?" on the Ask box, and nothing else.

   WHAT IS KEPT. One small object per press, in R2 bucket FB, under fb/<YYYY-MM-DD>/<time>-<random>.json:
     { t, ok, intent, q, note }
   `ok` true  = «Yes»: kept with the kind of question (intent) only, never the words.
   `ok` false = «No»: also the question the visitor typed (q, at most 300 characters) and an optional note (at most 300), sent only
                because the visitor pressed Send under a line that says exactly that.
   NEVER KEPT: the address, the browser, a cookie, an account, the time of day beyond the second. The address is used for the rate limit
   (6 a minute) through Cloudflare's own limiter and is not written anywhere.
   PERSONAL DETAILS. An email address, a link or a long run of digits makes the Worker refuse the send (400) rather than store it.

   REQUESTS. The «Something you'd like to see, or a problem?» box (site/public/js/request-box.js) posts { kind: "request", text, page }:
     { t, kind: "request", text, page }  kept under rq/<YYYY-MM-DD>/<time>-<random>.json, in the same bucket.
     text is at most 600 characters; page is the path of the page it was sent from ("/read/", never a query or a #fragment, so never a story
     typed into a link). The same things are NEVER kept (address, browser, cookie, account), and the same refusal applies to an email
     address, a link or a long run of digits. There is no reply address on purpose: a request is anonymous.
   PUBLIC. David chose (18 Dec 2026) that requests are shown to everyone, anonymously: GET /v1/requests (no key) lists the last 90 days, newest first,
     as { id, t, text, page, status }, cached for a minute, and the site shows it at /requests/. The box says so before anyone sends. The words go out
     exactly as kept: no name, address or browser is ever stored, so none can be shown. A safety valve: POST /v1/moderate (X-Stats-Key) can hide a request
     or set its status (open | planned | done) without changing what was sent: the change is a separate small object under rqm/<id>.json.

   READ. GET /v1/summary with header X-Stats-Key = the secret STATS_KEY (wrangler secret put STATS_KEY). With no secret set the route does
   not exist. It lists the last N days (default 7, at most 31): totals by kind of question, and the «No» questions, newest first. */

const MAX_BODY = 2048;
const INTENT_RE = /^[a-z][a-z-]{0,23}$/;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function sha256Hex(s) { return hex(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

const allowed = env => String(env.ALLOW_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
function corsFor(request, env) {
  const o = request.headers.get("Origin");
  if (!o) return { ok: true, headers: {} };
  if (!allowed(env).includes(o)) return { ok: false, headers: {} };
  return { ok: true, headers: { "Access-Control-Allow-Origin": o, "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Stats-Key", "Access-Control-Max-Age": "600" } };
}
const json = (obj, status, extra) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });

/* what must never be stored: an email address, a link, a run of seven or more digits (a phone, an id, a card) */
export function personal(text) {
  const t = String(text || "");
  /* a year range («1784-1912»), a date («12.03.1880», «1880-03-12», «12/3/1880») is the question, not a phone number: they are taken out before the digits are counted */
  const digits = t.replace(/\b\d{4}\s*[-\u2013\u2014]\s*\d{4}\b/g, " ").replace(/\b\d{1,2}\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{2,4}\b/g, " ").replace(/\b\d{4}\s*-\s*\d{1,2}\s*-\s*\d{1,2}\b/g, " ");
  return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(t) || /https?:\/\/|www\./i.test(t) || /\d[\d\s().-]{6,}\d/.test(digits);
}
const clean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

export async function record(env, body, now = new Date()) {
  if (!body || typeof body !== "object") return { status: 400, error: "not a feedback message" };
  if (typeof body.ok !== "boolean") return { status: 400, error: "ok must be true or false" };
  const intent = String(body.intent || "other");
  if (!INTENT_RE.test(intent)) return { status: 400, error: "unknown kind of question" };
  const item = { t: now.toISOString().slice(0, 19) + "Z", ok: body.ok, intent };
  if (!body.ok) {
    item.q = clean(body.q, 300); item.note = clean(body.note, 300);
    if (!item.q) return { status: 400, error: "a No needs the question" };
    if (personal(item.q) || personal(item.note)) return { status: 400, error: "please leave out email addresses, links and phone or id numbers" };
  }
  const rand = hex(crypto.getRandomValues(new Uint8Array(4)));
  await env.FB.put(`fb/${item.t.slice(0, 10)}/${item.t.slice(11, 19).replace(/:/g, "")}-${rand}.json`, JSON.stringify(item), { httpMetadata: { contentType: "application/json" } });
  return { status: 200 };
}

/* a request: a sentence or two of what a visitor would like to see, or what is wrong. Anonymous; see REQUESTS above. */
export async function recordRequest(env, body, now = new Date()) {
  const text = clean(body && body.text, 600);
  if (text.length < 3) return { status: 400, error: "please write a few words" };
  if (personal(text)) return { status: 400, error: "please leave out email addresses, links and phone or id numbers" };
  const page = /^\/[A-Za-z0-9\-_\/]{0,78}$/.test(String((body && body.page) || "")) ? String(body.page) : "";
  const item = { t: now.toISOString().slice(0, 19) + "Z", kind: "request", text, page };
  const rand = hex(crypto.getRandomValues(new Uint8Array(4)));
  await env.FB.put(`rq/${item.t.slice(0, 10)}/${item.t.slice(11, 19).replace(/:/g, "")}-${rand}.json`, JSON.stringify(item), { httpMetadata: { contentType: "application/json" } });
  return { status: 200 };
}

const ID_RE = /^\d{4}-\d{2}-\d{2}\/\d{6}-[0-9a-f]{8}$/;
const STATUSES = ["open", "planned", "done"];
const idOf = key => key.slice(3, -5);                        /* rq/<id>.json -> <id> */
async function readJson(obj) { if (!obj) return null; try { return await obj.json(); } catch (e) { return null; } }

/* the owner's notes on requests (hidden, status), read only for the ids in view */
async function overridesFor(env, ids) {
  const out = new Map(); if (!ids.length) return out;
  const have = new Set(); let cursor;
  do { const r = await env.FB.list({ prefix: "rqm/", cursor, limit: 1000 }); for (const o of r.objects) have.add(idOf(o.key.replace(/^rqm\//, "rq/"))); cursor = r.truncated ? r.cursor : undefined; } while (cursor);
  for (const id of ids) if (have.has(id)) out.set(id, (await readJson(await env.FB.get(`rqm/${id}.json`))) || {});
  return out;
}

/* what everyone may read: the last `days` days of requests (90 by default, 180 at most), newest first, at most `max`, minus the hidden */
export async function publicRequests(env, days, now = new Date(), max = 100) {
  const n = Math.min(180, Math.max(1, Number(days) || 90)), found = [];
  for (let i = 0; i < n && found.length < max; i++) {
    const day = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    const r = await env.FB.list({ prefix: `rq/${day}/`, limit: 1000 });
    for (const o of r.objects.slice().reverse()) { if (found.length >= max) break; found.push(o.key); }
  }
  const items = [];
  for (const key of found) { const it = await readJson(await env.FB.get(key)); if (it && it.text) items.push({ id: idOf(key), t: it.t, text: it.text, page: it.page || "" }); }
  const ov = await overridesFor(env, items.map(x => x.id));
  return items.filter(x => !(ov.get(x.id) || {}).hidden).map(x => ({ ...x, status: (ov.get(x.id) || {}).status || "open" }));
}

/* the owner's valve: hide a request, or say where it stands. Changes nothing that was sent. */
export async function moderate(env, body) {
  const id = String((body && body.id) || "");
  if (!ID_RE.test(id)) return { status: 400, error: "not a request id" };
  if (!(await env.FB.get(`rq/${id}.json`))) return { status: 404, error: "no such request" };
  const cur = (await readJson(await env.FB.get(`rqm/${id}.json`))) || {};
  if (body.hidden !== undefined) { if (typeof body.hidden !== "boolean") return { status: 400, error: "hidden is true or false" }; cur.hidden = body.hidden; }
  if (body.status !== undefined) { if (!STATUSES.includes(body.status)) return { status: 400, error: "status is open, planned or done" }; cur.status = body.status; }
  await env.FB.put(`rqm/${id}.json`, JSON.stringify(cur), { httpMetadata: { contentType: "application/json" } });
  return { status: 200, now: cur };
}

export async function summarise(env, days, now = new Date()) {
  const n = Math.min(31, Math.max(1, Number(days) || 7)), byIntent = {}, no = [], requests = [];
  let yes = 0, nos = 0, read = 0;
  for (let i = 0; i < n; i++) {
    const day = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    const rr = await env.FB.list({ prefix: `rq/${day}/`, limit: 200 });
    for (const o of rr.objects) { if (requests.length >= 200) break; const obj = await env.FB.get(o.key); if (obj) { const it = await obj.json(); requests.push({ id: idOf(o.key), t: it.t, text: it.text, page: it.page }); } }
    let cursor;
    do {
      const r = await env.FB.list({ prefix: `fb/${day}/`, cursor, limit: 1000 });
      for (const o of r.objects) {
        if (read++ >= 2000) break;
        const obj = await env.FB.get(o.key); if (!obj) continue;
        const it = await obj.json(), b = (byIntent[it.intent] = byIntent[it.intent] || { yes: 0, no: 0 });
        if (it.ok) { yes++; b.yes++; } else { nos++; b.no++; no.push({ t: it.t, intent: it.intent, q: it.q, note: it.note }); }
      }
      cursor = r.truncated ? r.cursor : undefined;
    } while (cursor && read < 2000);
  }
  no.sort((a, b) => (a.t < b.t ? 1 : -1)); requests.sort((a, b) => (a.t < b.t ? 1 : -1));
  const ov = await overridesFor(env, requests.map(x => x.id));
  for (const x of requests) { const o = ov.get(x.id); if (o) { if (o.hidden) x.hidden = true; if (o.status) x.status = o.status; } }
  return { days: n, yes, no: nos, byIntent, unanswered: no.slice(0, 200), requests };
}

async function handle(request, env) {
  const cors = corsFor(request, env);
  if (!cors.ok) return json({ error: "origin not allowed" }, 403);
  const h = cors.headers;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  const url = new URL(request.url), parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] !== "v1") return json({ error: "not found" }, 404, h);
  if (parts[1] === "health" && parts.length === 2) return json({ ok: true, v: 1 }, 200, h);
  if (parts[1] === "feedback" && parts.length === 2 && request.method === "POST") {
    if (!/application\/json/i.test(request.headers.get("Content-Type") || "")) return json({ error: "send JSON" }, 415, h);
    const len = Number(request.headers.get("Content-Length") || 0);
    if (len > MAX_BODY) return json({ error: "too large" }, 413, h);
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: "too large" }, 413, h);
    if (env.LIMITER) {
      const ip = request.headers.get("CF-Connecting-IP") || "none";
      const { success } = await env.LIMITER.limit({ key: await sha256Hex(ip) });
      if (!success) return json({ error: "a moment, please" }, 429, h);
    }
    let body; try { body = JSON.parse(text); } catch (e) { return json({ error: "not JSON" }, 400, h); }
    const r = body && body.kind === "request" ? await recordRequest(env, body) : await record(env, body);
    return r.status === 200 ? json({ ok: true }, 200, h) : json({ error: r.error }, r.status, h);
  }
  if (parts[1] === "requests" && parts.length === 2 && request.method === "GET") {
    const days = url.searchParams.get("days"), ck = typeof caches !== "undefined" && caches.default ? caches.default : null;
    const key = new Request(`https://cache.invalid/v1/requests?days=${Math.min(180, Math.max(1, Number(days) || 90))}`);
    let body = ck ? await ck.match(key).then(r => r && r.text(), () => null) : null;
    if (!body) {
      body = JSON.stringify({ requests: await publicRequests(env, days) });
      if (ck) await ck.put(key, new Response(body, { headers: { "Cache-Control": "public, max-age=60", "Content-Type": "application/json" } })).catch(() => {});
    }
    return new Response(body, { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60", ...h } });
  }
  if (parts[1] === "moderate" && parts.length === 2 && request.method === "POST") {
    const k = request.headers.get("X-Stats-Key");
    if (!env.STATS_KEY || !k || !same(await sha256Hex(k), await sha256Hex(env.STATS_KEY))) return json({ error: "not found" }, 404, h);
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: "too large" }, 413, h);
    let body; try { body = JSON.parse(text); } catch (e) { return json({ error: "not JSON" }, 400, h); }
    const r = await moderate(env, body);
    return r.status === 200 ? json({ ok: true, now: r.now }, 200, h) : json({ error: r.error }, r.status, h);
  }
  if (parts[1] === "summary" && parts.length === 2 && request.method === "GET") {
    const key = request.headers.get("X-Stats-Key");
    if (!env.STATS_KEY || !key || !same(await sha256Hex(key), await sha256Hex(env.STATS_KEY))) return json({ error: "not found" }, 404, h);
    return json(await summarise(env, url.searchParams.get("days")), 200, h);
  }
  return json({ error: "not found" }, 404, h);
}

export default { fetch(request, env) { return handle(request, env).catch(() => json({ error: "something went wrong" }, 500)); } };
