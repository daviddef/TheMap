/* The way between the Atlas, the Tree Canvas and Compass without losing the file (24 Nov 2026). Static checks: the pieces that make it work are in the files that must carry them. */
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const read = p => fs.readFileSync(path.join(here, "..", p), "utf8");

test("the Atlas bar has ONE round icon for the family-tree tools, and it opens the page that offers all four", () => {
  const t = read("public/js/theme.js");
  assert.match(t, /ra-canvas/); assert.match(t, /tree-canvas\//); assert.match(t, /target = "_blank"/, "still a new tab, so the Atlas page you were on is still there");
  assert.doesNotMatch(t, /ra-compass|ra-orbit|dq-orbit|resume=1|lastTree/, "Compass and Orbit are not icons of their own: the page the one icon opens offers all four (David, 16 Dec 2026)");
  assert.doesNotMatch(read("public/styles.css"), /\.ra-compass|\.ra-orbit|\.dq-compass|\.dq-orbit/, "no style left for icons that are gone");
  assert.match(read("src/layouts/Base.astro"), /dq-canvas/); assert.doesNotMatch(read("src/layouts/Base.astro"), /dq-compass/);
  { const a = read("public/tree-canvas/app.js"); assert.match(a, /localStorage\.setItem\('tcLastArchive'/); assert.match(a, /la\.when > kept\[0\]\.when/, "an old ?resume=1 link still reopens the newest of the kept file and the archive opened last"); }
  const nav = read("src/lib/nav.js"); assert.doesNotMatch(nav, /demo=compass/); assert.equal((nav.match(/"\/tree-canvas\/"/g) || []).length, 2, "one Tree Canvas row in the bar's list and one in the Tools menu");
});

test("the canvas page reopens the newest kept file for ?resume=1 and lands on Compass for to=compass", () => {
  const a = read("public/tree-canvas/app.js");
  assert.match(a, /get\('resume'\)/); assert.match(a, /\['compass', 'orbit', 'fix'\]\.includes\(new URLSearchParams\(location\.search\)\.get\('to'\)\)/); assert.match(a, /\['compass', 'orbit'\]\.includes\(new URLSearchParams\(location\.search\)\.get\('demo'\)\)/);
  assert.match(a, /openKept\(kept\[0\], to\)/);
  assert.match(a, /qto === 'orbit' \|\| qto === 'compass'/); assert.match(a, /openArchive\(want, to\)/, "an archive's own Orbit or Compass link: ?archive=<key>&to=orbit");
});

test("the switcher shows the words and one colour per view", () => {
  const c = read("public/tree-canvas/switcher.css");
  assert.match(c, /--sw-c-compass/); assert.match(c, /data-v="compass"/);
});

test("the front page offers the kept tree first and tucks the rest under one fold", () => {
  const h = read("src/pages/tree-canvas/index.astro");
  assert.match(h, /Pick up where you left off/); assert.match(h, /More ways to start/); assert.match(h, /class="sttoolgrid"/);
  for (const id of ["stArchBtns", "stUrl", "stGo", "stDemo", "stDemoMap", "stDemoOrbit", "stAtlas", "stLinkMsg", "stLink"]) assert.ok(h.includes('id="' + id + '"'), id);
  assert.match(read("public/tree-canvas/page.css"), /\.stwrap\.haskept #stRecent/);
});
