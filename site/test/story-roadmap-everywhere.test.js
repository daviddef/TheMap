/* THE RESEARCH ROADMAP FOR EVERY STORY THAT NAMES A PLACE OR A PERSON. David (24 Dec 2026), on the live page: «My father … and his wife … had two children … They lived in Senj until 1951, then
   moved to Johannesburg» fell back to the old «Do this first» list with ONE step, «literally the same rubbish». The roadmap (story-todo.js `roadmapOf`) used to exist only when someone in the story had a
   dated birth, marriage or death, or a family journey with a dead parent. Now it is built from what IS told, by one rule set, in the order a researcher works (the latest told fact first, the record that
   unlocks the rest first): the family's moves, the years in the place they left, the marriage of a named couple, the births of named children, the person's own birth and the parents' marriage. Each step
   says what is NOT told (a year, a place), a place worked out from the story is called a guess, nobody moves after a death, and every step carries a source to open. The old «Do this first» list is gone from
   the page. Every person here is invented (the catalogue holds some of the given names and not others). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";
import { fakeDom } from "./fakedom.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const load = (f) => { const m = { exports: {} }; new Function("module", SRC(f))(m); return m.exports; };
const Kin = load("story-kin.js"), Todo = load("story-todo.js"), Fam = load("story-family.js");
const page = fs.readFileSync(path.join(here, "../src/pages/read.astro"), "utf8");
const PV = JSON.parse(fs.readFileSync(path.join(here, "../public/providers.json"), "utf8"));
const provById = Object.fromEntries((PV.providers || PV).map((p) => [p.id, p]));
const DEPS = { base: "/", spansOf: h.F.spansOf, archives: [], cemeteries: null, mort: null, pickVolumes: h.A.pickVolumes, serves: h.A.serves, provById };
const SOURCE_PATH = /^(https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[\/?#]\S*)?|\/\S*)$/i;
const fold = (s) => h.A.fold(String(s || ""));

/* the page's own steps: the kin rewrite, the reader, the gather, then the plan; the roadmap is the plan's */
async function walk(text) {
  const isG = (w) => !!h.ctx.given[h.A.fold(w)];
  const rw = Kin.rewrite(text, isG, () => false), t = rw.changed ? rw.text : text;
  const { g } = await h.read(t);
  const plan = Todo.build(g, { ...DEPS, text });
  return { g, plan, rm: plan.roadmap, steps: plan.roadmap ? plan.roadmap.steps : [], text };
}
const sig = (steps) => steps.map((r) => r.kind + ":" + (r.year == null ? "-" : r.year));
const say = (r) => [r.what, r.yearText, r.place, r.note].join(" | ");

/* what must hold on EVERY roadmap, whatever the story */
function invariants(res, name, min) {
  const { steps, text } = res;
  assert.ok(steps.length >= (min || 2), `${name}: at least ${min || 2} steps, got ${steps.length}`);
  for (const r of steps) {
    assert.ok(r.sources.length >= 1 && r.sources.length <= 3, `${name} · ${r.what}: 1 to 3 sources, got ${r.sources.length}`);
    assert.equal(r.sources.filter((x) => x.first).length, 1, `${name} · ${r.what}: exactly one first stop`);
    for (const x of r.sources) assert.match(x.href, SOURCE_PATH, `${name} · ${r.what}: ${x.t}`);
    assert.ok(r.why && r.learn && r.write && r.next, `${name} · ${r.what}: why, learn, write, next`);
  }
  assert.equal(steps.filter((r) => r.badge === "Do this now").length, 1, `${name}: exactly one «Do this now»`);
  assert.equal(steps[0].badge, "Do this now");
  assert.equal(new Set(steps.map((r) => r.id)).size, steps.length, `${name}: every step has its own id: ${steps.map((r) => r.id)}`);
  /* dated steps run newest first once the record that unlocks the rest (a told death) has gone first */
  const rest = steps[0].kind === "d" ? steps.slice(1) : steps, dated = rest.filter((r) => r.year != null && !r.approx).map((r) => r.year);
  for (let i = 1; i < dated.length; i++) assert.ok(dated[i] <= dated[i - 1], `${name}: dated steps run newest first: ${sig(steps)}`);
  /* nothing is presented as told that was not: a year that is shown is a number in the story; a place that is shown is a name in the story */
  const said = fold(text);
  for (const r of steps) {
    if (r.year != null && !r.approx) assert.ok(text.includes(String(r.year)), `${name} · ${r.what}: ${r.year} is not in the story`);
    if (r.year == null) assert.match(r.yearText, /not told|after \d{4}|before |until/, `${name} · ${r.what}: a missing year says so: ${r.yearText}`);
    if (!/^Place not told$/.test(r.place)) assert.ok(said.includes(fold(r.place.split(",")[0])), `${name} · ${r.what}: «${r.place}» is not a place in the story`);
    else assert.ok(r.told === false || r.kind === "d", `${name} · ${r.what}: a place that is not told is not told`);
    if (r.told === false) assert.ok(/not told|guess|No town is told|No place is told|is not told|only place|came from|arrived|looking/i.test(r.note + " " + r.yearText + " " + r.place), `${name} · ${r.what}: says what is not told`);
  }
  /* nobody moves, marries or is born after a death the story tells */
  const d = steps.filter((r) => r.kind === "d" && !r.people)[0];
  if (d && d.year != null) for (const r of steps.filter((x) => !x.people && x.kind !== "d")) assert.ok(r.year == null || r.year <= d.year, `${name}: «${r.what}» is dated ${r.year}, after the death in ${d.year}`);
  assert.doesNotMatch(JSON.stringify(steps), /Do this first|Do these (?:two|three) first|What to do first/, `${name}: the old list's words are not in the roadmap`);
}

