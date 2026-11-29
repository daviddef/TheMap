/* LONG FAMILIES. A birth year told of a grandparent was dropped; four to six generations lost a rung or put one person's year on another; a brother, an aunt or a
   cousin named in passing became who the story was about, or was read as a town. Every name here is made up. */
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
  const people = p.people || [], by = (key) => people.find((x) => x.key === key);
  const born = (x) => (x?.events || []).find((e) => e.type === "born")?.year ?? null;
  const told = (key) => { const x = by(key); return x ? `${x.name}${born(x) ? " " + born(x) : ""}` : null; };
  /* every name the page holds for anyone, wherever it stands */
  const everyone = [].concat(people, p.others || [], p.siblings || [], p.side || []).map((x) => x.name).filter(Boolean);
  const places = (key) => [by(key)?.place?.row?.n].filter(Boolean).map((n) => n.replace(/ \(.*/, ""));
  return { p, rw, by, told, born, everyone, places };
}

test("a grandparent's year of birth shows, however plainly it is said", opts, async () => {
  for (const t of ["My grandfather Stanko was born in 1924 in Makarska.", "my grandfather stanko was born in 1924",
    "My dad's father was Stanko. Stanko was born in 1924.", "My grandfather was Stanko. Stanko was born in 1924.", "My dad's father Stanko was born in 1924.",
    "My grandfather Stanko, dob 1924, came from Makarska."]) {
    const r = await read(t);
    const who = (r.p.people || []).find((x) => /^Stanko/i.test(x.name || ""));
    assert.ok(who, t); assert.equal(r.born(who), 1924, t);
    assert.equal(who.name, "Stanko", "the name is not doubled: " + t);
  }
});

test("a year told by name goes to the one who has none yet, not to the father of that name", opts, async () => {
  const r = await read("My father is Stanko Perić, born 1950. His father was Stanko too. Stanko was born in 1921.");
  assert.equal(r.born(r.by("F") || r.p.people[0]), 1950);
});

test("five generations, one to a sentence, each on their own rung", opts, async () => {
  const r = await read("I was born in 1990. My father Nikola was born in 1962. His father Stanko was born in 1934. Stanko's father Vinko was born in 1906. Vinko's father Jakov was born in 1878.");
  assert.equal(r.told("F"), "Nikola 1962"); assert.equal(r.told("FF"), "Stanko 1934");
  assert.equal(r.told("FFF"), "Vinko 1906"); assert.equal(r.told("FFFF"), "Jakov 1878");
});

test("the mother's line stays the mother's line", opts, async () => {
  const r = await read("My mum Dunja was born in 1964, her mum Ljerka in 1938, and Ljerka's mum Zorka in 1912.");
  assert.equal(r.told("M"), "Dunja 1964"); assert.equal(r.told("MM"), "Ljerka 1938"); assert.equal(r.told("MMM"), "Zorka 1912");
});

test("«on my mother's side, my grandfather» is the mother's father", opts, async () => {
  const r = await read("On my mother's side, my grandfather was Vinko, born 1921 in Omiš. On my father's side, my grandfather was Jakov.");
  assert.equal(r.told("MF"), "Vinko 1921"); assert.ok(r.told("FF")?.startsWith("Jakov"));
});

test("brothers named after «her» stay brothers, even when a name is also a town", opts, async () => {
  const r = await read("My mother Dunja was born in Split. Her brothers were Vinko and Milan.");
  for (const n of ["Vinko", "Milan"]) assert.ok(r.everyone.includes(n), n);
  assert.equal(r.by("S")?.name, undefined);
  const first = r.p.people.find((x) => x.name === "Dunja"); assert.ok(first, "the story is still about the mother");
  assert.ok(!(r.p.route || []).some((s) => /Mil/i.test(s.row.n)), "Milan is a brother, not a stop");
});

test("«one of six: …» lists brothers and sisters and renames nobody", opts, async () => {
  const r = await read("My grandfather Stanko was born in 1924 in Makarska. He was one of six: Vinko, Jakov, Zorka, Ljerka and Dunja.");
  assert.ok(r.p.people.some((x) => x.name === "Stanko"), r.everyone.join(", "));
  for (const n of ["Vinko", "Jakov", "Zorka", "Ljerka", "Dunja"]) assert.ok(r.everyone.includes(n), n);
});

test("an aunt, an uncle and a cousin do not become who the story is about, or lend it their years", opts, async () => {
  const r = await read("My father Nikola was born in 1962 in Makarska. His sister Dunja was born in 1965. Her son Vinko, my cousin, moved to Canada in 1990. My uncle Jakov died in 2001.");
  const dad = r.p.people.find((x) => x.name === "Nikola"); assert.ok(dad); assert.equal(r.born(dad), 1962);
  assert.ok(!(dad.events || []).some((e) => e.year === 2001 || e.year === 1990));
  assert.ok(!(r.p.route || []).some((s) => /Canada/.test(s.row.n)), "the cousin's move is not on the father's journey");
});

test("a half-sister's move is hers", opts, async () => {
  const r = await read("My grandfather Stanko was born in Makarska in 1924. His half-sister Zorka went to Argentina.");
  assert.ok(!(r.p.route || []).some((s) => /Argentina/.test(s.row.n)));
});

test("commas round a name do not lose the person", opts, async () => {
  const r = await read("My father is Nikola. His father, Stanko, was born 1924.");
  assert.equal(r.told("FF"), "Stanko 1924");
});

test("grandparents named for a person stand two rungs above", opts, async () => {
  const r = await read("My father is Nikola Perić. His grandparents were Jakov and Zorka Perić from Makarska.");
  const up = r.p.people.filter((x) => /^grand/.test(x.role));
  assert.deepEqual(up.map((x) => [x.name, x.label]), [["Jakov Perić", "your great-grandfather"], ["Zorka Perić", "your great-grandmother"]]);
});

test("a town that is also a first name is the birthplace", opts, async () => {
  const r = await read("My mother Dunja was born in Florence. My father Nikola was born in Makarska.");
  assert.ok(r.everyone.includes("Dunja") && r.everyone.includes("Nikola"));
  assert.ok(!r.everyone.includes("Florence"));
});
