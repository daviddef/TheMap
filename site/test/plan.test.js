/* The research plan (public/roots/js/plan.js): one plan of attack for a whole GEDCOM. Everything here is invented: made-up people, places and registers, no real file. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPlan, planMarkdown, fit, accessOf, ACCESS } from "../public/roots/js/plan.js";

const place = (name, iso, lat, lon) => ({ name, iso, lat, lon, today: null });
const NORTHVILLE = place("Northville", "XX", 40.0, -90.0), SOUTHPORT = place("Southport", "XX", 30.0, -80.0);
const where = { "Northville, XX": NORTHVILLE, "Southport, XX": SOUTHPORT };
const person = (id, o = {}) => ({ id, sex: "m", given: "Given" + id, sur: "Verdan", by: null, dy: 1950, bpRaw: null, dpRaw: null, father: null, mother: null, spouse: [], kids: [], liv: false, my: null, mye: false, ...o });
const col = (title, from, to, kinds, o = {}) => ({ title, url: "https://example.org/" + title.replace(/\W+/g, "-"), from, to, provider: "FamilySearch", access: "account", kinds, ...o });
const HOLD = {
  Northville: [col("Births 1840-1880", 1840, 1880, ["b"]), col("Marriages 1840-1900", 1840, 1900, ["m"]), col("Deaths 1850-1930", 1850, 1930, ["d"]), col("Index to everything 1800-1900", 1800, 1900, ["i"])],
  Southport: [],
};
const env = (people, over = {}) => ({
  P: new Map(people.map(p => [p.id, p])), est: new Set(), dest: new Set(), keep: p => !p.liv, shown: p => p.given + " " + p.sur,
  locate: raw => where[raw] || null, unsure: raw => (raw === "Springfield" ? { tier: "ambiguous", cands: [{ n: "Springfield", region: "North", k: "XX" }, { n: "", region: null }] } : null),
  period: (t, y) => (y < 1900 ? { label: "The Old Kingdom", iso: "XX" } : { label: "The Republic", iso: "XX" }),
  colsIn: (t, from, to) => (HOLD[t.name] || []).filter(c => (c.from == null || c.from <= to) && (c.to == null || from <= c.to)),
  eventsIn: () => [{ n: "A plague", ty: "epidemic", f: 1850, t: 1855 }], families: [["Verdan", "Verdin", "Werdan"]], year: 2026, ...over,
});

test("people born in one place in nearby years are ONE campaign, not one row each", () => {
  const ps = [1860, 1862, 1866, 1870].map((y, i) => person("I" + i, { by: y, bpRaw: "Northville, XX", dy: y + 60 }));
  const plan = buildPlan(env(ps)), c = plan.start.concat(plan.later).find(x => x.kind === "births");
  assert.ok(c, "a births campaign exists");
  assert.equal(c.count, 4, "all four are in it");
  assert.ok(c.from <= 1859 && c.to >= 1872, "the window covers every birth");
  assert.equal(plan.summary.campaigns, 1);
});

test("windows far apart are separate pieces of work", () => {
  const ps = [1800, 1801, 1900, 1901].map((y, i) => person("I" + i, { by: y, bpRaw: "Northville, XX", dy: y + 50 }));
  const all = [...buildPlan(env(ps)).start, ...buildPlan(env(ps)).later, ...buildPlan(env(ps)).gaps].filter(c => c.kind === "births");
  assert.equal(all.length, 2);
});

test("only collections of the right kind of record are offered, and a register of another kind is dropped", () => {
  const ps = [person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 })], c = buildPlan(env(ps)).start[0];
  assert.equal(c.kind, "births");
  assert.ok(c.sources.some(s => /Births 1840/.test(s.title) && s.fit === "exact"));
  assert.ok(!c.sources.some(s => /Marriages|Deaths/.test(s.title)), "a marriage or death register is not a baptism source");
  assert.ok(c.sources.some(s => /Index to everything/.test(s.title) && s.fit === "general"), "an index is kept but marked general");
});

test("a place with nothing listed is a gap, said as 'none listed', never as 'none exist'", () => {
  const plan = buildPlan(env([person("I1", { by: 1860, bpRaw: "Southport, XX", dy: 1920 })]));
  assert.equal(plan.start.length, 0);
  assert.equal(plan.gaps.length, 1);
  const md = planMarkdown(plan);
  assert.match(md, /No register listed yet/);
  assert.doesNotMatch(md, /no records exist|does not exist|were destroyed/i);
});

test("a gap is not a dead end: the country's own sources are listed under it, and the two every country shares", () => {
  const sources = { XX: [{ title: "National Archive of Xland", url: "https://example.org/na", kind: "national-archive", access: "free" }, { title: "Xland Index", url: "https://example.org/ix", kind: "index", access: "account" }], "*": [{ title: "FamilySearch Library Catalog", url: "https://example.org/fs", kind: "catalogue", access: "account" }] };
  const plan = buildPlan(env([person("I1", { by: 1860, bpRaw: "Southport, XX", dy: 1920 })], { sourcesFor: iso => sources[iso] || [] }));
  assert.equal(plan.gaps.length, 1);
  assert.deepEqual(Object.keys(plan.gapSources), ["XX"]);
  assert.equal(plan.gapSources.XX.sources.length, 2);
  assert.equal(plan.everywhere.length, 1);
  const md = planMarkdown(plan);
  assert.match(md, /### .* · 1 piece of work/);
  assert.match(md, /Start with: \[National Archive of Xland\]\(https:\/\/example\.org\/na\) \(national archive, images, free, no account\)/);
  assert.match(md, /For every country: \[FamilySearch Library Catalog\]/);
  assert.doesNotMatch(md, /no records exist|does not exist|were destroyed/i);
});

test("living people are never planned, and are counted so the plan can say so", () => {
  const ps = [person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 }), person("I2", { by: 1990, bpRaw: "Northville, XX", dy: null, liv: true, given: "Livia" })];
  const plan = buildPlan(env(ps)), md = planMarkdown(plan);
  assert.equal(plan.summary.skippedLiving, 1);
  assert.doesNotMatch(JSON.stringify(plan), /Livia/);
  assert.doesNotMatch(md, /Livia/);
});

test("a place the reader is not sure of is 'decide first', with its reasons, and never becomes a campaign", () => {
  const plan = buildPlan(env([person("I1", { by: 1860, bpRaw: "Springfield", dy: 1920 }), person("I2", { by: 1861, bpRaw: "Springfield", dy: 1921 })]));
  assert.equal(plan.summary.campaigns, 0);
  assert.equal(plan.decide.length, 1);
  assert.equal(plan.decide[0].people, 2);
  assert.match(plan.decide[0].why, /more than one place/);
  assert.equal(plan.decide[0].cands.length, 1, "a candidate with no name is dropped");
  assert.match(planMarkdown(plan), /Decide first/);
});

test("one source serving several pieces of work is an overlap", () => {
  const ps = [
    person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920, spouse: ["I2"], kids: ["I3"], sex: "m" }),
    person("I2", { by: 1862, bpRaw: "Northville, XX", dy: 1925, spouse: ["I1"], kids: ["I3"], sex: "f", sur: "Other" }),
    person("I3", { by: 1885, bpRaw: "Northville, XX", dy: 1950, father: "I1", mother: "I2" }),
  ];
  const plan = buildPlan(env(ps)), shared = plan.overlaps.find(o => /Index to everything/.test(o.title));
  assert.ok(shared && shared.campaigns.length >= 2, "the general index serves the births and the marriage");
});

test("an estimated year says so and widens the window", () => {
  const exact = buildPlan(env([person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 })])).start[0];
  const est = buildPlan(env([person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 })], { est: new Set(["I1"]) }));
  const e = est.start.concat(est.later).find(c => c.kind === "births");
  assert.equal(exact.estimated, false);
  assert.equal(e.estimated, true);
  assert.match(planMarkdown(est), /year estimated/);
});

test("the plan carries the era and the other spellings, so a reader knows what to type", () => {
  const c = buildPlan(env([person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 })])).start[0];
  assert.equal(c.eras[0].label, "The Old Kingdom");
  assert.deepEqual(c.surnames[0].forms.slice().sort(), ["Verdan", "Verdin", "Werdan"]);
  assert.equal(c.events[0].n, "A plague");
});

test("without names the Markdown gives counts, not people", () => {
  const md = planMarkdown(buildPlan(env([person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920, given: "Quentin" })])), { names: false });
  assert.doesNotMatch(md, /Quentin/);
  assert.match(md, /1 person|1 people/);
});

test("a fit() judges by the kind a collection states, and by its title only to rule out", () => {
  assert.equal(fit({ title: "Anything", kinds: ["b"] }, "births"), "exact");
  assert.equal(fit({ title: "Anything", kinds: ["m"] }, "births"), "no");
  assert.equal(fit({ title: "A short history of the city", kinds: [] }, "births"), "no", "a history of the town is not a register");
  assert.equal(fit({ title: "Parish registers 1700-1800", kinds: [] }, "births"), "general");
  assert.equal(fit("Baptisms 1757-1899", "births"), "exact", "a bare title (the Roots slice) is judged by its words");
  assert.equal(fit({ title: "Baptisms 1688-1732", kinds: [] }, "births"), "exact", "no kind stated, but the title says baptisms");
  assert.equal(fit({ title: "Marriages 1688-1732", kinds: [] }, "births"), "no");
});

test("access words come from the Atlas legend, with a provider fallback", () => {
  assert.equal(accessOf({ access: "free" }), "free");
  assert.equal(accessOf({ provider: "Ancestry" }), "paid");
  assert.equal(accessOf({ provider: "FamilySearch" }), "account");
  assert.equal(accessOf({}), "unsurveyed");
  for (const k of ["free", "account", "index", "paid", "catalogue", "onsite", "unsurveyed", "none"]) assert.ok(ACCESS[k], k + " has words");
});

/* the whole path: the reader, the Atlas files, then the plan (skipped, not failed, without the data the build writes) */
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/roots/");
const has = fs.existsSync(R + "data/atlas.json") && fs.existsSync(R + "data/adm.json") && fs.existsSync(R + "data/floor.json") && fs.existsSync(R + "data/g/ZA.json");
test("the example family goes through the reader into a plan with sources, gaps and no living person", { skip: has ? false : "run python3 scripts/build-roots-data.py first" }, async () => {
  const { Session } = await import("../public/roots/js/pipeline.js");
  const io = { json: async p => JSON.parse(fs.readFileSync(R + p, "utf8")), flag: async id => fs.readFileSync(path.join(R, "../fl/", id + ".svg"), "utf8") };
  const s = new Session(io, () => {}); await s.load(new Uint8Array(fs.readFileSync(R + "../examples/example-family.ged")));
  const plan = await s.plan({});
  assert.ok(plan.summary.people >= 10 && plan.summary.questions > 0 && plan.summary.campaigns > 0);
  assert.equal(plan.summary.campaigns, plan.start.length + plan.later.length + plan.gaps.length);
  const md = planMarkdown(plan);
  assert.match(md, /^# Research plan/);
  assert.doesNotMatch(md, /undefined|NaN|\[object/);
});

test("living people are planned when the caller keeps them (the Tree Canvas does: the plan is made on the visitor's device and keeps nothing)", () => {
  const ps = [person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 }), person("I2", { by: 1990, bpRaw: "Northville, XX", dy: null, liv: true, given: "Livia" })];
  const plan = buildPlan({ ...env(ps), keep: () => true });
  assert.equal(plan.summary.skippedLiving, 0);
  assert.equal(plan.summary.people, 2);
  assert.match(JSON.stringify(plan), /Livia/, "she is in a piece of work");
});

