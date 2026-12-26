/* ROUND 12 OF INVENTED STORIES (26 Dec 2026): the page's own «not sure» check accepts a Croatian place that drops a vowel in the genitive. Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const read = (t) => readStory(t, { plan: false });

test("«iz Zadra» is Zadar and raises no «not sure» doubt; «iz Karlovca» the same", async () => {
  assert.equal((await read("Moj otac je došao iz Zadra.")).doubt, null);
  assert.equal((await read("Moj otac je došao iz Karlovca.")).doubt, null);
});

test("«u Rijeci» is Rijeka and raises no doubt", async () => {
  assert.equal((await read("Moja majka je rođena u Rijeci.")).doubt, null);
});
