/* ROUND 16 (29 Dec 2026, roadmap 2.2): the story David tried on the live page and found wrong. One family told from the middle: a grandfather's move, the father, the mother, the
   teller's own two moves, a wife (typed «myfe») and two children. Each fault was real: the mother was "born 1979", the teller's moves were dropped, the grandmother was missing, the wife
   was lost to the typo, the father's brother and sister were "their child", and the parents' marriage was set a generation before the teller's birth. Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const STORY = "My grandfather was a blacksmith from Zagreb who moved to London, met my grandmother hedviga and they had 3 children, Robert, Ada and Ivan. Ivan was my father. He met my mother Cheryl in 1977 and i was born in 1979. We moved, when i was 2, to Johannesburg and in 2006 i moved to Brisbane, where i met myfe Cristina and we had 2 children, Mateo and Alessio.";
const by = (r, key) => (r.g.people || []).filter((p) => p.key === key)[0];
const ev = (p) => (p && p.events || []).map((e) => e.type + ":" + (e.year || "") + ":" + ((e.place && (e.place.row ? e.place.row.n : e.place.name)) || (e.place && e.place) || ""));

test("the mother is not born in the year the teller was: what follows «and i» is the teller's", async () => {
  const r = await readStory(STORY, { plan: false });
  assert.ok(!ev(by(r, "M")).some((x) => /^born:/.test(x)), JSON.stringify(ev(by(r, "M"))));
  assert.ok(ev(by(r, "ME")).some((x) => /^born:1979/.test(x)));
});

test("the teller's own moves are the teller's: Johannesburg at 2 (1981), Brisbane in 2006, on their line «you»", async () => {
  const r = await readStory(STORY, { plan: false });
  const me = (r.g.facts.kin || []).filter((k) => k.key === "ME")[0];
  assert.ok(me, "there is a line for «you»");
  assert.deepEqual(me.stops.map((s) => s.info.name + " " + s.year), ["Johannesburg 1981", "Brisbane 2006"]);
  assert.match(r.line, /^You: moved to Johannesburg in 1981, then moved to Brisbane in 2006/);
  assert.ok(!(r.g.facts.kin || []).some((k) => /also named/.test(k.label || "")), "no place is left over as «also named in the story»");
});

test("the grandmother named beside the grandfather is on the tree, and so is the wife typed «myfe»", async () => {
  const r = await readStory(STORY, { plan: false });
  assert.ok((r.g.people || []).some((p) => p.role === "grandmother" && p.name === "Hedviga"));
  assert.ok((r.g.people || []).some((p) => p.role === "spouse" && p.name === "Cristina"));
  assert.match(r.t, /\bmy wife Cristina\b/);
  const typos = await Promise.all(["my wfie Ana", "mywife Bea", "My wief Cy"].map((s) => readStory("I moved to Brisbane in 2006, where I met " + s + " and we had 2 children, Mateo and Alessio.", { plan: false })));
  typos.forEach((x) => assert.ok((x.g.people || []).some((p) => p.role === "spouse"), x.t));
});

test("the father's brother and sister are not «their child» once the father is one of the three", async () => {
  const r = await readStory(STORY, { plan: false });
  const o = (r.g.others || r.p.others || []).map((x) => x.name + "/" + x.kin);
  assert.deepEqual(o.sort(), ["Ada/brother or sister", "Robert/brother or sister"]);
});

test("the parents' marriage is no earlier than the year they met and a year past the birth; no birthplace is made of a later move", async () => {
  const r = await readStory(STORY, { plan: true }), steps = JSON.parse(r.plan).roadmap.steps;
  const m = steps.filter((s) => /about 19\d\d\u201319\d\d/.test(s.yearText || ""))[0];
  assert.ok(m, JSON.stringify(steps.map((s) => s.yearText)));
  assert.equal(m.yearText, "about 1977\u20131980"); assert.match(m.note, /meeting in 1977/);
  const b = steps.filter((s) => s.yearText === "1979")[0];
  assert.ok(b && /^No place is told/.test(b.note), "the birth place is not told: " + (b && b.note));
  assert.doesNotMatch(JSON.stringify(steps), /place you come from/);
});

test("with no year told the marriage is a window round the birth, never a generation before it", async () => {
  const r = await readStory("My mother Anna was from Senj and my father Luka was too. I was born in 1960.", { plan: true });
  const steps = JSON.parse(r.plan).roadmap.steps, m = steps.filter((s) => /about 19\d\d\u201319\d\d/.test(s.yearText || ""))[0];
  assert.ok(m, JSON.stringify(steps.map((s) => s.yearText)));
  assert.equal(m.yearText, "about 1948\u20131961");
});

test("a year worked out from «when i was 2» and the birth year is not doubted as invented", async () => {
  const r = await readStory(STORY, { plan: false });
  const bad = r.check && (r.check.problems || []).filter((x) => x.kind === "invented-date" || /invented-date/.test(x.type || x.key || ""));
  assert.ok(!bad || !bad.length, JSON.stringify(r.check && r.check.problems));
  assert.notEqual(r.check && r.check.confidence, "low");
});
