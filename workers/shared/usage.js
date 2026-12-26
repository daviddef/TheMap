/* USAGE COUNTS FOR THE DATA FILES AND THE READ API (David, 26 Dec 2026: «show API use on /data/, so I can easily see if people are leveraging it»).
 *
 * WHAT IS COUNTED: one tally per (day, what, kind of client, country), and nothing else. «what» is the API call (`GET /v1/place`, `mcp:atlas_surname`) or a
 * file pattern (`/p/*.json`); «kind» is a coarse class of client (a script, another website, a Claude connector, a crawler, an app with a key, someone
 * who opened the file by hand); the country is the two letters Cloudflare gives. NOT COUNTED, NOT KEPT: an IP address, a user agent, the text of a
 * question (a name someone asked about), a referrer address, a cookie. A visit by the Atlas's own pages is not counted at all, nor the family archives'
 * pages reading their research receipts (those are David's own sites, not people using the data).
 *
 * The tallies live in one Durable Object (UsageCounter, hosted by the API Worker; the site Worker reaches it through a binding). It keeps 120 days.
 * Pure functions here, so they are tested in Node (site/test/usage.test.js); the class takes its storage as an argument for the same reason. */

const DATA_FILE = /\.(json\.gz|json|gz|csv)$/i;
const OWN_PREFIXES = ["/research-receipts/", "/research-sessions.json"];   // the family archives' own sites read these in the visitor's browser
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|bingpreview|ccbot|bytespider|petalbot|ahrefs|semrush|mj12|dataprovider|claude-user|claude-web|anthropic|perplexity|oai-searchbot|chatgpt-user|google-extended|applebot|duckassist/i;
const SCRIPT = /curl|wget|python|requests\/|httpx|aiohttp|urllib|node-fetch|\bnode\b|axios|undici|go-http|java\/|okhttp|ruby|php|perl|libwww|postman|insomnia|powershell|httr|deno|bun\/|reqwest|scrapy|wininet|dart:/i;

export const KIND_LABEL = {
  connector: "A Claude or other MCP connector",
  "ai-or-crawler": "AI assistants and crawlers",
  "another-site": "A web page on another site",
  script: "A script or program",
  "by-hand": "Opened by hand in a browser",
  other: "Other",
};
export const kindLabel = (k) => (String(k).startsWith("app:") ? "App: " + String(k).slice(4) : KIND_LABEL[k] || "Other");

const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ""; } };
const isOwnHost = (h) => h === "recordatlas.org" || h.endsWith(".recordatlas.org");

/* The kind of client, from the request's headers. «own» means the Atlas's own pages (not counted). */
export function clientKind(headers) {
  const get = (n) => (headers && headers.get ? headers.get(n) : "") || "";
  const site = get("sec-fetch-site").toLowerCase(), ua = get("user-agent");
  if (site === "same-origin" || site === "same-site") return "own";
  if (isOwnHost(hostOf(get("referer"))) || isOwnHost(hostOf(get("origin")))) return "own";
  if (BOT.test(ua)) return "ai-or-crawler";
  if (site === "cross-site") return "another-site";
  if (site === "none") return "by-hand";
  if (!ua || SCRIPT.test(ua)) return "script";
  return "other";
}

export const isDataFile = (pathname) => DATA_FILE.test(String(pathname)) && !OWN_PREFIXES.some((p) => String(pathname).startsWith(p));

/* The file as a pattern: /p/gracisce.json -> /p/*.json, so the count is per kind of file and a place's name is never a row. */
export function whatForFile(pathname) {
  let p = String(pathname); try { p = decodeURIComponent(p); } catch (e) { /* keep it as sent */ }
  const parts = p.split("/").filter(Boolean), ext = (p.match(DATA_FILE) || [, ""])[1].toLowerCase();
  const out = parts.length >= 2 ? "/" + parts.slice(0, -1).join("/") + "/*." + ext : "/" + (parts[0] || "");
  return out.replace(/[^A-Za-z0-9/_.*<>-]/g, "").slice(0, 80);
}

