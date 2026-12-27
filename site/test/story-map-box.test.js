/* THE MAP'S STORY BOX READS A STORY THE WAY THE STORY PAGE DOES, AND ITS KEY PLACES BEHAVE. David, 27 Dec 2026, on an iPad:
     - the same family story drew the wrong family on the map's box (no story-kin there), with the grandmother's birthplace given to the grandfather;
     - the Key places header showed only a round icon that looked like a close button: no words, no sign it folds the cards;
     - «Show all 5 on the map» put the pins up and they were gone at once (a redraw of the journey took the map elsewhere), under the story card, the pane and the journey bar.
   These pin the wiring in the sources: the drawer loads and applies story-kin, the fold button says what it does, pins have their own pane and a room worked out from what is drawn,
   the journey does not move the view while pins are showing, a redraw does not drop them, and the same button takes them off. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => fs.readFileSync(path.join(here, f), "utf8");
const drawer = read("../public/js/story-drawer.js"), search = read("../public/js/unified-search.js"), astro = read("../src/components/StoryDrawer.astro");

test("the map's story box loads story-kin and rewrites the words before the read", () => {
  assert.match(drawer, /\["raStoryKin", "story-kin\.js", false\]/);
  assert.match(drawer, /window\.raStoryKin; if \(K && K\.rewrite\)/);
  assert.ok(drawer.indexOf("K.rewrite(t, isG") < drawer.indexOf("LD.resolveMissing(t"), "the rewrite comes before the lookups");
});

test("the fold-all button says what it does, in words and a bar-and-chevrons icon", () => {
  assert.match(drawer, /el\("span", t, "ra-pc-allt"\)/);
  assert.match(astro, /\.ra-pc-tb\.ra-pc-all \{ width: auto;/);
  assert.match(drawer, /"fold" \? "M3 8h10/);
});

test("pins: own pane, room from what is drawn, the story card folds, the view is held, a redraw keeps them, the same button takes them off", () => {
  assert.match(drawer, /createPane\("raPins"\)/);
  assert.match(drawer, /pane: "raPins"/);
  assert.match(drawer, /function freeRoom\(box\)/);
  assert.match(drawer, /paddingTopLeft: room\.tl, paddingBottomRight: room\.br/);
  assert.match(drawer, /dispatchEvent\(new CustomEvent\("ra-story-fold"\)\)/);
  assert.match(search, /addEventListener\("ra-story-fold"/);
  assert.match(drawer, /getMap: function \(\) \{ return getMap\(\)\.then\(heldView\); \}/);
  assert.match(drawer, /if \(pins && MOVES\[k\]\) return function \(\) \{ return t; \}/);
  const clearLine = drawer.split("\n").find((l) => l.includes("J.clear = function"));
  assert.ok(!/dropPins/.test(clearLine), "a redraw of the journey does not drop the pins");
  assert.match(drawer, /lastSig = sig; dropPins\(\)/);
  assert.match(drawer, /if \(key && pins && pinsKey === key\) \{ dropPins\(\); return Promise\.resolve\(\); \}/);
  assert.match(astro, /html\.ra-pins-on #ra-map \.leaflet-overlay-pane \{ opacity: \.22/);
});
