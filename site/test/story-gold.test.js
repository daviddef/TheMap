/* THE GOLD STORIES. Hand-written stories in the way real people paste them, each with the EXACT truth (who, how related, what happened, where, when) and the things that must not be on the page;
   the real reader reads each one and is compared to the truth. See story-gold/README.md. Run the table: node test/story-gold/run.mjs

   Stories the reader fails today carry a reason in story-gold/known-fail.json, so this file stays green on main; the moment one starts to pass, THIS TEST FAILS («now passes: remove knownFail»), so
   the list shrinks honestly and a fix cannot hide. A story that fails and is not listed fails the test. Needs the built data in public/ (index.json, pi/, g/, given-names.json) like story-usecases.test.js. */
import test from "node:test";
import assert from "node:assert/strict";
import { loadCorpus, readKnownFail } from "./story-gold/corpus.mjs";
import { runGold, byTag, summary } from "./story-gold/run.mjs";
import { checkStory } from "./story-gold/check.mjs";
import { faithfulView } from "./story-gold/synth.mjs";

const OWNER_FAMILIES = /Defranceski|Bla[zž]evi[cć]|Lerena|Luwinski|Mazza|D['’]?arcy|Booyzen|Falco|Kosina|Petrov/i;
const corpus = await loadCorpus();

test("the corpus: 80 or more stories, each with an id, words, constructions and a truth", () => {
  assert.ok(corpus.length >= 80, "stories: " + corpus.length);
  const ids = corpus.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  for (const s of corpus) {
    assert.match(s.id, /^[a-z0-9-]+$/, "id " + s.id);
    assert.ok(typeof s.text === "string" && s.text.length > 20, s.id + ": words");
    assert.ok(s.tags.length > 0, s.id + ": tags");
    assert.ok(s.people.length > 0, s.id + ": people");
    assert.ok(s.events.length || s.places.length || s.mustNot.length || s.plan || s.line, s.id + ": something asserted beyond the people");
    const pid = new Set(s.people.map((p) => p.id));
    assert.equal(pid.size, s.people.length, s.id + ": person ids are unique");
    for (const e of s.events) assert.ok(pid.has(e.who), `${s.id}: event of unknown person ${e.who}`);
    for (const m of s.mustNot) if (m.event && m.event.who) assert.ok(pid.has(m.event.who), `${s.id}: mustNot of unknown person ${m.event.who}`);
  }
});

test("the corpus names only invented people: none of the owner's family surnames appears in any story", () => {
  for (const s of corpus) assert.doesNotMatch(s.text + JSON.stringify(s.people), OWNER_FAMILIES, s.id);
});

test("the corpus is written to be tested, not to be passed: it mixes names the catalogue knows with names it does not, and covers the constructions the owner met", async () => {
  const have = (t) => corpus.filter((s) => s.tags.includes(t)).length;
  for (const t of ["children-list", "until-departure", "group-move", "violent-death", "disappearance", "unknown-name", "region-place", "old-place-name", "two-sided", "adoption", "speaker-is-child", "step-family", "twice-married", "later-to", "return-move", "spouse-only", "shape-owner"]) assert.ok(have(t) >= 1, "a story tagged " + t);
  for (const t of ["children-list", "until-departure", "unknown-name"]) assert.ok(have(t) >= 8, `at least eight stories tagged ${t}: ${have(t)}`);
});

test("every story passes against its own truth: the truth does not contradict itself, and no mustNot hits it", () => {
  for (const s of corpus) {
    const fails = checkStory(s, faithfulView(s)).filter((f) => f.kind !== "line" && f.kind !== "plan");
    assert.deepEqual(fails.map((f) => f.msg), [], s.id);
  }
});

test("the checker catches the owner's failure: a child bound as the father, the departure year read as an arrival, no children", () => {
  const s = corpus.find((x) => x.id === "owner-shape-1"), v = faithfulView(s);
  assert.deepEqual(checkStory(s, v).filter((f) => f.kind !== "line").map((f) => f.msg), []);
  const bad = JSON.parse(JSON.stringify(v));
  bad.persons = bad.persons.filter((p) => p.role !== "child"); bad.persons.find((p) => p.role === "father").name = "Tomas"; bad.persons.find((p) => p.role === "father").given = "tomas";
  bad.persons.find((p) => p.role === "father").events = [{ kind: "moved-to", year: 1951, place: "Senj", cause: "" }];
  const kinds = checkStory(s, bad).map((f) => f.kind);
  assert.ok(kinds.includes("people") && kinds.includes("mustNot"), kinds.join(","));
});

test("every story the page draws has a research roadmap of at least two steps, each with a source to open, and one «Do this now» (24 Dec 2026)", async () => {
  const { readStory } = await import("./story-fuzz/score.mjs");
  for (const s of corpus) {
    const r = await readStory(s.text, { plan: true });
    if (!r.tellable) continue;
    const rm = JSON.parse(r.plan).roadmap;
    assert.ok(rm && rm.steps.length >= 2, `${s.id}: a roadmap of at least two steps`);
    assert.equal(rm.steps.filter((x) => x.badge === "Do this now").length, 1, s.id);
    for (const x of rm.steps) assert.ok(x.sources.length >= 1 && /^(https:\/\/|\/)/.test(x.sources[0].href), `${s.id}: ${x.what} has a source`);
  }
});

test("known-fail.json lists only stories that exist, each with a reason", () => {
  const known = readKnownFail(), ids = new Set(corpus.map((s) => s.id));
  for (const [id, why] of Object.entries(known)) { assert.ok(ids.has(id), "known-fail names a story that is not in the corpus: " + id); assert.ok(typeof why === "string" && why.length > 5, id + ": a reason"); }
});

const results = await runGold();
for (const r of results) {
  test(`gold · ${r.id}${r.knownFail ? " (known fail)" : ""}`, () => {
    if (r.status === "now-passes") assert.fail(`${r.id}: now passes: remove knownFail (story-gold/known-fail.json, or: node test/story-gold/run.mjs --prune-known-fail)`);
    else if (r.status === "fail") assert.fail(`${r.id}: ${r.first}\n  reader's line: ${r.line}`);
  });
}

test("the table: the pass rate per construction is computed, and the count is stated", () => {
  const S = summary(results), T = byTag(results);
  assert.equal(S.total, corpus.length);
  assert.equal(S.passing + S.knownFail + S.fail, S.total);
  assert.ok(T.every((t) => t.total >= 1 && t.pass <= t.total));
  console.log(`# gold stories: ${S.passing}/${S.total} read right today; ${S.knownFail} known fail`);
});
