/* THE STORY READER, FIFTEEN INVENTED STORIES TYPED INTO THE BOX. A live test of invented posts found the summary line chaining two people into one journey, calling a death an "arrival",
   reversing an origin, leaving a named grandmother under "also named" while her own box said "Name not given", sending an Orthodox US birth to a Catholic decree and the national
   archive, saying nothing of a place it could not find, and keeping the last story's subtitle after the box was emptied. Each case here is a family that never existed; the test reads
   it the way the page reads it (story-kin rewrite, then the reader, then the plan) and asserts the line, the place cards and who is bound to whom. Run against the built data in public/. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f, deps) => { const m = { exports: {}, deps }; new Function("module", fs.readFileSync(path.join(here, "../public/js", f), "utf8"))(m); return m.exports; };
const Kin = load("story-kin.js"), Check = load("story-check.js"), Todo = load("story-todo.js");
const TODO_DEPS = { base: "/", spansOf: () => [], providers: [], archives: [], cemeteries: null, mort: null, pickVolumes: () => [] };

/* the page's own steps: the kin rewrite first (it drops commas around a name), then the reader and the gather */
async function page(text) {
  const isG = (w) => !!h.ctx.given[h.A.fold(w)];
  const rw = Kin.rewrite(text, isG, () => false), t = rw.changed ? rw.text : text;
  const { p, g } = await h.read(t);
  const names = [].concat((g.facts.route || []).map((x) => x.info.name), ...(g.facts.kin || []).map((k) => (k.stops || []).map((s) => s.info.name)));
  return { t, p, g, f: g.facts, line: h.F.lede(g.facts, g.people), names };
}
const plan = (g, text) => Todo.build(g, { ...TODO_DEPS, text });
const everything = (o) => JSON.stringify(o);

test("1 · two people's origins are not one journey: «my mother's father came from Cork and my father's mother from Lviv, they met in Chicago»", async () => {
  const { line, names } = await page("My mother's father came from Cork and my father's mother came from Lviv. They met in Chicago in 1950.");
  assert.match(line, /^Places of origin told: Cork and Lviv/);
  assert.match(line, /not one journey/);
  assert.doesNotMatch(line, /arriving|then Lviv|from Cork,? (?:to|then) Lviv/);
  assert.ok(["Cork", "Lviv", "Chicago"].every((n) => names.includes(n)), "all three stay on the page as places: " + names);
});

test("2 · a death is not an arrival: born in Glasgow, died in Perth", async () => {
  const { line } = await page("My father served in the Royal Navy in the Second World War. He was born in Glasgow in 1920 and died in Perth in 1990.");
  assert.equal(line, "Your father: born in Glasgow in 1920, died in Perth in 1990.");
  assert.doesNotMatch(line, /arriving/);
});

test("2b · «left Dalmatia for Chile» is from Dalmatia to Chile, not in Dalmatia arriving in Chile", async () => {
  const { line, p } = await page("my grandfather left Dalmatia for Chile");
  assert.equal(line, "Your grandfather: from Dalmatia to Chile.");
  assert.equal(p.route[0].said, "from");
  assert.doesNotMatch(line, /arriving/);
});

const ANNA = "I am trying to find out more about my family. My great-grandfather came from a small village near Knin. His daughter, Anna Petrov, my grandmother, was born in 1921 in Pittsburgh. Her family were Serbian Orthodox. Her father left for America around 1910 and worked in Pittsburgh, then Gary Indiana.";

test("3 · a name told beside what the person is («Anna Petrov, my grandmother») is that person's box, not «also named in the story»", async () => {
  const { g, f } = await page(ANNA);
  const anna = g.people.filter((x) => x.name === "Anna Petrov")[0];
  assert.ok(anna, "the grandmother's box carries her name: " + everything(g.people.map((x) => [x.role, x.name])));
  assert.equal(anna.events.filter((e) => e.type === "born")[0].place, "Pittsburgh");
  assert.deepEqual((g.others || []).filter((o) => /Anna/.test(o.name)), [], "she is not listed a second time");
  assert.equal(g.people.filter((x) => !x.name && x.events.some((e) => e.type === "born" && e.year === 1921)).length, 0, "nobody is left «Name not given» with her birth");
  assert.doesNotMatch(h.F.lede(f, g.people), /arriving/);
});

test("3b · her card says where she was born, and a card line never reads «In in»", async () => {
  const { g } = await page(ANNA);
  const eng = fs.readFileSync(path.join(here, "../public/js/story-engine.js"), "utf8");
  assert.match(eng, /e\.type === "lived" && !\/\^\(\?:lived\|moved\)\$\/\.test\(e\.said \|\| ""\) \? " " : " in "/, "a bare «In» event reads «In Knin», not «In in Knin»");
  const t = plan(g, ANNA);
  const lead = everything(t).match(/"why":"[^"]*born[^"]*"/i);
  assert.ok(!lead || !/born 1921 in Knin/i.test(lead[0]), "born 1921 is not put in the family's village: " + (lead && lead[0]));
});

