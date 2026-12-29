/* ROUND 14 OF INVENTED STORIES (26 Dec 2026): the year of an arrival told as «arrived in 1945, arriving in Brisbane» or «arrived in Brisbane from Senj in 1945» goes to Brisbane. Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const route = async (t) => ((await readStory(t, { plan: false })).g.facts.route || []).map((s) => (s.info && s.info.name) + " " + s.year);

test("«He arrived in 1945, arriving in Brisbane»: the year is Brisbane's, the place told before", async () => {
  const r = await route("My grandfather came to Brisbane from Senj at the age of 21. He arrived in 1945, arriving in Brisbane with his wife Hedviga.");
  assert.ok(r.includes("Brisbane 1945"), JSON.stringify(r));
  assert.ok(r.includes("Senj null"), JSON.stringify(r));
});

test("«arrived in Brisbane from Senj in 1945»: the year is the arrival in Brisbane, not Senj", async () => {
  const r = await route("My grandfather arrived in Brisbane from Senj in 1945 at the age of 21.");
  assert.ok(r.includes("Brisbane 1945") && r.includes("Senj null"), JSON.stringify(r));
});

test("«left Senj in 1945 and arrived in Brisbane in 1946» keeps each year on its own place", async () => {
  const r = await route("My grandfather left Senj in 1945 and arrived in Brisbane in 1946.");
  assert.ok(r.includes("Senj 1945") && r.includes("Brisbane 1946"), JSON.stringify(r));
});

test("«arrived on the ss montana in 1945, arriving in Brisbane»: a ship between the word and the year does not lose it", async () => {
  const r = await route("My grandfather came to Brisbane from Senj, Croatia at the age of 21. He arrived on the ss montana in 1945, arriving in Brisbane with his wife Hedviga and 2 children. They stayed in Brisbane for 10 years and then moved to Sydney.");
  assert.ok(r.some((x) => /^Brisbane 1945$/.test(x)), JSON.stringify(r));
});