test("each piece of work lists the spellings to look for: the catalogue's forms, ones worth a try, and the first names' forms", () => {
  const ps = [person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920, given: "Mirko", sur: "Kovač" })];
  const nameForms = (kind, n) => (kind === "sur" ? { forms: ["Kovac", "Kovacs"], tries: ["Kowatsch"] } : { forms: ["Mirco"], tries: ["Mirek"] });
  const plan = buildPlan({ ...env(ps), nameForms }), c = plan.start.concat(plan.later, plan.gaps)[0];
  assert.deepEqual(c.surnames[0].forms.sort(), ["Kovac", "Kovacs", "Kovač"].sort());
  assert.deepEqual(c.surnames[0].tries, ["Kowatsch"]);
  assert.equal(c.givens[0].given, "Mirko"); assert.deepEqual(c.givens[0].forms, ["Mirco"]);
  const md = planMarkdown(plan);
  assert.match(md, /Also try \(not yet seen on a record\):\*\* Kowatsch/); assert.match(md, /First names, as a register may write them:\*\* Mirko = Mirco, Mirek \(try\)/);
  assert.doesNotMatch(planMarkdown(plan, { names: false }), /Mirko/, "the copy without names carries no first names");
});

test("each piece of work carries the flag over the place at that time and today (the Atlas's flag ids)", () => {
  const ps = [person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 })];
  const plan = buildPlan({ ...env(ps), flagAt: (t, y) => "flag-" + y }), c = plan.start.concat(plan.later, plan.gaps)[0];
  assert.ok(c.eras.length && c.eras.every(e => /^flag-\d+$/.test(e.flag)));
  assert.match(c.flagToday, /^flag-\d{4}$/);
});

