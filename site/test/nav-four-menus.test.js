/* Roadmap 1.1: the top bar reads four menus (The map, Names, Tools, About); the Record Reader and the Tree Canvas are round icons, and the countries and flags
   are a second tier of The map. */
import test from "node:test";
import assert from "node:assert/strict";
const { nav } = await import("../src/lib/nav.js");
const ICON_LINKS = new Set(["Record Reader", "Tree Canvas"]);   /* drawn as round icons by styles.css and theme.js */

test("the bar has four menus, and the two icon links are not counted among them", () => {
  const words = nav.map((x) => x[0]).filter((l) => !ICON_LINKS.has(l));
  assert.deepEqual(words, ["The map", "Names", "Tools", "About"]);
});
test("Places and Flags are the second tier of The map, still one tap from the bar", () => {
  const map = nav.find((x) => x[0] === "The map")[1];
  const hrefs = map.filter((r) => r[0]).map((r) => r[0]);
  for (const h of ["/", "/history/", "/places/", "/flags/"]) assert.ok(hrefs.includes(h), h);
  assert.ok(map.some((r) => r[0] === null && r[1] === "Places"), "a heading row for the second tier");
  assert.ok(!nav.some((x) => x[0] === "Places"), "no menu of its own any more");
});
