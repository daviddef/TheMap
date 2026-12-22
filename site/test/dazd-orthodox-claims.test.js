/* The Zadar State Archives' Orthodox registers, as the archive's own inventory states them.

   data/coverage-claims-dazd-orthodox.json is made by scripts/harvest-dazd-orthodox.py from
   «Analitički inventar matičnih knjiga, HR-DAZD-378» (2006). The rules these tests hold are
   the ones the harvester's docstring makes: only a heading the archive itself marks
   «pravoslavni» is called Orthodox; a book that merely notes Cyrillic script is said to
   note Cyrillic, and nothing more; and a parish with neither mark gets no claim, however
   likely it looks. They read the data file, so they need no build. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const d = JSON.parse(fs.readFileSync(path.join(ROOT, "data/coverage-claims-dazd-orthodox.json"), "utf8"));
const rows = d.collections;
const PROV = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, "data/providers.json"), "utf8")).providers.map((p) => [p.id, p]));
const by = (short) => rows.filter((r) => r.places[0].short === short);

test("the file has the shape build.py reads, and states its licence and its source", () => {
  assert.ok(d.source && d.licence && d.harvested && d.endpoint);
  assert.ok(rows.length >= 20);
  const ids = new Set();
  for (const c of rows) {
    for (const k of ["id", "provider", "title", "url", "from", "to", "records", "images", "kind", "countries", "filedUnder", "crosses", "places"]) assert.ok(k in c, `${c.id}: ${k}`);
    assert.ok(!ids.has(c.id), `duplicate id ${c.id}`);
    ids.add(c.id);
    assert.equal(c.provider, "dazd");
    assert.ok(PROV[c.provider], "the holder is a catalogue row");
    assert.deepEqual(c.countries, ["HR"]);
    assert.equal(c.records, 0, "the inventory counts leaves, not records");
    assert.ok(c.from >= 1500 && c.to <= 1960 && c.from <= c.to, `${c.id} years ${c.from}-${c.to}`);
    assert.equal(c.places.length, 1);
  }
});

test("Orthodox is said only where the inventory heading says it; Cyrillic is never promoted to Orthodox", () => {
  for (const c of rows) {
    const said = /labelled Orthodox/.test(c.title);
    assert.equal(said, c.confession === "Orthodox", `${c.id}: title and confession agree`);
    if (!c.confession) {
      assert.ok(c.cyrillicNoted, `${c.id}: a claim with no Orthodox label must rest on Cyrillic script`);
      assert.ok(!/orthodox/i.test(c.title.replace(/^.*?inventory: /, "")), c.id);
      assert.match(c.title, /Cyrillic script noted/);
    }
  }
  const labelled = rows.filter((c) => c.confession === "Orthodox").map((c) => c.places[0].short).sort();
  for (const want of ["Benkovac", "Skradin", "Vrlika", "Drniš"]) assert.ok(labelled.includes(want), `${want} is labelled Orthodox in the inventory`);
});

test("Obrovac: books 683-687, 1835-1868, noted as Cyrillic and NOT called Orthodox here", () => {
  const [o] = by("Obrovac");
  assert.ok(o, "Obrovac has a claim");
  assert.deepEqual(o.inventoryNumbers, [683, 684, 685, 686, 687]);
  assert.equal(o.from, 1835);
  assert.equal(o.to, 1868);
  assert.deepEqual([...o.bookTypes].sort(), ["births", "deaths", "marriages"]);
  assert.equal(o.confession, null, "the inventory never uses the word for Obrovac");
  assert.equal(o.cyrillicNoted, true);
});

test("Kruševo gets no claim: its books are not marked Orthodox or Cyrillic in the inventory", () => {
  assert.equal(by("Kruševo").length, 0);
});

test("place names are real names, not spaced letters or fragments", () => {
  for (const c of rows) {
    const n = c.places[0].short;
    assert.ok(!/(^|\s)\S(\s\S){2,}/.test(n), `${c.id}: spaced letters in «${n}»`);
    assert.ok(/^[A-ZŠĐČĆŽ]/.test(n), `${c.id}: «${n}» starts with a capital`);
    assert.ok(!/[!#"]/.test(n), `${c.id}: undecoded character in «${n}»`);
  }
  assert.ok(by("Gdinj i Bogomolje").length && by("Glavina Donja").length && by("Kula Atlagić").length);
});
