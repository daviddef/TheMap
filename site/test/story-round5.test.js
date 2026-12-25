/* ROUND 5 OF INVENTED STORIES (25 Dec 2026): long family histories and stories in German and Italian. Invented people only; read as the page does against the built data in public/. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const read = (t) => readStory(t, { plan: false });
const cards = async (t) => (await read(t)).cards.map((c) => c.name + "/" + c.cc);
const people = async (t) => (await read(t)).g.people.map((p) => (p.name || "?") + "=" + (p.rel || p.role));
const route = async (t) => ((await read(t)).g.facts.route || []).map((s) => (s.info && s.info.name) + "/" + (s.info && s.info.cc) + " " + s.year);

test("the year of a marriage is the marriage's, not the year of the move told after it", async () => {
  assert.deepEqual(await route("My grandfather Ivan married Maria in 1900 and left for Chicago in 1905."), ["Chicago/US 1905"]);
  assert.deepEqual(await route("My grandmother Rosa married Salvatore in 1945 and they emigrated to Melbourne in 1952."), ["Melbourne/AU 1952"]);
  assert.deepEqual(await route("My grandfather Ivan married Maria in Zagreb in 1900."), ["Zagreb/HR 1900"], "a marriage with its place keeps it");
  assert.deepEqual(await route("My grandfather was married in Cork in 1930 and moved to Boston in 1935."), ["Cork/IE 1930", "Boston/US 1935"]);
});

test("a nationality is no name: «her father was Irish, from Galway»", async () => {
  assert.deepEqual(await people("My mother's father was Irish, from Galway."), ["?=grandfather"]);
  assert.deepEqual(await cards("My mother's father was Irish, from Galway."), ["Galway/IE"]);
});

test("Portsmouth with the Royal Navy is English; Portsmouth, Virginia is not", async () => {
  assert.deepEqual(await cards("My grandfather served in the Royal Navy and was stationed at Portsmouth."), ["Portsmouth/GB"]);
  assert.deepEqual(await cards("My grandfather was born in Portsmouth, Virginia."), ["Portsmouth/US"]);
});

test("German and Italian: «mein Grossvater», «mio nonno» are the grandfather, in the simple past too", async () => {
  assert.deepEqual(await people("Mein Grossvater Hans wurde 1890 in Graz geboren. Er wanderte 1923 nach Buenos Aires aus und starb dort 1971."), ["Hans=grandfather"]);
  assert.deepEqual(await route("Mein Grossvater Hans wurde 1890 in Graz geboren. Er wanderte 1923 nach Buenos Aires aus."), ["Graz/AT 1890", "Buenos Aires/AR 1923"]);
  assert.deepEqual(await people("Mio nonno Giuseppe nacque a Trieste nel 1899 e morì a Pola nel 1970."), ["Giuseppe=grandfather"]);
  assert.deepEqual(await cards("Mio nonno Giuseppe nacque a Trieste nel 1899 e morì a Pola nel 1970."), ["Trieste/IT", "Pula/HR"], "Pola is the place he died, not a person");
});

test("English stories are never touched by the German or Italian gloss", async () => {
  assert.deepEqual(await people("My grandfather Hans was born in Graz and died in Sydney."), ["Hans=grandfather"]);
});

test("the page's own check does not say «your words do not mention a grandfather» of «Mein Grossvater Hans» or «Mio nonno Giuseppe»", async () => {
  for (const t of ["Mein Grossvater Hans wurde 1890 in Graz geboren. Er wanderte 1923 nach Buenos Aires aus.", "Meine Grossmutter Anna wurde in Wien geboren.", "Mio nonno Giuseppe nacque a Trieste nel 1899."]) {
    const r = await read(t);
    assert.ok(!r.doubt, t + " -> " + JSON.stringify(r.doubt));
  }
});
