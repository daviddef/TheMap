/* The life band shows what the story tells with no register to look for (a marriage, a move) from the engine's own events.
   This pins what the band reads: a year on a marriage and on a move, and the page code that draws them untappable. Invented family. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const famJs = fs.readFileSync(path.join(here, "../public/js/story-family.js"), "utf8");
const TEXT = "My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982.";

test("the grandfather's events carry a year on the marriage and on the move to Brisbane", () => {
  const p = h.parse(TEXT), g1 = (p.people || []).filter((x) => x.key === "G1")[0];
  assert.ok(g1, "the grandfather is read");
  const wed = g1.events.filter((e) => e.type === "married"), moved = g1.events.filter((e) => e.type === "lived");
  assert.deepEqual(wed.map((e) => e.year), [1935]);
  assert.deepEqual(moved.map((e) => e.year), [1948]);
  assert.equal(moved[0].place.row.n, "Brisbane");
});

test("the band draws them as segments that are not buttons, and a step keeps its button", () => {
  assert.match(famJs, /function toldOf\(e\)/);
  assert.match(famJs, /el\("span", null, "sp-life-ev sp-told k-" \+ cell\.told\.kind\)/);
  assert.match(famJs, /var x = cell\.x, li = el\("li"\), b = button\(null, "sp-life-ev"/);
});
