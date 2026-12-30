/* Roadmap 1.3 (28 Dec 2026): the place page answers first. The register list follows the summary instead of sitting under four thousand pixels of advice;
 * a district bracket that only repeats the name is dropped from the heading; the country's sources have one heading, not two. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/pages/place/[id].astro", import.meta.url), "utf8");
const at = (needle) => { const i = src.indexOf(needle); assert.ok(i > 0, "missing: " + needle); return i; };

test("the volumes come straight after the summary, before the advice and the table of who held the ground", () => {
  const glance = at("<PlaceGlance"), vols = at('<section id="ra-vols">'), begin = at("<WhereToBegin"), held = at('<section id="held">');
  assert.ok(glance < vols && vols < begin && vols < held, "order: summary, volumes, then the rest");
});

test("«Senj (Senj)» is shown as «Senj»", () => {
  assert.match(src, /const shown = String\(place\.name\)\.replace\(\/\^\(\.\+\?\) \\\(\\1\\\)\/, "\$1"\);/);
  assert.match(src, /title=\{titleName\}/);
  const shown = (n) => String(n).replace(/^(.+?) \(\1\)/, "$1");
  assert.equal(shown("Senj (Senj)"), "Senj");
  assert.equal(shown("Pazin (Pazin)"), "Pazin");
  assert.equal(shown("Rovinj (Rovigno)"), "Rovinj (Rovigno)", "a bracket that is another name stays");
});

test("the country's sources have one heading: the pointer is shown only when the full list is not", () => {
  assert.match(src, /sourcesMoved && !\(national\.length > 0 && !nationalShared\)/);
});

/* Roadmap 1.1 (28 Dec 2026): the home page says in one visible sentence what it is: the h1 on a phone, the card's sub line on a wide screen. */
test("the front door says what the Atlas is, in one sentence, on both layouts", () => {
  const home = readFileSync(new URL("../src/pages/index.astro", import.meta.url), "utf8");
  assert.match(home, /<h1 class="ra-sr fd2-h1">Where your family's records are kept, and how to see them<\/h1>/);
  assert.match(readFileSync(new URL("../public/js/front-door-v2.js", import.meta.url), "utf8"), /Where your family\\u2019s records are kept, and how to see them\./);
  assert.doesNotMatch(readFileSync(new URL("../public/front-door-v2.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""), /\.ra-sr\.fd2-h1/, "the h1 stays screen-reader-only on a phone: the search box is the first thing there");
});

test("the steps of «Where to begin» are one closed fold that opens on paper and for a #hash (roadmap 1.3)", async () => {
  const fs = await import("node:fs");
  const wtb = fs.readFileSync(new URL("../src/components/WhereToBegin.astro", import.meta.url), "utf8");
  assert.match(wtb, /<details class="wtb-fold print-open">\s*<summary>The steps in order/, "a closed details, not open by default");
  assert.ok(wtb.indexOf('<div class="wtb-year">') < wtb.indexOf('<details class="wtb-fold'), "the year box (the answer) is above the fold");
  assert.ok(wtb.indexOf('<ol class="wtb-steps">') > wtb.indexOf('<details class="wtb-fold'), "the steps are inside it");
  assert.match(wtb, /<\/ol>\s*<\/details>\s*<script is:inline src=\{u\("\/js\/folds\.js"\)\} defer>/);
  const js = fs.readFileSync(new URL("../public/js/folds.js", import.meta.url), "utf8");
  assert.match(js, /addEventListener\("beforeprint"[\s\S]*details\.print-open[\s\S]*d\.open = true/);
  assert.match(js, /addEventListener\("afterprint"/);
  assert.match(js, /addEventListener\("hashchange", openFor\)/);
  /* the script runs: a closed fold holding the target opens, and one that was opened for print closes again */
  const calls = []; const mk = (open) => ({ open, tagName: "DETAILS" });
  const f = mk(false), el = { parentElement: f, scrollIntoView() { calls.push("scroll"); } }, handlers = {};
  const g = { location: { hash: "#x" }, document: { getElementById: () => el, querySelectorAll: () => [f] }, decodeURIComponent, addEventListener: (n, h) => (handlers[n] = h) };
  new Function("addEventListener", "location", "document", "decodeURIComponent", js)(g.addEventListener, g.location, g.document, decodeURIComponent);
  assert.equal(f.open, true, "opened for the hash");
  f.open = false; handlers.beforeprint(); assert.equal(f.open, true, "opened for print"); handlers.afterprint(); assert.equal(f.open, false, "closed again");
});

test("the year box answers in four lines: whose archive, what it costs, who to write to, and the volumes (roadmap 1.3)", async () => {
  const fs = await import("node:fs");
  const wtb = fs.readFileSync(new URL("../src/components/WhereToBegin.astro", import.meta.url), "utf8");
  assert.match(wtb, /class="wtb-yera"/);
  assert.match(wtb, /What it costs:/);
  assert.match(wtb, /Who to write to:/);
  assert.match(wtb, /class="wtb-ycount"/);
  assert.match(wtb, /WTB_CT: CT/, "the contacts of the archives the eras name travel with the page, once each");
  assert.match(wtb, /i: e\.filedUnder \|\| \[\]/);
  /* the cost line counts the volumes that cover the year, by access class, cheapest first */
  assert.match(wtb, /COST\.concat\(\["unsurveyed"\]\)/);
});
