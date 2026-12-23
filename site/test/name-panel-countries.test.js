/* A name panel that agrees with itself («Farley», a public surname).

   Four things David saw on one search:
   1. the heading said «7 countries» and the bars showed thirteen rows, «9 more countries» folded under four;
   2. «What to do, in order» offered three countries whatever the name;
   3. the map flew to a village of that name, drew no dot (no books are catalogued there) and said nothing;
   4. a western longitude read «-88.57°E».
   The helpers are cut out of RecordMap.astro and run for real; the wiring is read from its source. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/components/RecordMap.astro"), "utf8");

function fn(name) {
  const i = src.indexOf(`  function ${name}(`);
  assert.ok(i > -1, `${name} is in RecordMap.astro`);
  const j = src.indexOf("\n  }\n", i);
  return src.slice(i, j + 5);
}
const ctx = { CNAME: { US: "United States of America", GB: "United Kingdom", IE: "Ireland", IN: "India", AU: "Australia", CA: "Canada" } };
vm.createContext(ctx);
vm.runInContext(["fmtLL", "nameUndated", "nameCountries", "moreCountries"].map(fn).join("\n"), ctx);
const run = (code) => vm.runInContext(code, ctx);

// An invented record shaped like the surname shard's: notable people (tl), archive counts (tla), and countries the records name with no date.
const farley = {
  tl: { US: [1780, 1900], GB: [1840], IE: [1840], IN: [1920] },
  tla: { US: [1850], AU: [1900] },
  countries: [
    { cc: "US", how: "wikidata" }, { cc: "CA", how: "register" }, { cc: "AU", how: "archive" },
    { cc: "IE", how: "register" }, { cc: "AR", how: "curated" }, { cc: "JE", how: "archive" }, { cc: "PH", how: "register" },
  ],
};

test("the heading counts the countries the bars draw: notable ∪ archive ∪ undated, each once", () => {
  ctx.r = farley;
  const cc = run("nameCountries(r)");
  assert.deepEqual([...cc].sort(), ["AR", "AU", "CA", "GB", "IE", "IN", "JE", "PH", "US"]);
  assert.equal(cc.length, new Set(cc).size);
  // the surname index alone listed seven; the heading no longer uses that list
  assert.equal(farley.countries.length, 7);
  assert.ok(cc.length > farley.countries.length);
});

test("undated countries are only those the records name and no dated series covers, by country name", () => {
  ctx.r = farley;
  assert.deepEqual([...run("nameUndated(r)")], ["Argentina", "Canada", "Jersey", "Philippines"].map((n) => ({ Argentina: "AR", Canada: "CA", Jersey: "JE", Philippines: "PH" })[n]));
});

test("«N more countries» counts different countries, not rows (a country can have a notable row and an archive row)", () => {
  ctx.rows = [{ cc: "US" }, { cc: "GB" }, { cc: "IE" }, { cc: "IN" }, { cc: "US" }, { cc: "AU" }, { cc: "AU" }, { cc: "CA" }];
  assert.equal(run("moreCountries(rows, 4, 14)"), 2, "US was already shown; AU counts once");
  assert.equal(run("moreCountries(rows, 6, 14)"), 1, "AU already shown by row 5");
  assert.equal(run("moreCountries(rows, 8, 14)"), 0);
});

test("the heading and the fold use those helpers, and the plan no longer stops at three", () => {
  assert.match(src, /var nccs = nameCountries\(nrow\)\.length;/);
  // the bars now list every country in one closed fold (no «9 more countries» inside it, no cap of fourteen rows)
  assert.doesNotMatch(src, /moreCountries\(rows, 4, 14\) \+ " " \+ T\("more countries"\)/);
  assert.match(src, /rows\.forEach\(function \(row, ri\) \{/);
  assert.match(src, /ccs = ccs\.slice\(0, 40\); if \(!ccs\.length\) return "";/);
  assert.ok(!/ccs = ccs\.slice\(0, 3\)/.test(src), "the cap of three is gone");
  assert.match(src, /\.ra-plan-c\) \{[^}]*flex-wrap: wrap/, "the chips wrap on a narrow screen");
});

test("coordinates name their hemisphere: 88.57°W, not -88.57°E", () => {
  assert.equal(run("fmtLL(37.0463, -88.5686)"), "37.05°N 88.57°W");
  assert.equal(run("fmtLL(-33.8688, 151.2093)"), "33.87°S 151.21°E");
  assert.equal(run("fmtLL(-12.5, -70.25)"), "12.50°S 70.25°W");
  assert.ok(!/toFixed\(2\) \+ "\\u00b0E"/.test(src), "no coordinate is printed with a bare «°E»");
});

test("a name whose place has no books does not send the map there; the note is inside the place's fold and the counter is left alone", () => {
  // moved by the answer-first panel: the map keeps the name's countries (surnLeads), and the line that used to sit above the answer is the first line inside «It is also a place»
  assert.match(src, /var noOwnDots = exactPl && !nearestBooks\(top\[1\], top\[2\], 4\)\.some\(function \(x\) \{ return x\.d < 1\.5 && fold\(x\.p\.n\) === fold\(top\[0\]\); \}\);/);
  assert.match(src, /places shown/, "the counter is still there");
  const i = src.indexOf('class="ra-nodots');
  assert.ok(i > -1 && src.lastIndexOf('<details class="ra-juris ra-alsopl', i) > i - 700, "the note comes after the fold opens, so it is folded");
  assert.match(src, /if \(noOwnDots\)\s*h\.push\('<p class="ra-nodots ra-who">'/);
});

// The plan's chips were still twelve on the live site after the cap inside namePlan was lifted: the list handed to it had
// already been cut to twelve by the cap on the per-country source lists. The plan takes the list from before that cut.
test("the plan is given every country; only the per-country source lists stop at twelve", () => {
  const cut = src.indexOf("order = order.slice(0, 12);");
  const all = src.indexOf("var orderAll = order.slice();");
  assert.ok(all > -1 && all < cut, "the full list is kept before the cut to twelve");
  // the plan's list is every country the name is in (the heading's own count), strongest first; only a given name with a surname keeps the old list
  assert.match(src, /var planCC = tailName \? orderAll\.filter\(function \(cc\) \{ return cc && natProviders\(cc\)\.length; \}\) : nameRank\(names\[0\]\);/);
  assert.match(src, /h\.push\(namePlan\(planCC, term\)\);/, "the plan reads the full list");
  assert.match(src, /var withSrc = order\.filter\(/, "the folded lists are still the capped ones");
  assert.match(src, /withSrc\.forEach\(function \(cc, i\) \{/);
});
