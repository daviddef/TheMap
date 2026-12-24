/* THE STORY READER ON A FAMILY TOLD THE WAY PEOPLE TELL IT: a father with a name the catalogue does not hold, his children listed by name, «who all remained in X until 1951 when they
   moved to Y and later to Z», and a death in the war with no place. A real story pasted on the live page read the father as one of his own sons, lost one child, read «until 1951»
   as arriving in 1951, gave the whole family's journey to nobody and drew a doubt that accused the child it had not found. Every person here is invented; the sentence SHAPES are the
   real ones. The test reads the way the page does (story-kin rewrite, then the reader and the gather, then the check) and asserts who is found, what is told of each, the summary
   line and that the note about unread names does not accuse a child who was read. Run against the built data in public/. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";
import { fakeDom } from "./fakedom.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f, deps) => { const m = { exports: {}, deps }; new Function("module", fs.readFileSync(path.join(here, "../public/js", f), "utf8"))(m); return m.exports; };
const Kin = load("story-kin.js"), Check = load("story-check.js");
const CHECK_OPTS = { countries: h.ctx.countries, isPlace: (k) => !!(h.ctx.map[k] && h.ctx.map[k].length), isGiven: (k) => !!h.ctx.given[k] };
const isG = (w) => !!h.ctx.given[h.A.fold(w)];

/* the page's own steps: the kin rewrite, the reader and the gather, the lede, then the check with the page's options */
async function page(text) {
  const rw = Kin.rewrite(text, isG, () => false), t = rw.changed ? rw.text : text;
  const { p, g } = await h.read(t);
  const check = Check.check(t, p, CHECK_OPTS);
  const doubts = (check.problems || []).filter((x) => x.severity !== "info");
  return { t, p, g, f: g.facts, line: h.F.lede(g.facts, g.people), check, doubts, note: h.F.unplacedNote(t, check) };
}
const place = (e) => (typeof e.place === "string" ? e.place : e.place && e.place.name) || "";
/* what a box tells, as a list of «kind year place» */
const evs = (pe) => (pe.events || []).map((e) => [e.type, e.year == null ? "" : e.year, place(e)].filter((x) => x !== "").join(" "));
const box = (g, rel) => g.people.filter((x) => x.role === "self" && x.rel === rel)[0];
const names = (g) => g.people.map((x) => x.name).filter(Boolean);
/* every stop of every kin line, with who it is told of */
const stopsOf = (f) => (f.kin || []).map((k) => ({ label: k.label, key: k.key, stops: (k.stops || []).map((s) => (s.info ? s.info.name : "") + (s.year != null ? " " + s.year : "") + (s.until != null ? " until " + s.until : "") + " (" + (s.said || s.role) + ")") }));
const unaccused = (r, ...ns) => ns.forEach((n) => assert.ok(!r.doubts.some((d) => (d.words || []).includes(n) || new RegExp("“" + n + "”").test(d.what || "")), n + " is not left unread: " + JSON.stringify(r.doubts)));

test("0 · the invented names that exercise «a name the catalogue does not know» are still unknown to it", () => {
  for (const w of ["Osric", "Lidwina", "Ottokar", "Eadric"]) assert.ok(!h.ctx.given[h.A.fold(w)], w + " is in given-names.json: pick another name nobody has catalogued, so the unknown-name path stays exercised");
});

/* ---- 1 · a capitalised word straight after «my father» is that person's name, known or not ---- */
test("1 · «My father Osric was shot in 1946. He left behind 2 children, Ivan and Robert.»: the father is Osric, not Ivan", async () => {
  const r = await page("My father Osric was shot in 1946. He left behind 2 children, Ivan and Robert.");
  const fa = box(r.g, "father");
  assert.equal(fa.name, "Osric", "the father: " + JSON.stringify(names(r.g)));
  assert.ok(!names(r.g).includes("Ivan") || r.g.people.filter((x) => x.name === "Ivan")[0].role !== "self", "Ivan is a child, not the father");
});
test("1b · the same with the name after the role, in apposition, and with a known name later in the text", async () => {
  for (const s of ["My grandmother Lidwina lived in Zadar. Her son Ivan went to Trieste.", "Lidwina, my grandmother, lived in Zadar. Her son Ivan went to Trieste.", "My grandmother, Lidwina, lived in Zadar. Her son Ivan went to Trieste."]) {
    const r = await page(s);
    assert.equal(box(r.g, "grandmother").name, "Lidwina", s + " -> " + JSON.stringify(names(r.g)));
  }
});
test("1c · a place or an ordinary word after a role is not taken for a name", async () => {
  const r = await page("In Senj, my father was a fisherman. Sadly, my father died in 1946.");
  assert.ok(!names(r.g).some((n) => /Senj|Sadly|In/.test(n)), JSON.stringify(names(r.g)));
});

