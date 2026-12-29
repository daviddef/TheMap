/* ROUND 15 (29 Dec 2026, roadmap 2.3): the "not yet fixed" list of place readings, checked and pinned. Each was once a failure (Bavaria and Montevideo, Butte, Lugo, Perth, a country
   alone, a lower-cased name, a year given to the wrong place); each now resolves, and this file keeps it so. Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const route = async (t) => ((await readStory(t, { plan: false })).g.facts.route || []).map((s) => (s.info && s.info.name) + "/" + (s.info && s.info.cc) + " " + s.year);
const has = (r, re) => r.some((x) => re.test(x));

test("a region and a capital: Bavaria then Montevideo, each with its year", async () => {
  const r = await route("My grandfather was born in Bavaria in 1890 and moved to Montevideo in 1920.");
  assert.ok(has(r, /^Bavaria\/DE 1890$/) && has(r, /^Montevideo\/UY 1920$/), JSON.stringify(r));
});
test("a town named with its state: Butte, Montana is the American one", async () => {
  assert.ok(has(await route("My grandmother came from Butte, Montana."), /^Butte \(Montana\)\/US/));
});
test("Lugo and Perth resolve to a place, and Chile alone to the country", async () => {
  assert.ok(has(await route("My grandfather was born in Lugo in 1900."), /^Lugo\/(ES|IT) 1900$/));
  assert.ok(has(await route("My grandfather moved to Perth in 1950."), /^Perth\/(AU|GB) 1950$/));
  assert.ok(has(await route("My grandfather emigrated to Chile in 1920."), /^Chile\/CL 1920$/));
});
test("a lower-cased story still finds Senj and Chicago, with the years on the right places", async () => {
  const r = await route("my grandfather was born in senj in 1880 and moved to chicago in 1905.");
  assert.ok(has(r, /^Senj\/HR 1880$/) && has(r, /^Chicago\/US 1905$/), JSON.stringify(r));
});
test("two moves, two years: neither year slips to the other place", async () => {
  const r = await route("My grandfather moved to Sydney in 1905 and then to Chicago in 1910.");
  assert.ok(has(r, /^Sydney\/AU 1905$/) && has(r, /^Chicago\/US 1910$/), JSON.stringify(r));
});
