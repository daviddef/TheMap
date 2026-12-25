/* ROUND 7 OF INVENTED STORIES (25 Dec 2026): Croatian wording. Invented people only; read as the page does against the built data. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const read = (t) => readStory(t, { plan: false });
const people = async (t) => (await read(t)).g.people.map((p) => (p.name || "?") + "=" + (p.rel || p.role));

test("«bila je iz Poreča» is «was from»: «Bila» is no surname", async () => {
  const ppl = await people("Moj otac Josip rođen je u Pazinu. Moja majka Lucija bila je iz Poreča.");
  assert.ok(ppl.includes("Lucija=spouse") || ppl.includes("Lucija=mother"), JSON.stringify(ppl));
  assert.ok(!ppl.some((x) => /Bila/.test(x)), JSON.stringify(ppl));
});

test("an unnamed «His mother was from Poreč» after «My father» is the grandmother", async () => {
  assert.ok((await people("My father Josip was born in Pazin. His mother was from Poreč.")).includes("?=grandmother"));
});
