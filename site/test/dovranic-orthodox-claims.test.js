/* The Orthodox parishes of Šibenik-Knin County, as Dovranić's 2002 list of register books states them.

   data/coverage-claims-dovranic-orthodox.json is made by scripts/harvest-dovranic-orthodox.py from
   the part of «Popis matičnih knjiga s područja Šibensko-kninske županije» (Arhivski vjesnik 45,
   2002) headed «Pravoslavne župe». The rules these tests hold are the ones the harvester's docstring
   makes: a book placed in a registry office is not claimed for an archive; a «parice» line (a
   duplicate transcript) is not a book; a year range that runs backwards or past 1948 is not used;
   and a parish an archive's own inventory already calls Orthodox is not claimed twice by the same
   holder. They read the data files, so they need no build. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const d = read("coverage-claims-dovranic-orthodox.json");
const rows = d.collections;
const PROV = Object.fromEntries(read("providers.json").providers.map((p) => [p.id, p]));

test("the file has the shape build.py reads, and states its licence and its source", () => {
  assert.ok(d.source && d.licence && d.harvested && d.endpoint);
  assert.match(d.endpoint, /^https:\/\/hrcak\.srce\.hr\//);
  assert.ok(rows.length >= 15);
  assert.equal(d.counts.claims, rows.length);
  const ids = new Set();
  for (const c of rows) {
    for (const k of ["id", "provider", "title", "url", "from", "to", "records", "images", "kind", "countries", "filedUnder", "crosses", "places"]) assert.ok(k in c, `${c.id}: ${k}`);
    assert.ok(!ids.has(c.id), `duplicate id ${c.id}`);
    ids.add(c.id);
    assert.ok(PROV[c.provider], `${c.id}: the holder is a catalogue row`);
    assert.deepEqual(c.countries, ["HR"]);
    assert.equal(c.records, 0, "the list gives years, not record counts");
    assert.equal(c.confession, "Orthodox");
    assert.ok(c.from >= 1700 && c.to <= 1948 && c.from <= c.to, `${c.id} years ${c.from}-${c.to}`);
    assert.equal(c.places.length, 1);
  }
});

test("only the two archives the article names as holders are used, never a registry office", () => {
  const provs = new Set(rows.map((c) => c.provider));
  for (const p of provs) assert.ok(["dazd", "dasi"].includes(p), `unexpected holder ${p}`);
  assert.ok(d.counts.leftOut.registryOffice > 100, "the many registry-office (MU) books are counted as left out");
  for (const c of rows) assert.ok(!/matični ured|registry office/i.test(c.title), c.id);
});

test("nothing is claimed twice by a holder that already calls the parish Orthodox", () => {
  const seen = new Set();
  for (const f of fs.readdirSync(path.join(ROOT, "data")).filter((n) => /^coverage-claims-.*\.json$/.test(n) && n !== "coverage-claims-dovranic-orthodox.json")) {
    for (const c of read(f).collections || []) {
      if (c.confession === "Orthodox") for (const p of c.places || []) seen.add(`${c.provider}|${p.name}`);
    }
  }
  for (const c of rows) assert.ok(!seen.has(`${c.provider}|${c.places[0].name}`), `${c.places[0].name} (${c.provider}) is already claimed as Orthodox`);
});

test("read-through: a heading with brackets is read, duplicates are not books, the scan's marks are not guessed", () => {
  const by = (n) => rows.filter((c) => c.places[0].name === n);
  // «13. KNINSKO POLJE (VRPOLJE, KOVAČIĆ)» and «26. MARKOVAC (ORLIĆ, RIĐANE)» carry brackets in the heading
  assert.equal(by("Kninsko Polje").length, 1);
  assert.equal(by("Markovac").length, 1);
  // «KJSTANJE» in the scan is Kistanje
  assert.equal(by("Kistanje").length, 1);
  assert.equal(by("Kjstanje").length, 0);
  // Kanjane has only «parice» (duplicate transcripts) and a registry-office book: no book of its own to claim
  assert.equal(by("Kanjane").length, 0);
  // Golubić's books are all in a registry office or at another place's holder, so no claim for it either
  assert.equal(by("Golubić").length, 0);
});
