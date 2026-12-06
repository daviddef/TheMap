/* A land-register page sent by a researcher, read by Claude, and what the Atlas made of it: "Radoicic lived in ditto (Stupovaca)", no answer to "is this
   German?", and a place called ditto on the map. The page is real (a Military Frontier land register); its reading below is the shape the reader returned. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f) => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js", f), "utf8"))(m); return m.exports; };
const DC = load("doc-clean.js");   /* also sets globalThis.raDocClean, which story-read.js picks up */
const R = load("story-read.js");
const table = JSON.parse(fs.readFileSync(path.join(here, "../public/doc-kinds.json"), "utf8"));
const providers = JSON.parse(fs.readFileSync(path.join(here, "../../data/providers.json"), "utf8")).providers;

const reading = () => ({
  doc_type: "Land register / parcel protocol page (German-language Austrian cadastral ledger, columns for owners of parcels)",
  what_it_is: "This is a page from a land register or parcel protocol. The German-language form and the column \"Grenz\" suggest an office in the Military Frontier.",
  date_on_document: "",
  places_named: ["Stupovaca", "ditto"],
  persons: [
    { name_as_written: "Raosavljevic", role: "owner", details: { residence: "Stupovaca", occupation: "Grenzer", other: "House No. 58; parcel 2001 (struck through)" } },
    { name_as_written: "Tulekovic", role: "owner", details: { residence: "ditto (Stupovaca)", occupation: "ditto", other: "House No. 55" } },
    { name_as_written: "Radoicic", role: "owner", details: { residence: "ditto", occupation: "\"", other: "House No. 66; parcel 2006 (struck through); sheet ditto (XVI)" } },
  ],
  fields: [{ label: "Wohnort", value: "ditto (Stupovaca)" }],
  marks: ["parcel numbers 2001, 2002 and 2006 are struck through"],
  not_legible: ["the bottom row is cut off"],
});

test("a ditto mark is the value above it, not a place called ditto", () => {
  const d = DC.resolveDitto(reading());
  assert.deepEqual(d.persons.map((p) => p.details.residence), ["Stupovaca", "Stupovaca", "Stupovaca"]);
  assert.deepEqual(d.persons.map((p) => p.details.occupation), ["Grenzer", "Grenzer", "Grenzer"], "a quotation mark, the word, and the word with its meaning all resolve");
  assert.equal(d.persons[2].details.other, "House No. 66; parcel 2006 (struck through); sheet XVI", "a ditto inside a longer line keeps what it stood for");
  assert.deepEqual(d.places_named, ["Stupovaca"]);
  assert.ok(!JSON.stringify(d).match(/ditto/i), "no ditto is left anywhere in what is drawn");
});

test("a ditto cell that says what it stands for, as the live reading did (\"ditto, i.e. Stupovača\", \"ditto, Grenzer\")", () => {
  const d = DC.resolveDitto({ places_named: ["Stupovača", "ditto"], persons: [
    { name_as_written: "Raosavljevic", details: { residence: "Stupovača", occupation: "Stand: Grenzer" } },
    { name_as_written: "Tulekovic", details: { residence: "ditto, i.e. Stupovača", occupation: "ditto, Grenzer", other: "lives ditto, i.e. Stupovača" } },
    { name_as_written: "Bojanac", details: { residence: "ditto", occupation: "ditto, Grenzer" } },
  ] });
  assert.deepEqual(d.persons.map((p) => p.details.residence), ["Stupovača", "Stupovača", "Stupovača"]);
  assert.deepEqual(d.persons.map((p) => p.details.occupation), ["Stand: Grenzer", "Grenzer", "Grenzer"]);
  assert.ok(!JSON.stringify(d).match(/ditto/i));
  const t = R.docText({ persons: [{ name_as_written: "Tulekovic", details: { residence: "ditto, i.e. Stupovača" } }] }, ["Tulekovic"]);
  assert.match(t.sentences.join(" "), /lived in Stupovača/);
});

test("a ditto with nothing above it resolves to nothing, never to the word", () => {
  const d = DC.resolveDitto({ persons: [{ name_as_written: "X", details: { residence: "ditto" } }] });
  assert.equal(d.persons[0].details.residence, "");
});

