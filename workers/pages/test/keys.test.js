import test from "node:test";
import assert from "node:assert/strict";
import worker, { keyFor, originFor, cacheControlFor, corsFor, encodingFor, unchanged } from "../src/index.js";

test("a folder is its index.html", () => {
  assert.equal(keyFor("/"), "index.html");
  assert.equal(keyFor("/place/senj/"), "place/senj/index.html");
});
test("a file is itself, accents decoded", () => {
  assert.equal(keyFor("/p/senj.json"), "p/senj.json");
  assert.equal(keyFor("/surname/%C5%BEubrini%C4%87/"), "surname/žubrinić/index.html");
});
test("traversal and bad escapes are refused", () => {
  assert.equal(keyFor("/a/../b"), null);
  assert.equal(keyFor("/%E0%A4%A"), null);
});

test("the origin URL always stays on the origin host", () => {
  assert.equal(originFor("https://recordatlas.org", "/place/senj/", "?x=1"), "https://recordatlas.org/place/senj/?x=1");
  assert.equal(originFor("https://recordatlas.org/", "/a", ""), "https://recordatlas.org/a");
  for (const p of ["//evil.com/x", "///evil.com", "//place//senj/", "/\\evil.com"]) {
    const u = new URL(originFor("https://recordatlas.org", p, ""));
    assert.equal(u.host, "recordatlas.org", p);
  }
});

test("html is marked no-transform, data files are not", () => {
  assert.match(cacheControlFor("place/senj/index.html"), /no-transform/);
  assert.doesNotMatch(cacheControlFor("surnames.json"), /no-transform/);
});

test("CORS is for the research publications and nothing else", () => {
  assert.equal(corsFor("/research-sessions.json"), true);
  assert.equal(corsFor("/research-receipts/defranceschi.json"), true);
  for (const p of ["/", "/place/senj/", "/p/senj.json", "/research-sessions.json.bak", "/research-receipts", "/my-research/", "/a/research-receipts/x.json"]) assert.equal(corsFor(p), false, p);
});

test("a receipt answered from R2 carries Access-Control-Allow-Origin *, and a place page does not", async () => {
  const obj = (body) => ({ body, httpEtag: '"e"' });
  const env = { ORIGIN: "https://example.invalid", SITE: { get: async (k) => obj(k), head: async () => null } };
  const get = (path, method = "GET") => worker.fetch(new Request("https://recordatlas.org" + path, { method }), env);
  const r = await get("/research-receipts/defranceschi.json");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.equal((await get("/research-sessions.json")).headers.get("access-control-allow-origin"), "*");
  assert.equal((await get("/research-receipts/defranceschi.json", "HEAD")).headers.get("access-control-allow-origin"), "*");
  assert.equal((await get("/place/senj/")).headers.get("access-control-allow-origin"), null);
  assert.equal((await get("/research-receipts/x.json", "POST")).status, 405);   // GET and HEAD only
});

test("a receipt that R2 does not hold yet is answered by the origin, with the header too", async () => {
  const env = { ORIGIN: "https://example.invalid", SITE: { get: async () => null, head: async () => null } };
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  try {
    const r = await worker.fetch(new Request("https://recordatlas.org/research-receipts/falco.json"), env);
    assert.equal(r.headers.get("x-served-from"), "origin");
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
  } finally { globalThis.fetch = real; }
});

/* Node does not compress: Cloudflare's runtime does that from the content-encoding header. What is checked here is what the Worker asks for. */
const page = '<!doctype html><p>Senj</p>';
const site = { ORIGIN: "https://example.invalid", SITE: { get: async () => ({ body: page, httpEtag: '"abc"' }), head: async () => null } };
const ask = (path, headers = {}, cf, method = "GET") => {
  const req = new Request("https://recordatlas.org" + path, { method, headers });
  if (cf) Object.defineProperty(req, "cf", { value: cf });
  return worker.fetch(req, site);
};

test("the encoding is one the reader takes, brotli first", () => {
  assert.equal(encodingFor("gzip, deflate, br, zstd"), "br");
  assert.equal(encodingFor("gzip, deflate"), "gzip");
  assert.equal(encodingFor("br;q=0, gzip"), "gzip");
  assert.equal(encodingFor("br;q=0.5, gzip;q=1.0"), "br");
  assert.equal(encodingFor("*"), "br");
  assert.equal(encodingFor("*;q=0"), null);
  for (const none of ["", null, undefined, "identity", "deflate", "gzip;q=0"]) assert.equal(encodingFor(none), null, String(none));
});

test("a page is sent compressed to a reader who takes it, and keeps no-transform", async () => {
  const r = await ask("/", { "accept-encoding": "gzip, br" });
  assert.equal(r.headers.get("content-encoding"), "br");
  assert.equal(r.headers.get("vary"), "accept-encoding");
  assert.equal(r.headers.get("etag"), 'W/"abc"');
  assert.match(r.headers.get("cache-control"), /no-transform/);
  assert.equal(await r.text(), page);
});

test("a reader who takes no encoding gets the page as stored", async () => {
  const r = await ask("/");
  assert.equal(r.headers.get("content-encoding"), null);
  assert.equal(r.headers.get("etag"), '"abc"');
  assert.equal(r.headers.get("vary"), "accept-encoding");
});

test("what the browser sent outranks the header Cloudflare rewrote", async () => {
  assert.equal((await ask("/", { "accept-encoding": "br, gzip" }, { clientAcceptEncoding: "gzip" })).headers.get("content-encoding"), "gzip");
  assert.equal((await ask("/", { "accept-encoding": "br, gzip" }, { clientAcceptEncoding: "" })).headers.get("content-encoding"), null);
  assert.equal((await ask("/", { "accept-encoding": "gzip" }, {})).headers.get("content-encoding"), "gzip");
});

test("other files are left to Cloudflare to compress", async () => {
  const r = await ask("/index.json", { "accept-encoding": "br" });
  assert.equal(r.headers.get("content-encoding"), null);
  assert.equal(r.headers.get("etag"), '"abc"');
  assert.equal(r.headers.get("vary"), null);
});

test("a copy the reader already holds is answered 304 with no body, strong or weak", async () => {
  for (const held of ['"abc"', 'W/"abc"', '"zzz", W/"abc"', "*"]) {
    const r = await ask("/", { "if-none-match": held, "accept-encoding": "br" });
    assert.equal(r.status, 304, held);
    assert.equal(await r.text(), "");
    assert.equal(r.headers.get("etag"), 'W/"abc"');
    assert.equal(r.headers.get("content-encoding"), null);
    assert.match(r.headers.get("cache-control"), /max-age=600/);
  }
  assert.equal((await ask("/research-sessions.json", { "if-none-match": 'W/"abc"' })).headers.get("access-control-allow-origin"), "*");
  assert.equal((await ask("/research-sessions.json", { "if-none-match": 'W/"abc"' })).status, 304);
  assert.equal((await ask("/", { "if-none-match": '"old"' })).status, 200);
});

test("HEAD says how a page would be sent and sends none of it", async () => {
  const r = await ask("/", { "accept-encoding": "br" }, undefined, "HEAD");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-encoding"), "br");
  assert.equal(await r.text(), "");
});

test("unchanged compares the tag and nothing else", () => {
  assert.equal(unchanged(null, '"abc"'), false);
  assert.equal(unchanged('"ab"', '"abc"'), false);
  assert.equal(unchanged('W/"abc"', '"abc"'), true);
});
