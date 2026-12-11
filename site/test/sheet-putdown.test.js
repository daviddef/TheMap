// On a phone the result sheet used to be closed for good by "Back to the map", and there was no way back to it but to search again
// (David, after choosing Japan). It now puts itself down to a bar at the foot of the screen, which opens it again.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/components/RecordMap.astro", import.meta.url), "utf8");
const us = readFileSync(new URL("../public/js/unified-search.js", import.meta.url), "utf8");

test("the sheet has a put-down state and a separate close", () => {
  assert.match(src, /id="ra-sheet-x"[^>]*aria-expanded="true"/, "the bar is one button that says whether the sheet is open");
  assert.match(src, /id="ra-sheet-d"/, "the cross is its own button");
  assert.match(src, /function sheetPutDown\(\)/);
  assert.match(src, /function closeSheet\(\) \{ sheetShow\(\);/, "closing also clears the put-down state");
  assert.match(src, /document\.getElementById\("ra-sheet-d"\)\.addEventListener\("click", closeSheet\)/, "the cross closes it for good");
});

test("a result with no heading cannot be put down, it is closed as before", () => {
  const fn = /function sheetPutDown\(\) \{[\s\S]*?\n  \}\n/.exec(src);
  assert.ok(fn, "sheetPutDown is defined");
  assert.match(fn[0], /if \(!t \|\| !sheetEl\) \{ closeSheet\(\); return; \}/);
});

test("something else being opened brings it back up", () => {
  assert.match(src, /sheetHead\(\) !== minFor/, "a different heading");
  assert.match(src, /Date\.now\(\) - lastMapPress < 1500/, "a tap on the map");
  assert.match(src, /qbox\.addEventListener\("input", sheetShow\)/, "typing");
  assert.match(src, /qbox\.addEventListener\("focus", sheetShow\)/, "the box taking focus");
  assert.match(/function sugPick\(i\) \{[\s\S]*?sugHide\(\);/.exec(src)[0], /sheetShow\(\);/, "picking a suggestion");
});

test("the put-down bar is one row at the foot of the screen, with rules as specific as the sheet's own", () => {
  const H = ".at-panel.ra-min:has(.at-body:not([hidden]))";
  for (const part of [".ra-sheet-x {", ".ra-sheet-t {", ".ra-sheet-s {", ".ra-sheet-d {"]) {
    assert.ok(src.includes(H + " " + part), "rule for " + part + " matches the older rule's specificity, or it loses to display:block");
  }
  assert.match(src, /\.ra-sheet-t, \.ra-sheet-s \{ display: none; \}/, "the name and Show are for the bar only");
});

test("emptying the story box still closes the card, through the cross", () => {
  assert.match(us, /getElementById\("ra-sheet-d"\)/);
  assert.doesNotMatch(us, /getElementById\("ra-sheet-x"\)/);
});