/* ---- 2 · children listed by name are the parent's children ---- */
const kids = (g) => g.people.filter((x) => x.role === "child" && x.ofSubject);
const kidNames = (g) => kids(g).map((x) => x.name);
test("2 · «My mother Anna had three children: Ivan, Robert and Maria.»", async () => {
  const r = await page("My mother Anna had three children: Ivan, Robert and Maria.");
  assert.equal(box(r.g, "mother").name, "Anna");
  assert.deepEqual(kidNames(r.g), ["Ivan", "Robert", "Maria"]);
  assert.deepEqual((r.g.others || []).filter((o) => /child|son|daughter/.test(o.kin) && !o.inTree), [], "none left under «also named» as well");
  unaccused(r, "Ivan", "Robert", "Maria");
});
test("2b · «My father Peter left behind two sons, Ivan and Robert.»: sons of Peter", async () => {
  const r = await page("My father Peter left behind two sons, Ivan and Robert.");
  assert.equal(box(r.g, "father").name, "Peter");
  assert.deepEqual(kids(r.g).map((x) => [x.name, x.label]), [["Ivan", "son"], ["Robert", "son"]]);
  assert.equal(r.doubts.length, 0, JSON.stringify(r.doubts));
});
test("2c · every way of listing: had / has / raised / leaves / with N / named / called / were / sons A and B", async () => {
  const cases = [
    ["My grandmother Lidwina raised four daughters, Gisela, Hedda, Fenella and Ysolde.", ["Gisela", "Hedda", "Fenella", "Ysolde"]],
    ["My father Osric has two children named Ivan and Robert.", ["Ivan", "Robert"]],
    ["My mother Wilhelmina had children called Ivan, Robert and Maria.", ["Ivan", "Robert", "Maria"]],
    ["My father Osric and his wife had five children. The children were Ivan, Robert, Maria, Hedda and Gisela.", ["Ivan", "Robert", "Maria", "Hedda", "Gisela"]],
    ["My father Osric leaves sons Ivan and Robert.", ["Ivan", "Robert"]],
    ["My mother Hedda, with three kids, Ivan, Robert and Maria, lived in Knin.", ["Ivan", "Robert", "Maria"]],
  ];
  for (const [s, want] of cases) { const r = await page(s); assert.deepEqual(kidNames(r.g), want, s + " -> " + JSON.stringify(r.g.people.map((x) => [x.role, x.name]))); unaccused(r, ...want); }
});
test("2d · a count with no names stays the old «unnamed children», and nobody is invented", async () => {
  const r = await page("My father Osric had three children.");
  assert.deepEqual(kidNames(r.g), []);
  assert.equal((r.g.others || []).filter((o) => /child/.test(o.kin) && !o.name).length, 3);
});
test("2e · the teller's own children are not the parent's: «I have two children, Ivan and Robert» keeps its reading", async () => {
  const r = await page("My father Osric was born in Zadar. I have two children, Ivan and Robert.");
  assert.deepEqual(kids(r.g), []);
});

