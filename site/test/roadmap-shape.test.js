/* ROADMAP 2.4: one shape for a step of the story roadmap and a piece of the GEDCOM plan. Invented people and places only. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildPlan } from "../public/roots/js/plan.js";
import { readStory } from "./story-fuzz/score.mjs";

const Shape = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(new URL("../public/js/roadmap-shape.js", import.meta.url), "utf8"))(m); return m.exports; })();
const PARTS = Shape.PARTS;
const has = (s) => PARTS.every((k) => s[k] !== undefined) && typeof s.question === "string" && typeof s.register === "string" && typeof s.where === "string"
  && s.visible && typeof s.visible.state === "string" && typeof s.visible.say === "string" && Array.isArray(s.next) && Array.isArray(s.ifFails) && typeof s.complete === "boolean";

test("a story step becomes the six parts, from its own fields only", async () => {
  const r = await readStory("My grandfather Luka was born in Senj in 1880 and moved to Chicago in 1905. He married Maria in 1904 and died in 1950.", { plan: true });
  const steps = JSON.parse(r.plan).roadmap.steps;
  assert.ok(steps.length >= 3, "the story has several steps");
  for (const st of steps) {
    const s = Shape.fromStory(st);
    assert.ok(has(s), JSON.stringify(s));
    assert.equal(s.from, "story");
    assert.ok(s.question.length > 0 && s.register.length > 0, "a question and a register for every step");
    assert.ok(s.next.every((x) => /^(https?:\/\/|\/)/.test(x.href)), "every source is a real link");
  }
});

test("a place the story does not tell is a step with the reason in «if it fails», not a guess", () => {
  const s = Shape.fromStory({ kind: "b", what: "Your birth", year: 1979, place: "Place not told", note: "No place is told. Ask the older relatives first.", told: false, sources: [], more: [] });
  assert.equal(s.visible.state, "unknown");
  assert.equal(s.complete, false);
  assert.match(s.ifFails[0].say, /Ask the older relatives/);
  assert.equal(s.next.length, 0, "no source is invented");
});

test("a piece of the plan becomes the same six parts, and the access class is the plan's own", () => {
  const person = (id, by) => ({ id, sex: "m", given: "G" + id, sur: "Verdan", by, dy: by + 60, bpRaw: "Northville, XX", dpRaw: null, father: null, mother: null, spouse: [], kids: [], liv: false, my: null, mye: false });
  const N = { name: "Northville", iso: "XX", lat: 40, lon: -90, today: null };
  const col = (title, from, to, kinds) => ({ title, url: "https://example.org/" + title.replace(/\W+/g, "-"), from, to, provider: "FamilySearch", access: "account", kinds });
  const ps = [1860, 1862, 1866].map((y, i) => person("I" + i, y));
  const plan = buildPlan({ P: new Map(ps.map((p) => [p.id, p])), est: new Set(), dest: new Set(), keep: (p) => !p.liv, shown: (p) => p.given + " " + p.sur,
    locate: () => N, unsure: () => null, period: () => ({ label: "The Old Kingdom", iso: "XX" }),
    colsIn: (t, a, b) => [col("Births 1840-1880", 1840, 1880, ["b"])].filter((c) => c.from <= b && a <= c.to), eventsIn: () => [], families: [["Verdan", "Verdin"]], year: 2026 });
  const c = plan.start.concat(plan.later)[0], s = Shape.fromPlan(c);
  assert.ok(has(s), JSON.stringify(s));
  assert.equal(s.from, "plan");
  assert.equal(s.visible.state, "account");
  assert.match(s.question, /^Find 3 people in the baptisms and births of Northville/);
  assert.equal(s.where, "Northville");
  assert.ok(s.next.length >= 1 && s.next[0].href.startsWith("https://example.org/"));
  assert.match(s.ifFails[0].say, /^Try other spellings: .*Verdin/);
  assert.equal(s.complete, true);
});

test("a plan piece with no register listed says so and is never complete", () => {
  const s = Shape.fromPlan({ label: "Births", kind: "births", place: { name: "Nowhere" }, from: 1800, to: 1850, count: 1, unit: ["person", "people"], sources: [], access: "none", surnames: [] });
  assert.equal(s.visible.state, "none");
  assert.equal(s.complete, false);
  assert.match(s.ifFails[0].say, /gap in the Atlas, not a finding/);
});

test("say() reads the six parts in order", () => {
  const t = Shape.say(Shape.fromPlan({ label: "Marriages", place: { name: "Northville", today: "Nordstadt" }, from: 1840, to: 1860, count: 2, unit: ["couple", "couples"], access: "free", sources: [{ title: "Marriages 1840-1900", url: "https://example.org/m", provider: "Example" }], surnames: [{ tries: ["Verdin"] }] }));
  assert.match(t, /^Find 2 couples in the marriages of Northville \(1840–1860\)\. Marriages, Northville \(now Nordstadt\)\. Can you see it\? Images free, no account\. Open first: Marriages 1840-1900\. If it is not there: Try other spellings: Verdin\.$/);
});
