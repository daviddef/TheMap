/* THE STORY FUZZ INSTRUMENT, SMOKE TEST. Forty seeded invented stories across English, Croatian, Italian and German: the generator is deterministic (same seed, same words and same
   ledger), every story reads without throwing, and the scorer returns numbers. It asserts NOTHING about how well the reader reads: that is what the scoreboard
   (node test/story-fuzz/run.mjs) is for. Runs against the built data in public/, like test/story-usecases.test.js. */
import test from "node:test";
import assert from "node:assert/strict";
import { makeFamily } from "./story-fuzz/model.mjs";
import { makeStory, plan, layout } from "./story-fuzz/render.mjs";
import { readStory, scoreStory, newCounts } from "./story-fuzz/score.mjs";

const LANGS = ["en", "hr", "it", "de"];
const cases = [];
for (let i = 0; i < 40; i++) cases.push({ seed: 9000 + i, lang: LANGS[i % 4], noise: Math.floor(i / 4) % 4 });

test("the generator is deterministic: the same seed gives the same story and the same ledger", () => {
  for (const c of cases) {
    const a = makeStory(makeFamily(c.seed, { lang: c.lang }), { lang: c.lang, noise: c.noise }), b = makeStory(makeFamily(c.seed, { lang: c.lang }), { lang: c.lang, noise: c.noise });
    assert.equal(a.text, b.text, "text, seed " + c.seed);
    assert.equal(JSON.stringify(a.told), JSON.stringify(b.told), "ledger, seed " + c.seed);
    assert.ok(typeof a.text === "string" && a.text.length > 10, "a story was written, seed " + c.seed);
    assert.ok(Array.isArray(a.told.persons) && Array.isArray(a.told.events), "the ledger is lists");
  }
  const other = makeStory(makeFamily(9001, { lang: "en" }), { lang: "en", noise: 0 });
  assert.notEqual(other.text, makeStory(makeFamily(9005, { lang: "en" }), { lang: "en", noise: 0 }).text, "a different seed tells a different story");
});

test("a re-layout of one plan keeps the facts and only moves the words", () => {
  const fam = makeFamily(9100, { lang: "en" }), P = plan(fam, { lang: "en", noise: 1, selfContained: true });
  const base = layout(P, {}), again = layout(P, {}), shuffled = layout(P, { shuffleUnits: 5 }), filler = layout(P, { filler: 1 });
  assert.equal(base.text, again.text);
  assert.equal(JSON.stringify(base.told.events.map((e) => [e.kind, e.pl, e.from, e.to]).sort()), JSON.stringify(shuffled.told.events.map((e) => [e.kind, e.pl, e.from, e.to]).sort()));
  assert.ok(filler.text.length > base.text.length, "the filler sentence is added");
});

test("every story reads without throwing, and the scorer returns numbers", async () => {
  const total = newCounts();
  for (const c of cases) {
    const story = makeStory(makeFamily(c.seed, { lang: c.lang }), { lang: c.lang, noise: c.noise });
    const r = await readStory(story.text);
    assert.equal(r.error, null, `the reader threw on seed ${c.seed} (${c.lang}): ${r.error}\n${story.text}`);
    const counts = newCounts(), { fails } = await scoreStory(story, r, counts);
    assert.ok(Array.isArray(fails));
    for (const k of Object.keys(counts)) { const v = counts[k]; for (const x of Array.isArray(v) ? v : [v]) assert.ok(Number.isFinite(x), `${k} is a number`); }
    for (const f of fails) assert.ok(typeof f.sig === "string" && f.sig.length > 0, "a failure has a signature");
    for (const k of Object.keys(counts)) { if (Array.isArray(counts[k])) { total[k][0] += counts[k][0]; total[k][1] += counts[k][1]; } else total[k] += counts[k]; }
  }
  assert.equal(total.stories, 40);
});
