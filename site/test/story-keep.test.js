/* What a saved story keeps beside the words (story-keep.js, stories.js): the words before «Tidy with AI», what Claude read from each picture, and the story and pictures
   read together. Kept pieces are marked `rec`: a record of how the story was made, which the Atlas never reads again as the family's own words. Every name here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const load = (f) => { const m = { exports: {} }; new Function("module", src(f))(m); return m.exports; };
const K = load("story-keep.js"), ST = load("stories.js"), T = load("story-together.js");

const DOC = { doc_type: "Land register", date_on_document: "1891", persons: [{ name_as_written: "Radoicic", details: { residence: "Stupovaca", age: "", other: "" } }], fields: [{ label: "Entry", value: "12" }, { label: "Blank", value: "" }], not_legible: ["the date"] };

test("a kept piece survives cleaning and merging, with its record mark and its data", () => {
  const story = { id: "s1", name: "A story", updated: "2026-12-07", pieces: [
    { id: "p1", kind: "story", label: "The family story", text: "Peter was from Stupovaca.", added: "2026-12-07" },
    { id: "p2", kind: "note", label: "Your words as you first wrote them, before Tidy with AI (7 Dec 2026)", text: "Peter was from Stupovaca", added: "2026-12-07", rec: true },
    { id: "p3", kind: "document", label: "Land register (scan)", text: "Land register", added: "2026-12-07", rec: true, data: '{"label":"Land register"}' }] };
  const c = ST.clean({ stories: { s1: story }, gone: {} });
  assert.equal(c.stories.s1.pieces[1].rec, true);
  assert.equal(c.stories.s1.pieces[2].data, '{"label":"Land register"}');
  assert.equal(c.stories.s1.pieces[0].rec, undefined, "the family's own words are not a record");
  const other = { stories: { s1: Object.assign({}, story, { pieces: [story.pieces[0]], updated: "2026-12-06" }) }, gone: {} };
  assert.equal(ST.merge(other, { stories: { s1: story }, gone: {} }).stories.s1.pieces.length, 3, "another device's kept pieces come with the story");
});

test("the Atlas does not read a kept record as the family's words again", () => {
  const story = { pieces: [{ kind: "story", text: "Peter was from Stupovaca." }, { kind: "note", rec: true, text: "Peter was from Stupovaca" }, { kind: "document", rec: true, text: "Land register Radoicic" }, { kind: "note", text: "Aunt Ana wrote this." }] };
  assert.equal(ST.textOf(story), "Peter was from Stupovaca.\n\nAunt Ana wrote this.");
  assert.deepEqual(ST.holdsOf(story), ["document"], "a kept picture still counts as a document held");
});

test("a reading is kept without what is worked out again, and a huge one keeps its summary rather than nothing", () => {
  const r = { label: "Land register", lang: "German", sentences: ["Radoicic lived in Stupovaca."], kinds: [{ title: "x" }], eras: [1], doc: DOC };
  const d = JSON.parse(K.readingData(r));
  assert.equal(d.kinds, undefined); assert.equal(d.eras, undefined); assert.equal(d.doc.doc_type, "Land register");
  const big = Object.assign({}, r, { doc: { fields: [{ label: "x", value: "y".repeat(K.DATA_MAX) }] } });
  const dd = JSON.parse(K.readingData(big));
  assert.equal(dd.doc, undefined); assert.equal(dd.label, "Land register");
  assert.equal(K.readingData(null), "");
  assert.equal(K.parseReading("not json"), null); assert.equal(K.parseReading("[]"), null); assert.equal(K.parseReading('{"x":1}'), null);
  assert.equal(K.parseReading(K.readingData(r)).label, "Land register");
});

test("a reading is written out as plain text, blank fields left out, and says it is a draft", () => {
  const t = K.readingText({ label: "Land register", lang: "German", doc: DOC });
  assert.match(t, /A draft to check against the picture, never a finding/);
  assert.match(t, /Land register, 1891, written in German/);
  assert.match(t, /Radoicic \(lives in Stupovaca\)/);
  assert.match(t, /Entry: 12/); assert.doesNotMatch(t, /Blank/);
  assert.match(t, /Not legible:\n {2}the date/);
  assert.match(K.readingText({ label: "A photo", sentences: ["Radoicic lived in Stupovaca."] }), /Radoicic lived in Stupovaca/, "a summary handed over from the map page has no fields: its sentences are kept");
  assert.ok(K.readingText({ doc: { fields: [{ label: "x", value: "y".repeat(20000) }] } }).length <= K.TEXT_MAX);
});

test("the story and pictures read together is kept as text and as data, and read back", () => {
  const cf = { headline: "Doc 1 and doc 2 may name one man.", groups: [{ docs: [1, 2], verdict: "possible", because: ["same village in doc 1 and doc 2"], against: [] }] };
  const text = T.asText(cf, { pics: 1 });
  assert.match(text, /Your story and the picture, read together/); assert.match(text, /never a finding/); assert.doesNotMatch(text, /\bdoc 1\b/i);
  const back = K.parseTogether(K.togetherData(cf, 1));
  assert.equal(back.pics, 1); assert.equal(back.cf.headline, cf.headline);
  assert.equal(K.parseTogether('{"kind":"other","cf":{}}'), null); assert.equal(K.parseTogether("nope"), null);
  assert.equal(T.asText(null), "");
});

test("kept pieces are found again by what they are, and nothing else is taken for one", () => {
  const story = { pieces: [
    { id: "a", kind: "story", text: "x" },
    { id: "b", kind: "note", rec: true, label: K.LABEL.original(new Date(2026, 11, 7)) },
    { id: "c", kind: "note", rec: true, label: K.LABEL.together(new Date(2026, 11, 7)) },
    { id: "d", kind: "document", rec: true }, { id: "e", kind: "photo" },
    { id: "f", kind: "note", label: "Your words as you first wrote them, before Tidy with AI (1 Jan 2026)" }] };
  const f = K.find(story);
  assert.equal(f.original.id, "b"); assert.equal(f.together.id, "c"); assert.deepEqual(f.pictures.map((p) => p.id), ["d", "e"]);
  assert.equal(K.LABEL.original(new Date(2026, 11, 7)), "Your words as you first wrote them, before Tidy with AI (7 Dec 2026)");
  assert.equal(K.LABEL.picture({ label: "Land register" }, "scan.JPG"), "Land register (scan)");
});

test("the page tidies, saves, and reopens the kept pieces: the original is remembered, a picture saved twice is updated, a failure never loses the words", () => {
  const p = src("story-page.js"), ai = src("story-ai.js");
  assert.match(ai, /undo = text\.value; told\(undo\)/, "Use this version hands the words as they were to the page");
  assert.match(ai, /setStory\(undo\); told\(null\)/, "Put my words back takes them off again");
  assert.match(p, /tidied: function \(v\) \{ if \(v == null\) toldStack\.pop\(\)/);
  assert.match(p, /var orig = toldStack\[0\] \? bare\(toldStack\[0\]\) : "";\s*if \(orig && orig !== bare\(t\)\)/, "the original is kept without the picture blocks the page added");
  assert.match(p, /x\.sid === id && has\(x\.pid\)\) \{ ST\.editPiece\(id, x\.pid, piece\)/, "a picture already saved is edited, not added again");
  assert.match(p, /togetherKept = res\.cf && !res\.cf\.unparsed/);
  assert.match(p, /return restoreKept\(st\)\.then\(function \(\) \{ saveLabel\(\); return true; \}\)/);
  assert.match(p, /\}\)\.then\(null, function \(\) \{ \/\* the words are open; the kept pieces could not be put back \*\/ \}\)/);
  assert.match(p, /window\.raStoryRead\.revive\(saved\)/, "the cards are drawn again from the saved doc, with no new try");
  assert.match(src("story-read.js"), /api\.revive = function/);
});