/* the stories: shapes, with invented people */
const SHAPES = {
  family: "My father Osric and his wife Wilhelmina had two children, Bertrand and Hedda. They lived in Senj until 1951, then moved to Johannesburg.",
  placeOnly: "We came from Cork.",
  fatherBorn: "My father Osric was born in Zadar.",
  deathOnly: "My grandfather Tomas died in 1952.",
  grandparents: "My grandparents Osric and Wilhelmina came from Zadar and Cork. They had a daughter, Hedda.",
  adoption: "I was adopted in Sydney in 1965 and I am looking for my birth mother.",
  weCame: "We came to Brisbane.",
  iMoved: "I moved to Toronto in 1964.",
  unknownPlace: "My father Osric came from Xyzzyville.",
  placeThenMove: "I moved from Cork to Toronto.",
  surnamePlace: "The Hrothgar family is from Cork.",
  ireland: "My grandfather Osric was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, Bertrand, Susan and my mother Hedda. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982",
  cedric: "My father Osric was in the war in 1946 and was shot by the partisans. His wife was Wilhelmina and he left behind 2 children, Bertrand and Hedda who all remained in Senj, Croatia until 1951 when they moved to Johannesburg and later to Brisbane, Australia.",
  returned: "My great-grandfather Ottokar left Zadar for Buenos Aires in 1912 and returned to Zadar in 1925.",
  untilThenMove: "My father Osric and my mother Wilhelmina lived in Cork until 1960 then moved to Boston.",
  marriedNoPlace: "My mother Brunhilde married Osric. They had a son, Hrothgar.",
  lived: "My grandmother Lidwina lived in Zadar."
};

test("0 · the invented names are not the owner's, and one of them is not in the given-name catalogue", () => {
  assert.ok(!h.ctx.given[h.A.fold("Osric")], "Osric is in given-names.json: pick another name nobody has catalogued");
  for (const t of Object.values(SHAPES)) assert.doesNotMatch(t, /Defranceski|Bla[žz]evi[ćc]|Lerena|Luwinski|Mazza|D.arcy|Booyzen|Falco|Kosina|Petrov|Cedric|Hedviga|Ivan\b|Robert\b|Peter\b/);
});

test("1 · every shape has a roadmap of at least two steps, each with a source to open, one «Do this now», dated steps newest first, and nothing told that was not", async () => {
  for (const [name, text] of Object.entries(SHAPES)) {
    const res = await walk(text);
    assert.ok(res.rm, `${name}: a roadmap exists`);
    invariants(res, name, 2);
  }
});

