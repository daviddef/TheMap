import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = readFileSync(new URL("../src/layouts/Base.astro", import.meta.url), "utf8");

test("opening the menu clears the orange news dot and marks the day seen", () => {
  const i = base.indexOf('burger.addEventListener("click"');
  assert.ok(i > 0, "burger click handler present");
  const h = base.slice(i, i + 2200);
  assert.match(h, /burger\.classList\.remove\("fresh"\)/);
  assert.match(h, /localStorage\.setItem\("ra-news-seen"/);
  assert.match(h, /data-latest/);
});

test("a plain 'My research' line stays in the phone menu beside the family picker", () => {
  assert.match(base, /class:list=\{\["ra-dr-fallback"/);
  const m = base.match(/if \(mq\.matches\) \{ slot\.appendChild\(lines\);([^}]*)\}/);
  assert.ok(m, "phone branch of place() found");
  assert.match(m[1], /fb\.hidden = false/);
  assert.doesNotMatch(m[1], /fb\.hidden = true/);
});

// Base.astro is inlined into EVERY page. The surname pages sit at about 59,700 bytes on average against a
// 60,000-byte gate in check-built.py, and the gate only runs at deploy, so a long comment here once passed
// every PR check and then blocked two deploys (13 Dec 2026: +838 bytes per page took the average to 60,493).
// 4e1063bd (the last build that passed the gate) was 47,882 bytes; this ceiling leaves the same ~120 bytes of slack.
test("Base.astro stays small enough for the surname-page byte budget", () => {
  assert.ok(Buffer.byteLength(base, "utf8") <= 48150,
    "Base.astro grew past 48,150 bytes: every byte is repeated on all 34,430 surname pages. Move code to /js/ or shorten it.");
});

// A new What's new line must not change the HTML of every generated page: that forced the full build (a button move took 30 minutes).
// The newest date lives in /whats-new-latest.json and public/js/news-dot.js sets data-latest after load.
test("the newest What's new date is not printed into every page", () => {
  assert.doesNotMatch(base, /whats-new\.json/, "Base.astro must not import the news data");
  assert.doesNotMatch(base, /data-latest=\{/, "the nav must not carry the date at build time");
  assert.match(base, /src=\{u\("\/js\/news-dot\.js"\)\}/);
  const dot = readFileSync(new URL("../public/js/news-dot.js", import.meta.url), "utf8");
  assert.match(dot, /whats-new-latest\.json/);
  assert.match(dot, /setAttribute\("data-latest"/);
  assert.match(dot, /ra-news-latest/);
  const pill = readFileSync(new URL("../public/js/inventory-pill.js", import.meta.url), "utf8");
  assert.match(pill, /ra-news-latest/, "the volumes pill is told when the date arrives");
  const ep = readFileSync(new URL("../src/pages/whats-new-latest.json.js", import.meta.url), "utf8");
  assert.match(ep, /latest/);
});
