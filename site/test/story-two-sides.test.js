/* A FAMILY WITH TWO SIDES (public/js/story-engine.js, readTree). A story about one parent that went on to the other parent's parents lost them, gave «her father» to
   the wrong person and dropped the dates. The people here are invented; the last test marks the reader against families made up with a known answer. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILT = ["public/index.json", "public/given-names.json"].every((f) => fs.existsSync(path.join(SITE, f)));
const opts = { skip: !BUILT && "needs the built public/ data" };

const STORY = "my father is marko horvat. his mother was kata [born 1932] from zadar croatia. my dad was born in 1955 in zadar. his father, marko, was from split and born in 1930. "
  + "my dad met my mum rosa in durban in 1976 and they marries in 1980. in 2012 they moved to hobart. he died in 2020 in hobart. his grandfather was luka and his grandmother was ana kovacic. "
  + "rosa's mother was julia anne louise meyer and her father was pietro carlo rossi. pietro's father was giorgio, and his mother was bridget alice walsh from ireland.";

async function read(text) {
  const { readAsPage } = await import("./stress/family-run.mjs"), p = readAsPage(text);
  const by = Object.fromEntries((p.people || []).map((x) => [x.key, x]));
  const said = (k) => (by[k]?.events || []).filter((e) => e.type !== "told").map((e) => [e.type, e.year, e.place ? e.place.row.n : ""].join(" ").trim());
  return { p, by, said };
}

test("both sides of a family told in one story: every person once, under the right parent", opts, async () => {
  const { by } = await read(STORY);
  const names = Object.fromEntries(Object.values(by).map((x) => [x.key.replace(/^GL/, "G"), x.name]));
  assert.deepEqual(names, { F: "Marko Horvat", FF: "Marko", FM: "Kata", S: "Rosa", SF: "Pietro Carlo Rossi", SM: "Julia Anne Louise Meyer", SFF: "Giorgio", SFM: "Bridget Alice Walsh", G1: "Luka", G2: "Ana Kovacic" });
  assert.equal(by.SM.label, "your mother's mother");
  assert.equal(by.SFM.label, "your mother's father's mother");
  const above = Object.values(by).filter((x) => /^G/.test(x.key));
  assert.deepEqual(above.map((x) => x.label.replace("\u2019", "'")), ["your father's grandfather", "your father's grandmother"]);
});

test("the dates stay with the person they were told of", opts, async () => {
  const { said } = await read(STORY);
  assert.deepEqual(said("F"), ["born 1955 Zadar", "married 1980", "died 2020 Hobart"]);
  assert.deepEqual(said("FF"), ["born 1930"], "a namesake: this is the son's father, not the son again");
  assert.deepEqual(said("FM"), ["born 1932"], "«born 1932 ... from Zadar» does not say she was born there");
});

test("invented families with a known answer are read back", opts, async () => {
  const { run } = await import("./stress/family-run.mjs"), { totals } = run(40);
  const rate = (k) => totals[k][0] / totals[k][1];
  const all = Object.values(totals).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
  /* floors a little under what is measured, so a change of gazetteer does not fail a build but a lost reading does */
  assert.ok(rate("person") >= 0.99, "people on the tree " + rate("person"));
  assert.ok(rate("name") >= 0.99, "names " + rate("name"));
  assert.ok(rate("nobody extra or twice") >= 0.97, "nobody twice " + rate("nobody extra or twice"));
  assert.ok(all[0] / all[1] >= 0.985, "facts " + all[0] / all[1]);
});

/* «giorgio was chilean» was read as nothing, and «my father was croatian» as a man called Croatian */
const nats = (p) => (p.people || []).map((x) => [x.name || "", (x.events || []).filter((e) => e.type === "told").map((e) => e.text), x.place?.nat || ""]);

test("a nationality is noted on the person, and its country is where to look", opts, async () => {
  const { by, said } = await read(STORY + " giorgio was chilean.");
  assert.equal(by.SFF.name, "Giorgio");
  assert.equal(by.SFF.place.row.n, "Chile");
  assert.equal(by.SFF.place.nat, "Chilean", "the box says what he was, not «From Chile»");
  assert.equal(by.SFM.place.nat, undefined, "said of him alone");
  assert.deepEqual(said("SFF"), []);
});

test("a nationality is never taken for a name, nor for a birthplace", opts, async () => {
  const me = await read("my father was croatian. my mother was rosa.");
  assert.ok(!nats(me.p).some(([n]) => /croatian/i.test(n)), JSON.stringify(nats(me.p)));
  assert.ok(nats(me.p).some(([, , nat]) => nat === "Croatian"));
  const born = await read("my father was marko horvat. he was born in zadar in 1920 and was italian.");
  const self = born.p.people.find((x) => x.name === "Marko Horvat");
  assert.equal(self.place.row.n, "Zadar", "a birthplace that was told stays");
  assert.deepEqual(self.events.filter((e) => e.type === "told").map((e) => e.text), ["Italian"]);
});

