/* Three reader faults from the roadmap's audit (0.7, 28 Dec 2026), each told with invented names:
   1. a full birth date («born 12 March 1880 in Zadar») left the person with no birth at all;
   2. «my grandmother Ana, who died in 1990, was born in Cork» lost the death (the aside's year went to the birth);
   3. «my mother Ana's father Josip» made a person called «Ana's». */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parse, F, A, ctx } from "./stress/ctx.mjs";

const w = {}; new Function("window", fs.readFileSync(new URL("../public/js/story-kin.js", import.meta.url), "utf8"))(w);
const read = (text) => { const rw = w.raStoryKin.rewrite(text, (x) => !!ctx.given[A.fold(x)], (plain) => !!(F.takesFamily && F.takesFamily(plain, ctx))); return parse(rw.changed ? rw.text : text); };
const ev = (p, role, type) => { const x = (p.people || []).find((q) => q.role === role); return ((x && x.events) || []).filter((e) => e.type === type); };

test("every way of writing a full birth date keeps the birth, its year and its place", () => {
  for (const t of ["My father Josip was born 12 March 1880 in Zadar.", "My father Josip was born on 12.03.1880 in Zadar.", "My father Josip was born March 12, 1880 in Zadar.", "My father Josip was born 12/03/1880 in Zadar.", "My father Josip was born 1880-03-12 in Zadar.", "My father Josip was born in March 1880 in Zadar.", "My father Josip was born in 1880 in Zadar."]) {
    const b = ev(read(t), "self", "born");
    assert.equal(b.length, 1, t + " → one birth");
    assert.equal(b[0].year, 1880, t);
    assert.equal(b[0].place && b[0].place.row.n, "Zadar", t + " → place");
  }
  const me = ev(read("I was born 12 March 1950 in Zadar."), "self", "born"); assert.equal(me[0].year, 1950);
});

test("«who died in 1990, was born in Cork» and «who was born in Zadar, died in 1949»: the death is kept, with its own year", () => {
  assert.deepEqual(ev(read("My grandmother Ana, who died in 1990, was born in Cork."), "self", "died").map((e) => e.year), [1990]);
  assert.deepEqual(ev(read("My father Josip, who was born in Zadar, died in 1949."), "self", "died").map((e) => e.year), [1949]);
  assert.equal(ev(read("My grandmother Ana, who died in 1990, was born in Cork."), "self", "born").length, 0, "no birth year is made up from the death year");
});

test("«my mother Ana's father Josip»: the mother is Ana, the grandfather is Josip, and nobody is called «Ana's»", () => {
  const p = read("My mother Ana's father Josip was born in Zadar in 1880.");
  assert.ok(!(p.people || []).some((x) => /['’]s$/.test(x.name || "")), "no person named «Ana's»: " + (p.people || []).map((x) => x.role + ":" + x.name).join(" "));
  assert.ok((p.people || []).some((x) => x.name === "Ana"), "Ana is a person");
  assert.equal(ev(p, "father", "born")[0].year, 1880, "Josip, Ana's father, was born in 1880");
});

test("the death year is not the year of the birthplace's stop: «who died in 1990, was born in Cork» draws Cork with no year", () => {
  const stopYear = (t, place) => { const s = read(t).stops.find((x) => x.row && x.row.n === place); return s ? s.year : "no stop"; };
  assert.equal(stopYear("My grandmother Ana, who died in 1990, was born in Cork.", "Cork"), null);
  assert.equal(stopYear("My father Josip, who was born in Zadar, died in 1949.", "Zadar"), null);
  /* what must not change: a death year that goes with the death's own place, and a birth year beside its place */
  assert.equal(stopYear("My father Josip was born in Zadar in 1920 and died in Cork in 1990.", "Cork"), 1990);
  assert.equal(stopYear("My father Josip was born in Zadar in 1920 and died in Cork in 1990.", "Zadar"), 1920);
});
