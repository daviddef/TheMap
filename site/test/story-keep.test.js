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

test("a story is sent as one file: its words, kept pieces and pictures, without the sender's family line, and opens as a story of its own", () => {
  const story = { name: "Peter's story", line: "radojcic", born: 1905, pick: { x: "y" }, pieces: [
    { id: "a", kind: "story", label: "The family story", text: "Peter was from Stupovaca.", added: "2026-12-07" },
    { id: "b", kind: "document", rec: true, label: "Land register (scan)", text: "t", data: '{"label":"Land register"}', added: "2026-12-07" }] };
  const file = K.packStory(story, [{ pid: "b", type: "image/jpeg", data: "QUJD" }]);
  assert.equal(file.kind, "record-atlas-story"); assert.equal(file.story.line, undefined, "the sender's family line stays behind"); assert.equal(file.story.pick, undefined);
  assert.match(file.note, /drop this file on the story box/); assert.match(file.note, /drafts to check/);
  const got = K.unpackStory(JSON.parse(JSON.stringify(file)));
  assert.equal(got.name, "Peter's story"); assert.equal(got.born, 1905); assert.equal(got.pieces.length, 2); assert.equal(got.pieces[1].rec, true); assert.equal(got.pieces[1].data, '{"label":"Land register"}');
  assert.deepEqual(got.pictures, [{ pid: "b", type: "image/jpeg", data: "QUJD" }]);
  assert.equal(K.fileName("Peter Radojcic's story"), "record-atlas-story-peter-radojcic-s-story.json"); assert.equal(K.fileName(""), "record-atlas-story-story.json");
});

test("a story file from anyone is checked: wrong kind refused, markup stays text, a picture that is not a plain image or belongs to no piece is dropped, sizes are cut", () => {
  assert.equal(K.unpackStory(null), null); assert.equal(K.unpackStory({}), null); assert.equal(K.unpackStory({ kind: "record-atlas-story", story: { pieces: [] } }), null);
  assert.equal(K.unpackStory({ kind: "other", story: { pieces: [{ id: "a", kind: "story", text: "x" }] } }), null);
  const o = { kind: "record-atlas-story", story: { name: "<b>x</b>", born: 99999, pieces: [{ id: "a", kind: "weird", text: "<img src=x onerror=alert(1)>" }, { id: "a", kind: "story", text: "dup" }, { id: "b", kind: "photo", text: "y".repeat(9000), data: "z".repeat(40000) }] },
    pictures: [{ pid: "b", type: "image/svg+xml", data: "AAAA" }, { pid: "zzz", type: "image/jpeg", data: "AAAA" }, { pid: "b", type: "image/jpeg", data: "AA AA<" }, { pid: "b", type: "image/png", data: "AAAA" }] };
  const g = K.unpackStory(o);
  assert.equal(g.pieces.length, 2, "a repeated piece id is dropped"); assert.equal(g.pieces[0].kind, "note", "an unknown kind becomes a note");
  assert.equal(g.pieces[0].text, "<img src=x onerror=alert(1)>", "kept as the text it is; the page only ever puts it in as text");
  assert.ok(g.pieces[1].text.length <= 6000); assert.ok(g.pieces[1].data.length <= K.DATA_MAX);
  assert.equal(g.born, null); assert.deepEqual(g.pictures.map((p) => p.type), ["image/png"]);
});

test("the page sends the file (saving first, the share sheet where there is one) and opens one dropped on the story box", () => {
  const p = src("story-page.js"), page = fs.readFileSync(path.join(here, "../src/pages/read.astro"), "utf8");
  assert.match(page, /id="sp-send-btn"[^>]*>Send everything as a file/); assert.match(page, /accept="image\/jpeg,image\/png,image\/webp,application\/json,\.json"/);
  assert.match(p, /save\(false\)\.then\(function \(\) \{\s*var ST = window\.raStories, KP = window\.raStoryKeep/, "the story is saved first, so the file is what is saved");
  assert.match(p, /navigator\.canShare && navigator\.canShare\(\{ files: \[file\] \}\)/);
  assert.match(p, /a\.download = name/, "where there is no share sheet the file is downloaded");
  assert.match(p, /if \(js\.length\) \{ importStoryFile\(js\[0\]\); return; \}/);
  assert.match(p, /line: "", created: now/, "an opened story belongs to no one's family line but its new owner's");
  assert.match(p, /ST\.mergeIn\(\{ stories:/); assert.match(p, /location\.assign\(location\.pathname \+ "\?story="/);
  assert.equal(/innerHTML/.test(p.slice(p.indexOf("function importStoryFile"), p.indexOf("function importStoryFile") + 2500)), false);
});
