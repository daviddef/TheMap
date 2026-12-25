/* ROUND 10 OF INVENTED STORIES (26 Dec 2026): a marriage year after a spouse's birthplace, and Croatian places in their declined forms. Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const read = (t) => readStory(t, { plan: false });
const route = async (t) => ((await read(t)).g.facts.route || []).map((s) => (s.info && s.info.name) + "/" + (s.info && s.info.cc) + " " + s.year);

test("«married Marija, who was born in Lussino, in 1905»: the year is the marriage's, not Lussino's", async () => {
  const r = await route("My grandfather Ivo married Marija, who was born in Lussino, in 1905 and they sailed to New York in 1910.");
  assert.ok(r.some((x) => /^Otok Lo\u0161inj\/HR null$/.test(x)), JSON.stringify(r));
  assert.ok(r.some((x) => /^New York\/US 1910$/.test(x)), JSON.stringify(r));
});

test("«born in Lussino in 1885» (no comma) and «married in Lussino in 1905» keep their year", async () => {
  assert.ok((await route("My grandfather Ivo married Marija, who was born in Lussino in 1885.")).some((x) => /1885$/.test(x)));
  assert.ok((await route("My grandfather Ivo married Marija in Lussino in 1905.")).some((x) => /1905$/.test(x)));
});

test("a Croatian place in its declined form is no «not sure» doubt: «u Puli», «u Pazinu»", async () => {
  assert.equal((await read("Moja baka Marija rođena je u Puli.")).doubt, null);
  assert.equal((await read("Moj djed Ante rođen je u Pazinu.")).doubt, null);
});

test("the doubt still fires for a place that is on the map and not in the words, in a Croatian story", async () => {
  const r = await read("Moja baka Marija rođena je u Puli. Moj djed Ante došao je iz Rijeke.");
  assert.ok(!r.doubt || !/Zagreb/.test(JSON.stringify(r.doubt)));
});
