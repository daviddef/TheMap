/* THE RESEARCH ROADMAP FOR A FAMILY WHOSE JOURNEY IS THE GROUP'S, NOT THE DEAD PARENT'S. A real story pasted on the live page («my father … was shot in the war in 1946 … his wife … and 2 children
   who all remained in a town until 1951 when they moved to Johannesburg and later to Brisbane») was read right (the father, the wife, the children, the family's route), but the roadmap gave the
   dead father the family's 1951 arrival, put his death in the town the story only puts the family in, had no step for Brisbane or for the marriage and the births, and named nobody for the move.
   The rules asserted here are general: a dead person never moves after their death; a group's route is shown as the group's, in the plural, naming the people; a later move whose year is not told
   is a step of its own; a death place that is not told is never presented as told (and a start in the family's town is said to be a guess); the order is newest first among the dated steps with the
   record that unlocks the rest (the death of the person the page is built on) first; every step names a source to open. Every person here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const load = (f, deps) => { const m = { exports: {}, deps }; new Function("module", SRC(f))(m); return m.exports; };
const Kin = load("story-kin.js"), Todo = load("story-todo.js");
const PV = JSON.parse(fs.readFileSync(path.join(here, "../public/providers.json"), "utf8"));
const provById = Object.fromEntries((PV.providers || PV).map((p) => [p.id, p]));
const DEPS = { base: "/", spansOf: h.F.spansOf, archives: [], cemeteries: null, mort: null, pickVolumes: h.A.pickVolumes, serves: h.A.serves, provById };
const SOURCE_PATH = /^(https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[\/?#]\S*)?|\/\S*)$/i;

/* the page's own steps: the kin rewrite, the reader, the gather, then the plan; the roadmap is the plan's */
async function walk(text) {
  const isG = (w) => !!h.ctx.given[h.A.fold(w)];
  const rw = Kin.rewrite(text, isG, () => false), t = rw.changed ? rw.text : text;
  const { g } = await h.read(t);
  const plan = Todo.build(g, { ...DEPS, text });
  return { g, plan, rm: plan.roadmap, steps: plan.roadmap ? plan.roadmap.steps : [] };
}
const say = (r) => [r.what, r.yearText, r.place, r.note, r.why].join(" | ");
const sig = (steps) => steps.map((r) => r.kind + ":" + (r.year == null ? "-" : r.year));

/* what must hold on EVERY roadmap: a named source on each step (one marked first), newest first among the dated steps once the unlocking record has gone first, no two steps with one id */
function invariants(steps, name) {
  assert.ok(steps.length >= 1, name + ": a roadmap");
  for (const r of steps) {
    assert.ok(r.sources.length >= 1 && r.sources.length <= 3, `${name} · ${r.what}: sources ${r.sources.length}`);
    assert.equal(r.sources.filter((x) => x.first).length, 1, `${name} · ${r.what}: exactly one first stop`);
    for (const x of r.sources) assert.match(x.href, SOURCE_PATH, `${name} · ${r.what}: ${x.t}`);
  }
  assert.equal(new Set(steps.map((r) => r.id)).size, steps.length, name + ": every step has its own id (a tick must not tick two steps): " + steps.map((r) => r.id));
  const rest = steps[0] && steps[0].kind === "d" ? steps.slice(1) : steps, dated = rest.filter((r) => r.year != null).map((r) => r.year);
  for (let i = 1; i < dated.length; i++) assert.ok(dated[i] <= dated[i - 1], `${name}: dated steps run newest first: ${sig(steps)}`);
  assert.equal(steps[0].badge, "Do this now");
}
/* the person the page is built on: the steps that are not a group's. No such step carries a year after that person's death. */
function noEventAfterDeath(steps, name) {
  const d = steps.filter((r) => r.kind === "d" && !r.people)[0];
  if (!d || d.year == null) return;
  for (const r of steps.filter((x) => !x.people && x.kind !== "d")) assert.ok(r.year == null || r.year <= d.year, `${name}: «${r.what}» is dated ${r.year}, after the death in ${d.year}`);
}

const OWNER = "My father Osric was in the war in 1946 and was shot by the partisans. His wife was Wilhelmina and he left behind 2 children, Bertrand and Hedda who all remained in Senj, Croatia until 1951 when they moved to Johannesburg and later to Brisbane, Australia.";
const KNOWN = "My father Peter was in the war in 1946 and was shot by the partisans. His wife was Agnes and he left behind 2 children, Ivan and Robert who all remained in Senj, Croatia until 1951 when they moved to Johannesburg and later to Brisbane, Australia.";