test("4 · an Orthodox US birth gets no Catholic decree and no national archive: the state or county vital-records office", async () => {
  const { g } = await page(ANNA);
  const s = everything(plan(g, ANNA));
  assert.doesNotMatch(s, /Ne temere/, "no decree chip for an Orthodox family");
  assert.match(s, /state or county vital-records office for Pittsburgh/);
  assert.doesNotMatch(s, /"vital":"[^"]*National Archives Catalog/);
});

test("4b · a Catholic-default Croatian birth keeps its decree chip, and an Orthodox one in the same village does not", async () => {
  const cath = await page("My grandfather was born in Senj in 1898. He emigrated to Pittsburgh in 1921.");
  assert.match(everything(plan(cath.g, cath.t)), /Ne temere/);
  const orth = await page("My Serbian Orthodox grandfather was born in Kistanje in 1898. He emigrated to Pittsburgh in 1921.");
  assert.doesNotMatch(everything(plan(orth.g, orth.t)), /Ne temere/);
});

test("5 · a place the Atlas does not know is said so: «born in Xyzzyville» is not silently dropped", async () => {
  const text = "My grandfather was born in Xyzzyville in 1900 and died in Boston.";
  const { p, line } = await page(text);
  const r = Check.check(text, p, { countries: h.ctx.countries, isPlace: (k) => !!(h.ctx.map[k] && h.ctx.map[k].length), isGiven: (k) => !!h.ctx.given[k] });
  const note = h.F.unplacedNote(text, r);
  assert.match(note, /did not recognise “Xyzzyville” as a place/);
  assert.match(note, /left off the map/);
  assert.match(note, /add the country or region/);
  assert.equal(r.problems.filter((x) => x.words[0] === "Xyzzyville")[0].code, "unread-place", "a place, not a person left off the tree");
  assert.equal(line, "Your grandfather: died in Boston.", "the year of the birth is not the year of the death");
});

test("5b · a place the Atlas does hold gets no such note", async () => {
  const text = "My grandfather was born in Cork in 1900 and died in Boston.";
  const { p } = await page(text);
  const r = Check.check(text, p, { countries: h.ctx.countries, isPlace: (k) => !!(h.ctx.map[k] && h.ctx.map[k].length), isGiven: (k) => !!h.ctx.given[k] });
  assert.equal(h.F.unplacedNote(text, r), "");
});

test("6 · a bare surname, a first name or an unreadable word says what to add instead of nothing", () => {
  assert.match(h.F.untold("Kosina", h.ctx), /“Kosina” looks like a surname\. Add a place and a year/);
  assert.match(h.F.untold("Anna", h.ctx), /“Anna” reads as a first name/);
  assert.match(h.F.untold("zzzq", h.ctx), /could not read “zzzq”/);
  assert.match(h.F.untold("hello there I have no idea what to say", h.ctx), /Add where someone was born or lived/);
  assert.equal(h.F.untold("   ", h.ctx), "");
});

test("6b · emptying the box or clearing the report puts the empty subtitle back", () => {
  const js = fs.readFileSync(path.join(here, "../public/js/story-page.js"), "utf8");
  const clear = js.slice(js.indexOf("function clearReport()"), js.indexOf("/* ---- the first steps"));
  assert.match(clear, /\$\("sp-lede"\)\.textContent = LEDE0;/, "clearReport resets the subtitle with the title");
  assert.match(js, /if \(!tellable\(p\)\) \$\("sp-lede"\)\.textContent = \(E\.untold \? E\.untold\(t, d\) : ""\) \|\| LEDE0;/, "an unreadable story shows the hint, not the last story");
});

test("7 · Gary, Indiana is carried as a place and is not the person's name", async () => {
  const { names, g, f } = await page(ANNA);
  assert.ok(names.includes("Gary"), "Gary is on the page's places: " + names);
  assert.ok(!g.people.some((x) => /Gary|Indiana/.test(x.name)), "nobody is called Gary Indiana");
  assert.doesNotMatch(f.name || "", /Gary/);
  const flat = await page("Her father left for America around 1910 and worked in Pittsburgh, then Gary Indiana. Anna was born in 1921 in Pittsburgh.");
  assert.equal(flat.f.name, "Anna", "the person is Anna, not «Gary Indiana»");
  assert.ok(flat.names.includes("Gary") && !flat.names.includes("Anna"), "Anna is not read as a village in Spain: " + flat.names);
});

