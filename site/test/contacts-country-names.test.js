import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

// contacts.astro names every harvested country with Intl.DisplayNames, which THROWS on a code it does not know.
// The Atlas's own code for Taiwan is CN-TW; that crashed all 16 slices of a deploy that PR checks had passed.
const page = readFileSync(new URL("../src/pages/contacts.astro", import.meta.url), "utf8");
const root = new URL("../../data/contacts/", import.meta.url);
const regions = new Intl.DisplayNames(["en"], { type: "region" });
const override = new Set([...page.matchAll(/"([A-Z]{2}-[A-Z]{2,3})":\s*"/g)].map((m) => m[1]));

test("every country code a contacts source is filed under can be named on /contacts/", () => {
  const codes = new Set();
  for (const src of readdirSync(root, { withFileTypes: true })) {
    if (!src.isDirectory()) continue;
    for (const f of readdirSync(new URL(src.name + "/", root))) {
      const m = f.match(/^([A-Z]{2}(?:-[A-Z]{2,3})?)\.json\.gz$/);
      if (m) codes.add(m[1]);
    }
  }
  assert.ok(codes.size > 50, "found the harvested country files");
  const bad = [];
  for (const cc of codes) {
    if (override.has(cc)) continue;
    try { regions.of(cc); } catch (e) { bad.push(cc); }
  }
  assert.deepEqual(bad, [], "codes Intl.DisplayNames rejects and contacts.astro does not name: add them to SAY_CC");
});
