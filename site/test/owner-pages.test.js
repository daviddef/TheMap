/* The owner's working pages are not in the public site (roadmap 0.4, 28 Dec 2026). A stranger could read the owner's drafted letters
   and the messages quoted in the work list. They are routed only when RA_OWNER_PAGES=1; old addresses land on /progress/. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const OWNER = ["errands", "worklist", "changelog"];

test("the three owner pages are not under src/pages, so the public build does not contain them", () => {
  for (const n of OWNER) {
    assert.ok(!existsSync(new URL(`../src/pages/${n}.astro`, import.meta.url)), `${n}.astro is still a public page`);
    assert.ok(existsSync(new URL(`../src/owner-pages/${n}.astro`, import.meta.url)), `${n}.astro is missing from owner-pages`);
  }
});

test("they are routed only for the owner, and old addresses redirect to Progress", () => {
  const mod = rd("owner-pages.mjs");
  assert.match(mod, /RA_OWNER_PAGES !== '1'\) return/, "the integration must do nothing unless RA_OWNER_PAGES=1");
  const cfg = rd("astro.config.mjs");
  assert.match(cfg, /ownerPages\(\)/);
  for (const n of OWNER) assert.match(cfg, new RegExp(`'/${n}': '/progress/'`), `${n} does not redirect`);
});

test("Progress carries counts and dates only: no letter text, no quoted message", () => {
  const page = rd("src/pages/progress.astro");
  assert.doesNotMatch(page, /errands\.groups|\.rows\.map|\.note\b|\.body\b|\.ref\b/, "Progress must not print a letter or a work-list note");
  assert.match(page, /errands\.counts/);
});

test("nothing public links to a page that is no longer there", () => {
  const dirs = ["src/pages", "src/components", "src/lib", "src/layouts"];
  const bad = [];
  const walk = (d) => {
    for (const e of readdirSync(new URL(`../${d}/`, import.meta.url), { withFileTypes: true })) {
      if (e.isDirectory()) walk(`${d}/${e.name}`);
      else if (/\.(astro|js|mjs)$/.test(e.name)) {
        const t = rd(`${d}/${e.name}`);
        for (const n of OWNER) if (new RegExp(`(href|u\\()=?[{\\(]?["'\`]?[^"'\`]*/${n}/`).test(t)) bad.push(`${d}/${e.name} -> /${n}/`);
      }
    }
  };
  dirs.forEach(walk);
  assert.deepEqual(bad, []);
});

/* The first deploy after the move failed in the built-output gate: «selectors declared in a style block never reach the built CSS — cl-day (declared in
   site/src/owner-pages/changelog.astro)». The gate read every .astro file under src/, including pages the public build no longer contains. */
test("the built-output gate does not expect the owner pages' styles in the built CSS", () => {
  const gate = readFileSync(new URL("../../scripts/check-built.py", import.meta.url), "utf8");
  assert.match(gate, /"\/owner-pages\/" in f\.replace/);
});

/* The second failed deploy: «selectors declared in a style block never reach the built CSS — er-dl (declared in site/src/components/Errands.astro)». A component
   only the owner pages import is no more in the public build than they are. It lives beside them, or this fails before a deploy does. */
test("no component under src/components is used only by the owner pages", () => {
  const seen = [];
  const walk = (d) => { for (const e of readdirSync(new URL(`../${d}/`, import.meta.url), { withFileTypes: true })) { if (e.isDirectory()) walk(`${d}/${e.name}`); else if (/\.(astro|js|mjs)$/.test(e.name)) seen.push(`${d}/${e.name}`); } };
  walk("src");
  const targets = (f) => [...rd(f).matchAll(/from\s+["']([^"']+\.astro)["']/g)].map((m) => new URL(m[1], new URL(`../${f}`, import.meta.url)).pathname);
  const own = new Set(seen.filter((f) => f.startsWith("src/owner-pages/")).flatMap(targets));
  const rest = new Set(seen.filter((f) => !f.startsWith("src/owner-pages/")).flatMap(targets));
  const only = [...own].filter((t) => t.includes("/src/components/") && !rest.has(t));
  assert.deepEqual(only, [], "move these beside the owner pages");
});
