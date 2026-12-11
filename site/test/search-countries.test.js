// «Japan» in the search box offered Japan (Texas), Japanci, Japanese Village One and Japantown, and no Japan.
// The country opened on Enter but could not be PICKED. The dropdown now has a Countries section above the places.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/components/RecordMap.astro", import.meta.url), "utf8");

function sugCountriesFn() {
  const m = /function sugCountries\(f\) \{[\s\S]*?\n  \}\n/.exec(src);
  assert.ok(m, "sugCountries is defined");
  const fold = (x) => String(x).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // eslint-disable-next-line no-new-func
  return (cpts) => new Function("fold", "cpts", m[0] + "; return sugCountries;")(fold, cpts);
}
const CPTS = [
  { cc: "JP", n: "Japan" }, { cc: "JO", n: "Jordan" }, { cc: "JM", n: "Jamaica" },
  { cc: "IE", n: "Ireland" }, { cc: "NE", n: "Niger" }, { cc: "NG", n: "Nigeria" }, { cc: "GN", n: "Guinea" },
  { cc: "GQ", n: "Equatorial Guinea" }, { cc: "GW", n: "Guinea-Bissau" }, { cc: "CI", n: "Côte d'Ivoire" },
];

test("typing Japan offers the country first", () => {
  const f = sugCountriesFn()(CPTS);
  assert.deepEqual(f("japan").map((c) => c.cc), ["JP"]);
  assert.deepEqual(f("jap").map((c) => c.cc), ["JP"]);
});
test("an exact name outranks a longer one that starts with it", () => {
  const f = sugCountriesFn()(CPTS);
  assert.deepEqual(f("guinea").map((c) => c.cc), ["GN", "GW"]);
  assert.deepEqual(f("niger").map((c) => c.cc), ["NE", "NG"]);
});
test("accents and two-letter codes both find a country; at most three", () => {
  const f = sugCountriesFn()(CPTS);
  assert.deepEqual(f("cote").map((c) => c.cc), ["CI"]);
  assert.deepEqual(f("jp").map((c) => c.cc), ["JP"]);
  assert.ok(f("j").length <= 3);
});
test("before the country list has loaded there is nothing to offer, not an error", () => {
  assert.deepEqual(sugCountriesFn()([])("japan"), []);
});
test("the dropdown draws the section, picking it opens the country, and a late country list redraws", () => {
  assert.match(src, /kind: "country", c: c/);
  assert.match(src, /row\.kind === "country"/);
  assert.match(src, /openCountry\(cc0\)/);
  assert.match(src, /if \(!cpts\.length\) cptsReady\.then/);
  // every redraw carries the country rows forward, or the later one erases them
  const calls = src.match(/sugRender\(places, [^;]*\);/g) || [];
  assert.ok(calls.length >= 4);
  for (const c of calls) assert.match(c, /sugCtry/, c);
});
