/* The right-hand «Where to start» pane for a name, the flags row on a place card, and the shelf's story scope (26 Dec 2026). Wiring checks on source, as the other
   front-door tests do: the files are browser code, the behaviour was checked in a browser. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const rd = (f) => fs.readFileSync(path.join(here, f), "utf8");
const pane = rd("../public/js/name-pane.js"), map = rd("../src/components/RecordMap.astro"), drawer = rd("../public/js/story-drawer.js"), css = rd("../public/front-door-v2.css");

test("name pane: built with textContent only, never innerHTML", () => {
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(pane));
  assert.match(pane, /raNamePane/); assert.match(pane, /ra-check-name/);
});
test("name pane: groups by country or by kind of source, folds, and toggles the map", () => {
  assert.match(pane, /ra-np-group/); assert.match(pane, /ra-np-show/); assert.match(pane, /onCountry/); assert.match(pane, /isOn/);
});
test("map: a name search opens the pane, a place search retires it, and the USA note stays off the new front door", () => {
  assert.match(map, /namePaneShow\(names\[0\], ansCC\)/);
  assert.match(map, /window\.raNamePane\.hide\(\)/);
  assert.match(map, /if \(!nameMap \|\| TSV2 \|\|/);
});
test("map: the name pane is wider and taller than the story pane", () => {
  assert.match(css, /\.ra-check\.ra-check-name\.on \{[^}]*width: min\(400px/);
});
test("drawer: a place card carries a Flags row, and the dated people are handed to it", () => {
  assert.match(drawer, /ra-fl-list/); assert.match(drawer, /raPlaceCard\.flags|C\.flags|flags\(info/);
});
test("shelf: a story is a scope of its own, kept in journey order, and the drawer hands it in", () => {
  assert.match(map, /window\.raShelfStory = function/);
  assert.match(map, /scope «story»|act === "story"/);
  assert.match(map, /if \(P\.act !== "story"\) places\.sort/);
  assert.match(drawer, /window\.raShelfStory\(\{ name: f\.name/);
  assert.match(drawer, /function dropKeyPlaces\(\) \{ dropPins\(\); if \(window\.raShelfStory\) window\.raShelfStory\(null\)/);
});
test("shelf: it sits above the story's journey bar", () => {
  assert.match(css, /bottom: calc\(14px \+ var\(--jbh, 0px\)\)/);
  assert.match(map, /--jbh/);
});

/* 27 Dec 2026: the shelf for a name, the panes stopping above the shelf, and «Open story» beside the filter button. */
const us = rd("../public/js/unified-search.js");
test("shelf: a name search fills the shelf with the strongest countries' best-stocked places, and a place search lets it go", () => {
  assert.match(map, /window\.raShelfStory\(\{ kind: "name", name: r\.n, ids: nids \}\)/);
  assert.match(map, /ccs\.slice\(0, 4\)\.forEach\(function \(cc\) \{ booksFor\(cc\)\.slice\(0, 2\)/);
  assert.match(map, /window\.raShelfStory\(null, "name"\)/);
  assert.match(map, /onlyKind && !\(SH\.story && SH\.story\.kind === onlyKind\)\) return/);
  assert.match(map, /"Where to start for "/);
});
test("shelf: a name has no archives to be near, so none are listed", () => {
  assert.match(map, /P\.act === "story" && P\.story\.kind === "name" \? \[\]/);
});
test("the right-hand pane ends where the shelf begins", () => {
  assert.match(css, /\.fd2-stage\.fd2-shelfon \.ra-check\.on \{ max-height: calc\(100% - 156px - var\(--shh, 230px\)/);
  assert.match(css, /\.fd2-stage\.fd2-shelfon \.ra-check\.ra-check-name\.on \{ height: calc\(100% - 156px - var\(--shh, 230px\)/);
});
test("Open story sits beside the filter button while a story card shows, and does what the card's button does", () => {
  assert.match(us, /id = "ra-open-story"/);
  assert.match(us, /getElementById\("ra-layersw"\), host = fb && fb\.parentElement/);
  assert.match(us, /new MutationObserver\(openSync\)\.observe\(pills/);
  assert.match(us, /window\.raStoryBox\.handoff\(\)/);
  assert.match(us, /#ra-pills\.ra-go-moved \.rs-go,html\.ra-go-moved \.sdk-more\{display:none\}/); assert.match(us, /pills\.classList\.toggle\("ra-go-moved", show\)/);    // the card's duplicate steps aside
  assert.match(us, /#ra-open-story\[hidden\]\{display:none\}/);
  assert.match(us, /\.ra-bar-filters\.ra-has-open\{display:flex/);   // scoped to the one container, never the hidden views row
});
