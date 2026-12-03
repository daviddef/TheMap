/* GET /v1/news: place headlines from the Guardian Open Platform. Tested on invented answers: no network, no real key. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeNews, pickHeadlines, searchUrl, countryTerms } from "../../workers/api/src/news.js";
import { makeHandler } from "../../workers/api/src/handler.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const KEY = "test-key-not-real";
const ANSWER = { response: { status: "ok", results: [
  { webTitle: "Brisbane flood waters ease as clean-up begins", webUrl: "https://www.theguardian.com/australia-news/2026/dec/02/a", webPublicationDate: "2026-12-02T02:10:00Z", sectionName: "Australia news" },
  { webTitle: "A long read about Sydney's housing market", webUrl: "https://www.theguardian.com/x/b", webPublicationDate: "2026-12-01T00:00:00Z", sectionName: "World" },
  { webTitle: "Brisbane flood waters ease as clean-up begins", webUrl: "https://www.theguardian.com/australia-news/2026/dec/02/dup", webPublicationDate: "2026-12-02T01:00:00Z", sectionName: "Australia news" },
  { webTitle: "Brisbane's Gabba reopens", webUrl: "http://www.theguardian.com/sport/insecure", webPublicationDate: "2026-12-01T00:00:00Z", sectionName: "Sport" },
  { webTitle: "Brisbane \"Lions\" win again", webUrl: "https://evil.example/theguardian.com/z", webPublicationDate: "2026-12-01T00:00:00Z", sectionName: "Sport" },
  { webTitle: "Brisbane council approves new bridge", webUrl: "https://www.theguardian.com/australia-news/2026/nov/30/c", webPublicationDate: "2026-11-30T20:00:00Z", sectionName: "Australia news" },
  { webTitle: "Brisbane Road closures this week", webUrl: "https://www.theguardian.com/uk-news/d", webPublicationDate: "2026-11-29T20:00:00Z", sectionName: "UK news" },
] } };

test("only headlines with the place's name in them, on an https Guardian address, once each, newest first", () => {
  const items = pickHeadlines(ANSWER, "Brisbane", 5);
  assert.deepEqual(items.map(i => i.title), ["Brisbane flood waters ease as clean-up begins", "Brisbane council approves new bridge", "Brisbane Road closures this week"]);
  assert.ok(items.every(i => i.source === "The Guardian" && i.link.startsWith("https://www.theguardian.com/")));
  assert.deepEqual(Object.keys(items[0]).sort(), ["link", "published", "section", "source", "title"]);
  assert.equal(pickHeadlines(ANSWER, "Brisbane", 2).length, 2);
  assert.deepEqual(pickHeadlines({}, "Brisbane"), []);
  assert.deepEqual(pickHeadlines(ANSWER, "Zagreb"), []);
});

test("the name is matched whole and without accents: Montreal finds Montréal, Perth does not find Perthshire", () => {
  const a = { response: { results: [{ webTitle: "Montréal's metro closes", webUrl: "https://www.theguardian.com/m", webPublicationDate: "2026-12-01T00:00:00Z" }, { webTitle: "Perthshire farmers", webUrl: "https://www.theguardian.com/p", webPublicationDate: "2026-12-01T00:00:00Z" }] } };
  assert.equal(pickHeadlines(a, "Montreal").length, 1);
  assert.equal(pickHeadlines(a, "Perth").length, 0);
});

test("the search asks for the quoted place and its country, recent, by relevance, with the key", () => {
  const u = new URL(searchUrl("Port of Spain", KEY, Date.UTC(2026, 11, 3), "TT"));
  assert.equal(u.origin + u.pathname, "https://content.guardianapis.com/search");
  assert.equal(u.searchParams.get("q"), '"Port of Spain" AND ("Trinidad & Tobago")'); assert.equal(u.searchParams.get("from-date"), "2026-11-12");
  assert.equal(u.searchParams.get("order-by"), "relevance"); assert.equal(u.searchParams.get("api-key"), KEY);
});

test("the country is asked for in the story's words, so a namesake elsewhere is not fetched", () => {
  assert.deepEqual(countryTerms("AU"), ["Australia"]);
  assert.ok(countryTerms("gb").includes("United Kingdom") && countryTerms("GB").includes("Scotland"));
  assert.ok(countryTerms("US").includes("USA"));
  assert.deepEqual(countryTerms(""), []); assert.deepEqual(countryTerms("Australia"), []);
  assert.equal(new URL(searchUrl("Brisbane", KEY, Date.now(), "AU")).searchParams.get("q"), '"Brisbane" AND ("Australia")');
});

function fakeCache() { const m = new Map(); return { async match(k) { const r = m.get(k); return r ? r.clone() : undefined; }, async put(k, r) { m.set(k, r); } }; }

test("an answer is cached, so a second ask does not reach the Guardian, and the key is never in the answer", async () => {
  let calls = 0;
  const news = makeNews({ fetchImpl: async () => { calls++; return new Response(JSON.stringify(ANSWER), { status: 200 }); }, cache: fakeCache(), now: () => Date.UTC(2026, 11, 3) });
  const a = await news({ q: "Brisbane", country: "au", limit: "2", key: KEY });
  const b = await news({ q: "brisbane", country: "AU", limit: 2, key: KEY });
  assert.equal(calls, 1); assert.equal(a.status, 200); assert.equal(b.body.count, 2);
  assert.doesNotMatch(JSON.stringify(a.body), new RegExp(KEY));
});

test("no key, a bad query, a failing Guardian or a thrown error are each said plainly; a failure is remembered briefly and leaks no key", async () => {
  assert.equal((await makeNews({})({ q: "Brisbane" })).status, 503, "no key: not switched on");
  assert.equal((await makeNews({})({ q: "x", key: KEY })).status, 400);
  const cache = fakeCache(); let calls = 0;
  const failing = makeNews({ fetchImpl: async () => { calls++; return new Response("no", { status: 429 }); }, cache });
  const r = await failing({ q: "Pazin", country: "HR", key: KEY });
  assert.equal(r.status, 502); assert.equal(r.body.upstream, 429); assert.equal(r.body.unavailable, true);
  assert.equal((await failing({ q: "Pazin", country: "HR", key: KEY })).status, 502); assert.equal(calls, 1, "remembered, not asked again at once");
  const thrown = await makeNews({ fetchImpl: async () => { throw new Error(`secret ${KEY}`); } })({ q: "Pazin", country: "HR", key: KEY });
  assert.equal(thrown.status, 502); assert.doesNotMatch(JSON.stringify(thrown.body), /secret|test-key/);
});

test("the route is GET /v1/news, takes the key from the Worker's env, is open to any site, and is absent without a news dependency", async () => {
  let seen;
  const news = makeNews({ fetchImpl: async u => { seen = u; return new Response(JSON.stringify(ANSWER), { status: 200 }); }, cache: null });
  const handle = makeHandler({}, { news });
  const r = await handle(new Request("https://api.test/v1/news?q=Brisbane&country=AU"), { GUARDIAN_API_KEY: KEY });
  assert.equal(r.status, 200); assert.equal(r.headers.get("access-control-allow-origin"), "*"); assert.match(r.headers.get("cache-control"), /max-age=1800/);
  assert.equal((await r.json()).items.length, 2); assert.match(seen, /api-key=test-key-not-real/);
  assert.equal((await handle(new Request("https://api.test/v1/news?q=Brisbane&country=AU"), {})).status, 503, "no secret set");
  const nocountry = await (await handle(new Request("https://api.test/v1/news?q=Brisbane"), { GUARDIAN_API_KEY: KEY })).json();
  assert.equal(nocountry.count, 0); assert.match(nocountry.note, /No country/);
  assert.equal((await handle(new Request("https://api.test/v1/news?q="), { GUARDIAN_API_KEY: KEY })).status, 400);
  assert.equal((await makeHandler({})(new Request("https://api.test/v1/news?q=Brisbane&country=AU"), {})).status, 404);
});

test("the key is never written into the Worker's source", () => {
  const s = fs.readFileSync(path.join(here, "../../workers/api/src/news.js"), "utf8");
  assert.doesNotMatch(s, /api-key["']?\s*[:=]\s*["'][0-9a-f-]{20,}/i);
});
