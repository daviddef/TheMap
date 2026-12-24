/* THREE SHAPES THE READER GOT WRONG (24 Dec 2026). Invented people only; reads as the page does (test/story-fuzz/score.mjs) against the built data in public/. The gold stories
   (story-gold/corpus/three-shapes.mjs) hold the full truths; these are the plain facts.
   1 · a counted group the relative belongs to («my father was one of four brothers; two went to Boston, two stayed in Senj»): he gets no move, the places are the group's, the page says his own is not told
   2 · «my dad had three brothers»: counted boxes, not named; no phantom people for «three brothers' worth of luggage»
   3 · «left Senj for Winnipeg in 1951»: 1951 is the year of leaving Senj and, unless told otherwise, of arriving */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readStory } from "./story-fuzz/score.mjs";

const read = async (t, plan = false) => { const r = await readStory(t, { plan }); assert.equal(r.error, null, r.error); return r; };
const kin = (r) => (r.g.facts.kin || []).map((k) => ({ label: k.label, name: k.name, places: (k.stops || []).map((s) => s.info && s.info.name), stops: k.stops }));
const route = (r) => (r.g.facts.route || []).map((s) => ({ place: s.info && s.info.name, year: s.year, until: s.until, said: s.said, role: s.role }));
const sibs = (r) => (r.g.facts.siblings || []);
const notes = (r) => r.g.facts.groupNotes || [];

/* ---------- 1 · counted groups the speaker's relative belongs to ---------- */
test("«my father was one of four brothers; two went to Boston, two stayed in Senj»: the father has no move, the places are the brothers', and the page says which is not told", async () => {
  const r = await read("My father was one of four brothers. Two went to Boston, two stayed in Senj.");
  assert.deepEqual(route(r), [], "the father is in one of the two groups; the words do not say which");
  const k = kin(r);
  assert.equal(k.length, 2, JSON.stringify(k.map((x) => x.label)));
  assert.ok(k.every((x) => /of the four brothers/.test(x.label)), k.map((x) => x.label).join(" | "));
  assert.ok(k.some((x) => x.places.includes("Boston")) && k.some((x) => x.places.includes("Senj")));
  assert.equal(sibs(r).length, 3, "three other brothers are counted");
  assert.ok(sibs(r).every((x) => !x.said), "none of the three is given Boston or Senj: any could be either");
  assert.equal(notes(r).length, 1);
  assert.match(notes(r)[0], /does not say which of the four brothers is your father/);
  assert.match(notes(r)[0], /Boston and Senj/);
  assert.ok(r.cards.map((c) => c.name).includes("Boston") && r.cards.map((c) => c.name).includes("Senj"), "both are still places of the story");
  assert.ok(!r.doubt, "a research note, not a doubt about the person: " + (r.doubt && r.doubt.what));
});

test("the note reaches the plan, and the roadmap does not make the father arrive in Boston", async () => {
  const r = await read("My father was one of four brothers. Two went to Boston, two stayed in Senj.", true);
  const plan = JSON.parse(r.plan);
  assert.ok(plan.notes.some((n) => /does not say which of the four brothers is your father/.test(n)), JSON.stringify(plan.notes));
  const steps = (plan.roadmap && plan.roadmap.steps) || [];
  assert.ok(!steps.some((s) => s.kind === "a" || /Boston/.test(s.place || "")), JSON.stringify(steps.map((s) => s.what + " @ " + s.place)));
});

test("a named mother, one of five sisters: «one went to Perth, the others stayed in Cork»", async () => {
  const r = await read("My mother Wilhelmina was one of five sisters. One went to Perth and the others stayed in Cork.");
  assert.deepEqual(route(r), []);
  const k = kin(r);
  assert.ok(k.some((x) => /one of the five sisters/.test(x.label) && x.places.includes("Perth")), JSON.stringify(k.map((x) => x.label)));
  assert.ok(k.some((x) => /the other four of the five sisters/.test(x.label) && x.places.includes("Cork")), JSON.stringify(k.map((x) => x.label)));
  assert.equal(sibs(r).length, 4);
  assert.match(notes(r)[0], /which of the five sisters is your mother/);
  assert.match(notes(r)[0], /not as hers/);
});

test("«the youngest of six; the older ones went to Chicago» is certain: the five others went, the grandfather is not told to", async () => {
  const r = await read("My grandfather was the youngest of six children. The older ones went to Chicago.");
  assert.deepEqual(route(r), []);
  assert.equal(sibs(r).length, 5, "five brothers and sisters, not six children of his own");
  assert.equal((r.g.people || []).filter((x) => x.role === "child").length, 0, "«six children» are his siblings, not his children");
  assert.equal(notes(r).length, 0, "nothing is left unsaid: he is not among the older ones");
  assert.ok(sibs(r).every((x) => /Chicago/.test(x.said || "")), JSON.stringify(sibs(r)));
});