/* ---- 3 · «lived in X until 1951» is the year they LEFT X, not the year they arrived or were there ---- */
const route = (f) => (f.route || []).map((s) => s.info.name + (s.year != null ? " " + s.year : "") + (s.until != null ? " until " + s.until : "") + " (" + s.said + ")");
const allRoutes = (f) => [route(f)].concat((f.kin || []).filter((k) => /^G/.test(k.key || "")).map((k) => (k.stops || []).map((s) => s.info.name + (s.year != null ? " " + s.year : "") + (s.until != null ? " until " + s.until : "") + " (" + s.said + ")")));
test("3 · «My family remained in Senj until 1951 when they moved to Johannesburg and later to Brisbane.»", async () => {
  const r = await page("My grandmother Hedda and her family remained in Senj until 1951 when they moved to Johannesburg and later to Brisbane.");
  assert.deepEqual(route(r.f), ["Senj until 1951 (lived)", "Johannesburg 1951 (moved)", "Brisbane (moved)"]);
  assert.equal(r.line, "Lived in Senj until 1951, then moved to Johannesburg, then moved to Brisbane.");
  assert.doesNotMatch(r.line, /Senj in 1951|arriving|Moved to Senj/);
});
test("3b · stayed / till / up to / up until / was / lived, with «then», «when they», «and later to»", async () => {
  const cases = [
    ["My grandmother Maria stayed in Zadar till 1947, then went to Trieste and later to Sydney.", ["Zadar until 1947 (lived)", "Trieste 1947 (moved)", "Sydney (moved)"]],
    ["We lived in Knin up to 1991 when we fled to Belgrade.", ["Knin until 1991 (lived)", "Belgrade 1991 (moved)"]],
    ["My uncle Osric was in Zadar up until 1950, and then left for Rome.", ["Zadar until 1950 (lived)", "Rome 1950 (moved)"]],
    ["My grandfather Tomas settled in Osijek, where he lived until 1948. Then he moved to Graz.", ["Osijek until 1948 (lived)", "Graz 1948 (moved)"]],
    ["They lived in Senj until 1951.", ["Senj until 1951 (lived)"]],
  ];
  for (const [s, want] of cases) { const r = await page(s); assert.deepEqual(route(r.f), want, s); }
});
test("3c · a year the story gives the next place itself wins over the year they left; «in 1951» alone is still the year of a place", async () => {
  assert.deepEqual(route((await page("My grandmother Maria stayed in Zadar until 1947, then moved to Rome in 1950.")).f), ["Zadar until 1947 (lived)", "Rome 1950 (moved)"]);
  assert.deepEqual(route((await page("My grandfather Tomas arrived in Boston in 1951.")).f), ["Boston 1951 (moved)"]);
  assert.deepEqual(route((await page("My grandfather Tomas lived in Boston in 1951.")).f), ["Boston 1951 (lived)"]);
});

/* ---- 5 · a death by violence or in a war, with the year and no place ---- */
const died = (pe) => (pe.events || []).filter((e) => e.type === "died");
test("5 · «was in the war in 1946 and was shot by the partisans» is a death in 1946, shot, in no place told", async () => {
  const r = await page("My father Osric was in the war in 1946 and was shot by the partisans. His wife was Wilhelmina.");
  const d = died(box(r.g, "father"));
  assert.equal(d.length, 1, JSON.stringify(box(r.g, "father").events));
  assert.equal(d[0].year, 1946);
  assert.match(d[0].cause, /shot by the partisans/);
  assert.equal(d[0].place, "", "no place is invented");
  assert.equal(r.f.route.length, 0, "no place on his route either");
});
test("5b · the ways a violent or war death is told: killed, murdered, executed, died in action, fell in the war, lost at sea, drowned, perished in the camp", async () => {
  const cases = [
    ["My father Osric was shot by the partisans in 1946.", 1946, /shot by the partisans/],
    ["My grandfather Tomas was killed in the war in 1944.", 1944, /killed in the war/],
    ["My grandfather Tomas was murdered in 1921.", 1921, /murdered/],
    ["My uncle Ottokar was executed in 1943.", 1943, /executed/],
    ["My grandfather Tomas died in action in 1917.", 1917, /died in action/],
    ["My uncle Ottokar fell in the war in 1945.", 1945, /fell in the war/],
    ["My grandfather Tomas was lost at sea in 1938.", 1938, /lost at sea/],
    ["My grandfather Tomas was drowned in 1938.", 1938, /drowned/],
    ["My aunt Lidwina perished in the camp in 1942.", 1942, /perished in the camp/],
    ["My grandfather Tomas went to the front in 1915 and was killed in action.", null, /killed in action/],
  ];
  for (const [s, y, cause] of cases) {
    const r = await page(s), pe = r.g.people.filter((x) => x.role === "self")[0], d = died(pe);
    assert.equal(d.length, 1, s + " -> " + JSON.stringify(pe.events));
    assert.equal(d[0].year, y, s + " -> " + JSON.stringify(pe.events));
    assert.match(d[0].cause, cause, s);
  }
});
test("5c · a place the story gives the death is kept; «shot in the leg» is not a death; «disappeared» is not a death", async () => {
  const a = await page("My grandfather, Tomas, was killed in action in 1917 at Gorizia, leaving a wife, Lidwina, and four children.");
  const d = died(box(a.g, "grandfather"))[0];
  assert.equal(d.year, 1917); assert.equal(d.place, "Gorizia"); assert.match(d.cause, /killed in action/);
  const leg = await page("My father Osric was shot in the leg in 1944 and walked home to Zadar.");
  assert.deepEqual(died(box(leg.g, "father")), []);
  const gone = await page("My uncle Osric disappeared in 1944.");
  assert.deepEqual(died(box(gone.g, "uncle")), [], "not a death");
  assert.ok((box(gone.g, "uncle").events || []).some((e) => e.type === "told" && /disappeared in 1944/i.test(e.text)), JSON.stringify(box(gone.g, "uncle").events));
});

