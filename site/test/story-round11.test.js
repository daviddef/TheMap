/* ROUND 11 OF INVENTED STORIES (26 Dec 2026): the wrong place for a name several places bear, and Croatian places in their declined forms. Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const route = async (t) => ((await readStory(t, { plan: false })).g.facts.route || []).map((s) => (s.info && s.info.name) + "/" + (s.info && s.info.cc));

test("«Hull» alone is the English city; a Canadian or American word beside it keeps the small town", async () => {
  assert.deepEqual(await route("My grandfather was born in Hull."), ["Kingston upon Hull/GB"]);
  assert.deepEqual(await route("My grandfather was born in Hull, Quebec."), ["Hull/CA"]);
});

test("«u Rovinju» is Rovinj, not the village Rovin in Ukraine", async () => {
  assert.deepEqual(await route("Moja baka je rođena u Rovinju."), ["Rovinj/HR"]);
});

test("«iz Zadra» is Zadar: the vowel a Croatian name drops in the genitive is put back", async () => {
  assert.deepEqual(await route("Moj otac je došao iz Zadra."), ["Zadar/HR"]);
});

test("«iz Buzeta» is the town Buzet, not a hamlet of a few households called Buzeta", async () => {
  assert.deepEqual(await route("Moj djed je došao iz Buzeta."), ["Buzet/HR"]);
});

test("an English story naming Marina keeps Marina: the second look is only for a story that was Croatian", async () => {
  assert.deepEqual(await route("My uncle lived in Marina."), ["Marina (Trogir)/HR"]);
});
