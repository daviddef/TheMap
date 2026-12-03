/* GET /v1/news: place headlines from a public RSS feed. Tested on invented feeds: no network. */
import test from "node:test";
import assert from "node:assert/strict";
import { makeNews, parseFeed, decode, feedUrl } from "../../workers/api/src/news.js";
import { makeHandler } from "../../workers/api/src/handler.js";

const FEED = `<?xml version="1.0"?><rss><channel><title>x</title>
<item><title>Flood waters ease in Brisbane &amp; Ipswich - ABC News</title><link>https://news.google.com/rss/articles/AAA</link><pubDate>Thu, 03 Dec 2026 02:10:00 GMT</pubDate><description>&lt;a href="x"&gt;snippet that must not be kept&lt;/a&gt;</description><source url="https://www.abc.net.au">ABC News</source></item>
<item><title><![CDATA[Council opens "new" bridge - The Guardian]]></title><link>https://news.google.com/rss/articles/BBB</link><pubDate>Wed, 02 Dec 2026 20:00:00 GMT</pubDate><source url="https://theguardian.com">The Guardian</source></item>
<item><title>Flood waters ease in Brisbane &amp; Ipswich - Courier Mail</title><link>https://news.google.com/rss/articles/CCC</link><source url="https://couriermail.com.au">Courier Mail</source></item>
<item><title>Unsafe link item - Evil</title><link>javascript:alert(1)</link><source url="https://e.example">Evil</source></item>
<item><title>Third real item - Herald</title><link>https://news.google.com/rss/articles/DDD</link><source url="https://h.example">Herald</source></item>
</channel></rss>`;

test("a feed becomes headline, outlet, link and date only; the outlet is cut off the title; a snippet is never kept", () => {
  const items = parseFeed(FEED, 5);
  assert.deepEqual(items.map(i => i.source), ["ABC News", "The Guardian", "Herald"]);
  assert.equal(items[0].title, "Flood waters ease in Brisbane & Ipswich");
  assert.equal(items[1].title, 'Council opens "new" bridge');
  assert.equal(items[0].published, "2026-12-03T02:10:00.000Z");
  assert.deepEqual(Object.keys(items[0]).sort(), ["link", "published", "source", "title"]);
  assert.ok(!JSON.stringify(items).includes("snippet"), "no article text");
  assert.ok(items.every(i => i.link.startsWith("https://")), "a javascript: link is dropped");
});

test("the same headline from two outlets is shown once, and the limit holds", () => {
  assert.equal(parseFeed(FEED, 5).filter(i => /Flood waters/.test(i.title)).length, 1);
  assert.equal(parseFeed(FEED, 2).length, 2);
  assert.deepEqual(parseFeed("not a feed"), []);
});

test("entities and stray tags are decoded and stripped, never passed on", () => {
  assert.equal(decode("a &#39;b&#39; &#x26; c &lt;b&gt;x&lt;/b&gt;"), "a 'b' & c x");
  assert.equal(decode("&#99999999999; ok"), "ok");
});

test("the feed address carries the place, the week and the country edition", () => {
  const u = feedUrl("Zagreb Croatia", "HR");
  assert.match(u, /^https:\/\/news\.google\.com\/rss\/search\?q=/);
  assert.match(decodeURIComponent(u), /"Zagreb Croatia" when:7d/);
  assert.match(u, /gl=HR&ceid=HR:en/);
  assert.match(feedUrl("Perth", null), /gl=US/);
});

function fakeCache() { const m = new Map(); return { async match(k) { const r = m.get(k); return r ? r.clone() : undefined; }, async put(k, r) { m.set(k, r); } }; }

test("an answer is cached, so a second ask does not reach the feed", async () => {
  let calls = 0, asked;
  const news = makeNews({ fetchImpl: async (u, o) => { calls++; asked = { u, o }; return new Response(FEED, { status: 200 }); }, cache: fakeCache(), now: () => Date.UTC(2026, 11, 3) });
  const a = await news({ q: "Brisbane Australia", country: "au", limit: "2" });
  const b = await news({ q: "brisbane australia", country: "AU", limit: 2 });
  assert.equal(calls, 1); assert.equal(a.status, 200);
  assert.equal(b.body.count, 2); assert.equal(a.body.asOf, "2026-12-03T00:00:00.000Z");
  assert.doesNotMatch(JSON.stringify(asked.o.headers), /cookie|authorization/i);
});

test("a bad query is refused; a feed that fails is said plainly, not cached and never invented", async () => {
  const cache = fakeCache();
  const news = makeNews({ fetchImpl: async () => new Response("no", { status: 503 }), cache });
  assert.equal((await news({ q: "x" })).status, 400);
  const r = await news({ q: "Pazin Croatia" });
  assert.equal(r.status, 502); assert.equal(r.body.unavailable, true);
  assert.equal(r.body.upstream, 503);
  let calls = 0; const again = makeNews({ fetchImpl: async () => { calls++; return new Response("no", { status: 503 }); }, cache });
  assert.equal((await again({ q: "Pazin Croatia" })).status, 502); assert.equal(calls, 0, "a recent failure is remembered for a few minutes, not asked again on every tap");
  const thrown = makeNews({ fetchImpl: async () => { throw new Error("secret detail"); } });
  const t = await thrown({ q: "Pazin" }); assert.equal(t.status, 502); assert.doesNotMatch(JSON.stringify(t.body), /secret/);
});

test("the route is GET /v1/news, open to any site, cached half an hour, and absent when no news dependency is given", async () => {
  const news = makeNews({ fetchImpl: async () => new Response(FEED, { status: 200 }), cache: null });
  const handle = makeHandler({}, { news });
  const r = await handle(new Request("https://api.test/v1/news?q=Brisbane%20Australia&country=AU"), {});
  assert.equal(r.status, 200); assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.match(r.headers.get("cache-control"), /max-age=1800/);
  assert.equal((await r.json()).items.length, 2);
  const bad = await handle(new Request("https://api.test/v1/news?q="), {}); assert.equal(bad.status, 400);
  const without = await makeHandler({})(new Request("https://api.test/v1/news?q=Brisbane"), {});
  assert.equal(without.status, 404);
});
