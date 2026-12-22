/* A holder's collections are not FamilySearch's.

   collections-full.json is FamilySearch's catalogue with every holder's coverage
   claims appended to it (scripts/build.py); the country, region and coverage
   pages headed the whole list «FamilySearch collections», with FamilySearch's
   note about a free account, and printed «0 records» for holders that state no
   count. The rule these tests hold: a row without a provider is FamilySearch's, a
   row with one is that holder's, named from providers.json, and a zero count is
   never printed. They read the source data (data/), so they need no build. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isFamilySearch, holderName, byHolder, recordsText } from "../src/lib/holders.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const fsRows = read("data/collections.json").collections;
const claimFiles = fs.readdirSync(path.join(ROOT, "data")).filter((f) => /^coverage-claims.*\.json$/.test(f));
const claims = claimFiles.flatMap((f) => (read("data/" + f).collections || []));
const PROV = Object.fromEntries(read("data/providers.json").providers.map((p) => [p.id, p]));

test("FamilySearch's own rows carry no provider; every holder's claim carries one", () => {
  assert.ok(fsRows.length > 1000 && claims.length > 100, "the source data is there");
  assert.ok(fsRows.every(isFamilySearch), "a FamilySearch row is recognised");
  assert.ok(claims.every((c) => !isFamilySearch(c)), "a claim row is not FamilySearch's: " + claims.filter(isFamilySearch).map((c) => c.id).slice(0, 3));
});

test("every holder that has claims is named from the providers list, never by its id", () => {
  const ids = [...new Set(claims.map((c) => c.provider))];
  const unnamed = ids.filter((id) => !PROV[id]);
  assert.deepEqual(unnamed, [], "providers.json lacks: " + unnamed.join(", "));
  for (const c of claims) assert.equal(holderName(c, PROV), PROV[c.provider].name);
});

test("Denmark: Rigsarkivet's parish rows are grouped under Rigsarkivet, not counted as FamilySearch's", () => {
  const dk = [...fsRows, ...claims].filter((c) => (c.countries || []).includes("DK"));
  const others = byHolder(dk.filter((c) => !isFamilySearch(c)), PROV);
  const rig = others.find((g) => g.id === "sa-dk");
  assert.ok(rig && rig.rows.length >= 100, "Rigsarkivet's rows form a group of their own");
  assert.ok(/rigsarkiv|danish|denmark|statens/i.test(rig.name), "named for itself: " + rig.name);
  assert.ok(dk.filter(isFamilySearch).every((c) => !c.provider), "and none of them is in the FamilySearch list");
});

test("groups come out by holder name, rows by title (not by size)", () => {
  const g = byHolder([{ provider: "b", title: "Z", records: 9 }, { provider: "a", title: "B" }, { provider: "a", title: "A", records: 5 }],
                     { a: { name: "Alpha" }, b: { name: "Beta" } });
  assert.deepEqual(g.map((x) => x.name), ["Alpha", "Beta"]);
  assert.deepEqual(g[0].rows.map((r) => r.title), ["A", "B"]);
});

test("a holder with no stated count prints no count; a count prints with its separators", () => {
  assert.equal(recordsText(0), "");
  assert.equal(recordsText(undefined), "");
  assert.equal(recordsText(2799411), "2,799,411 records");
});

test("the pages use the split: no page counts all rows as FamilySearch's", () => {
  const src = (f) => fs.readFileSync(path.join(ROOT, "site/src/pages", f), "utf8");
  for (const f of ["country/[cc].astro", "region/[id].astro", "coverage.astro"]) {
    assert.match(src(f), /isFamilySearch/, f + " separates FamilySearch's rows from other holders'");
    assert.doesNotMatch(src(f), /\(c\.records \|\| 0\)\.toLocaleString\(\)\} records/, f + " prints «0 records»");
  }
});