test("a nationality told in other ways", opts, async () => {
  for (const [story, word] of [
    ["my father was marko horvat. he was croatian.", "Croatian"],
    ["my father is bob smith. his mother was ann, who was italian.", "Italian"],
    ["my father is marko horvat. his mother was kata. kata was irish.", "Irish"],
    ["my grandfather luka was polish.", "Polish"],
  ]) {
    const { p } = await read(story);
    assert.ok(nats(p).some(([, told, nat]) => nat === word || told.includes(word)), story + " " + JSON.stringify(nats(p)));
  }
  for (const story of ["my mother was ann. she was an italian teacher.", "my father was marko. he worked on an english ship."]) {
    const { p } = await read(story);
    assert.ok(!nats(p).some(([, told, nat]) => nat || told.length), story + " " + JSON.stringify(nats(p)));
  }
});

test("a nationality is where to look, never a step on a journey", opts, async () => {
  const only = await read("my father was marko horvat. he was croatian.");
  assert.deepEqual(only.p.route || [], []);
  const moved = await read("my dad was italian and moved to perth in 1950.");
  assert.deepEqual(moved.p.route.map((x) => x.row.n), ["Perth"]);
  assert.ok(nats(moved.p).some(([, told]) => told.includes("Italian")));
});

/* «my father had a step-brother called Ben and his sister Tess lives in …» lost Tess altogether, and a brother's own town went on the father */
const siblings = (p) => (p.siblings || []).map((x) => [x.label.replace("’", "'"), x.name, x.said || ""]);

test("two relatives in one sentence: both are shown, each with their own place", opts, async () => {
  const { p } = await read(STORY + " my father had a step-brother called ben and his sister tess lives in perth.");
  assert.deepEqual(siblings(p), [["his step-brother", "Ben", ""], ["Ben's sister", "Tess", "Lives in Perth"]]);
  assert.equal(Object.values(p.people).length, 10, "the family above is read as before");
  assert.ok(!p.route.some((x) => x.row.n === "Perth"), "her town is not a step on his journey");
});

test("a brother's town is his own", opts, async () => {
  for (const [story, want] of [
    ["my father had a step-brother called ben who lives in perth.", [["his step-brother", "Ben", "Lives in Perth"]]],
    ["my father had a sister called tess who moved to london, and her brother ben lives in sydney.", [["his sister", "Tess", "Moved to London"], ["his brother", "Ben", "Lives in Sydney"]]],
  ]) {
    const { p } = await read("my father is marko horvat. his mother was kata from zadar. his father was luka. my dad met my mum rosa in durban. rosa's mother was julia meyer. " + story);
    assert.deepEqual(siblings(p), want, story);
    assert.deepEqual(p.route.map((x) => x.row.n), ["Durban"], story);
  }
});

/* «my dads godfather was ... and god mother was ...» showed neither of them anywhere */
test("godparents get a box each, and are never family", opts, async () => {
  const gods = (p) => (p.godparents || []).map((g) => [g.label.replace("’", "'"), g.name, g.said]);
  const base = "my father is marko horvat. his mother was kata from zadar. his father was luka. my dad met my mum rosa in durban. rosa's mother was julia meyer. ";
  for (const [story, want] of [
    ["my dads godfather was peter brown and god mother was agnes.", [["His godfather", "Peter Brown", ""], ["His godmother", "Agnes", ""]]],
    ["my dad's godparents were peter brown and agnes green.", [["His godparent", "Peter Brown", ""], ["His godparent", "Agnes Green", ""]]],
    ["peter brown was my father's godfather.", [["His godfather", "Peter Brown", ""]]],
    ["his godfather was peter brown from cork, and his godmother was agnes who lived in perth.", [["His godfather", "Peter Brown", "From Cork"], ["His godmother", "Agnes", "Lived in Perth"]]],
    ["my godmother is called ann.", [["Your godmother", "Ann", ""]]],
    ["kata's godfather was pietro.", [["Kata's godfather", "Pietro", ""]]],
    ["his godfather was a doctor.", []],
  ]) {
    const { p, by } = await read(base + story);
    assert.deepEqual(gods(p), want, story);
    assert.equal(Object.keys(by).length, 5, story);
    assert.deepEqual(p.route.map((x) => x.row.n), ["Durban"], story);
  }
});
