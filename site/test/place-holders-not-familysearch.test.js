/* A place's list of collections names its holder.

   scripts/build.py puts every collection that reaches a place into the place's detail file (`fs`), and it used to drop the row's `provider`: the place page headed
   Rigsarkivet's parish registers «FamilySearch collections», with FamilySearch's note about a free account, and printed «0 records» for a holder that states no
   count (the country, region and coverage pages were mended in the same way: holders-not-familysearch.test.js). The rules held here: the build keeps the holder
   (`p`) on a row that has one and never on FamilySearch's, counts FamilySearch's rows alone in `nfs`, lists another holder's rows only where they reach the place,
   and the page and the map card read them through lib/holders.js. Source text and invented rows: no build is needed. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { byHolder, recordsText } from "../src/lib/holders.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const src = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const build = src("scripts/build.py"), page = src("site/src/pages/place/[id].astro"), map = src("site/src/components/RecordMap.astro");

test("the build keeps the holder on a place's collection row, and counts FamilySearch's alone", () => {
  assert.match(build, /if c\.get\("provider"\):\s*\n\s*r\["p"\] = c\["provider"\]/, "a row with a provider carries it as p");
  assert.match(build, /_own = \[h for h in hits if not h\[3\]\.get\("provider"\)\]/);
  assert.match(build, /detail\["nfs"\] = len\(_own\)/, "nfs is FamilySearch's own rows");
  assert.match(build, /detail\["noth"\] = len\(_oth\)/, "the others are counted apart");
  assert.match(build, /for rank, _, _, c, where, dist in _oth if rank <= 2\]/, "another holder's rows are listed only where they reach the place");
});

test("the place page lists FamilySearch's rows under FamilySearch and the rest by holder, with no zero counts", () => {
  assert.match(page, /const fs = \(det\.fs \|\| \[\]\)\.filter\(\(c\) => !c\.p\);/);
  assert.match(page, /byHolder\(\(det\.fs \|\| \[\]\)\.filter\(\(c\) => c\.p\)/);
  assert.match(page, /collections\? held elsewhere that reach here|"collections"\} held elsewhere that reach here/);
  assert.doesNotMatch(page, /c\.n\.toLocaleString\(\)\} records/, "the unconditional «N records» is gone");
  assert.match(page, /recordsText\(c\.n\)/);
  /* the free-account note stays in FamilySearch's section only */
  const own = page.slice(page.indexOf("FamilySearch collections that reach here"), page.indexOf("held elsewhere that reach here"));
  assert.match(own, /free account/);
  const others = page.slice(page.indexOf("held elsewhere that reach here"), page.indexOf("See who held"));
  assert.doesNotMatch(others, /free account/);
});

test("the map card's FamilySearch column leaves other holders' rows out", () => {
  assert.match(map, /var ownFs = \(d\.fs \|\| \[\]\)\.filter\(function \(c\) \{ return !c\.p; \}\);/);
  assert.match(map, /var fsRows = d\.nfs \? \(near\.length \? near : ownFs\)\.slice\(0, 12\) : \[\];/);
});

test("invented rows: a place under two holders is split, grouped by holder name, with a count only where one is stated", () => {
  const PROV = { "sa-xx": { id: "sa-xx", name: "State Archive of Nowhere", url: "https://archive.example/" } };
  const det = [
    { t: "Parish registers, Nowhere", p: "sa-xx", url: "https://archive.example/a", n: 0, rank: 1 },
    { t: "Church books 1800-1850", p: "sa-xx", url: "https://archive.example/b", n: 1200, rank: 0 },
    { t: "Nowhere, Church Records", url: "https://fs.example/c", n: 5000, rank: 1 },
    { t: "Held by a site not in the list", p: "gone-id", h: "Some Open Archive", url: "https://open.example/d", n: 0, rank: 2 },
  ];
  const own = det.filter((c) => !c.p), rest = byHolder(det.filter((c) => c.p).map((c) => ({ provider: c.p, holder: c.h, title: c.t, url: c.url, records: c.n })), PROV);
  assert.equal(own.length, 1);
  assert.deepEqual(rest.map((g) => g.name), ["Some Open Archive", "State Archive of Nowhere"]);
  assert.deepEqual(rest[1].rows.map((c) => c.title), ["Church books 1800-1850", "Parish registers, Nowhere"]);
  assert.equal(recordsText(rest[1].rows[1].records), "", "no zero is printed for a holder that states no count");
  assert.equal(recordsText(rest[1].rows[0].records), "1,200 records");
});