/* ---- 4 · «who all remained», «they moved», «the family stayed»: the moves belong to the people just named as a group ---- */
const OWNER = "My father Osric was in the war in 1946 and was shot by the partisans. His wife was Wilhelmina and he left behind 2 children, Bertrand and Hedda who all remained in Senj, Croatia until 1951 when they moved to Johannesburg and later to Brisbane, Australia.";
const groupOf = (f) => (f.kin || []).filter((k) => /^G/.test(k.key || "") && Array.isArray(k.keys));   /* a group line carries the keys of its members; G1, G2 on a person is a grandparent */
const gline = (k) => (k.stops || []).map((s) => s.info.name + (s.year != null ? " " + s.year : "") + (s.until != null ? " until " + s.until : "") + " (" + s.said + ")");
test("4 · the whole story: Osric died in 1946 in the war; his wife and his children Bertrand and Hedda stayed in Senj until 1951, then Johannesburg, later Brisbane", async () => {
  const r = await page(OWNER);
  const fa = box(r.g, "father");
  assert.equal(fa.name, "Osric");
  assert.deepEqual(evs(fa), ["died 1946"], "his box: a death in 1946 and no place");
  assert.equal(died(fa)[0].cause, "shot by the partisans");
  assert.deepEqual(r.f.route, [], "none of the journey is Osric's: he was dead in 1946");
  const wife = r.g.people.filter((x) => x.role === "spouse")[0];
  assert.equal(wife.name, "Wilhelmina");
  assert.deepEqual(kids(r.g).map((x) => [x.name, x.label]), [["Bertrand", "child"], ["Hedda", "child"]]);
  const g = groupOf(r.f);
  assert.equal(g.length, 1, JSON.stringify(stopsOf(r.f)));
  assert.deepEqual(gline(g[0]), ["Senj until 1951 (lived)", "Johannesburg 1951 (moved)", "Brisbane (moved)"]);
  assert.match(g[0].label, /Bertrand/); assert.match(g[0].label, /Hedda/); assert.match(g[0].label, /Wilhelmina/);
  /* every box of the group carries it: the cards find it by key */
  const mine = new Set(kids(r.g).map((x) => x.key).concat([wife.key]));
  assert.ok(mine.size === 3 && [...mine].every((k) => k && (g[0].keys || []).includes(k)), "the group's keys: " + JSON.stringify(g[0].keys) + " vs " + JSON.stringify([...mine]));
  assert.equal(r.line, "Bertrand, Hedda and Wilhelmina: lived in Senj until 1951, then moved to Johannesburg, then moved to Brisbane.");
  assert.doesNotMatch(r.line, /Moved to Senj in 1951/);
  assert.ok(!r.g.people.some((x) => /^(?:you|me)$/i.test(x.name || "") || x.me), "the teller is not placed among them");
});
test("4b · «They lived in Senj until 1951, then moved to Johannesburg.» after a couple and their named children: the couple's own route stays, and the children carry it too", async () => {
  const r = await page("My father Osric and his wife Wilhelmina had two children, Bertrand and Hedda. They lived in Senj until 1951, then moved to Johannesburg.");
  assert.deepEqual(route(r.f), ["Senj until 1951 (lived)", "Johannesburg 1951 (moved)"]);
  const g = groupOf(r.f);
  assert.equal(g.length, 1);
  assert.deepEqual(gline(g[0]), ["Senj until 1951 (lived)", "Johannesburg 1951 (moved)"]);
  assert.ok(["Bertrand", "Hedda"].every((n) => g[0].label.includes(n)), g[0].label);
  const wife = (r.f.kin || []).filter((k) => k.key === "S")[0];
  assert.deepEqual(gline(wife), ["Senj until 1951 (lived)", "Johannesburg 1951 (moved)"], "the wife has it too");
});
test("4c · «the children» and «his wife and children» as the subject: the dead father is not on their journey", async () => {
  const a = await page("My grandfather Tomas was killed in action in 1917, leaving a wife, Lidwina, and four children. His wife and children moved to Trieste in 1920.");
  assert.deepEqual(route(a.f), [], "Tomas died in 1917");
  assert.deepEqual(groupOf(a.f).map(gline), [["Trieste 1920 (moved)"]]);
  const b = await page("My father Osric left behind two sons, Bertrand and Ottokar. The sons stayed in Zadar till 1948, then went to Rome.");
  assert.deepEqual(groupOf(b.f).map(gline), [["Zadar until 1948 (lived)", "Rome 1948 (moved)"]]);
});
test("4d · «we» after the father's death: the journey is the family's, never the dead father's", async () => {
  const r = await page("My father Osric died in 1946. We stayed in Zadar until 1951 when we moved to Rome.");
  assert.deepEqual(route(r.f), []);
  assert.deepEqual(groupOf(r.f).map(gline), [["Zadar until 1951 (lived)", "Rome 1951 (moved)"]]);
  assert.match(groupOf(r.f)[0].label, /family/i);
});
test("4e · a pronoun that is not a move changes nothing: «they met in Chicago», «they married in Zadar»", async () => {
  const r = await page("My grandfather Tomas was born in Cork and my grandmother Lidwina in Zadar. They met in Chicago in 1950.");
  assert.deepEqual(groupOf(r.f), []);
});

