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
