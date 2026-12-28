/* The Ask box's feedback Worker (workers/feedback), tested against an in-memory stand-in for R2. Nothing touches the network.
   All questions here are invented. */
import test from "node:test";
import assert from "node:assert/strict";
import worker, { moderate, personal, publicRequests, record, recordRequest, summarise } from "../../workers/feedback/src/index.js";

function fakeR2() {
  const m = new Map();
  const wrap = (key, text) => ({ key, json: async () => JSON.parse(text), text: async () => text });
  return { _m: m,
    async put(key, value) { m.set(key, String(value)); return { key }; },
    async get(key) { return m.has(key) ? wrap(key, m.get(key)) : null; },
    async list({ prefix = "", cursor, limit = 1000 } = {}) {
      const all = [...m.keys()].filter(k => k.startsWith(prefix)).sort(), start = cursor ? Number(cursor) : 0;
      return { objects: all.slice(start, start + limit).map(k => wrap(k, m.get(k))), truncated: start + limit < all.length, cursor: String(start + limit) };
    } };
}
const rig = (extra = {}) => { const env = { FB: fakeR2(), ALLOW_ORIGINS: "https://recordatlas.org", ...extra };
  return { env, post: (body, headers = {}) => worker.fetch(new Request("https://fb.test/v1/feedback", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "Content-Type": "application/json", Origin: "https://recordatlas.org", ...headers } }), env) }; };

test("a Yes keeps the kind of question and never the words", async () => {
  const { env, post } = rig();
  const r = await post({ ok: true, intent: "flag", q: "what flag does anywhere have?" });
  assert.equal(r.status, 200);
  const [k] = [...env.FB._m.keys()]; assert.match(k, /^fb\/\d{4}-\d{2}-\d{2}\/\d{6}-[0-9a-f]{8}\.json$/);
  assert.deepEqual(Object.keys(JSON.parse(env.FB._m.get(k))).sort(), ["intent", "ok", "t"]);
});

test("a No keeps the question and the note, trimmed, and nothing about the sender", async () => {
  const { env, post } = rig();
  const r = await post({ ok: false, intent: "none", q: "  where is   the   Ledger of  parish X?  ", note: "I wanted the books" }, { "CF-Connecting-IP": "203.0.113.9", "User-Agent": "TestBrowser/1" });
  assert.equal(r.status, 200);
  const it = JSON.parse([...env.FB._m.values()][0]);
  assert.equal(it.q, "where is the Ledger of parish X?"); assert.equal(it.note, "I wanted the books");
  const stored = [...env.FB._m.values()][0];
  assert.ok(!stored.includes("203.0.113.9") && !stored.includes("TestBrowser"), "no address, no browser");
});

test("personal details are refused, not stored", async () => {
  assert.equal(personal("write to me at someone@example.org"), true);
  assert.equal(personal("see https://example.org/x"), true);
  assert.equal(personal("call 0400 123 456"), true);
  /* a year range or a date is a question, not a phone number (28 Dec 2026) */
  for (const q of ["births 1784-1912", "registers 1784 - 1912 for Senj", "born 12.03.1880", "married 1880-03-12", "died 12/3/1880 in Cork", "1784\u20131912"]) assert.equal(personal(q), false, q);
  for (const q of ["call 0400 123 456", "phone +61 2 9876 5432", "id 123456789", "call 0400 123 456 about 1784-1912"]) assert.equal(personal(q), true, q);
  assert.equal(personal("sources for Senj in the 1950s?"), false);
  assert.equal(personal("the 1863 baptism, page 24"), false);
  const { env, post } = rig();
  assert.equal((await post({ ok: false, intent: "none", q: "ask someone@example.org" })).status, 400);
  assert.equal((await post({ ok: false, intent: "none", q: "fine", note: "my phone is 0400 123 456" })).status, 400);
  assert.equal(env.FB._m.size, 0);
});

test("bad messages are refused", async () => {
  const { env, post } = rig();
  assert.equal((await post("not json")).status, 400);
  assert.equal((await post({ intent: "flag" })).status, 400, "ok is required");
  assert.equal((await post({ ok: true, intent: "Not Valid!" })).status, 400);
  assert.equal((await post({ ok: false, intent: "none", q: "" })).status, 400, "a No needs the question");
  assert.equal((await post({ ok: true, intent: "x", pad: "y".repeat(3000) })).status, 413);
  assert.equal((await post({ ok: true, intent: "flag" }, { Origin: "https://evil.example" })).status, 403);
  assert.equal((await worker.fetch(new Request("https://fb.test/v1/feedback", { method: "POST", body: "{}", headers: { "Content-Type": "text/plain" } }), env)).status, 415);
  assert.equal(env.FB._m.size, 0);
});

