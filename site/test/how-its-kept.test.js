/* The "How this atlas is kept" page (11 Dec 2026): evidence of upkeep for a reader and for an AdSense reviewer. Its numbers are counted
 * from the change log at build, so the source must read them from the data and not carry them by hand. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const page = read("src/pages/how-its-kept.astro");

test("the page counts its numbers from the data and carries none by hand", () => {
  assert.match(page, /import whatsNew from "\.\.\/data\/whats-new\.json"/);
  assert.match(page, /corpus-state\.json/);
  const body = page.split(/^---$/m)[2].replace(/<style[\s\S]*?<\/style>/, "");
  assert.doesNotMatch(body, /\b\d{1,3},\d{3}\b|\b\d{3,}\b/, "a hand-typed count in the page text");
});

test("it is linked from the footer and listed in the sitemap, and says how to report a mistake", () => {
  assert.match(read("src/lib/nav.js"), /\["\/how-its-kept\/", "How it is kept"\]/);
  assert.match(read("src/pages/sitemap-index.xml.js"), /\["how-its-kept\/", "0\.5"\]/);
  assert.match(page, /href=\{u\("\/add\/"\)\}/);
  assert.match(page, /href=\{u\("\/whats-new\/"\)\}/);
});

test("built: the page's HTML has real words, one h1, and no ad", { skip: !existsSync(new URL("../dist/how-its-kept/index.html", import.meta.url)) }, () => {
  const html = read("dist/how-its-kept/index.html");
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  assert.ok(text.split(/\s+/).filter(Boolean).length > 350);
  assert.ok(!/adsbygoogle/.test(html));
});

/* 1.5 and 1.8 of the roadmap (28 Dec 2026): the person behind the Atlas is named, a correction has a stated response time, and the licence is declared. */
test("it names the person behind it, gives a response time for corrections and declares the licence", () => {
  assert.match(page, /<b>David Defranceski<\/b> is an independent family-history researcher/);
  assert.match(page, /answer within 14 days/);
  assert.match(page, /Report an error/);
  assert.match(page, /licensed <a href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"[^>]*>CC BY 4\.0<\/a>/);
  const cff = readFileSync(new URL("../../CITATION.cff", import.meta.url), "utf8");
  assert.match(cff, /license: CC-BY-4\.0/);
  assert.match(cff, /family-names: Defranceski/);
});

/* Roadmap 1.5 (29 Dec 2026): the editorial policy is a card on this page, one anchor, and says what goes in, what stays out, and how AI is used. */
test("it carries an editorial policy: what is listed, how a claim is marked, how AI is used, what is never worked around", () => {
  assert.match(page, /id="editorial"/);
  assert.match(page, /Editorial policy: what goes in and what stays out/);
  for (const w of ["Nothing is listed or ranked because someone paid for it", "Only positive evidence is written down", "AI is used, and said so", "not worked around", "Living people"])
    assert.ok(page.includes(w), w);
});

test("the licence card credits Wikidata, Wikipedia, Commons and Antenati where they are used (roadmap 1.8)", () => {
  for (const w of ["wikidata.org", "en.wikipedia.org", "commons.wikimedia.org", "antenati.cultura.gov.it", "CC BY-SA", "Credit where it is used"]) assert.ok(page.includes(w), w);
});