test("0 · the invented name that exercises «a father whose name the catalogue does not hold» is still unknown to it", () => {
  assert.ok(!h.ctx.given[h.A.fold("Osric")], "Osric is in given-names.json: pick another name nobody has catalogued");
});

for (const [label, story, father, wife, kids] of [["unknown name", OWNER, "Osric", "Wilhelmina", ["Bertrand", "Hedda"]], ["known name", KNOWN, "Peter", "Agnes", ["Ivan", "Robert"]]]) {
  test(`1 · ${label}: the steps are the father's death, the family's arrival, the later move, the marriage, the births, in that order`, async () => {
    const { steps, rm } = await walk(story);
    assert.equal(rm.who, father, "the page is built on the father");
    assert.deepEqual(sig(steps), ["d:1946", "a:1951", "a:-", "m:-", "b:-"], steps.map(say).join("\n"));
    invariants(steps, label);
    noEventAfterDeath(steps, label);
  });

  test(`1b · ${label}: the 1951 arrival and the move to Brisbane are the family's: they name the people who moved, never the dead father`, async () => {
    const { steps } = await walk(story);
    const [d, a, b] = steps, who = [...kids, wife].sort();
    assert.match(a.what, /\u2019s arrival in South Africa$/, a.what); assert.ok(who.every((n) => a.what.includes(n)), "the title names everyone who moved: " + a.what);
    assert.equal(a.year, 1951);
    assert.deepEqual([...a.people].sort(), who, "the people who moved");
    assert.match(a.note, new RegExp(wife), "and the step says so in words: " + a.note);
    assert.doesNotMatch(say(a) + say(b), new RegExp(father), "the dead father is not in the family's steps");
    assert.doesNotMatch(a.what + b.what, /^His |\bHis\b/, "the plural, not «His»");
    assert.match(b.what, /\u2019s later move to Brisbane, Australia$/, b.what); assert.ok(who.every((n) => b.what.includes(n)), "the title names everyone who moved: " + b.what);
    assert.equal(b.year, null, "the year is not told");
    assert.match(b.yearText, /not told/i);
    assert.match(b.note, /ships.? lists|passenger/i, "how to find it: " + b.note);
    assert.match(b.note, /naturalisation|naturalization/i, b.note);
    assert.deepEqual([...b.people].sort(), who);
    assert.equal(d.what, father + "\u2019s death", "the title says whose death it is");
    assert.doesNotMatch(d.what, /arrival/, "the dead man has no arrival");
  });

  test(`1c · ${label}: the death place is not told, so it is never shown as told; a start in Senj is called a guess; a war death may be in other registers`, async () => {
    const { steps } = await walk(story);
    const d = steps[0];
    assert.equal(d.kind, "d");
    assert.equal(d.told, false);
    assert.doesNotMatch(d.place, /Senj|Croatia/, "the place column does not say Senj: " + d.place);
    assert.match(d.place, /not told/i);
    assert.match(d.note, /not told/i);
    assert.match(d.note, /Senj/, "it says where a start would be: " + d.note);
    assert.match(d.note, /guess/i);
    assert.doesNotMatch(d.note, /look there first\.?$/, "not the old «so look there first» that took Senj for told");
    assert.match(d.note + " " + d.why, /military/i);
    assert.match(d.note + " " + d.why, /partisan/i);
    assert.match(d.note + " " + d.why, /civil/i);
    assert.match(d.sources[0].href, /^https:\/\/www\.arhiv\.hr\//, "the first source is still the nearest registry to the family's town, to check the guess");
  });

  test(`1d · ${label}: the marriage and the children's births are steps of their own, named, undated, placed before the death and the move, and start where the family lived`, async () => {
    const { steps } = await walk(story);
    const m = steps.filter((r) => r.kind === "m")[0], b = steps.filter((r) => r.kind === "b")[0];
    assert.equal(m.what, `The marriage of ${father} and ${wife}`);
    assert.equal(b.what, `The births of ${kids[0]} and ${kids[1]}`);
    assert.match(m.yearText, /not told/i);
    assert.match(b.yearText, /not told/i);
    assert.match(m.note, /Senj/); assert.match(m.note, /not told/i); assert.match(m.note, /before the children/i);
    assert.match(b.note, /Senj/); assert.match(b.note, /1946|father.?s death|backwards/i);
    assert.equal(steps.indexOf(m) < steps.indexOf(b), true, "the marriage first: it names the families, and the births follow");
    assert.equal(m.told, false); assert.equal(b.told, false);
  });
}

test("2 · a grandfather who died in 1952 while «the family emigrated to Chicago in 1956»: he never goes to Chicago, and his death is not placed there", async () => {
  const { steps } = await walk("My grandfather Tomas was born in Cork in 1890 and died in 1952. The family emigrated to Chicago in 1956.");
  invariants(steps, "grandfather");
  noEventAfterDeath(steps, "grandfather");
  const d = steps.filter((r) => r.kind === "d" && !r.people)[0];
  assert.equal(d.year, 1952);
  assert.doesNotMatch(d.place + " " + d.name, /Chicago/, "the death is not in Chicago: " + say(d));
  assert.equal(steps.filter((r) => !r.people && r.kind === "a").length, 0, "no arrival for the dead man: " + steps.map(say).join("\n"));
  const fam = steps.filter((r) => r.people || /family/i.test(r.what));
  for (const r of fam) assert.doesNotMatch(r.what, /^His\b/, r.what);
});

test("3 · a mother who died on the voyage never arrives: her death is first and no arrival is given her", async () => {
  const { steps } = await walk("My mother Hildegard was born in Zadar in 1930. She died on the voyage to Sydney in 1958.");
  invariants(steps, "voyage");
  assert.equal(steps[0].kind, "d");
  assert.equal(steps.filter((r) => r.kind === "a").length, 0, "no arrival for her: " + sig(steps));
  assert.equal(steps[0].told, false);
  assert.match(steps[0].note, /voyage|sea|ship/i, "and it says where to look: " + steps[0].note);
});

test("4 · «my parents and I moved to Toronto in 1964» (the speaker is not named): the roadmap still holds, every step has a source, and nobody is dated after a death", async () => {
  const { steps } = await walk("My parents and I moved to Toronto in 1964. My father Osric was born in Zadar in 1930 and my mother Wilhelmina in Cork in 1934.");
  invariants(steps, "parents and I");
  noEventAfterDeath(steps, "parents and I");
  for (const r of steps) assert.doesNotMatch(r.what, /^Her\b/, "the father's page does not give the mother's records to him: " + r.what);
});

test("5 · two sides, each with its own moves: the father's journey is his, the mother's is hers, nobody's is the other's", async () => {
  const { steps, g } = await walk("My father Osric was born in Zadar in 1920 and moved to Rome in 1946. My mother Wilhelmina was born in Cork in 1924 and moved to Boston in 1950. Osric died in 1980.");
  invariants(steps, "two sides");
  noEventAfterDeath(steps, "two sides");
  assert.ok(g.people.length >= 2);
  const arr = steps.filter((r) => r.kind === "a" && !r.people);
  assert.ok(arr.every((r) => r.cc !== "US"), "the mother's Boston is not the father's arrival: " + steps.map(say).join("\n"));
});

test("6 · the builder, on facts a reader could give: a person who died before a stop on their own route is not moved there", () => {
  const info = (name, cc) => ({ name, cc, lat: 45, lon: 15, href: "/place/" + name + "/", cols: [], neigh: [] });
  const zad = info("Zadar", "HR"), chi = info("Chicago", "US");
  const g = { people: [{ role: "self", key: "K1", name: "Osric Hale", events: [{ type: "born", year: 1890, place: "Zadar", country: "Croatia" }, { type: "died", year: 1952 }] }],
    facts: { route: [], kin: [{ key: "K1", name: "Osric Hale", stops: [{ info: zad, year: 1890, role: "born" }, { info: chi, year: 1956, role: "move" }] }], born: 1890 } };
  const rm = Todo.roadmapOf(g, { ...DEPS, countries: { HR: "Croatia", US: "United States" } }, { info: zad });
  assert.ok(rm.steps.every((r) => r.kind !== "a"), "no arrival after the death: " + sig(rm.steps));
  assert.equal(rm.steps[0].kind, "d");
});

test("7 · a group that includes the person (we moved) is not drawn twice: the person's own arrival stands and the group adds no copy", async () => {
  const { steps } = await walk("My grandfather Tomas was born in Cork in 1890. We moved to Boston in 1920 and he died in 1970.");
  invariants(steps, "we moved");
  const arr = steps.filter((r) => r.kind === "a" && r.year === 1920);
  assert.equal(arr.length, 1, steps.map(say).join("\n"));
});
