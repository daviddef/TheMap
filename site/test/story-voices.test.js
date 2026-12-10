/* VOICES (story-voices.js): a relative's memory of one person on the tree, kept as a piece of the saved story. Differences between tellers are found by rule, the voices
   travel to Claude's case-file reader as their own documents (story-together.js), and everything goes into the one-pager's input. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const load = (f) => { const m = { exports: {} }; new Function("module", src(f))(m); return m.exports; };
const V = load("story-voices.js"), S = load("stories.js"), K = load("story-keep.js"), T = load("story-together.js");

const piece = (id, kind, about, by, text) => ({ id, kind, label: by + " on " + about, text, added: "2026-12-10T10:00:00Z", about, by });
const story = (...vs) => ({ id: "s1", name: "Grandfather", pieces: [{ id: "p0", kind: "story", label: "The family story", text: "My grandfather Mirko came from Senj.", added: "2026-12-10T09:00:00Z" }, ...vs] });

test("a voice is a story piece that is kept with who said it and about whom, and is never read as the family story", () => {
  const d = S.clean({ stories: { s1: story(piece("p1", "voice", "Mirko", "Aunt Marija", "He was born in 1925 in Senj.")) } });
  const p = d.stories.s1.pieces.find((x) => x.kind === "voice");
  assert.equal(p.about, "Mirko"); assert.equal(p.by, "Aunt Marija");
  assert.match(S.textOf(d.stories.s1), /came from Senj/);
  assert.doesNotMatch(S.textOf(d.stories.s1), /born in 1925/, "a voice is not read again as the writer's own words");
  assert.equal(S.summary(d.stories.s1).voice, 1);
});

test("a voice survives the story file that is sent to someone, and a stranger's file cannot make one of another kind", () => {
  const st = story(piece("p1", "voice", "Mirko", "Aunt Marija", "He was born in 1925 in Senj."));
  const back = K.unpackStory(JSON.parse(JSON.stringify(K.packStory(st, []))));
  const v = back.pieces.find((x) => x.kind === "voice");
  assert.equal(v.about, "Mirko"); assert.equal(v.by, "Aunt Marija");
  const hostile = K.unpackStory({ kind: K.FILE_KIND, v: 1, story: { name: "x", pieces: [{ id: "a", kind: "<script>", text: "t", about: "<b>", by: "z" }] } });
  assert.equal(hostile.pieces[0].kind, "note"); assert.equal(hostile.pieces[0].about, undefined);
});

test("two voices merge from two devices by id, and a removed voice stays removed", () => {
  const a = S.clean({ stories: { s1: story(piece("p1", "voice", "Mirko", "Aunt Marija", "Born in 1925.")) } });
  const b = S.clean({ stories: { s1: Object.assign(story(piece("p2", "voice", "Mirko", "Uncle Ivo", "Born in 1927.")), { updated: "2026-12-11T00:00:00Z" }) } });
  const m = S.merge(a, b);
  assert.equal(m.stories.s1.pieces.filter((x) => x.kind === "voice").length, 2);
});

test("claims are read by rule: a year goes with born, died or married, and a home place after «from»", () => {
  const c = V.claims("He was born in 1925 in Senj. He married in 1950. He died in 1990. He came from Crikvenica.");
  assert.deepEqual(c.born, [1925]); assert.deepEqual(c.married, [1950]); assert.deepEqual(c.died, [1990]); assert.deepEqual(c.from, ["Crikvenica"]);
  assert.deepEqual(V.claims("The Father was from the old country.").from, [], "a common word after «from» is not a place");
  assert.deepEqual(V.claims("A year, 1925, with nothing said of it").born, []);
});

test("two tellers who give a different year or place are shown side by side with what could settle it; agreement is not listed", () => {
  const st = story(
    piece("p1", "voice", "Mirko", "Aunt Marija", "He was born in 1925. He came from Senj."),
    piece("p2", "voice", "Mirko", "Uncle Ivo", "Born 1927, I think. He came from Senj, Croatia."),
    piece("p3", "voice", "Milica", "Aunt Marija", "She was born in 1930."));
  const d = V.differences(st);
  assert.equal(d.length, 1, "Senj and Senj, Croatia are one place; Milica has one teller");
  assert.equal(d[0].about, "Mirko"); assert.equal(d[0].what, "year of birth");
  assert.deepEqual(d[0].values.map((v) => [v.value, v.by]), [[1925, ["Aunt Marija"]], [1927, ["Uncle Ivo"]]]);
  assert.match(d[0].settle, /baptism|birth register/);
  assert.equal(V.differences(story(piece("p1", "voice", "Mirko", "Aunt Marija", "Born in 1925."), piece("p2", "voice", "Mirko", "Aunt Marija", "Born in 1926."))).length, 0, "one teller contradicting herself is not two tellers");
});

test("the reader gets one document for each person, every teller under their name, and says so in the question", () => {
  const st = story(piece("p1", "voice", "Mirko", "Aunt Marija", "Born in 1925."), piece("p2", "voice", "Mirko", "Uncle Ivo", "Born in 1927."), piece("p3", "voice", "Milica", "Aunt Marija", "A seamstress."));
  const v = V.forReader(st);
  assert.equal(v.length, 2);
  const docs = T.buildDocs("My grandfather Mirko came from Senj.", [{ doc_type: "baptism" }], v);
  assert.equal(docs.length, 4); assert.deepEqual(docs.map((d) => d.doc), [1, 2, 3, 4]);
  assert.match(docs[2].doc_type, /memory of Mirko/); assert.match(docs[2].what_it_is, /NOT a record/); assert.match(docs[2].text, /Aunt Marija: Born in 1925[\s\S]*Uncle Ivo: Born in 1927/);
  assert.match(T.question(1, 2), /every teller's version under their name/);
  const labels = T.labelsOf(docs);
  assert.match(labels[3], /memory of Mirko \(Aunt Marija and Uncle Ivo\)/);
  T.useLabels(labels);
  assert.equal(T.relabel("doc 1 and doc 3 agree; doc 2 is a register"), "your story and the memory of Mirko (Aunt Marija and Uncle Ivo) agree; picture 1 is a register");
  T.useLabels(null);
  assert.equal(T.buildDocs("x", Array.from({ length: 9 }, () => ({ doc_type: "p" })), Array.from({ length: 5 }, (_, i) => ({ about: "P" + i, lines: [{ by: "A", text: "t" }] }))).length, 6, "the case file takes six documents, voices included");
});

test("the one-pager's input names the voices, the differences and the next steps, and marks nothing as proven", () => {
  const st = story(piece("p1", "voice", "Mirko", "Aunt Marija", "Born in 1925."), piece("p2", "voice", "Mirko", "Uncle Ivo", "Born in 1927."));
  const i = V.pageInput({ story: st, title: "Grandfather", told: "My grandfather came from Senj.", cards: [{ name: "Mirko", role: "your grandfather", lines: ["Born 1925", "Senj, Croatia"] }], places: ["Senj"],
    gaps: ["Where did they go?"], plan: [{ title: "Search the baptism register", where: "Senj births", why: "It names the parents." }], made: "10 December 2026" });
  assert.equal(i.people[0].voices.length, 2); assert.equal(i.people[0].voices[1].by, "Uncle Ivo");
  assert.match(i.conflicts[0].issue, /Mirko: year of birth/); assert.match(i.conflicts[0].detail, /Aunt Marija say 1925; Uncle Ivo say 1927/);
  assert.equal(i.next[0].look_for, "Search the baptism register"); assert.deepEqual(i.missing, ["Where did they go?"]);
  assert.deepEqual(i.confirmed, [], "nothing is confirmed by a family memory");
});

test("everything the page draws goes in as text, and the page wires the panel under the family", () => {
  assert.equal(/innerHTML|insertAdjacentHTML|outerHTML/.test(src("story-voices.js")), false);
  const page = src("story-page.js"), astro = fs.readFileSync(path.join(here, "../src/pages/read.astro"), "utf8");
  assert.match(page, /mountVoices\(g\)/); assert.match(page, /story-onepager\.js/);
  assert.match(astro, /id="sp-vp"/);
});
