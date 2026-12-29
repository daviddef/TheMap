/* THE ACCURACY FLOOR (roadmap 2.1). The fuzz run is deterministic, so a fixed run is pinned in test/accuracy-floor.json: every rate, the person recall of each language and the
   share of fully clean stories may not fall below it. A fix to the reader that costs something somewhere else fails here, in the deploy's first job, not in a user's story.
   To lift the floor after an improvement: node test/story-fuzz/floor.mjs --raise. Never lower a number: fix the reader. Needs the built data in public/, like story-usecases. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { measure, compare, flat, LANGS, RUN } from "./story-fuzz/floor.mjs";

const floor = JSON.parse(readFileSync(new URL("./accuracy-floor.json", import.meta.url), "utf8"));
const haveData = existsSync(new URL("../public/index.json", import.meta.url));

test("the floor file is well formed: the run it pins, a number for every rate and language, and nothing above 100", () => {
  assert.deepEqual(floor.run, RUN);
  for (const l of LANGS) assert.ok(typeof floor.numbers["personRecall." + l] === "number", l);
  for (const k of ["cleanPct", "overall", "rate.personRecall", "rate.personPrecision", "rate.roleBind", "rate.placeRecall", "rate.placePrecision", "rate.direction", "rate.attribution"]) assert.ok(k in floor.numbers, k);
  for (const [k, v] of Object.entries(floor.numbers)) assert.ok(v >= 0 && v <= 100, k);
  assert.equal(floor.crashes, 0);
});

test("the comparison catches a drop, allows a hair of noise, and notices a number no longer measured", () => {
  const m = { crashes: 0, cleanPct: 15, overall: 83.2, rates: { personRecall: 64.9 }, personRecallByLanguage: { en: 86.4 } };
  const f = { crashes: 0, numbers: { cleanPct: 15, overall: 83.2, "rate.personRecall": 64.9, "personRecall.en": 86.4 } };
  assert.deepEqual(compare(m, f), []);
  assert.deepEqual(compare({ ...m, overall: 83.0 }, f), [], "within 0.3 of a point");
  assert.match(compare({ ...m, rates: { personRecall: 62 } }, f).join(), /rate\.personRecall: 62 is below the floor 64\.9/);
  assert.match(compare({ ...m, crashes: 1 }, f).join(), /crashes/);
  assert.match(compare({ ...m, rates: {} }, f).join(), /no longer measured/);
  assert.equal(Object.keys(flat(m)).length, 4);
});

test("the gold stories the reader fails today can only shrink: the known-fail list is not allowed to grow", () => {
  const kf = JSON.parse(readFileSync(new URL("./story-gold/known-fail.json", import.meta.url), "utf8"));
  assert.ok(Object.keys(kf).length <= floor.goldKnownFailMax, `known-fail ${Object.keys(kf).length} > ${floor.goldKnownFailMax}: fix the story, do not list it`);
});

test("a fixed fuzz run (400 stories, seed 1) is at or above the floor", { skip: !haveData && "needs the built data in public/", timeout: 240000 }, () => {
  const bad = compare(measure(), floor);
  assert.deepEqual(bad, [], "the reader got worse:\n  " + bad.join("\n  "));
});