test("8 · an adoption story gets the sealed-records path, in plain words, and still the place's own records", async () => {
  const text = "I am looking for my birth mother. I was adopted in Sydney in 1965.";
  const { g } = await page(text);
  const p = plan(g, text);
  const note = p.notes.filter((n) => /adoption/i.test(n))[0];
  assert.ok(note, JSON.stringify(p.notes));
  assert.match(note, /usually sealed or restricted/);
  assert.match(note, /adoption-information service or the court/);
  assert.match(note, /in Australia each state and territory has its own/);
  const desk = p.sections.filter((s) => s.key === "desk")[0].items;
  assert.match(desk[0].title, /Adoption records: ask the adoption-information service/);
  assert.ok(desk.some((i) => /Atlas's page for Sydney/.test(i.title)), "the place's own page is still offered");
  const plain = plan((await page("My grandfather was born in Cork in 1900.")).g, "My grandfather was born in Cork in 1900.");
  assert.ok(!plain.notes.some((n) => /adoption/i.test(n)), "no adoption path for a story that has none");
});

test("9 · Croatian: «Moj djed je rođen u Senju 1890. i otišao u Ameriku 1912.» is born in Senj, then to America", async () => {
  const { p, line } = await page("Moj djed je rođen u Senju 1890. i otišao u Ameriku 1912.");
  assert.equal(p.born, 1890);
  assert.equal(p.route[0].said, "born");
  assert.match(p.route[0].row.n, /^Senj/);
  assert.equal(p.route[1].row.cc, "US");
  assert.equal(p.left, 1912);
  assert.match(line, /^Your grandfather: born in Senj.* in 1890, then moved to United States of America in 1912\.$/);
});

test("9b · Italian: «Mio nonno è nato a Udine nel 1920 ed emigrato a Buenos Aires nel 1948»", async () => {
  const { p, line } = await page("Mio nonno è nato a Udine nel 1920 ed emigrato a Buenos Aires nel 1948.");
  assert.equal(p.born, 1920);
  assert.equal(p.route[0].said, "born");
  assert.equal(p.route[1].row.n, "Buenos Aires");
  assert.equal(line, "Your grandfather: born in Udine in 1920, then moved to Buenos Aires in 1948.");
});

test("8b · the line under an adoption story is not about «your mother»", async () => {
  const text = "I am looking for my birth mother. I was adopted in Sydney in 1965.";
  const { g } = await page(text);
  const l = h.F.lede(g.facts, g.people, text);
  assert.match(l, /^An adoption story: Sydney, 1965\. Adoption records are usually sealed or restricted/);
  assert.doesNotMatch(l, /Your mother/);
});

test("9c · English is never glossed: NATO, Mia and a plain story read as before", async () => {
  const { p, line } = await page("My grandfather served in NATO and was born in Cork in 1930. His sister Mia was born in Dublin.");
  assert.equal(p.born, 1930);
  assert.equal(p.route[0].said, "born");
  assert.match(line, /born in Cork in 1930/);
});

test("10 · Ireland to Brisbane: each grandparent's line, from Ireland to Brisbane, no arrival for the death", async () => {
  const { line } = await page("My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982,");
  assert.match(line, /^Your grandfather: from Ireland to Brisbane in 1948;/);
  assert.doesNotMatch(line, /arriving/);
});

test("11 · Gallignana to Hamilton: from the old village to Hamilton, in that direction", async () => {
  const { line, f } = await page("My great-grandfather Ivan Kosina came from Gallignana to Hamilton around 1905.");
  assert.equal(f.name, "Ivan Kosina");
  assert.match(line, /^From .+ to Hamilton in 1905\.$/);
});

test("12 · Udine to Buenos Aires", async () => {
  const { line } = await page("My great-grandfather was born in Udine in 1890 and left for Buenos Aires in 1912.");
  assert.equal(line, "Your great-grandfather: born in Udine in 1890, then moved to Buenos Aires in 1912.");
});

test("13 · Hamburg to Toronto", async () => {
  const { line } = await page("My grandmother was born in Hamburg in 1905 and moved to Toronto in 1928.");
  assert.equal(line, "Your grandmother: born in Hamburg in 1905, then moved to Toronto in 1928.");
});

test("14 · Orthodox Kistanje to Pittsburgh: born in Kistanje, then Pittsburgh; no arriving, no decree", async () => {
  const { line, g, t } = await page("My Serbian Orthodox grandfather was born in Kistanje in 1898. He emigrated to Pittsburgh in 1921.");
  assert.equal(line, "Your grandfather: born in Kistanje in 1898, then moved to Pittsburgh in 1921.");
  assert.doesNotMatch(everything(plan(g, t)), /Ne temere/);
});

test("the drawer and the page share the one line: neither keeps its own «arriving in»", () => {
  for (const f of ["story-page.js", "story-drawer.js"]) {
    const js = fs.readFileSync(path.join(here, "../public/js", f), "utf8");
    assert.doesNotMatch(js, /arriving in/, f);
    assert.match(js, /E\.lede/, f);
  }
});