test("a card carries up to forty registers, not six, so «and N more» can open them", () => {
  const cols = Array.from({ length: 12 }, (_, n) => ({ title: "Register " + n, url: "https://example.org/r" + n, from: 1850, to: 1880, provider: "X", access: "free", kinds: ["b"] }));
  const ps = [person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 })];
  const plan = buildPlan({ ...env(ps), colsIn: () => cols }), c = plan.start[0];
  assert.equal(c.sources.length, 12); assert.equal(c.more, 0);
});

test("each piece of work says where else to look: the names then, neighbours, who keeps the books, churches, cemeteries, local sources and the country's own", () => {
  const ps = [person("I1", { by: 1860, bpRaw: "Northville, XX", dy: 1920 })];
  const aroundFor = () => ({ names: ["Nordstadt"], near: [{ id: "eastbury", name: "Eastbury", iso: "XX", km: 9, regs: 2 }] });
  const extrasFor = () => ({ older: ["Nordstadt", "Northwick"], keptBy: [{ office: "Northville register office", kind: "register office", what: "keeps the books", url: "https://example.org/ro" }], churches: [{ n: "St Anne", km: 1 }], graves: [{ n: "Old cemetery", km: 2 }], local: [{ name: "Northville transcriptions", url: "https://example.org/t", kinds: ["baptisms"], from: 1800, to: 1880, access: "index" }] });
  const sourcesFor = iso => [{ title: "Archive of Xland", url: "https://example.org/xa", kind: "national-archive", access: "free" }];
  const plan = buildPlan({ ...env(ps), aroundFor, extrasFor, sourcesFor }), c = plan.start.concat(plan.later, plan.gaps)[0], al = c.also;
  assert.deepEqual(al.names, ["Nordstadt", "Northwick"], "a name is listed once");
  assert.equal(al.near[0].name, "Eastbury"); assert.equal(al.keptBy[0].office, "Northville register office");
  assert.equal(al.churches[0].n, "St Anne"); assert.equal(al.graves[0].n, "Old cemetery"); assert.equal(al.local[0].name, "Northville transcriptions");
  assert.equal(al.country.sources[0].title, "Archive of Xland");
  const md = planMarkdown(plan);
  for (const re of [/also written as:\*\* Nordstadt, Northwick/, /Neighbouring places to check too:\*\* Eastbury \(9 km, 2 register lists\)/, /Where the books are kept now:\*\* Northville register office/, /Churches near[^:]*:\*\* St Anne/, /Cemeteries near:\*\* Old cemetery/, /Local and offline sources:\*\* Northville transcriptions/, /Country sources, XX:\*\* Archive of Xland/]) assert.match(md, re);
  const bare = buildPlan(env(ps)).start.concat(buildPlan(env(ps)).later, buildPlan(env(ps)).gaps)[0];
  assert.deepEqual(bare.also, {}, "a part the page could not fill is left out");
});
