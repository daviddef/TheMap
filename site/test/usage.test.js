/* Usage counts for the data files and the read API (workers/shared/usage.js): what is counted, what never is, and the summary /data/ draws. No network, no account. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { clientKind, isDataFile, whatForFile, summarise, kindLabel, UsageCounter, recordHit, readSummary } from "../../workers/shared/usage.js";
import { makeHandler } from "../../workers/api/src/handler.js";
import { track } from "../../workers/pages/src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const H = (o) => new Headers(o);

test("the kind of client: the Atlas's own pages are not counted, and a script, another site, a crawler and a hand-opened file are told apart", () => {
  assert.equal(clientKind(H({ "sec-fetch-site": "same-origin", "user-agent": "Mozilla/5.0 Safari" })), "own");
  assert.equal(clientKind(H({ "sec-fetch-site": "same-site" })), "own", "api.recordatlas.org called from recordatlas.org");
  assert.equal(clientKind(H({ referer: "https://recordatlas.org/place/senj/", "user-agent": "Mozilla/5.0" })), "own", "an older browser with no fetch metadata");
  assert.equal(clientKind(H({ origin: "https://www.recordatlas.org", "user-agent": "Mozilla/5.0" })), "own");
  assert.equal(clientKind(H({ "user-agent": "curl/8.4.0" })), "script");
  assert.equal(clientKind(H({ "user-agent": "python-requests/2.31" })), "script");
  assert.equal(clientKind(H({})), "script", "no user agent at all is a program");
  assert.equal(clientKind(H({ "sec-fetch-site": "cross-site", "user-agent": "Mozilla/5.0 Chrome/120" })), "another-site");
  assert.equal(clientKind(H({ "sec-fetch-site": "none", "user-agent": "Mozilla/5.0 Chrome/120" })), "by-hand");
  assert.equal(clientKind(H({ "user-agent": "Mozilla/5.0 (compatible; ClaudeBot/1.0)" })), "ai-or-crawler");
  assert.equal(clientKind(H({ "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)", "sec-fetch-site": "cross-site" })), "ai-or-crawler", "a crawler is a crawler whatever else it sends");
  assert.equal(clientKind(H({ "user-agent": "Mozilla/5.0 (iPad; CPU OS 17_0) Safari/604.1" })), "other");
  assert.equal(clientKind(H({ referer: "https://notrecordatlas.org/", "user-agent": "Mozilla/5.0" })), "other", "a lookalike host is not ours");
  assert.equal(clientKind(H({ referer: "https://recordatlas.org.evil.example/", "user-agent": "Mozilla/5.0" })), "other");
});

test("only data files are counted, as patterns, and the family archives' receipts are not", () => {
  assert.ok(isDataFile("/index.json") && isDataFile("/p/gracisce.json") && isDataFile("/surnames.json.gz") && isDataFile("/x.csv"));
  assert.ok(!isDataFile("/place/senj/") && !isDataFile("/js/story-drawer.js") && !isDataFile("/feed.xml") && !isDataFile("/logo.png"));
  assert.ok(!isDataFile("/research-receipts/anything.json") && !isDataFile("/research-sessions.json"), "David's own sites reading their receipts are not people using the data");
  assert.equal(whatForFile("/p/gracisce.json"), "/p/*.json", "a place's name is never a row");
  assert.equal(whatForFile("/s/abc.json"), "/s/*.json");
  assert.equal(whatForFile("/index.json"), "/index.json");
  assert.equal(whatForFile("/surnames.json.gz"), "/surnames.json.gz");
  assert.equal(whatForFile("/pi/45_15.json"), "/pi/*.json");
  assert.ok(whatForFile("/a/<script>alert(1)</script>.json").length <= 80 && !/[ '"()]/.test(whatForFile("/a/b c'd\".json")));
});

test("the summary: totals in the window, zero-filled days, kinds and calls ranked most used first, ties by name, old days left out", () => {
  const rows = [
    { day: "2026-12-26", surface: "api", what: "GET /v1/place", kind: "script", cc: "AU", n: 5 },
    { day: "2026-12-26", surface: "files", what: "/p/*.json", kind: "script", cc: "AU", n: 2 },
    { day: "2026-12-24", surface: "api", what: "mcp:atlas_surname", kind: "connector", cc: "US", n: 3 },
    { day: "2026-12-24", surface: "files", what: "/index.json", kind: "another-site", cc: "", n: 3 },
    { day: "2026-10-01", surface: "api", what: "GET /v1/date", kind: "script", cc: "GB", n: 99 },
  ];
  const s = summarise(rows, { days: 7, today: "2026-12-26", since: "2026-12-20" });
  assert.equal(s.total, 13); assert.equal(s.api, 8); assert.equal(s.files, 5); assert.equal(s.since, "2026-12-20");
  assert.equal(s.byDay.length, 7); assert.equal(s.byDay[0].day, "2026-12-20"); assert.equal(s.byDay[6].n, 7); assert.equal(s.byDay[4].n, 6); assert.equal(s.byDay[1].n, 0);
  assert.deepEqual(s.byKind.map((k) => k.kind), ["script", "another-site", "connector"].sort((a, b) => 0) && ["script", "another-site", "connector"], "script 7, then the two with 3 in name order");
  assert.deepEqual(s.byKind.map((k) => k.n), [7, 3, 3]);
  assert.equal(s.byWhat[0].what, "GET /v1/place"); assert.equal(s.byWhat[0].surface, "api");
  assert.deepEqual(s.byCountry.map((c) => c.cc), ["AU", "US"], "an unknown country is not a row");
  assert.match(s.note, /Counts only/); assert.ok(!JSON.stringify(s).includes("GB"), "outside the window is outside");
  assert.equal(kindLabel("app:my-app"), "App: my-app"); assert.equal(kindLabel("script"), "A script or program"); assert.equal(kindLabel("zzz"), "Other");
});

function fakeStore() {
  const rows = new Map(); let since = null; const pruned = [];
  return { pruned, add(r) { const k = [r.day, r.surface, r.what, r.kind, r.cc].join("|"); rows.set(k, { ...r, n: (rows.get(k) ? rows.get(k).n : 0) + 1 }); if (!since) since = r.day; },
    rows(from) { return [...rows.values()].filter((r) => r.day >= from); }, since() { return since; }, prune(b) { pruned.push(b); } };
}
const post = (body) => new Request("https://usage/hit", { method: "POST", body: JSON.stringify(body) });

test("the counter adds one to a tally per hit, cleans what it is given, keeps 120 days, and answers the summary", async () => {
  const store = fakeStore(), c = new UsageCounter(null, null, store, () => new Date("2026-12-26T10:00:00Z"));
  assert.equal((await c.fetch(post({ surface: "api", what: "GET /v1/place", kind: "script", cc: "au" }))).status, 204);
  await c.fetch(post({ surface: "api", what: "GET /v1/place", kind: "script", cc: "AU" }));
  await c.fetch(post({ surface: "files", what: "/p/*.json?name=Ivan Kosina", kind: "x".repeat(99), cc: "Australia" }));
  assert.equal((await c.fetch(new Request("https://usage/hit", { method: "POST", body: "not json" }))).status, 400);
  assert.equal((await c.fetch(new Request("https://usage/other"))).status, 404);
  const s = await (await c.fetch(new Request("https://usage/summary?days=30"))).json();
  assert.equal(s.total, 3); assert.equal(s.byWhat[0].n, 2); assert.equal(s.byWhat[0].what, "GET /v1/place");
  const odd = store.rows("2026-01-01").find((r) => r.surface === "files");
  assert.ok(!/[?= ]/.test(odd.what) && odd.what.length <= 80, "no query text survives: " + odd.what); assert.equal(odd.cc, "", "a country is two letters or nothing"); assert.ok(odd.kind.length <= 40);
  assert.deepEqual(store.pruned, ["2026-08-28"], "once a day, 120 days back");
  assert.equal(s.since, "2026-12-26");
});

test("the API counts each answered call, an MCP tool call, and never a health check, the tool list, an own-page call, or the question", async () => {
  const hits = [], tools = { atlas_surname: { description: "d", input: {}, run: async (a) => ({ name: a.name }) } };
  const h = makeHandler(tools, { count: (i) => hits.push(i), usage: async (days) => ({ days, total: 0 }) });
  const get = (u, hd) => h(new Request("https://api.recordatlas.org" + u, { headers: hd || { "user-agent": "curl/8" } }), {});
  await get("/v1/surname/Kosina"); await get("/v1/health"); await get("/v1/tools");
  await get("/v1/surname/Kosina", { "sec-fetch-site": "same-site" });
  assert.deepEqual(hits.map((x) => [x.surface, x.what, x.kind]), [["api", "GET /v1/surname", "script"]], "the name asked about is not in the count");
  assert.ok(!JSON.stringify(hits).includes("Kosina"));
  await h(new Request("https://api.recordatlas.org/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "atlas_surname", arguments: { name: "Kosina" } } }) }), {});
  await h(new Request("https://api.recordatlas.org/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) }), {});
  assert.deepEqual(hits.slice(1).map((x) => [x.what, x.kind]), [["mcp:atlas_surname", "connector"]]);
  const u = await get("/v1/usage?days=500"); assert.equal(u.status, 200); assert.equal((await u.json()).days, 90, "at most 90 days");
  const noCount = makeHandler(tools, {}); assert.equal((await noCount(new Request("https://api.recordatlas.org/v1/surname/X"), {})).status, 200, "with no counter the API answers as before");
  assert.equal((await noCount(new Request("https://api.recordatlas.org/v1/usage"), {})).status, 404);
});

test("a keyed app is counted under its name; a counting failure never breaks the answer", async () => {
  const hits = [], tools = { atlas_context: { description: "d", input: {}, run: async () => ({ ok: 1 }) } };
  const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const h = makeHandler(tools, { count: (i) => hits.push(i) });
  const r = await h(new Request("https://api.recordatlas.org/v1/context", { headers: { "X-Atlas-Key": "k" } }), { APP_KEYS: JSON.stringify([{ name: "my-app", sha256: await sha("k") }]) });
  assert.equal(r.status, 200); assert.equal(hits[0].kind, "app:my-app");
  const env = { USAGE: { idFromName: () => 1, get: () => ({ fetch: async () => { throw new Error("down"); } }) } };
  await assert.doesNotReject(recordHit(env, { surface: "api", what: "x", kind: "script", cc: "" }));
});

test("the site Worker counts a data file fetched from outside, once, after the answer, and never a page, an own fetch, or a Worker with no counter", async () => {
  const waits = [], sent = [], env = { USAGE: { idFromName: () => "g", get: () => ({ fetch: async (_u, init) => { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); } }) } };
  const ctx = { waitUntil: (p) => waits.push(p) };
  const rq = (p, hd) => ({ headers: new Headers(hd || { "user-agent": "curl/8" }), cf: { country: "AU" }, url: "https://recordatlas.org" + p });
  track(rq("/p/gracisce.json"), env, ctx, "/p/gracisce.json"); track(rq("/place/senj/"), env, ctx, "/place/senj/");
  track(rq("/p/x.json", { "sec-fetch-site": "same-origin" }), env, ctx, "/p/x.json"); track(rq("/research-receipts/a.json"), env, ctx, "/research-receipts/a.json");
  track(rq("/index.json"), {}, ctx, "/index.json"); track(rq("/index.json"), env, null, "/index.json");
  await Promise.all(waits);
  assert.deepEqual(sent, [{ surface: "files", what: "/p/*.json", kind: "script", cc: "AU" }]);
});

test("both Workers are configured for the counter, the site Worker pointing at the API Worker's class, and /data/ draws the numbers with textContent", () => {
  const api = fs.readFileSync(path.join(here, "../../workers/api/wrangler.jsonc"), "utf8"), pages = fs.readFileSync(path.join(here, "../../workers/pages/wrangler.jsonc"), "utf8");
  assert.match(api, /"class_name": "UsageCounter"/); assert.match(api, /new_sqlite_classes": \["UsageCounter"\]/);
  assert.match(pages, /"script_name": "record-atlas-api"/); assert.match(pages, /"name": "USAGE"/);
  assert.match(fs.readFileSync(path.join(here, "../../workers/api/src/index.js"), "utf8"), /export \{ UsageCounter \}/);
  const d = fs.readFileSync(path.join(here, "../src/pages/data.astro"), "utf8");
  assert.match(d, /id="use"/); assert.match(d, /api\.recordatlas\.org\/v1\/usage\?days=30/);
  const js = d.slice(d.indexOf("/* the usage panel"), d.indexOf("</script>", d.indexOf("/* the usage panel")));
  assert.ok(js.length > 200 && !/innerHTML/.test(js), "drawn with textContent only");
});
