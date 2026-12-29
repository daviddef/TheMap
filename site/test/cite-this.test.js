/* Cite this page and a correction link on every page type (roadmap 1.6 and 1.7, 28 Dec 2026). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const rd = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const comp = rd("../src/components/CiteThis.astro"), js = rd("../public/js/cite.js");

test("the four page types that answer a question each carry the cite box", () => {
  for (const [f, label] of [["place/[id]", "place page"], ["archive/[id]", "archive page"], ["region/[id]", "region page"], ["country/[cc]", "country page"]]) {
    const s = rd(`../src/pages/${f}.astro`);
    assert.match(s, /import CiteThis from "\.\.\/\.\.\/components\/CiteThis\.astro"/, f);
    assert.match(s, new RegExp("<CiteThis [^>]*what=\"" + label + "\""), f + " names its kind of page");
  }
});

test("surname, given-name and flag pages carry it too (roadmap 1.7: a correction link on every page type)", () => {
  for (const [f, label] of [["surname/[name]", "surname page"], ["name/[id]", "given-name page"], ["flags/[slug]", "flag page"]]) {
    const t = rd(`../src/pages/${f}.astro`);
    assert.match(t, /import CiteThis from "\.\.\/\.\.\/components\/CiteThis\.astro"/, f);
    assert.match(t, new RegExp("<CiteThis [^>]*what=\"" + label + "\""), f);
    if (f === "surname/[name]") assert.match(t, /<CiteThis [^>]*fixOnly/, "the surname pages carry only the correction link: they sit at their page-weight budget");
  }
});

test("the citation is Evidence Explained in shape, plain text, with a permalink and no build date", () => {
  assert.match(comp, /Record Atlas, &ldquo;\{safe\},&rdquo; \{what\}, <i>Record Atlas<\/i> \(/);
  assert.match(comp, /accessed <span class="ra-cite-d">/, "the accessed date is the reader's, filled in by script");
  assert.ok(!/new Date\(|toISOString|Date\.now/.test(comp), "no build date is printed: a build stays byte-identical");
  assert.match(js, /new Date\(\)/, "the reader's own date");
  assert.match(js, /navigator\.clipboard/); assert.match(js, /selectNodeContents/, "a refused clipboard falls back to selecting the text");
});

test("a repeated district bracket is not carried into the citation, and a correction opens a public issue with the page in it", () => {
  assert.match(comp, /replace\(\/\^\(\.\+\?\) \\\(\\1\\\)\/, "\$1"\)/);
  assert.match(comp, /site\.repo \+ "\/issues\/new\?title="/);
  assert.match(comp, /Report an error on this page/);
});

test("the box's styles are in the shared stylesheet, not in the component: a component stylesheet this small is inlined into every page that uses it", () => {
  assert.ok(!/<style\b/.test(comp), "no style block in CiteThis.astro");
  const css = rd("../public/styles.css");
  for (const sel of [".ra-cite {", ".ra-cite > summary", ".ra-cite-s {", ".ra-cite-b {", ".ra-cite-c {", ".ra-cite-fix {"]) assert.ok(css.includes(sel), sel + " is in styles.css");
  assert.match(css, /\.ra-cite > summary \{[^}]*min-height: 40px/, "the 40px target survived the move");
});

test("fixOnly is one line: the correction link with the page in the title, no box, no script", () => {
  assert.match(comp, /fixOnly \? \(\s*<p class="ra-cite-fix"><a href=\{fixShort\}>Report an error on this page<\/a><\/p>/);
  assert.match(comp, /const fixShort = site\.repo \+ "\/issues\/new\?title=" \+ encodeURIComponent\("Correction: " \+ path\)/);
});
