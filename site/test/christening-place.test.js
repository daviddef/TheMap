/* A christening place is not a birthplace (converter), and the Compass prints no end year the file does not record. Invented people only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const M = await import(path.join(here, "../public/tree-canvas/compass-model.js"));
const read = f => fs.readFileSync(path.join(here, f), "utf8");

const R = "../public/roots/js/";
const { parseGedcom } = await import(R + "gedcom.js");
const { readPeople, prepare, buildTree } = await import(R + "model.js");

function build(lines) {
  const { people: P } = readPeople(parseGedcom(new TextEncoder().encode(["0 HEAD", "1 CHAR UTF-8", ...lines, "0 TRLR"].join("\n") + "\n")));
  const { est, dest } = prepare(P), { tree } = buildTree(P, raw => (raw === "Nowhere" ? null : { name: raw }), est, dest, { living: "show" });
  return Object.fromEntries(tree.people.map(p => [p.id, p]));
}
const indi = (id, ...rest) => [`0 @${id}@ INDI`, `1 NAME ${id} /Kestrel/`, ...rest];

test("the reader: a christening or baptism place is flagged, a birth place is not, and only a christened person's own place carries the flag", () => {
  const t = build([
    ...indi("CHR", "1 CHR", "2 DATE 1850", "2 PLAC Senj", "1 DEAT", "2 DATE 1912"),
    ...indi("BAPM", "1 BIRT", "2 DATE 3 MAY 1852", "1 BAPM", "2 DATE 1852", "2 PLAC Pula", "1 DEAT", "2 DATE 1920", "1 FAMS @F1@"),
    ...indi("BIRT", "1 BIRT", "2 DATE 1854", "2 PLAC Rijeka", "1 CHR", "2 DATE 1854", "2 PLAC Zadar", "1 DEAT", "2 DATE 1921"),
    ...indi("CHILD", "1 BIRT", "2 DATE 1878", "1 DEAT", "2 DATE 1940", "1 FAMC @F1@"),
    ...indi("LOST", "1 BIRT", "2 DATE 1880", "1 CHR", "2 DATE 1880", "2 PLAC Nowhere", "1 DEAT", "2 DATE 1950", "1 FAMC @F1@"),
    "0 @F1@ FAM", "1 WIFE @BAPM@", "1 CHIL @CHILD@", "1 CHIL @LOST@",
  ]);
  const flags = id => [t[id].bp, !!t[id].bpe, !!t[id].bpc];
  assert.deepEqual(flags("CHR"), ["Senj", true, true]);
  assert.deepEqual(flags("BAPM"), ["Pula", true, true]);
  assert.deepEqual(flags("BIRT"), ["Rijeka", false, false]);
  assert.deepEqual(flags("CHILD"), ["Pula", true, false]);   // borrowed from a parent's christening place: a relative's place, not their own christening
  assert.deepEqual(flags("LOST"), ["Pula", true, false]);    // their own christening place is not on the map: what is drawn is a relative's
});

test("a person who is not drawn keeps the mark on a christening place", () => {
  const { people: P } = readPeople(parseGedcom(new TextEncoder().encode(["0 HEAD", "1 CHAR UTF-8", ...indi("U", "1 CHR", "2 DATE 1850", "2 PLAC Nowhere", "1 DEAT", "2 DATE 1912"), "0 TRLR"].join("\n") + "\n")));
  const { est, dest } = prepare(P), { tree } = buildTree(P, () => null, est, dest, { living: "show" });
  assert.deepEqual([tree.undrawn[0].place, tree.undrawn[0].bpc], ["Nowhere", true]);
});

const person = (o) => ({ by: 1850, dy: 1912, dye: false, dya: false, dk: null, ...o });

test("a stay's end year is printed only where the file records it", () => {
  const stay = { a: 1850, b: 1904, k: "Senj" };
  assert.equal(M.stayWhen(person(), stay, false), "from 1850");                       // the end was the year before the next arrival
  assert.equal(M.stayWhen(person(), { a: 1905, b: 1912, k: "Pula" }, true), "from 1905");   // a recorded death year, but no place of death there
  assert.equal(M.stayWhen(person({ dk: "Pula" }), { a: 1905, b: 1912, k: "Pula" }, true), "1905–1912");
  assert.equal(M.stayWhen(person({ dk: "Pula", dya: true }), { a: 1905, b: 1912, k: "Pula" }, true), "1905–c. 1912");
  assert.equal(M.stayWhen(person({ dk: "Pula", dya: true }), { a: 1912, b: 1912, k: "Pula" }, true), "c. 1912");
  assert.equal(M.stayWhen(person({ dk: "Pula", dye: true }), { a: 1905, b: 1912, k: "Pula" }, true), "from 1905");   // a placeholder death year
  assert.equal(M.stayWhen(person(), { a: 1880, b: 1880, k: "Zadar" }, true), "1880");
  assert.match(read("../public/tree-canvas/compass-view.js"), /M\.stayWhen\(p, s, last\)/);
});

test("the Compass says born only at a recorded birthplace: a christening place says christened, a borrowed one says neither", () => {
  const place = n => ({ name: n, lat: 45, lon: 14 + n.length / 10 });
  const row = (id, extra) => ({ id, given: id, sur: "Kestrel", by: 1850, dy: 1912, ...extra });
  const ix = M.buildIndex([{ key: "file", name: "Invented", tree: { places: ["Senj", "Pula"].map(place), people: [
    row("born", { bp: "Senj" }), row("chr", { bp: "Senj", bpe: true, bpc: true }), row("borrowed", { bp: "Senj", bpe: true })] }, atlas: { places: ["Senj", "Pula"].map(n => ({ n, ...place(n) })) } }], { now: 2026 });
  const [born, chr, borrowed] = ix.persons, note = p => M.stayNote(p, p.stays[0], 0, false);
  assert.deepEqual([note(born), note(chr), note(borrowed)], ["born", "christened", ""]);
  assert.deepEqual([born, chr, borrowed].map(p => M.bornHere(p, p.stays[0].k)), [true, false, false]);
  assert.match(read("../public/tree-canvas/compass-view.js"), /M\.stayNote\(p, s, i, last\)/);
});

test("a Not drawn yet panel builds a records link only for a place the map holds", () => {
  assert.match(read("../../scripts/roots/tree-views.template.html"), /u\.place&&PL\[u\.place\]&&by!=null\)\{const lk=recLink/);
});

test("both viewers and the publishing page word a christening place as one", () => {
  const views = read("../../scripts/roots/tree-views.template.html"), lines = read("../../scripts/roots/painted-lines.ext.html");
  assert.match(views, /bpc:!!r\.bpc/);
  assert.match(views, /Christened or baptised · birthplace not recorded/);
  assert.match(lines, /christened here, birthplace not recorded/);
  assert.match(read("../src/pages/tree-canvas/publish.astro"), /<code>bpc<\/code>/);
});

/* the view code inside the two templates runs in a browser only, so a broken quote would pass every other test: parse each script */
test("every script in the tree view templates parses", () => {
  for (const f of ["tree-views.template.html", "tree-canvas.template.html"]) {
    const scripts = [...read("../../scripts/roots/" + f).matchAll(/<script(?![^>]*(?:application|module|src=))[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(x => x.trim());
    assert.ok(scripts.length, f);
    scripts.forEach((x, i) => assert.doesNotThrow(() => new vm.Script(x), f + " script " + (i + 1)));
  }
});
