/* THE WIDE SHAPES OF THE STORY FUZZ INSTRUMENT. The new constructions (children listed by name, «until YEAR when they moved to Y and later to Z», violent deaths with no place,
   disappearances, return moves, the speaker's «we») are a separate draw, so the old stories must be EXACTLY what they were: a hash of the first 200 old stories (text and ledger) is pinned
   here. If you change an old template ON PURPOSE, re-pin it (node -e in the failure message) and say so in the commit: every earlier scoreboard run stops being comparable at that point.
   Also: the unknown-name pool really is unknown to the catalogue, the wide stories are deterministic and read without throwing, and --compare finds a regression hidden in an average. */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { makeFamily, makeWideFamily, UNKNOWN_GIVEN, KNOWN_GIVEN, WIDE_SHAPES } from "./story-fuzz/model.mjs";
import { makeStory } from "./story-fuzz/render.mjs";
import { placeById } from "./story-fuzz/model.mjs";
import { readStory, scoreStory, newCounts } from "./story-fuzz/score.mjs";
import { compareRuns } from "./story-fuzz/compare.mjs";
import * as h from "./plan/harness.mjs";

const OLD_200 = "4f4ab78cb5156dfad9e03851a582ed89b092b2dd519c1b584fa1be040c4d2369";

test("the old stories are unchanged: seed 1, the first 200, every language and noise level (text and ledger)", () => {
  const LANGS = ["en", "hr", "it", "de"], hash = crypto.createHash("sha256");
  for (let i = 0; i < 200; i++) { const lang = LANGS[i % 4], noise = Math.floor(i / 4) % 4, st = makeStory(makeFamily(1000003 + i, { lang }), { lang, noise }); hash.update(st.text + JSON.stringify(st.told) + "\n"); }
  assert.equal(hash.digest("hex"), OLD_200, "an old template, shape or ledger field changed: the scoreboard numbers of every earlier run no longer compare");
});

test("the unknown-name pool is really unknown to the catalogue, and the known pool is really known", () => {
  const known = (n) => !!h.ctx.given[h.A.fold(n)];
  for (const sex of ["m", "f"]) {
    for (const n of UNKNOWN_GIVEN[sex]) assert.equal(known(n), false, n + " is in the catalogue: it cannot test an unknown name");
    for (const n of KNOWN_GIVEN[sex]) assert.equal(known(n), true, n + " is not in the catalogue: it cannot test a known name");
  }
});

test("the wide stories are deterministic, English, name every shape, and carry their constructions", () => {
  const shapes = new Set(), cons = new Set();
  for (let i = 0; i < 120; i++) {
    const a = makeWideFamily(500000 + i), b = makeWideFamily(500000 + i), sa = makeStory(a, { lang: "en", noise: i % 4 }), sb = makeStory(b, { lang: "en", noise: i % 4 });
    assert.equal(sa.text, sb.text); assert.equal(JSON.stringify(sa.told), JSON.stringify(sb.told));
    assert.ok(sa.text.length > 20 && /[A-Za-z]/.test(sa.text));
    shapes.add(a.shape); a.constructions.forEach((c) => cons.add(c));
  }
  assert.deepEqual([...shapes].sort(), WIDE_SHAPES.map((x) => x[0]).sort());
  for (const c of ["children-list", "until-departure", "later-to", "group-move", "violent-death", "disappearance", "unknown-name", "return-move"]) assert.ok(cons.has(c), "a wide story with the construction " + c);
  const mixed = new Set(); for (let i = 0; i < 60; i++) for (const p of makeStory(makeWideFamily(500000 + i, { unknownRate: 0.5 }), { lang: "en" }).told.persons) if (p.named) mixed.add(h.ctx.given[h.A.fold(p.given)] ? "known" : "unknown");
  assert.deepEqual([...mixed].sort(), ["known", "unknown"], "unknown-rate 0.5 mixes names the catalogue holds with names it does not");
  const none = new Set(); for (let i = 0; i < 40; i++) for (const p of makeStory(makeWideFamily(500000 + i, { unknownRate: 0 }), { lang: "en" }).told.persons) if (p.named) none.add(h.ctx.given[h.A.fold(p.given)] ? "known" : "unknown");
  assert.deepEqual([...none], ["known"], "unknown-rate 0 uses only names the catalogue holds");
});

