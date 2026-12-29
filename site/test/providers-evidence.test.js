/* Roadmap 2.9: a reference must be able to show its evidence. A source with an access class (free, account, paid ...) should carry the sentence it was read from
   (`surveyQuote`, with `surveySource`) or a `verified` note saying how it was confirmed. 869 of the 2,914 classified sources have neither today; the number may only FALL.
   A new source added with a class and no evidence fails here: leave it `unsurveyed` until somebody has read it, or quote the page. Nothing is backfilled by guessing:
   only positive evidence goes in a data row. To lower the ceiling after adding evidence, change CEILING below. Reads data/providers.json directly (no build needed). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const CEILING = 869;
const doc = JSON.parse(readFileSync(new URL("../../data/providers.json", import.meta.url), "utf8")), ps = doc.providers;
const classified = ps.filter((p) => p.access && p.access !== "unsurveyed");
const bare = classified.filter((p) => !p.surveyQuote && !p.verified);

test("classified sources without a quotation or a verified note may not grow past the ceiling", () => {
  assert.ok(bare.length <= CEILING, `${bare.length} classified sources have no evidence (ceiling ${CEILING}); the newest: ${bare.slice(-5).map((p) => p.id).join(", ")}`);
  if (bare.length < CEILING) console.log(`note: ${bare.length} now; lower CEILING from ${CEILING} to ${bare.length}`);
});

test("a quotation names the page it was read on, and is a sentence, not a stub", () => {
  const bad = classified.filter((p) => p.surveyQuote && (!p.surveySource || String(p.surveyQuote).trim().length < 8));
  assert.ok(bad.length <= 5, bad.length + " quotations without a source page or too short: " + bad.slice(0, 5).map((p) => p.id).join(", "));
});

test("every source says when it was checked, and no date is in the future", () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.deepEqual(ps.filter((p) => !/^\d{4}-\d\d-\d\d$/.test(p.checked || "")).map((p) => p.id).slice(0, 5), []);
  assert.deepEqual(ps.filter((p) => p.checked > today).map((p) => p.id).slice(0, 5), []);
});