test("lowercase and run-on: «my dad was one of three boys. one went to leeds and two stayed in galway»", async () => {
  const r = await read("my dad was one of three boys. one went to leeds and two stayed in galway");
  assert.deepEqual(route(r), []);
  assert.equal(sibs(r).length, 2);
  assert.match(notes(r)[0] || "", /which of the three brothers is your father/);
});

test("a group the father is NOT in keeps its old meaning: «my father had three brothers. Two went to Boston and one stayed in Senj»", async () => {
  const r = await read("My father had three brothers. Two went to Boston and one stayed in Senj.");
  assert.deepEqual(route(r), []);
  assert.equal(notes(r).length, 0);
  assert.equal(sibs(r).length, 3);
  assert.equal(sibs(r).filter((x) => /Boston/.test(x.said || "")).length, 2);
  assert.equal(sibs(r).filter((x) => /Senj/.test(x.said || "")).length, 1);
});

test("«my father was one of four brothers» alone says nothing of places, and the older reading of «one of four» is unchanged", async () => {
  const r = await read("My father was one of four brothers.");
  assert.equal(sibs(r).length, 3);
  assert.equal(notes(r).length, 0);
  assert.deepEqual(kin(r), []);
});

/* ---------- 2 · counted relatives with no names and no places ---------- */
test("«my dad had three brothers»: three counted brothers, not named", async () => {
  const r = await read("My dad had three brothers.");
  assert.equal(sibs(r).length, 3);
  assert.ok(sibs(r).every((x) => x.rel === "brother" && !x.name && /^his brother$/.test(x.label)), JSON.stringify(sibs(r)));
  assert.ok(!r.doubt);
});

test("sisters, mothers, grandparents, a pronoun, lowercase: each has its counted boxes", async () => {
  assert.equal(sibs(await read("My mum had two sisters.")).length, 2);
  assert.ok(sibs(await read("My mum had two sisters.")).every((x) => x.label === "her sister"));
  assert.equal(sibs(await read("my nan had two sisters")).length, 2);
  assert.equal(sibs(await read("My grandfather Aldric was born in Cork in 1901. He had four brothers.")).length, 4);
  assert.equal(sibs(await read("My dad had three brothers and two sisters.")).length, 5);
  const plan = JSON.parse((await read("My father was born in Cork in 1930. He had three brothers.", true)).plan);
  assert.ok(JSON.stringify(plan).includes("What were the 3 brothers called"), "the plan asks for their names");
});

test("no phantom people: «three brothers' worth of luggage», «brothers-in-law», «Sisters of Mercy», a different relative's brothers", async () => {
  for (const t of ["My dad had three brothers' worth of luggage when he left Cork for Boston.", "My dad had three brothers-in-law in Senj.", "My mum had two sisters of Mercy in Cork.", "My mum was born in Cork. My dad had three brothers."])
    assert.equal(sibs(await read(t)).length, 0, t);
  assert.equal(sibs(await read("My dad had three brothers named Tomas, Barnaby and Casimir.")).filter((x) => !x.name).length, 0, "named brothers are not also counted unnamed");
});

/* ---------- 3 · the departure year ---------- */
const dep = (r) => { const s = route(r); return { from: s[0], to: s[s.length - 1] }; };

test("«left Senj for Winnipeg in 1951»: until 1951 in Senj, and 1951 for Winnipeg", async () => {
  const d = dep(await read("My father left Senj for Winnipeg in 1951."));
  assert.equal(d.from.place, "Senj"); assert.equal(d.from.until, 1951); assert.equal(d.from.year, null);
  assert.equal(d.to.place, "Winnipeg"); assert.equal(d.to.year, 1951);
});

test("«in 1951 he left Senj for Winnipeg» is the same, named or not", async () => {
  for (const t of ["In 1951 my father left Senj for Winnipeg.", "In 1951 my grandfather Osric left Senj for Winnipeg.", "In 1951 my grandfather Osric Brandt left Senj for Winnipeg."]) {
    const r = await read(t, true);
    const per = (r.g.people || []).filter((x) => x.role === "self" || x.role === "grandfather" || x.role === "father")[0];
    const stops = route(r).length ? route(r) : kin(r).flatMap((k) => k.stops.map((s) => ({ place: s.info.name, year: s.year, until: s.until })));
    const senj = stops.find((s) => s.place === "Senj"), win = stops.find((s) => s.place === "Winnipeg");
    assert.ok(senj && senj.until === 1951, t + " " + JSON.stringify(stops));
    assert.ok(win && win.year === 1951, t + " " + JSON.stringify(stops));
    assert.ok(per);
    const plan = JSON.parse(r.plan);
    assert.ok(JSON.stringify(plan.roadmap.steps).includes("until 1951"), t);
    assert.ok(!/No year is told/.test(JSON.stringify(plan.roadmap.steps)), t + ": the arrival year is told");
  }
});

