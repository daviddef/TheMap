/* The long explanations live once, on /how-to-search/, and each place page keeps a line and a link to its section. Two ways that can rot:
 * a link to a section that is not there, and a warning dropped while the text around it was being shortened. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const guide = src("pages/how-to-search.astro");
const FROM = ["pages/place/[id].astro", "components/WhereToBegin.astro", "components/Neighbourhood.astro"];

test("every link from a place page to the guide points at a section the guide has", () => {
  const ids = new Set([...guide.matchAll(/<section id="([a-z-]+)"/g)].map((m) => m[1]));
  let n = 0;
  for (const f of FROM) {
    const s = src(f);
    for (const m of s.matchAll(/how\("([a-z-]+)"\)|\/how-to-search\/#([a-z-]+)"/g)) {
      const id = m[1] || m[2];
      assert.ok(ids.has(id), `${f} links to #${id}, which the guide does not have`);
      n++;
    }
  }
  assert.ok(n >= 12, `only ${n} links found`);
});

test("the guide's list of sections and its sections agree", () => {
  const listed = [...guide.slice(guide.indexOf("const SECTIONS"), guide.indexOf("];", guide.indexOf("const SECTIONS"))).matchAll(/\["([a-z-]+)",/g)].map((m) => m[1]);
  const there = [...guide.matchAll(/<section id="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(there, listed);
});

test("the warnings stay on the place page itself", () => {
  const page = src("pages/place/[id].astro"), wtb = src("components/WhereToBegin.astro"), nbh = src("components/Neighbourhood.astro");
  for (const w of ["Nobody here has opened any of them.", "rests on sample pages", "No registers have been walked here.", "Not catalogued as covering this ground.",
    "short list means thin data", "not record collections", "restricted", "Filed under a country that no longer holds it."])
    assert.ok(page.includes(w), `the place page lacks "${w}"`);
  assert.match(wtb, /not proof the record is missing/);
  assert.match(nbh, /before concluding a record does not exist/);
  assert.match(nbh, /not proof that no registers exist/);
});

test("the guide is a written page in the footer and the sitemap, with no ad", () => {
  assert.match(src("lib/nav.js"), /\["\/how-to-search\/", "How to search"\]/);
  assert.match(src("pages/sitemap-index.xml.js"), /\["how-to-search\/", "[0-9.]+"\]/);
  assert.ok(!/<Base\s+noindex\b/.test(guide));
  assert.ok(!/adsbygoogle|adslot/.test(guide));
});

test("who runs this is written once, and the footer leads to it", () => {
  const start = src("pages/start.astro"), support = src("pages/support.astro");
  for (const s of [start, support]) {
    assert.match(s, /<AboutMe \/>/);
    assert.ok(!/I am David/.test(s), "the paragraph is copied instead of shared");
  }
  assert.match(start, /id="who"/);
  assert.match(src("lib/nav.js"), /\["\/start\/#who", "About and contact"\]/);
});