test("the rate limiter, when bound, says no and nothing is stored", async () => {
  const { env, post } = rig({ LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal((await post({ ok: true, intent: "flag" })).status, 429);
  assert.equal(env.FB._m.size, 0);
});

test("the summary needs the secret, and lists the No questions newest first", async () => {
  const { env, post } = rig({ STATS_KEY: "owner-secret-for-the-test" });
  await post({ ok: true, intent: "flag" }); await post({ ok: true, intent: "flag" });
  await post({ ok: false, intent: "none", q: "first unanswered" });
  const get = (headers) => worker.fetch(new Request("https://fb.test/v1/summary", { headers }), env);
  assert.equal((await get({})).status, 404);
  assert.equal((await get({ "X-Stats-Key": "wrong" })).status, 404);
  const ok = await get({ "X-Stats-Key": "owner-secret-for-the-test" });
  assert.equal(ok.status, 200);
  const s = await ok.json();
  assert.equal(s.yes, 2); assert.equal(s.no, 1); assert.equal(s.byIntent.flag.yes, 2); assert.equal(s.byIntent.none.no, 1);
  assert.equal(s.unanswered[0].q, "first unanswered");
  delete env.STATS_KEY;
  assert.equal((await get({ "X-Stats-Key": "owner-secret-for-the-test" })).status, 404, "no secret set, no route");
});

/* THE REQUEST BOX: "Something you'd like to see, or a problem? Tell me and I'll get it done". Anonymous, like the rest. All text here is invented. */
test("a request keeps the words and the page path, and nothing about the sender", async () => {
  const { env, post } = rig();
  const r = await post({ kind: "request", text: "  Please add   a way to see   Lisbon parishes  ", page: "/read/" }, { "CF-Connecting-IP": "203.0.113.9", "User-Agent": "TestBrowser/1" });
  assert.equal(r.status, 200);
  const [k] = [...env.FB._m.keys()]; assert.match(k, /^rq\/\d{4}-\d{2}-\d{2}\/\d{6}-[0-9a-f]{8}\.json$/);
  const it = JSON.parse(env.FB._m.get(k));
  assert.deepEqual(Object.keys(it).sort(), ["kind", "page", "t", "text"]);
  assert.equal(it.text, "Please add a way to see Lisbon parishes"); assert.equal(it.page, "/read/"); assert.equal(it.kind, "request");
  assert.ok(!env.FB._m.get(k).includes("203.0.113.9") && !env.FB._m.get(k).includes("TestBrowser"), "no address, no browser");
});

test("a request page is a plain path: a query, a fragment or anything odd is dropped, not stored", async () => {
  const { env, post } = rig();
  for (const page of ["/read/?q=secret", "/read/#story=a%20long%20story", "https://example.org/x", "read", "/a b", "/" + "x".repeat(90), 5, null]) {
    assert.equal((await post({ kind: "request", text: "a fine idea", page })).status, 200);
  }
  const pages = [...env.FB._m.values()].map((v) => JSON.parse(v).page);
  assert.deepEqual(pages, pages.map(() => ""), "none of them kept");
  assert.equal(JSON.parse(await (async () => { const e2 = rig().env; await recordRequest(e2, { text: "fine", page: "/surname/abc-def/" }); return [...e2.FB._m.values()][0]; })()).page, "/surname/abc-def/");
});

test("a request refuses an email, a link, a number run, or too little, and stores nothing", async () => {
  const { env, post } = rig();
  assert.equal((await post({ kind: "request", text: "tell me at someone@example.org" })).status, 400);
  assert.equal((await post({ kind: "request", text: "see https://example.org/page" })).status, 400);
  assert.equal((await post({ kind: "request", text: "my phone is 0400 123 456" })).status, 400);
  assert.equal((await post({ kind: "request", text: "  " })).status, 400);
  assert.equal((await post({ kind: "request", text: "ok" })).status, 400);
  assert.equal((await post({ kind: "request" })).status, 400);
  assert.equal(env.FB._m.size, 0);
});

test("a request is cut at 600 characters, and the rate limiter still applies to it", async () => {
  const { env, post } = rig();
  assert.equal((await post({ kind: "request", text: "w".repeat(1500).replace(/(.{9})/g, "$1 ") })).status, 200, "under the body cap: kept, cut");
  assert.ok(JSON.parse([...env.FB._m.values()][0]).text.length <= 600);
  const lim = rig({ LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal((await lim.post({ kind: "request", text: "a fine idea" })).status, 429);
  assert.equal(lim.env.FB._m.size, 0);
});

test("the summary lists the requests, newest first, beside the Ask box answers", async () => {
  const { env, post } = rig({ STATS_KEY: "owner-secret-for-the-test" });
  await post({ ok: true, intent: "flag" });
  await post({ kind: "request", text: "the first idea", page: "/start/" });
  const get = () => worker.fetch(new Request("https://fb.test/v1/summary", { headers: { "X-Stats-Key": "owner-secret-for-the-test" } }), env);
  const s = await (await get()).json();
  assert.equal(s.yes, 1); assert.equal(s.requests.length, 1);
  assert.deepEqual(Object.keys(s.requests[0]).sort(), ["id", "page", "t", "text"]); assert.equal(s.requests[0].text, "the first idea");
});

/* PUBLIC REQUESTS: David chose that everyone may read the anonymous requests (18 Dec 2026). */
const at = (iso) => new Date(iso);
async function seed(env) {
  await recordRequest(env, { text: "the first idea", page: "/read/" }, at("2026-12-16T09:00:00Z"));
  await recordRequest(env, { text: "the second idea", page: "/start/" }, at("2026-12-17T10:00:00Z"));
  await recordRequest(env, { text: "the third idea", page: "" }, at("2026-12-17T11:30:00Z"));
  await recordRequest(env, { text: "something rude", page: "/" }, at("2026-12-18T08:00:00Z"));
}
const NOW = at("2026-12-18T12:00:00Z");

test("everyone can read the requests: newest first, as id, time, words, page and status, and nothing else", async () => {
  const { env } = rig(); await seed(env);
  const list = await publicRequests(env, 90, NOW);
  assert.deepEqual(list.map((x) => x.text), ["something rude", "the third idea", "the second idea", "the first idea"]);
  assert.deepEqual(Object.keys(list[0]).sort(), ["id", "page", "status", "t", "text"]);
  assert.equal(list[0].status, "open"); assert.match(list[0].id, /^\d{4}-\d{2}-\d{2}\/\d{6}-[0-9a-f]{8}$/);
  assert.ok(!JSON.stringify(list).match(/203\.0\.113|TestBrowser|someone@/), "nothing about a sender exists to show");
});

test("the window and the cap: older than the window, or past the cap, are left out", async () => {
  const { env } = rig(); await seed(env);
  assert.deepEqual((await publicRequests(env, 2, NOW)).map((x) => x.text), ["something rude", "the third idea", "the second idea"], "two days back");
  assert.equal((await publicRequests(env, 90, NOW, 2)).length, 2, "the cap");
});

test("the owner can hide a request and say where it stands, with the key only; what was sent is never changed", async () => {
  const { env } = rig({ STATS_KEY: "owner-secret-for-the-test" }); await seed(env);
  const [rude, third] = await publicRequests(env, 90, NOW);
  const mod = (body, key) => worker.fetch(new Request("https://fb.test/v1/moderate", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", "X-Stats-Key": key || "", Origin: "https://recordatlas.org" } }), env);
  assert.equal((await mod({ id: rude.id, hidden: true })).status, 404, "no key");
  assert.equal((await mod({ id: rude.id, hidden: true }, "wrong")).status, 404, "wrong key");
  assert.equal((await mod({ id: rude.id, hidden: true }, "owner-secret-for-the-test")).status, 200);
  assert.equal((await mod({ id: third.id, status: "done" }, "owner-secret-for-the-test")).status, 200);
  const after = await publicRequests(env, 90, NOW);
  assert.deepEqual(after.map((x) => x.text), ["the third idea", "the second idea", "the first idea"], "the hidden one is gone");
  assert.equal(after[0].status, "done");
  assert.equal(JSON.parse(env.FB._m.get(`rq/${rude.id}.json`)).text, "something rude", "the original is untouched");
  const un = await (await mod({ id: rude.id, hidden: false }, "owner-secret-for-the-test")).json();
  assert.equal(un.ok, true); assert.equal((await publicRequests(env, 90, NOW)).length, 4, "and it can be shown again");
});

test("moderation refuses a bad id, an unknown request, a bad status and a bad flag", async () => {
  const { env } = rig(); await seed(env);
  const [one] = await publicRequests(env, 90, NOW);
  assert.equal((await moderate(env, { id: "../../etc" })).status, 400);
  assert.equal((await moderate(env, {})).status, 400);
  assert.equal((await moderate(env, { id: "2026-01-01/000000-deadbeef", hidden: true })).status, 404);
  assert.equal((await moderate(env, { id: one.id, status: "finished" })).status, 400);
  assert.equal((await moderate(env, { id: one.id, hidden: "yes" })).status, 400);
  assert.ok(![...env.FB._m.keys()].some((k) => k.startsWith("rqm/")), "nothing was written");
});

test("GET /v1/requests needs no key, but only the site's own origin may read it in a browser", async () => {
  const { env } = rig(); await seed(env);
  const get = (headers) => worker.fetch(new Request("https://fb.test/v1/requests", { headers }), env);
  const ok = await get({ Origin: "https://recordatlas.org" });
  assert.equal(ok.status, 200); assert.equal(ok.headers.get("Access-Control-Allow-Origin"), "https://recordatlas.org");
  assert.match(ok.headers.get("Cache-Control"), /max-age=60/);
  assert.ok((await ok.json()).requests.length >= 0);
  assert.equal((await get({ Origin: "https://evil.example" })).status, 403);
});