test("4f · the person boxes for the named people show the journey: the page's own tree draws it on Bertrand's and Hedda's cards", async () => {
  const r = await page(OWNER);
  const doc = fakeDom(), win = { raFold: h.A.fold, raAtlasSummary: h.A };
  new Function("window", "document", "CustomEvent", fs.readFileSync(path.join(here, "../public/js/story-engine.js"), "utf8"))(win, doc, function () {});
  const tree = win.raStory.treeBlock(r.g.people, r.g.facts.rel, { siblings: r.g.facts.siblings, kin: r.g.facts.kin, base: "/" });
  const cards = tree.querySelectorAll("div").filter((n) => n.hasAttribute("data-person"));
  const journeys = Object.fromEntries(cards.map((c) => [c.getAttribute("data-person"), c.getAttribute("data-journey")]));
  assert.match(journeys.Bertrand, /^Lived in Senj until 1951, then moved to Johannesburg, then moved to Brisbane/, JSON.stringify(journeys));
  assert.equal(journeys.Hedda, journeys.Bertrand);
  assert.equal(journeys.Wilhelmina, journeys.Bertrand, "and the wife, who is part of «who all»");
  assert.match(journeys.Osric || "", /died 1946/i, "Osric's card says his death and no journey: " + journeys.Osric);
  assert.doesNotMatch(journeys.Osric || "", /Senj|Johannesburg/);
});

/* ---- 6 · the doubt must not accuse a child that was read ---- */
test("6 · «I did not place Robert in the family» is gone once Robert is a child; a name that really is not placed is still said", async () => {
  const r = await page("My father Osric left behind 2 children, Ivan and Robert.");
  assert.deepEqual(kidNames(r.g), ["Ivan", "Robert"]);
  assert.equal(r.doubts.length, 0, JSON.stringify(r.doubts));
  assert.equal(r.check.confidence, "high");
  unaccused(r, "Robert", "Ivan");
  /* the check still says it when a name is truly unread: a person named in passing, with no word for who they are */
  const lost = await page("My father Osric was born in Zadar. Wystan Gollancz wrote to him about a plot of land.");
  assert.ok(lost.check.problems.some((x) => x.code === "unread-name"), JSON.stringify(lost.check.problems));
  /* the same sentence before the fix said: «I did not place “Robert” in the family» (checked on a story of this very shape) */
  const w = await page("My father Peter left behind two sons, Ivan and Robert.");
  assert.doesNotMatch(JSON.stringify(w.check.problems) + w.note, /did not place/);
});
test("6b · «Lived in» is supported by «remained»: the check does not say the words do not say it", async () => {
  const r = await page(OWNER);
  assert.equal(r.check.confidence, "high");
  assert.deepEqual(r.check.problems.filter((x) => x.severity !== "info"), [], JSON.stringify(r.check.problems));
});

