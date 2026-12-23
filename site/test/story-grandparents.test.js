/* THREE GENERATIONS TYPED QUICKLY. In a story about «my father», «his grandfather» and «his grandmother» were dropped without a word; «my dad met my mum … and they marries»
   lost the meeting and the wedding, left her off the later move and listed her a second time; and her mother-in-law, told as «from» a town, read «born in» because someone
   else was born there. Every name here is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILT = ["public/index.json", "public/given-names.json"].every((f) => fs.existsSync(path.join(SITE, f)));
const opts = { skip: !BUILT && "needs the built public/ data" };
const K = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(SITE, "public/js/story-kin.js"), "utf8"))(m); return m.exports; })();

/* as the page reads it: reworded first (story-kin.js), then parsed */
async function read(text) {
  const h = await import("./plan/harness.mjs");
  const rw = K.rewrite(text, (w) => !!h.ctx.given[h.A.fold(w)]), p = h.parse(rw.changed ? rw.text : text);
  const who = Object.fromEntries((p.people || []).map((x) => [x.key, x]));
  const stops = (list) => (list || []).map((s) => `${s.row.n.replace(/ \(.*/, "")} ${s.year ?? ""}`.trim());
  return { p, who, rw, stops, kin: (key) => stops((p.kin || []).find((k) => k.key === key)?.stops) };
}

const STORY = "my father is marko horvat. his mother was barbara from split croatia. my dad was born in 1946 in split. his father, luka, was from rijeka. "
  + "my dad met my mum rosa in cape town in 1966 and they marries in 1973. in 2004 they moved to perth australia. he died in 2019 n perth. "
  + "his grandfather was anton and his grandmother was julia meyer.";

test("the grandfather and grandmother of «my father» stand on the tree, above his parents", opts, async () => {
  const r = await read(STORY);
  const up = r.p.people.filter((x) => /^grand/.test(x.role));
  assert.deepEqual(up.map((x) => [x.role, x.name, x.label]), [["grandfather", "Anton", "your father’s grandfather"], ["grandmother", "Julia Meyer", "your father’s grandmother"]]);
  assert.deepEqual(up.map((x) => x.place), [null, null], "no place is told of them, so none is given");
});

test("the wife already on the tree is not listed again, and a slipped «marries» is still the wedding", opts, async () => {
  const r = await read(STORY);
  assert.equal(r.who.S.name, "Rosa");
  assert.deepEqual(r.p.others, []);
  assert.ok(r.rw.notes.some((n) => n.includes("«marries» read as «married»")));
  for (const key of ["F", "S"]) {
    assert.equal(r.who[key].events.find((e) => e.type === "married").year, 1973, key);
    assert.ok(r.who[key].events.some((e) => e.type === "told" && e.text === "Met in Cape Town, 1966"), key);
  }
});

test("where they met is on both their journeys, is not where either is «from», and «they moved» is both of them", opts, async () => {
  const r = await read(STORY);
  assert.deepEqual(r.stops(r.p.route), ["Split 1946", "Cape Town 1966", "Perth 2004"]);
  assert.deepEqual(r.kin("S"), ["Cape Town 1966", "Perth 2004"]);
  assert.equal(r.p.route[1].said, "", "met there: not born, married or living there");
});

test("a place takes its word from what was said of that person", opts, async () => {
  const r = await read(STORY);
  assert.equal(r.who.FM.place.said, "from", "her son was born in the same town; she is told as from it");
});

test("a grandparent’s town is not put on the father", opts, async () => {
  const r = await read("my father is marko horvat. he was born in 1946 in split. his father was luka. his grandfather was anton from rijeka.");
  assert.ok(!r.stops(r.p.route).some((s) => s.startsWith("Rijeka")), r.stops(r.p.route).join(" > "));
  assert.equal(r.p.people.find((x) => x.role === "grandfather").name, "Anton");
});

test("a grandparent who cannot be placed on the tree is still named, never dropped", opts, async () => {
  const r = await read("my grandfather was luka and my grandmother was barbara kovac.");
  /* «my grandfather was luka and my grandmother was barbara» are two people, each said on their own (story-kin.js): she has her own box now, and she is named */
  const named = (r.p.people || []).map((x) => [x.role, x.name]).concat((r.p.others || []).map((o) => [o.kin, o.name]));
  assert.ok(named.some(([k, n]) => k === "grandmother" && /^Barbara\b/.test(n)), JSON.stringify(named));
  assert.ok(named.some(([k, n]) => k === "grandfather" && n === "Luka"), JSON.stringify(named));
});

test("«marries» is mended only after he, she, they or we", () => {
  const say = (t) => K.rewrite(t, () => false).text;
  assert.equal(say("They marries in 1973."), "They married in 1973.");
  assert.equal(say("The priest who marries them kept the book."), "The priest who marries them kept the book.");
});