test("the language is what the reader said, or what the page prints, or nothing", () => {
  assert.equal(DC.languageOf(reading()), "German");
  assert.equal(DC.languageOf({ doc_type: "Birth entry", fields: [{ label: "Eigenthümer", value: "x" }] }), "German", "printed German words, when the reading does not say");
  assert.equal(DC.languageOf({ doc_type: "A page", what_it_is: "Handwriting." }), "", "no claim when nothing says");
  assert.equal(DC.languageOf({ what_it_is: "Written in Latin, as church registers were." }), "Latin");
});

test("the page's kind and era come from the table, and a page of another kind gets neither", () => {
  const d = reading();
  assert.deepEqual(DC.kindsFor(d, table).map((k) => k.id), ["land-register"]);
  assert.deepEqual(DC.erasFor(d, table).map((k) => k.id), ["military-frontier"]);
  const ship = { doc_type: "Passenger list", what_it_is: "A ship's list of passengers.", persons: [{ name_as_written: "A B", role: "passenger", details: {} }] };
  assert.deepEqual(DC.kindsFor(ship, table), []);
  assert.deepEqual(DC.erasFor(ship, table), []);
});

test("every row in doc-kinds.json says where it comes from, and every archive it names is one the Atlas lists", () => {
  for (const k of table.kinds) { assert.ok(k.what && k.title && k.id); for (const l of k.look) assert.ok(l.text && l.basis, k.id + ": a line with no basis"); }
  for (const e of table.eras) {
    assert.ok(e.basis && e.text && typeof e.before === "number", e.id);
    for (const w of e.where || []) {
      const p = providers.find((x) => x.id === w.provider);
      assert.ok(p, w.provider + " is not in data/providers.json");
      assert.equal(w.name, p.name, w.provider + ": the name is the Atlas's");
      assert.equal(w.url, p.url, w.provider + ": the link is the Atlas's");
      assert.ok(w.why && w.why.length > 20);
    }
    new RegExp(e.match, "i");
  }
  for (const k of table.kinds) new RegExp(k.match, "i");
});

test("the story gets the sentence about the person it is about, with the village and without the word ditto", () => {
  const r = R.docText(reading(), ["Radojcic"]);
  assert.equal(r.found, true, "Radoicic is the story's Radojcic (one letter apart in the first five)");
  assert.deepEqual(r.sentences, ["Radoicic lived in Stupovaca."]);
  assert.equal(r.lang, "German");
  assert.equal(r.dated, false);
  const mine = r.rows.filter((x) => x.mine);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].given, false, "the page gives the surname only: it cannot say this is Peter");
  assert.match(mine[0].line, /House No\. 66/);
  assert.match(r.marks[0], /struck through/);
  assert.ok(!JSON.stringify(r).match(/ditto/i));
});

test("the card is built from text only, and the pictures and the words reach the story page from the map page", () => {
  const read = fs.readFileSync(path.join(here, "../public/js/story-read.js"), "utf8");
  assert.ok(!/innerHTML|insertAdjacentHTML/.test(read), "nothing from the reader is put in as markup");
  const ui = fs.readFileSync(path.join(here, "../public/js/unified-search.js"), "utf8");
  assert.match(ui, /var snap = \[\]\.slice\.call\(fl \|\| \[\]\)/, "the search box copies the file list before anything async can empty it");
  const dr = fs.readFileSync(path.join(here, "../public/js/story-drawer.js"), "utf8");
  assert.match(dr, /addFiles: function \(fl\) \{ var snap = \[\]\.slice\.call\(fl \|\| \[\]\)/);
  assert.match(dr, /pictures: function \(\) \{ return files; \}/);
  assert.match(dr, /put\("handoff\/" \+ i/, "the map page leaves each picture in the picture store");
  const sp = fs.readFileSync(path.join(here, "../public/js/story-page.js"), "utf8");
  assert.match(sp, /function restorePics/);
  assert.match(sp, /raStoryPics\.get\(m\.k\)/, "the story page takes them out again");
});
