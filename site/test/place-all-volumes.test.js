/* A place page lists every volume it holds, not the first twenty: «how do i see all 148?» (Pazin, 3 Dec 2026). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const page = fs.readFileSync(path.join(here, "../src/pages/place/[id].astro"), "utf8");

test("the volume list is not cut at twenty", () => {
  assert.match(page, /const cs = csAll;/);
  assert.doesNotMatch(page, /csAll\.slice\(/);
});

test("a heading that says 'the first N listed' always has a way to the rest", () => {
  assert.match(page, /the first \$\{/);
  assert.match(page, /det\.volumesAt && volTotal > rows\.length \+ extraVols\.length/);
});

test("no place has so many collections that listing them all breaks the page budget", () => {
  const f = path.join(here, "../src/data/places-full.json");
  if (!fs.existsSync(f)) return;                       // a built file; absent in a bare checkout
  const places = JSON.parse(fs.readFileSync(f, "utf8")).places || [];
  const worst = Math.max(...places.map((p) => (p.collections || []).length));
  assert.ok(worst < 400, `a place has ${worst} collections: list them in pages before rendering them all`);
});