/* ---- the summary the API serves and /data/ draws ---- */
const dayMinus = (day, n) => { const d = new Date(day + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const top = (map, n) => [...map].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);

export function summarise(rows, { days = 30, today, since = null } = {}) {
  const cut = dayMinus(today, days - 1), inWin = rows.filter((r) => r.day >= cut && r.day <= today);
  const byDay = new Map(), kind = new Map(), what = new Map(), cc = new Map(), surf = { api: 0, files: 0 };
  for (let i = days - 1; i >= 0; i--) byDay.set(dayMinus(today, i), 0);
  let total = 0;
  for (const r of inWin) {
    total += r.n; byDay.set(r.day, (byDay.get(r.day) || 0) + r.n); kind.set(r.kind, (kind.get(r.kind) || 0) + r.n);
    const w = r.surface + "\t" + r.what; what.set(w, (what.get(w) || 0) + r.n); if (r.cc) cc.set(r.cc, (cc.get(r.cc) || 0) + r.n);
    if (r.surface === "api") surf.api += r.n; else surf.files += r.n;
  }
  return {
    asOf: today, days, since, total, api: surf.api, files: surf.files,
    byDay: [...byDay].map(([day, n]) => ({ day, n })),
    byKind: top(kind, 12).map(([k, n]) => ({ kind: k, label: kindLabel(k), n })),
    byWhat: top(what, 12).map(([w, n]) => { const [surface, label] = w.split("\t"); return { surface, what: label, n }; }),
    byCountry: top(cc, 8).map(([c, n]) => ({ cc: c, n })),
    note: "Counts only, most used first. No address, no question text, no cookie. The Atlas's own pages are not counted.",
  };
}

/* ---- the Durable Object ---- */
function sqlStore(storage) {
  const sql = storage.sql;
  sql.exec("CREATE TABLE IF NOT EXISTS hits (day TEXT, surface TEXT, what TEXT, kind TEXT, cc TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, surface, what, kind, cc))");
  sql.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)");
  return {
    add(r) {
      sql.exec("INSERT INTO hits (day, surface, what, kind, cc, n) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT (day, surface, what, kind, cc) DO UPDATE SET n = n + 1", r.day, r.surface, r.what, r.kind, r.cc);
      sql.exec("INSERT OR IGNORE INTO meta (k, v) VALUES ('since', ?)", r.day);
    },
    rows(since) { return sql.exec("SELECT day, surface, what, kind, cc, n FROM hits WHERE day >= ?", since).toArray(); },
    since() { const r = sql.exec("SELECT v FROM meta WHERE k = 'since'").toArray(); return r[0] ? r[0].v : null; },
    prune(before) { sql.exec("DELETE FROM hits WHERE day < ?", before); },
  };
}

const KEEP_DAYS = 120;
const clean = (b) => ({
  surface: b && b.surface === "files" ? "files" : "api",
  what: String((b && b.what) || "").split(/[?#]/)[0].replace(/[^A-Za-z0-9/_.*<>:\- ]/g, "").slice(0, 80) || "?",
  kind: String((b && b.kind) || "other").replace(/[^A-Za-z0-9:_. -]/g, "").slice(0, 40) || "other",
  cc: /^[A-Za-z]{2}$/.test((b && b.cc) || "") ? String(b.cc).toUpperCase() : "",
});

export class UsageCounter {
  constructor(state, env, store, now) { this.store = store || sqlStore(state.storage); this.now = now || (() => new Date()); this.pruned = ""; }
  today() { return this.now().toISOString().slice(0, 10); }
  async fetch(request) {
    const u = new URL(request.url);
    if (request.method === "POST" && u.pathname === "/hit") {
      let b; try { b = await request.json(); } catch (e) { return new Response("bad request", { status: 400 }); }
      const day = this.today(); this.store.add({ ...clean(b), day });
      if (this.pruned !== day) { this.pruned = day; this.store.prune(dayMinus(day, KEEP_DAYS)); }
      return new Response(null, { status: 204 });
    }
    if (request.method === "GET" && u.pathname === "/summary") {
      const days = Math.min(90, Math.max(1, Math.round(Number(u.searchParams.get("days")) || 30))), today = this.today();
      return new Response(JSON.stringify(summarise(this.store.rows(dayMinus(today, days - 1)), { days, today, since: this.store.since() })), { headers: { "Content-Type": "application/json; charset=utf-8" } });
    }
    return new Response("not found", { status: 404 });
  }
}

/* ---- what the two Workers call ---- */
const stub = (env) => env.USAGE.get(env.USAGE.idFromName("global"));
/* Counting must never break an answer: every failure is swallowed. */
export async function recordHit(env, info) {
  try { await stub(env).fetch("https://usage/hit", { method: "POST", body: JSON.stringify(info) }); } catch (e) { /* not counted */ }
}
export async function readSummary(env, days) {
  const r = await stub(env).fetch("https://usage/summary?days=" + encodeURIComponent(days)); return r.json();
}
