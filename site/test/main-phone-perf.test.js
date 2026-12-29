/* THE MAIN PAGE ON A PHONE, ITS FIRST LOAD, AND ITS CONTROLS' NAMES (13 Dec 2026).
   Measured live on a 375px phone: the first screen was entirely the «Why are you here?» chooser (eight doors, four links) and the map was below it; first load asked for
   168 map tiles of places (pi/*.json) within three seconds of opening whether or not anybody searched; 15 links and buttons had no accessible name; map buttons were 26px.
   Held here by reading the source (a browser is not in the test run): what each file says, in the order it has to say it. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, rel), "utf8");
const JS = read("../public/js/front-door-v2.js");
const CSS = read("../public/front-door-v2.css");
const MAP = read("../src/components/RecordMap.astro");
const INV = read("../src/components/InventoryPill.astro");

test("a phone's card is one row of ways in: find a record, plan my research, read an old register, and More", () => {
  assert.match(JS, /var quick = el\("div", "fd2-quick"\)/);
  for (const t of ["Find a record", "Plan my research", "Read an old register"]) assert.ok(JS.includes('["' + t + '"'), t);
  assert.match(JS, /el\("button", "fd2-qb fd2-qmore", "More"\)/);
  const row = JS.slice(JS.indexOf("[[\"Find a record\""), JS.indexOf("quick.appendChild(moreB)"));
  assert.match(row, /d\.act === "go"[\s\S]*b\.href = url\(d\.href\)/, "the plan and read doors are links to their pages, as on the card");
  assert.match(row, /expand\(true\); showGuide\(d\.id\)/, "the find door opens the card on its own guide");
});
test("the whole chooser opens from More and folds back with Fewer options; the doors are still built", () => {
  assert.match(JS, /moreB\.addEventListener\("click", function \(\) \{ expand\(true\);/);
  assert.match(JS, /less\.addEventListener\("click", function \(\) \{ expand\(false\);/);
  assert.match(JS, /stage\.classList\.toggle\("fd2-expanded", on\)/);
  assert.match(JS, /card\.append\(quick, less, head, tiles, guide, stats, more, mine, give\)/);
  assert.match(JS, /var DOORS = \[/, "the desktop card's doors are untouched");
});
test("under 700px the stylesheet shows only the row until More is pressed; wider screens never see it", () => {
  const css = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.fd2-quick, \.fd2-less \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 699px\) \{\s*\.fd2-stage:not\(\.fd2-expanded\) \.fd2-card > :not\(\.fd2-quick\) \{ display: none !important; \}/);
  assert.match(css, /\.fd2-stage:not\(\.fd2-expanded\) \.fd2-quick \{ display: flex;/);
  assert.match(css, /\.fd2-stage\.fd2-expanded \.fd2-less \{ display: inline-flex;/);
  assert.match(css, /\.fd2-qb \{[^}]*min-height: 40px/, "a way in is 40px tall");
});

test("the first paint fetches the cells under the view; the ring joins at 1.2s; the rest waits for a reason or for six quiet seconds", () => {
  assert.match(MAP, /var want = cellsInView\(ringOn \? 1 : 0\);/);
  assert.match(MAP, /setTimeout\(function \(\) \{ ringOn = true; drainTail\(\); \}, 1200\);/);
  assert.match(MAP, /setTimeout\(function \(\) \{ if \("requestIdleCallback" in window\) requestIdleCallback\(wantAll, \{ timeout: 4000 \}\); else wantAll\(\); \}, 6000\);/);
  assert.doesNotMatch(MAP, /setTimeout\(function \(\) \{ bgTail = true; drainTail\(\); \}, 2500\)/, "the sweep no longer starts on a fixed 2.5s");
});
test("search and the filters never depend on where the reader panned: using the box or the bar fetches the whole atlas at once", () => {
  const blk = MAP.slice(MAP.indexOf("function wantAll()"), MAP.indexOf("function wantAll()") + 1600);
  for (const ev of ['qbox.addEventListener("focus", wantAll, { once: true })', 'qbox.addEventListener("input", wantAll, { once: true })', 'document.addEventListener("keydown", wantAll, { once: true })', 'barEl.addEventListener("pointerdown", wantAll, { once: true })'])
    assert.ok(blk.includes(ev), ev);
  assert.match(blk, /\["q", "at", "hub", "year", "years", "kind", "off", "costs"\]\.some\(function \(k\) \{ return Q\.get\(k\); \}\)\) wantAll\(\)/, "a link that names a search or a filter wants everything now");
});
test("the remainder is requested nearest the view first, and a pan or zoom reorders it", () => {
  const fn = MAP.slice(MAP.indexOf("function drainTail()"), MAP.indexOf("function drainTail()") + 1800);
  assert.match(fn, /rest\.sort\(function \(a, b2\) \{ return a\[1\] - b2\[1\]; \}\)/);
  assert.match(MAP, /map\.on\("moveend zoomend", function \(\) \{ drainTail\(\); \}\)/);
  assert.match(MAP, /var TAIL_PARALLEL = 4;/, "still four at a time");
});

test("every link and button in the inventory and the saved-views menu is named, even closed", () => {
  assert.match(INV, /<a class="ra-inv-all" href=\{u\("\/whats-new\/"\)\} aria-label="What's new: all updates">/);
  assert.match(INV, /<a href=\{u\(href\)\} aria-label=\{n\.toLocaleString\(\) \+ " " \+ label/);
  assert.match(MAP, /<button type="submit" aria-label="Save this view under the name above">Save view<\/button>/);
  assert.match(MAP, /class="ra-vcopy" data-copy="now" aria-label="Copy a link to the map as it is now"/);
});
test("on a phone the map's buttons, the box's plus, the name and the footer links are at least 32px, and focus stays visible", () => {
  const css = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /@media \(max-width: 699px\) \{\s*\.fd2-stage \.leaflet-touch \.leaflet-bar:not\(\.ra-base\) a[^}]*width: 34px !important; height: 34px !important/);
  assert.match(css, /\.fd2-stage \.ra-find \.ra-q-add \{ width: 36px; height: 36px;/);
  assert.match(css, /body\.fd2 header \.brand \{[^}]*min-height: 36px/);
  assert.match(css, /body\.fd2 footer a:not\(\.skip\) \{[^}]*padding: 9px 3px/);
  assert.match(css, /\.fd2-stage a:focus-visible, \.fd2-stage button:focus-visible, \.fd2-stage summary:focus-visible \{ outline: 2px solid/);
});
test("the layout's byte ceiling is not touched", () => {
  const base = read("../src/layouts/Base.astro");
  assert.ok(Buffer.byteLength(base) <= 48150, "Base.astro stays under its ceiling");
});

test("the card leads with three labelled intents, and every other way in sits behind «More ways in» (roadmap 1.1)", () => {
  const doors = JS.slice(JS.indexOf("var DOORS = ["), JS.indexOf("/* what each guided door shows"));
  const intents = [...doors.matchAll(/\{ id: "(\w+)"[^}]*intent: true/g)].map((m) => m[1]);
  assert.deepEqual(intents, ["person", "tree", "read"], "three intents, in this order");
  assert.match(doors, /title: "Find a record"/);
  assert.match(doors, /title: "Plan my research"[^}]*\/tree-canvas\//);
  assert.match(doors, /title: "Read an old register"[^}]*\/read\//);
  assert.match(JS, /\(d\.intent \? intents : restGrid\)\.appendChild\(b\)/, "intents first, the rest in the closed details");
  assert.match(JS, /el\("summary", "", "More ways in"\)/);
  assert.match(JS, /if \(on\) rest\.open = true/, "More on a phone opens the whole list");
  assert.match(CSS, /\.fd2-intents \{ grid-template-columns: 1fr; \}/);
});