/* ---- the twelve probes, each as the page reads it ---- */
const read = async (s) => { const r = await page(s); return Object.assign(r, { who: r.g.people.map((x) => (x.role === "self" ? x.rel : x.role) + ":" + (x.name || "?")), kids: kids(r.g).map((x) => x.name), gl: groupOf(r.f).map((k) => k.label + " | " + gline(k).join(", ")) }); };
test("probe 1 · the owner's story, invented names", async () => {
  const r = await read(OWNER);
  assert.deepEqual(r.who, ["father:Osric", "spouse:Wilhelmina", "child:Bertrand", "child:Hedda"]);
  assert.deepEqual(evs(box(r.g, "father")), ["died 1946"]); assert.equal(died(box(r.g, "father"))[0].cause, "shot by the partisans");
  assert.deepEqual(r.gl, ["Bertrand, Hedda and Wilhelmina | Senj until 1951 (lived), Johannesburg 1951 (moved), Brisbane (moved)"]);
  assert.equal(r.line, "Bertrand, Hedda and Wilhelmina: lived in Senj until 1951, then moved to Johannesburg, then moved to Brisbane.");
  assert.equal(r.doubts.length, 0);
});
test("probe 2 · «My mother Anna had three children: Ivan, Robert and Maria.»", async () => {
  const r = await read("My mother Anna had three children: Ivan, Robert and Maria.");
  assert.deepEqual(r.who, ["mother:Anna", "child:Ivan", "child:Robert", "child:Maria"]); assert.equal(r.doubts.length, 0);
});
test("probe 3 · «My father Peter left behind two sons, Ivan and Robert.»", async () => {
  const r = await read("My father Peter left behind two sons, Ivan and Robert.");
  assert.deepEqual(r.who, ["father:Peter", "child:Ivan", "child:Robert"]); assert.deepEqual(kids(r.g).map((x) => x.label), ["son", "son"]); assert.equal(r.doubts.length, 0);
});
test("probe 4 · «My father Peter was shot by the partisans in 1946. His wife was Hedviga.»", async () => {
  const r = await read("My father Peter was shot by the partisans in 1946. His wife was Hedviga.");
  assert.deepEqual(r.who, ["father:Peter", "spouse:Hedviga"]);
  const d = died(box(r.g, "father")); assert.deepEqual([d.length, d[0].year, d[0].cause, d[0].place], [1, 1946, "shot by the partisans", ""]);
  assert.equal(r.line, "", "no place told, so no journey line"); assert.equal(r.doubts.length, 0);
});
test("probe 5 · «My father Peter and his wife Hedviga had two children, Ivan and Robert. They lived in Senj until 1951, then moved to Johannesburg.»", async () => {
  const r = await read("My father Peter and his wife Hedviga had two children, Ivan and Robert. They lived in Senj until 1951, then moved to Johannesburg.");
  assert.deepEqual(r.who, ["father:Peter", "spouse:Hedviga", "child:Ivan", "child:Robert"]);
  assert.deepEqual(route(r.f), ["Senj until 1951 (lived)", "Johannesburg 1951 (moved)"]);
  assert.equal(r.line, "Lived in Senj until 1951, then moved to Johannesburg.");
  assert.deepEqual(r.gl, ["Ivan and Robert | Senj until 1951 (lived), Johannesburg 1951 (moved)"]); assert.equal(r.doubts.length, 0);
});
test("probe 6 · «My grandmother Maria stayed in Zadar till 1947, then went to Trieste and later to Sydney.»", async () => {
  const r = await read("My grandmother Maria stayed in Zadar till 1947, then went to Trieste and later to Sydney.");
  assert.deepEqual(r.who, ["grandmother:Maria"]); assert.deepEqual(route(r.f), ["Zadar until 1947 (lived)", "Trieste 1947 (moved)", "Sydney (moved)"]);
  assert.equal(r.line, "Lived in Zadar until 1947, then moved to Trieste, then moved to Sydney.");
});
test("probe 7 · «We lived in Knin up to 1991 when we fled to Belgrade.»", async () => {
  const r = await read("We lived in Knin up to 1991 when we fled to Belgrade.");
  assert.deepEqual(r.who, []); assert.deepEqual(route(r.f), ["Knin until 1991 (lived)", "Belgrade 1991 (moved)"]);
  assert.equal(r.line, "Lived in Knin until 1991, then moved to Belgrade."); assert.deepEqual(r.gl, [], "nobody named to give it to: it stays the story's");
});
test("probe 8 · «My uncle Osric disappeared in 1944.» is not a death", async () => {
  const r = await read("My uncle Osric disappeared in 1944.");
  assert.deepEqual(r.who, ["uncle:Osric"]); assert.deepEqual(died(box(r.g, "uncle")), []); assert.deepEqual(evs(box(r.g, "uncle")).filter((x) => !/^told/.test(x)), []);
  assert.deepEqual(box(r.g, "uncle").events.map((e) => e.text), ["Disappeared in 1944"]); assert.equal(r.doubts.length, 0);
});
test("probe 9 · «My grandfather, Tomas, was killed in action in 1917 at Gorizia, leaving a wife, Lidwina, and four children.»", async () => {
  const r = await read("My grandfather, Tomas, was killed in action in 1917 at Gorizia, leaving a wife, Lidwina, and four children.");
  assert.deepEqual(r.who, ["grandfather:Tomas", "spouse:Lidwina", "child:?", "child:?", "child:?", "child:?"]);
  const d = died(box(r.g, "grandfather")); assert.deepEqual([d[0].year, d[0].place, d[0].cause], [1917, "Gorizia", "killed in action"]);
  assert.equal(r.line, "Died in Gorizia in 1917."); assert.equal(r.doubts.length, 0);
});
test("probe 10 · «My grandmother Lidwina lived in Fiume until 1945 when she moved to Trieste, and later to Perth. She had four children, Eadric, Fenella, Wystan and Ysolde, who all stayed with her.»", async () => {
  const r = await read("My grandmother Lidwina lived in Fiume until 1945 when she moved to Trieste, and later to Perth. She had four children, Eadric, Fenella, Wystan and Ysolde, who all stayed with her.");
  assert.deepEqual(r.who, ["grandmother:Lidwina", "child:Eadric", "child:Fenella", "child:Wystan", "child:Ysolde"]);
  assert.deepEqual(route(r.f), ["Rijeka until 1945 (lived)", "Trieste 1945 (moved)", "Perth (moved)"]); assert.equal(r.doubts.length, 0);
});
test("probe 11 · «My mother's father Ottokar was drowned at sea in 1938, leaving his wife Brunhilde and two daughters, Hedda and Gisela, who remained in Split till 1948 and then moved to Rome and later to Melbourne.»", async () => {
  const r = await read("My mother's father Ottokar was drowned at sea in 1938, leaving his wife Brunhilde and two daughters, Hedda and Gisela, who remained in Split till 1948 and then moved to Rome and later to Melbourne.");
  assert.deepEqual(r.who, ["grandfather:Ottokar", "spouse:Brunhilde", "child:Hedda", "child:Gisela"]);
  const d = died(box(r.g, "grandfather"))[0]; assert.deepEqual([d.year, d.cause, d.place], [1938, "drowned at sea", ""]);
  assert.deepEqual(r.gl, ["Hedda and Gisela | Split until 1948 (lived), Rome 1948 (moved), Melbourne (moved)"]); assert.deepEqual(route(r.f), []);
  assert.equal(r.doubts.length, 0);
});
test("probe 12 · «My great-uncle Hrothgar, who raised three sons, Ivan, Tomas and Peter, was executed in 1943 in Zagreb. The family stayed in Osijek until 1950 when they sailed to Buenos Aires.»", async () => {
  const r = await read("My great-uncle Hrothgar, who raised three sons, Ivan, Tomas and Peter, was executed in 1943 in Zagreb. The family stayed in Osijek until 1950 when they sailed to Buenos Aires.");
  assert.deepEqual(r.who, ["great-uncle:Hrothgar"]);
  const d = died(box(r.g, "great-uncle"))[0]; assert.deepEqual([d.year, d.place, d.cause], [1943, "Zagreb", "executed"]);
  assert.deepEqual(r.gl, ["the family | Osijek until 1950 (lived), Buenos Aires 1950 (moved)"], "not the dead man's journey");
  assert.deepEqual(route(r.f), ["Zagreb 1943 (died)"]); assert.equal(r.doubts.length, 0);
});
