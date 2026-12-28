/* Roadmap 1.8 (28 Dec 2026): one licence, said the same way in the notice file, the data page, the structured data and the citation file. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("the LICENSE notice names CC BY 4.0, the credit line, and what it does not cover", () => {
  const t = read("../LICENSE");
  assert.match(t, /CC BY 4\.0/);
  assert.match(t, /Record Atlas, recordatlas\.org/);
  assert.match(t, /keeps the licence of its source/);
  assert.match(t, /The code in this repository has no licence declared yet/);
});

test("the home page's Dataset declares the licence, a version and dateModified", () => {
  const s = read("src/pages/index.astro");
  assert.match(s, /license: "https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"/);
  assert.match(s, /version: stamp, dateModified: stamp/);
});

test("the data page lists CC BY 4.0 first among the licences, and the how-its-kept page agrees", () => {
  const d = read("src/pages/data.astro");
  assert.ok(d.indexOf("<b>CC BY 4.0</b>") > 0 && d.indexOf("<b>CC BY 4.0</b>") < d.indexOf("<b>ODbL 1.0"), "CC BY 4.0 comes first");
  assert.match(read("src/pages/how-its-kept.astro"), /CC BY 4\.0/);
  assert.match(read("../CITATION.cff"), /license: CC-BY-4\.0/);
});
