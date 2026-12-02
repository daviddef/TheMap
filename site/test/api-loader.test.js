/* How the read API loads a published file (workers/api/src/loader.js): bucket first, never an error page. No network, no account. */
import test from "node:test";
import assert from "node:assert/strict";
import { makeLoader, safeName, looksJson } from "../../workers/api/src/loader.js";

const json = (obj, init = {}) => new Response(JSON.stringify(obj), { status: 200, headers: { "content-type": "application/json; charset=utf-8" }, ...init });
const html404 = () => new Response("<!DOCTYPE html><title>404</title>", { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
const bucket = files => ({ gets: [], async get(k) { this.gets.push(k); return k in files ? { json: async () => files[k] } : null; } });
const fakeCache = () => { const m = new Map(); return { m, async match(u) { return m.get(u) || undefined; }, async put(u, r) { m.set(u, r); } }; };
const fetcher = routes => { const f = async u => { f.calls.push(u); const r = routes[u]; return r ? r() : html404(); }; f.calls = []; return f; };

test("a file held only in the bucket is read from the bucket: the site is never asked", async () => {
  const SITE = bucket({ "timezones.json": { zones: ["Europe/Zagreb"] } }), f = fetcher({});
  const load = makeLoader({ env: { SITE }, fetchImpl: f, cache: fakeCache() });
  assert.deepEqual(await load("timezones.json"), { zones: ["Europe/Zagreb"] });
  assert.equal(f.calls.length, 0);
});

test("a file the bucket does not hold falls back to the site", async () => {
  const f = fetcher({ "https://recordatlas.org/old.json": () => json({ a: 1 }) });
  const load = makeLoader({ env: { SITE: bucket({}) }, fetchImpl: f, cache: fakeCache() });
  assert.deepEqual(await load("old.json"), { a: 1 });
  assert.deepEqual(f.calls, ["https://recordatlas.org/old.json"]);
});

test("with no bucket bound (a local run, a test) it behaves as before: the site, through the cache", async () => {
  const f = fetcher({ "https://recordatlas.org/x.json": () => json({ ok: true }) }), cache = fakeCache();
  const load = makeLoader({ env: {}, fetchImpl: f, cache });
  assert.deepEqual(await load("x.json"), { ok: true });
  assert.ok(cache.m.has("https://recordatlas.org/x.json"));
});

test("a cached error page is a miss, not an answer: it is refetched, and the good copy replaces it", async () => {
  const cache = fakeCache(); cache.m.set("https://recordatlas.org/timezones.json", html404());
  const f = fetcher({ "https://recordatlas.org/timezones.json": () => json({ zones: [] }) });
  const load = makeLoader({ env: {}, fetchImpl: f, cache });
  assert.deepEqual(await load("timezones.json"), { zones: [] });
  assert.equal(f.calls.length, 1);
  assert.equal(cache.m.get("https://recordatlas.org/timezones.json").status, 200);
});

test("a 404, or an HTML page served with a 200, is an error and is never cached", async () => {
  const cache = fakeCache();
  const f = fetcher({ "https://recordatlas.org/soft.json": () => new Response("<!DOCTYPE html>", { status: 200, headers: { "content-type": "text/html" } }) });
  const load = makeLoader({ env: {}, fetchImpl: f, cache });
  await assert.rejects(load("missing.json"), /404/);
  await assert.rejects(load("soft.json"), /not JSON/);
  assert.equal(cache.m.size, 0);
});

test("a parsed file is kept for ten minutes and then read again", async () => {
  let t = 0; const SITE = bucket({ "a.json": { n: 1 } });
  const load = makeLoader({ env: { SITE }, now: () => t });
  await load("a.json"); t = 9 * 60 * 1000; await load("a.json");
  assert.equal(SITE.gets.length, 1);
  t = 11 * 60 * 1000; await load("a.json");
  assert.equal(SITE.gets.length, 2);
});

test("only a relative published path is accepted: no leading slash, no .., no NUL", async () => {
  assert.equal(safeName("g/paz.json"), "g/paz.json");
  for (const bad of ["", "/etc/x", "../x", "a/../b", "a\0b", null]) assert.equal(safeName(bad), null, String(bad));
  const SITE = bucket({}); const load = makeLoader({ env: { SITE } });
  await assert.rejects(load("../secret"), /not a published path/);
  assert.equal(SITE.gets.length, 0);
});

test("looksJson rejects HTML and non-2xx", () => {
  assert.equal(looksJson(json({})), true);
  assert.equal(looksJson(html404()), false);
  assert.equal(looksJson(new Response("x", { status: 200, headers: { "content-type": "text/html" } })), false);
});
