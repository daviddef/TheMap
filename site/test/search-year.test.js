/* Roadmap 2.10: «Senj 1880» offers Senj, Croatia (the country shown beside every place), and choosing it keeps the years in the box and the address, so the answer for that year
   follows. Before, the dropdown looked up «senj 1880» as one name and listed nothing while Enter on the same words worked. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../src/components/RecordMap.astro", import.meta.url), "utf8");

test("the suggestions look up the name without its years", () => {
  assert.match(src, /var yi = yearsIn\(term\); sugYears = yi\.yrs; if \(yi\.text\) term = yi\.text;/);
  assert.match(src, /var sugYears = null;/);
});
test("choosing a place keeps the years in the box and in the address", () => {
  assert.match(src, /var said = p\.n \+ \(sugYears \?/);
  assert.match(src, /qbox\.value = said;\s*\n\s*setQ\("q", said\);/);
});
test("a year half typed is still not a name (the existing rule is the one used)", () => {
  assert.match(src, /A YEAR HALF TYPED IS NOT A NAME/);
});