test("2 · a couple, their children and the family's move («lived in Senj until 1951, then moved to Johannesburg»): the move, the years in Senj, the marriage, the births, then each person's own birth", async () => {
  const res = await walk(SHAPES.family), { steps } = res;
  assert.equal(res.rm.who, "Osric");
  assert.deepEqual(sig(steps).slice(0, 4), ["a:1951", "l:1951", "m:-", "b:-"], steps.map(say).join("\n"));
  const [a, l, m, b] = steps;
  assert.equal(a.what, "The family\u2019s arrival in South Africa");
  assert.deepEqual([...a.people].sort(), ["Bertrand", "Hedda", "Osric", "Wilhelmina"], "the people who moved, named, in the plural");
  assert.match(a.note, /in Senj until 1951 and then here, so the arrival is in 1951 or a little after/);
  assert.match(a.sources[0].href, /^https:\/\//);
  assert.equal(l.what, "The family\u2019s years in Senj");
  assert.equal(l.yearText, "until 1951");
  assert.match(l.note, /earlier years are not told/);
  assert.equal(m.what, "The marriage of Osric and Wilhelmina");
  assert.equal(m.yearText, "year not told");
  assert.equal(m.place, "Place not told", "the place of the marriage is not told, so it is not shown as told");
  assert.match(m.note, /before the children/); assert.match(m.note, /Senj/); assert.match(m.note, /guess/i);
  assert.equal(b.what, "The births of Bertrand and Hedda");
  assert.equal(b.yearText, "years not told");
  assert.match(b.note, /guess/i);
  assert.deepEqual(steps.slice(4).map((r) => r.kind), ["b", "b", "p"].slice(0, steps.length - 4), "then the persons' own births");
  assert.ok(steps.some((r) => r.what === "Osric\u2019s birth") && steps.some((r) => /^Wilhelmina\u2019s birth$/.test(r.what)));
  assert.doesNotMatch(steps.map((r) => r.note).join(" "), /\bhe came from|came from Senj/, "a town a person only lived in is never «the place they came from»");
});

test("3 · a place and nobody in it («We came from Cork»): the arrival, then the origin in Cork", async () => {
  const { steps } = await walk(SHAPES.placeOnly);
  assert.deepEqual(steps.map((r) => r.kind), ["a", "b"], steps.map(say).join("\n"));
  assert.equal(steps[0].what, "Your family\u2019s arrival");
  assert.equal(steps[0].place, "Place not told", "where they arrived is not told");
  assert.match(steps[0].note, /Cork/);
  assert.match(steps[1].place, /^Cork/);
  assert.match(steps[1].note, /No town is told/);
});

test("4 · a father with a birthplace and nothing else: his birth in Zadar, then his parents' marriage", async () => {
  const { steps } = await walk(SHAPES.fatherBorn);
  assert.deepEqual(steps.map((r) => r.kind), ["b", "p"]);
  assert.equal(steps[0].what, "Osric\u2019s birth"); assert.match(steps[0].place, /^Zadar/); assert.equal(steps[0].told, true, "«born in Zadar» is told");
  assert.match(steps[0].note, /year is not told/);
  assert.match(steps[1].what, /parents.? marriage/);
});

test("5 · a person with only a death («died in 1952», no place): the death first, the birth before it, a source to open though no place is told", async () => {
  const { steps } = await walk(SHAPES.deathOnly);
  assert.deepEqual(sig(steps).slice(0, 2), ["d:1952", "b:-"], steps.map(say).join("\n"));
  assert.equal(steps[0].place, "Place not told");
  assert.match(steps[0].note, /No place is told/);
  assert.match(steps[1].note, /before the death in 1952/);
  for (const r of steps) assert.ok(r.sources.length >= 1 && /familysearch|findagrave|how-to-search/.test(r.sources.map((x) => x.href).join(" ")), r.what);
  assert.ok(steps.every((r) => r.year == null || r.year <= 1952), "nothing after the death");
});

test("6 · two-sided grandparents: their marriage first, each one's birth, the places named without saying whose is whose", async () => {
  const { steps } = await walk(SHAPES.grandparents);
  assert.equal(steps[0].kind, "m"); assert.equal(steps[0].what, "The marriage of Osric and Wilhelmina");
  assert.ok(steps.some((r) => r.what === "Osric\u2019s birth") && steps.some((r) => r.what === "Wilhelmina\u2019s birth"));
  assert.match(steps.filter((r) => r.kind === "b")[0].note, /Zadar and Cork without saying which/);
  assert.doesNotMatch(steps.filter((r) => r.what === "Wilhelmina\u2019s birth")[0].note, /\bhe\b/, "her step does not speak of «he»");
});

test("7 · an adoption: the adoption (the one step with a place and a year) first, the original birth entry after it, and the sealed-records warning", async () => {
  const { steps, plan } = await walk(SHAPES.adoption);
  assert.deepEqual(sig(steps).slice(0, 2), ["o:1965", "b:-"], steps.map(say).join("\n"));
  assert.match(steps[0].note, /sealed or restricted/); assert.match(steps[0].place, /^Sydney/);
  assert.match(steps[1].what, /original birth entry/); assert.equal(steps[1].place, "Place not told");
  assert.match(steps[1].note, /only a guess/);
  assert.ok(plan.notes.some((n) => /adoption/i.test(n)));
});

test("8 · the speaker's own move: «We came to Brisbane» and «I moved to Toronto in 1964»", async () => {
  const w = await walk(SHAPES.weCame);
  assert.equal(w.steps[0].what, "Your family\u2019s arrival in Australia"); assert.equal(w.steps[0].yearText, "year not told");
  assert.match(w.steps[0].note, /No year is told/);
  assert.equal(w.steps[1].kind, "b"); assert.equal(w.steps[1].place, "Place not told");
  const i = await walk(SHAPES.iMoved);
  assert.deepEqual(sig(i.steps).slice(0, 2), ["a:1964", "b:-"], i.steps.map(say).join("\n"));
  assert.equal(i.steps[0].what, "Your arrival in Canada");
});

test("9 · a place the Atlas does not know: the person's own records, a guess is never shown as a place", async () => {
  const { steps, plan } = await walk(SHAPES.unknownPlace);
  assert.deepEqual(steps.map((r) => r.kind), ["b", "p"]);
  for (const r of steps) { assert.equal(r.place, "Place not told"); assert.match(r.note, /Not told where/); }
  assert.ok(plan.notes.length >= 1, "the plan still says it needs a place the Atlas knows");
});

test("10 · «I moved from Cork to Toronto» and «The family is from Cork»: the arrival then the birth in Cork; the birth then the parents' marriage", async () => {
  const a = await walk(SHAPES.placeThenMove);
  assert.deepEqual(a.steps.map((r) => r.kind), ["a", "b"]); assert.match(a.steps[1].place, /^Cork/); assert.match(a.steps[1].note, /place you came from/);
  const b = await walk(SHAPES.surnamePlace);
  assert.deepEqual(b.steps.map((r) => r.kind), ["a", "b"]); assert.equal(b.steps[0].what, "Your family\u2019s arrival"); assert.match(b.steps[1].place, /^Cork/);
});

test("11 · the dated stories keep their roadmaps exactly: the grandfather who migrated (five steps) and the father shot in the war (the group's journey)", async () => {
  const ir = await walk(SHAPES.ireland);
  assert.deepEqual(sig(ir.steps), ["d:1982", "a:1948", "m:1935", "b:1901", "p:1876"]);
  const ce = await walk(SHAPES.cedric);
  assert.deepEqual(sig(ce.steps), ["d:1946", "a:1951", "a:-", "m:-", "b:-"]);
  invariants(ir, "ireland", 5); invariants(ce, "cedric", 5);
});

test("12 · an emigration with a later return: the return, the departure, his years in Zadar until he left, the birth in Zadar, the parents' marriage", async () => {
  const res = await walk(SHAPES.returned), { steps } = res;
  /* «left Zadar for Buenos Aires in 1912»: 1912 is the year he left Zadar as well as the year he arrived, so his years in Zadar run until 1912 (before, the departure year was dropped and this step was missing) */
  assert.deepEqual(sig(steps), ["a:1925", "a:1912", "l:1912", "b:-", "p:-"], steps.map(say).join("\n"));
  assert.match(steps[0].what, /^Ottokar\u2019s return to Zadar/); assert.match(steps[1].what, /^Ottokar\u2019s arrival in Argentina/);
  assert.match(steps[2].what, /^Ottokar\u2019s years in Zadar/); assert.match(steps[3].place, /^Zadar/);
});

test("13 · «lived in Cork until 1960 then moved to Boston», a couple with no children, and a marriage with no place told", async () => {
  const u = await walk(SHAPES.untilThenMove);
  assert.equal(u.steps[0].what, "The family\u2019s arrival in the United States of America"); assert.equal(u.steps[0].year, 1960);
  assert.equal(u.steps.filter((r) => r.kind === "m")[0].what, "The marriage of Osric and Wilhelmina");
  const m = await walk(SHAPES.marriedNoPlace);
  assert.equal(m.steps[0].what, "The marriage of Brunhilde and Osric"); assert.equal(m.steps[0].place, "Place not told");
  const l = await walk(SHAPES.lived);
  assert.match(l.steps[0].note, /guess/i, "a town she only lived in is a guess for her birth");
});

test("14 · a dead person never moves: the move after the death is the family's, never the dead man's, and no step is dated after the death", async () => {
  const res = await walk("My grandfather Tomas was born in Cork in 1890 and died in 1952. The family emigrated to Chicago in 1956.");
  invariants(res, "grandfather", 2);
  assert.equal(res.steps.filter((r) => !r.people && r.kind === "a").length, 0);
});

/* ---- the page itself: the roadmap is drawn, the old list never is ------------------------------------------------------------------------ */
const PLACES = [["Senj", "HR"], ["Cork", "IE"], ["Zadar", "HR"], ["Johannesburg", "ZA"], ["Brisbane", "AU"], ["Sydney", "AU"], ["Toronto", "CA"]];
function stage(g, plan, o) {
  o = o || {};
  const doc = fakeDom(), by = {};
  const safe = (n) => {
    const q = n.querySelectorAll; n.querySelectorAll = (sel) => { try { return q.call(n, sel); } catch (e) { return []; } };
    n.removeChild = (k) => { k.remove(); return k; };
    const txt = (v) => { const t = doc.createTextNode(v); t.nodeType = 3; t.nodeValue = v; return t; };
    Object.defineProperty(n, "childNodes", { get: () => [].concat(n._text ? [txt(n._text)] : [], n.children.map((c) => { if (c.tagName === "#TEXT") { c.nodeType = 3; c.nodeValue = c._text; } return c; })) });
    Object.defineProperty(n, "firstChild", { get: () => { if (n._text) { const t = txt(n._text); n._text = ""; t.parentNode = n; n.children.unshift(t); } return n.children[0] || null; } });
    return n;
  };
  const mk = doc.createElement; doc.createElement = (t) => safe(mk(t));
  const add = (tag, id) => safe(doc.add(tag, id));
  for (const id of ["sp-three", "sp-three-list", "sp-three-h", "sp-three-fine", "sp-three-done", "sp-three-for", "sp-who", "sp-event", "sp-line", "sp-who-head", "sp-who-facts", "sp-life", "sp-stops", "sp-fam-more", "sp-tree"]) by[id] = add("div", id);
  const link = add("a", "rail-three"); link.setAttribute("data-go", "sp-three"); link.textContent = "Your research roadmap";
  if (!o.noCards) for (const pl of PLACES) {
    const c = doc.createElement("section"); c.className = "lf-stop"; c.setAttribute("data-place", pl[0]); c.setAttribute("data-cc", pl[1]);
    const fold2 = doc.createElement("details"); fold2.className = "sp-place-fold"; c.append(fold2); by["sp-stops"].append(c);
  }
  const origQS = doc.querySelector;
  doc.querySelector = (sel) => (/^#sp-rail /.test(sel) ? (sel.includes("sp-three") ? link : null) : origQS.call(doc, sel));
  const F = Fam.create({ doc, spansOf: h.F.spansOf, onPerson() {}, onEvent() {} });
  const win = { raFold: h.A.fold, raAtlasSummary: h.A };
  new Function("window", "document", "CustomEvent", SRC("story-engine.js"))(win, doc, function () {});
  const tree = win.raStory.treeBlock(g.people, g.facts.rel, { siblings: g.facts.siblings, kin: g.facts.kin, base: "/" });
  if (tree) by["sp-tree"].append(tree);
  F.draw(g, { tree, here: !o.noPlace });
  if (o.noPlace) F.roadmap(plan); else F.plan(plan, doc.createElement("div"));
  return { doc, by, link, F };
}
const stepsOf = (s) => s.by["sp-three-list"].children.filter((li) => /\bsp-rm-step\b/.test(li.className));

test("15 · the page draws the roadmap for the Senj-and-Johannesburg family, with the rail saying the same, and nothing from the old list", async () => {
  const { g, plan, steps } = await walk(SHAPES.family);
  const s = stage(g, plan), lis = stepsOf(s), text = s.by["sp-three-list"].textContent;
  assert.equal(s.by["sp-three-h"].textContent, "Your research roadmap");
  assert.equal(s.link.textContent, "Your research roadmap");
  assert.equal(s.by["sp-three"].hidden, false);
  assert.equal(lis.length, 4, "four steps show, the rest behind «More steps»");
  assert.equal(s.by["sp-three-list"].children.length, 5);
  assert.match(s.by["sp-three-list"].children[4].textContent, /More steps/);
  assert.deepEqual(lis.map((li) => li.querySelectorAll("h3")[0].textContent.replace(/,.*$/, "")), ["The family\u2019s arrival in South Africa", "The family\u2019s years in Senj", "The marriage of Osric and Wilhelmina", "The births of Bertrand and Hedda"]);
  assert.match(lis[0].className, /is-now/); assert.match(lis[0].textContent, /Do this now/);
  for (const li of lis) {
    assert.ok(li.querySelectorAll("a").length >= 1, "a source to open on every step");
    assert.match(li.textContent, /You will learn:/); assert.match(li.textContent, /Write down:/);
    assert.equal(li.querySelectorAll("button").filter((b) => /^Found it$/.test(b.textContent)).length, 1);
    assert.equal(li.querySelectorAll("button").filter((b) => /^Nothing there$/.test(b.textContent)).length, 1);
  }
  assert.match(lis[2].textContent, /Place not told/); assert.match(lis[2].textContent, /guess/i);
  assert.doesNotMatch(text + s.link.textContent + s.by["sp-three-h"].textContent, /Do this first|Do these (?:two|three) first|What to do first/);
  assert.equal(steps.length, 7);
});

test("16 · a person and no place («died in 1952»): the page still draws the roadmap, from the person's own records", async () => {
  const { g, plan } = await walk(SHAPES.deathOnly);
  const s = stage(g, plan, { noPlace: true, noCards: true }), lis = stepsOf(s);
  assert.equal(s.by["sp-three"].hidden, false, "the section is shown");
  assert.equal(s.by["sp-three-h"].textContent, "Your research roadmap"); assert.equal(s.link.textContent, "Your research roadmap");
  assert.ok(lis.length >= 2, "two steps");
  assert.match(lis[0].querySelectorAll("h3")[0].textContent, /^Tomas\u2019s death, 1952/);
  for (const li of lis) assert.ok(li.querySelectorAll("a").length >= 1);
  assert.doesNotMatch(s.by["sp-three-list"].textContent, /Add a place to the story|Do this first/);
});

test("17 · every shape's drawn roadmap says «Your research roadmap», has a source link on each visible step, and never the old list's words", async () => {
  for (const [name, text] of Object.entries(SHAPES)) {
    const { g, plan, steps } = await walk(text);
    const s = stage(g, plan, { noPlace: !g.facts.from && !(g.facts.kin || []).length && !(g.facts.route || []).length });
    const lis = stepsOf(s);
    assert.equal(lis.length, Math.min(4, steps.length), name);
    for (const li of lis) assert.ok(li.querySelectorAll("a").length >= 1, `${name}: ${li.querySelectorAll("h3")[0].textContent}`);
    assert.equal(s.by["sp-three-h"].textContent, "Your research roadmap", name);
    assert.doesNotMatch(s.by["sp-three-list"].textContent, /Do this first|Do these (?:two|three) first|What to do first/, name);
  }
});

test("18 · a story with no place and nobody in it has no roadmap, and the page says one line, not a list", async () => {
  const res = await walk("Nobody ever told me anything about it.");
  assert.equal(res.rm, null);
  const s = stage(res.g, { notes: [], sections: [], today: [], roadmap: null }, { noPlace: true, noCards: true });
  assert.equal(stepsOf(s).length, 0);
  assert.equal(s.by["sp-three"].hidden, true, "a roadmap with nothing in it is not shown");
  const t = stage(res.g, { notes: [], sections: [{ key: "desk", title: "Start at your desk", items: [] }], today: [], roadmap: null }, { noCards: true });
  assert.match(t.by["sp-three-list"].textContent, /Tell me a place or a name/);
  assert.equal(t.by["sp-three-list"].children.length, 1, "one line, never a list");
});

test("19 · the old «Do this first» machinery is gone from the page's script and its page", () => {
  assert.doesNotMatch(SRC("story-family.js"), /Do this first|Do these (?:two|three) first|What to do first/);
  assert.doesNotMatch(SRC("story-todo.js"), /Do these first|Do this first/);
  assert.doesNotMatch(page, /Do this first|Do these (?:two|three) first/);
  assert.match(page, /data-go="sp-three"[^>]*>Your research roadmap</);
  assert.match(SRC("story-page.js"), /drawTodo\(g, true\)/, "a story with a person and no place still builds its roadmap");
});
