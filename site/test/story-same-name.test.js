/* A FATHER WHO SHARES HIS FATHER'S NAME, TOLD IN LOWER CASE ON A PHONE. David, 27 Dec 2026:
     «my grandfather ivan was from senj, he moved to chicago in 1938 with his wife hedviga, and his 3 children, ivan, robert and ada. ivan was my father, and i have a brother called anton.
      my mother is cheryl and my parents married in 1978.»
   The page made the grandfather's story the writer's, left the father «Name not given», lost Ada and listed Robert and Ada as «his child» under «also named».
   It is one family: grandfather Ivan and his wife Hedviga (the writer's grandmother); their three children Ivan, Robert and Ada, of whom Ivan is the writer's father (Robert and Ada
   his brother and sister); the writer's brother Anton; the writer's mother Cheryl. These hold the rewrite and the reading. Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const K = (() => { const m = { exports: {} }; new Function("module", src("story-kin.js"))(m); return m.exports; })();
const isGiven = (w) => /^(?:ivan|robert|ada|anton|hedviga|cheryl|josip|maria|marko|ana|luka)$/i.test(w);

const STORY = "my grandfather ivan was from senj, he moved to chicago in 1938 with his wife hedviga, and his 3 children, ivan, robert and ada. ivan was my father, and i have a brother called anton. my mother is cheryl and my parents married in 1978.";
const names = (p, role) => (p.people || []).filter((x) => x.role === role).map((x) => x.name);

test("a lowercase «ivan was my father» is read, and the grandfather's children list becomes the father's brother and sister", () => {
  const r = K.rewrite(STORY, isGiven);
  assert.match(r.text, /My grandmother was Hedviga/);
  assert.match(r.text, /My father's brother was Robert/);
  assert.match(r.text, /My father's sister was Ada/);
  assert.match(r.text, /My father was Ivan/);
  assert.doesNotMatch(r.text, /3 children/, "the list is no longer left to be read as the grandfather's company");
});

test("the whole story: father Ivan, mother Cheryl, grandfather Ivan, grandmother Hedviga, brother Anton, and Robert and Ada are the father's siblings", async () => {
  const rw = K.rewrite(STORY, isGiven), { p, g } = await h.read(rw.changed ? rw.text : STORY);
  assert.deepEqual(names(p, "father"), ["Ivan"]);
  assert.deepEqual(names(p, "mother"), ["Cheryl"]);
  assert.deepEqual(names(p, "grandfather"), ["Ivan"]);
  assert.deepEqual(names(p, "grandmother"), ["Hedviga"]);
  const sibs = (g.facts.siblings || []).map((s) => s.label + ":" + s.name).sort();
  assert.deepEqual(sibs, ["his brother:Robert", "his sister:Ada", "your brother:Anton"]);
  assert.deepEqual(g.others || [], [], "nobody is left under «also named», and no nameless child");
  assert.equal(names(p, "self").filter(Boolean).length, 0, "the writer is not given the grandfather's name or story");
});

test("a writer who names their own brother is telling their own tree, with or without the marriage sentence", async () => {
  for (const extra of ["", " My parents married in 1978."]) {
    const t = "My grandfather Josip came from Pazin. My father was Luka. My mother is Cheryl. I have a brother called Anton." + extra;
    const { p } = await h.read(K.rewrite(t, isGiven).text);
    assert.deepEqual(names(p, "father"), ["Luka"], extra);
    assert.deepEqual(names(p, "grandfather"), ["Josip"], extra);
  }
});

test("«their children» and a mother who is one of them read the same way; a parent who is not in the list leaves it as the grandfather's children", () => {
  const a = K.rewrite("My grandfather Josip came from Pazin with his wife Maria and their 2 children: Marko and Ana. Ana was my mother. My father is Luka.", isGiven).text;
  assert.match(a, /My grandmother was Maria\. My mother's brother was Marko\. My mother was Ana/);
  const b = K.rewrite("My grandfather Josip came from Pazin with his wife Maria and their 2 children: Marko and Ana. My father is Luka.", isGiven).text;
  assert.match(b, /They had 2 children: Marko and Ana/, "no child is the writer's parent, so they stay the grandfather's");
});

test("«with his wife hedviga who was born in crikvenica in 1921» is said of her, not of the grandfather", async () => {
  const t = "my grandfather ivan was from senj, he moved to chicago in 1938 with his wife hedviga who was born in crikvenica in 1921, and his 3 children, ivan, robert and ada. ivan was my father.";
  const r = K.rewrite(t, isGiven);
  assert.match(r.text, /My grandmother Hedviga was born in crikvenica in 1921/);
  const { p } = await h.read(r.text);
  const gf = (p.people || []).find((x) => x.role === "grandfather"), gm = (p.people || []).find((x) => x.role === "grandmother");
  assert.equal(gm.place && gm.place.row.n, "Crikvenica");
  assert.notEqual(gf.place && gf.place.row.n, "Crikvenica");
  const mirror = K.rewrite("My grandmother Rosa was from Pazin and moved to Perth in 1950 with her husband Luka who was born in Zadar in 1920.", isGiven).text;
  assert.match(mirror, /My grandfather Luka was born in Zadar in 1920/);
});