test("the new constructions read without throwing and the scorer counts them", async () => {
  const total = newCounts();
  for (let i = 0; i < 40; i++) {
    const story = makeStory(makeWideFamily(500000 + i), { lang: "en", noise: i % 4 }), r = await readStory(story.text);
    assert.equal(r.error, null, `the reader threw: ${r.error}\n${story.text}`);
    const c = newCounts(), { fails } = await scoreStory(story, r, c);
    for (const f of fails) assert.ok(typeof f.sig === "string" && f.sig.length > 0);
    for (const k of Object.keys(c)) { if (Array.isArray(c[k])) { total[k][0] += c[k][0]; total[k][1] += c[k][1]; assert.ok(c[k][0] <= c[k][1]); } }
  }
  assert.ok(total.personRecallUnknown[1] + total.personRecallKnown[1] > 0, "named persons were scored by whether the catalogue holds their name");
});

test("the scorer names the owner's failure: a place stayed in «until YEAR» read as an arrival, with a made-up reading (not the reader)", async () => {
  let story = null, stay = null;
  for (let i = 0; i < 200 && !stay; i++) { story = makeStory(makeWideFamily(500000 + i), { lang: "en", noise: 0 }); stay = story.told.events.find((e) => e.kind === "stayed"); }
  assert.ok(stay, "a stay story exists");
  const name = placeById(stay.pl).en, fake = (line) => ({ error: null, ms: 1, t: story.text, tellable: true, line, cards: story.told.events.flatMap((e) => [e.pl, e.from, e.to]).filter(Boolean).map((k) => ({ name: placeById(k).en, cc: placeById(k).cc })), unplaced: "", doubt: null, plan: "",
    g: { people: [], others: [], facts: { route: [], kin: [], siblings: [] } }, p: { others: [], kidsListed: [] } });
  const bad = await scoreStory(story, fake(`Moved to ${name} in ${stay.until}, then moved to elsewhere.`), newCounts()), good = await scoreStory(story, fake(`In ${name}, then moved on.`), newCounts());
  assert.ok(bad.fails.some((f) => f.sig === "place stayed in until a year read as an arrival there"), bad.fails.map((f) => f.sig).join(" | "));
  assert.ok(!good.fails.some((f) => f.sig === "place stayed in until a year read as an arrival there"), "a line that does not claim an arrival is not marked");
});

test("every wide shape that stays somewhere writes a «stayed» event with the year they left, and a move that carries the same year", () => {
  let n = 0;
  for (let i = 0; i < 200; i++) {
    const st = makeStory(makeWideFamily(500000 + i), { lang: "en", noise: 0 }), stays = st.told.events.filter((e) => e.kind === "stayed");
    for (const s of stays) { n++; assert.ok(st.told.events.some((e) => e.kind === "moved" && e.from === s.pl && e.year === s.until && e.pid === s.pid), "a move from " + s.pl + " in " + s.until + " by " + s.pid); }
  }
  assert.ok(n > 30, "stay stories were generated: " + n);
});

test("--compare: a regression hidden inside an unchanged average is found, and an improvement is not called one", () => {
  const mk = (clean, pct, extra = {}) => ({ args: { n: 4, seed: 1, lang: "all", noise: "all" }, stories: 4, cleanStories: clean.filter(Boolean).length, overall: 90, rates: { personRecall: { hits: 9, told: 10, pct: 90 } }, byLanguage: {}, byNoise: {}, byConstruction: { "children-list": { stories: 2, clean: pct / 50, pct }, "later-to": { stories: 2, clean: 1, pct: 50 } }, storyLog: clean.map((c, i) => ({ key: "k" + i, clean: c, sigs: c ? [] : ["child bound as the father"] })), clusters: [], ...extra });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cmp-")), A = path.join(dir, "a.json"), B = path.join(dir, "b.json"), C = path.join(dir, "c.json");
  fs.writeFileSync(A, JSON.stringify(mk([true, false, true, false], 50)));
  fs.writeFileSync(B, JSON.stringify(mk([false, true, true, false], 50)));      /* the same clean count (2), but story k0 lost it and k1 gained it */
  fs.writeFileSync(C, JSON.stringify(mk([true, true, true, false], 100)));
  const lines = []; assert.equal(compareRuns(A, B, (x) => lines.push(x)), 1, "k0 stopped being clean: the compare says so");
  assert.ok(lines.join("\n").includes("k0") && /now fails: child bound as the father/.test(lines.join("\n")));
  const ok = []; assert.equal(compareRuns(A, C, (x) => ok.push(x)), 0, "only improvements: nothing got worse");
  assert.match(ok.join("\n"), /children-list\s+50\.0 -> 100\.0\s+\+50\.0/);
  fs.rmSync(dir, { recursive: true, force: true });
});