test("«left Cork in 1948 and arrived in Boston in 1951» keeps both years; «left Senj in 1951 for Winnipeg, arriving in 1953» too", async () => {
  let d = dep(await read("My grandmother Hedda left Cork in 1948 and arrived in Boston in 1951."));
  assert.equal(d.from.until, 1948); assert.equal(d.to.year, 1951);
  d = dep(await read("My father left Senj in 1951 for Winnipeg, arriving in 1953."));
  assert.equal(d.from.until, 1951); assert.equal(d.to.year, 1953);
});

test("«emigrated from», «sailed from», «set out from», «went from»: the year is the leaving and the arriving", async () => {
  for (const [t, a, b, y] of [["My grandfather Aldous went from Cork to Boston in 1912.", "Cork", "Boston", 1912], ["My grandfather emigrated from Cork to Boston in 1912.", "Cork", "Boston", 1912], ["My great grandfather Ansel sailed from Genoa to Buenos Aires in 1926.", "Genoa", "Buenos Aires", 1926], ["My grandfather Tomas set out from Zadar for Sydney in 1950.", "Zadar", "Sydney", 1950]]) {
    const d = dep(await read(t));
    assert.equal(d.from.place, a, t); assert.equal(d.from.until, y, t); assert.equal(d.to.place, b, t); assert.equal(d.to.year, y, t);
  }
});

test("«went out to Sydney in 1923» has no place left: the year is the arrival alone", async () => {
  const s = route(await read("My grandfather Aldous went out to Sydney in 1923."));
  assert.equal(s.length, 1); assert.equal(s[0].year, 1923); assert.ok(s[0].until == null);
});

test("«came from Cork to Boston in 1912» is not read as a departure: Cork is where he came from", async () => {
  const d = dep(await read("My grandfather came from Cork to Boston in 1912."));
  assert.ok(d.from.until == null); assert.equal(d.to.year, 1912);
});

test("«left Senj in 1948» alone is the year of leaving; the line says the year once, with the place they went to", async () => {
  const r = await read("My father left Senj in 1948.");
  assert.equal(route(r)[0].until, 1948);
  const l = await read("My father left Senj for Winnipeg in 1951.");
  assert.match(l.line, /from Senj to Winnipeg in 1951/);
});

test("a year that is not a departure is left where it was: «lived in Senj in 1951», «born in Senj in 1951», «moved to Perth in 1951»", async () => {
  assert.equal(route(await read("My father moved to Perth in 1951."))[0].year, 1951);
  assert.equal(route(await read("My father was born in Senj in 1951."))[0].year, 1951);
  const lived = route(await read("My father lived in Senj in 1951."))[0]; assert.equal(lived.year, 1951); assert.ok(lived.until == null);
});

test("Italian and Croatian: «partito da Udine per Buenos Aires nel 1948», «otišao iz Rijeke u Toronto 1953» leave the place and carry the year", async () => {
  let d = dep(await read("Mio nonno Pietro è partito da Udine per Buenos Aires nel 1948."));
  assert.equal(d.from.place, "Udine"); assert.equal(d.from.until, 1948); assert.equal(d.to.place, "Buenos Aires"); assert.equal(d.to.year, 1948);
  d = dep(await read("Moj djed Silas je otišao iz Rijeke u Toronto 1953."));
  assert.equal(d.from.place, "Rijeka"); assert.equal(d.from.until, 1953); assert.equal(d.to.place, "Toronto"); assert.equal(d.to.year, 1953);
  /* the older gloss is untouched: arrival only */
  assert.equal(route(await read("Mio nonno è emigrato a Buenos Aires nel 1948."))[0].year, 1948);
});

test("«all the older ones» of a youngest are the others", async () => {
  const r = await read("My grandfather Ottokar was the youngest of eight. All the older ones moved to Pittsburgh.");
  assert.deepEqual(route(r), []);
  assert.equal(sibs(r).length, 7);
  assert.ok(sibs(r).every((x) => /Pittsburgh/.test(x.said || "")));
});

test("the gold corpus files for these shapes are in the set", () => {
  for (const n of ["three-shapes.mjs", "three-shapes-more.mjs"]) assert.ok(fs.existsSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "story-gold/corpus/" + n)), n);
});
