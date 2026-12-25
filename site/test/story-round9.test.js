/* ROUND 9 OF INVENTED STORIES (26 Dec 2026): Croatian «došao je iz». Invented people only; read as the page does against the built data. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const read = (t) => readStory(t, { plan: false });
const people = async (t) => (await read(t)).g.people.map((p) => (p.name || "?") + "=" + (p.rel || p.role));
const cards = async (t) => (await read(t)).cards.map((c) => c.name + "/" + c.cc);

test("«Moj djed Ante došao je iz Rijeke» is a grandfather who came from Rijeka", async () => {
  const t = "Moja baka Marija rođena je u Puli. Moj djed Ante došao je iz Rijeke 1920.";
  assert.ok((await people(t)).includes("Ante=grandfather"));
  assert.ok((await cards(t)).includes("Rijeka/HR"));
});

test("«došao iz Zadra i otišao iz Zadra u Toronto» is one journey: it is left as the reader read it before", async () => {
  const t = "Moj djed Ante rođen je u Splitu. Došao je iz Zadra i otišao iz Zadra u Toronto 1957.";
  assert.ok((await cards(t)).includes("Toronto/CA"));
});
