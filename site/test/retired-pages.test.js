/* Five pages were folded into three (29 Dec 2026, roadmap 1.2): /classic/ into the home page, /my-work/ into /start/#archives,
   /surname-families/ and /place-names/ into folds of /your-name/, /surnames/ into a fold of /data/. The old addresses stay as redirects, so
   a link already sent still works, and nothing the site itself links to may point at them. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const RETIRED = ["classic", "my-work", "surname-families", "place-names", "surnames"];

test("each retired page is a redirect: instant refresh, a script, noindex, no content of its own", () => {
  for (const name of RETIRED) {
    const s = read(`src/pages/${name}.astro`);
    assert.match(s, /http-equiv="refresh"/, name);
    assert.match(s, /location\.replace\(/, name + " has a script for the browsers that keep the anchor or query");
    assert.match(s, /noindex/, name);
    assert.match(s, /rel="canonical"/, name);
    assert.doesNotMatch(s, /<Base\b|<RecordMap|<CountryCards/, name + " holds no page of its own");
    assert.ok(s.length < 2600, name + " is a stub, not a page");
  }
});

test("the redirects that fold a list keep its anchors: a card or a section link lands on the card", () => {
  for (const name of ["surname-families", "place-names", "surnames"]) {
    assert.match(read(`src/pages/${name}.astro`), /location\.hash && location\.hash\.length > 1 \? base \+ location\.hash : to/, name);
  }
  assert.match(read("src/pages/classic.astro"), /location\.search \+ location\.hash/, "the home page keeps ?q=, ?at= and #...");
});

test("the folds exist where the redirects send people, each closed until asked for, and the link opens the fold that holds its target", () => {
  const yn = read("src/pages/your-name.astro");
  assert.match(yn, /<details id="families"[^>]*>[\s\S]*<SurnameFamilies \/>/);
  assert.match(yn, /<details id="places"[^>]*>[\s\S]*<PlaceNames \/>/);
  assert.match(read("src/pages/data.astro"), /<details class="dt-sec dt-fold" id="surnames">[\s\S]*<SurnameDataset \/>/);
  const st = read("src/pages/start.astro");
  assert.match(st, /id="archives"/);
  assert.match(st, /archives-showcase\.json/);
  for (const f of ["src/pages/your-name.astro", "src/pages/data.astro"]) {
    assert.match(read(f), /d = el\.tagName === "DETAILS" \? el : el\.closest\("details"\)/, f + " opens the fold holding the target");
  }
  assert.match(read("src/components/SurnameFamilies.astro"), /<article class="famcard" id=\{f\.id\}/, "a family card can be linked: /your-name/#lerena");
});

function* walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(astro|js|json)$/.test(n)) yield p;
  }
}

test("nothing the site itself serves links to a retired address", () => {
  const stubs = new Set(RETIRED.map((n) => join(root, "src/pages", n + ".astro")));
  const bad = [];
  const re = /["'`(](?:\/|BASE \+ "|b \+ "|base \+ ")(classic|my-work|surname-families|place-names)\//; /* /surnames/ is checked apart: forebears.io/surnames/ is another site's */
  const re2 = /(?:u\(|href=)["']?\/surnames\/|BASE \+ "surnames\//;
  for (const dir of ["src/components", "src/lib", "src/pages", "public/js"]) {
    for (const f of walk(join(root, dir))) {
      if (stubs.has(f)) continue;
      const lines = readFileSync(f, "utf8").split("\n");
      lines.forEach((l, i) => {
        if (/^\s*(\/\*|\*|\/\/)/.test(l)) return;   /* comments say what moved */
        if (re.test(l) || re2.test(l)) bad.push(`${relative(root, f)}:${i + 1}: ${l.trim().slice(0, 90)}`);
      });
    }
  }
  assert.deepEqual(bad, []);
});
