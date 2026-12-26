/* THE BACKUP PAGE'S GRID AND MERGE DRAWINGS ARE CLAIMS. David (26 Dec 2026): «make it clear where and how data will be saved, how it merges, what it saves».
   The page now shows, as a grid of ticks, what a file, the online copy and a share pack hold, and, as drawings, how two copies merge. A drawing that is
   wrong is worse than a paragraph that is wrong, so each claim is checked here against the code that does it. Every name in these fixtures is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => fs.readFileSync(path.join(here, f), "utf8");
const load = (f) => { const m = { exports: {} }; new Function("module", SRC("../public/js/" + f))(m); return m.exports; };
const RF = load("research-file.js");
const page = SRC("../src/pages/backup.astro");

const progress = () => ({ v: 1, active: "a-line", lines: { "a-line": { name: "Example", where: "", made: "2026-12-01" } },
  marks: { "volume:AAA-111": { t: "Births 1850-1900", where: "Examplia", total: 100, walked: [[1, 5]], by: { "a-line": { done: [[1, 40]], state: "found", note: "a note", since: "2026-12-02" } } } } });
const extras = () => ({
  mya: { areas: { a1: { name: "An area", box: [1, 2, 3, 4], at: "2026-12-01" } }, views: { v1: { name: "A view", c: [1, 2], z: 5, at: "2026-12-01" } }, gone: {} },
  gedcoms: [{ name: "example.ged", saved: "2026-12-01" }],
  stories: { v: 1, stories: { s1: { id: "s1", name: "A story", created: "2026-12-01T00:00:00Z", updated: "2026-12-01T00:00:00Z", pieces: [{ id: "p", kind: "story", text: "My grandfather was born in Examplia in 1901.", added: "2026-12-01T00:00:00Z" }], pgone: {} } }, gone: {} },
  errands: { v: 1, errands: {}, gone: {} },
  sites: { mh: "https://www.myheritage.com/example", anc: "com" },
});

test("the grid's «a file» and «online copy» columns: a backup carries marks, notes, stories, map areas and views, file names and the links; the pack carries none of the extras", () => {
  const f = RF.buildBackup(progress(), {}, Date.parse("2026-12-26T10:00:00Z"), extras());
  assert.ok(Object.keys(f.marks).length && f.marks["volume:AAA-111"].by["a-line"].note === "a note", "marks and their notes");
  assert.ok(f.stories && Object.keys(f.stories.stories).length, "stories");
  assert.ok(f.areas && f.views, "map areas and saved views");
  assert.ok(f.gedcoms && f.gedcoms[0].name === "example.ged", "the NAMES of family files");
  assert.ok(f.sites && f.sites.mh && f.sites.anc, "the MyHeritage and Ancestry links");
  assert.equal(JSON.stringify(f).includes("My grandfather"), true, "story text is in the file (the grid ticks stories for the file)");
  const p = RF.buildPack(progress(), { notes: false }, Date.parse("2026-12-26T10:00:00Z"));
  for (const k of ["stories", "errands", "areas", "views", "gedcoms", "sites", "canvas", "decisions"]) assert.equal(p[k], undefined, "a pack does not carry " + k);
  assert.equal(JSON.stringify(p).includes("a note"), false, "a pack leaves the notes out unless they are ticked");
  assert.ok(RF.buildPack(progress(), { notes: true }).marks["volume:AAA-111"].by["a-line"].note, "and carries them when they are");
  assert.ok(p.marks["volume:AAA-111"].by["a-line"].done.length, "a pack does carry pages and state, which is why its first row is half-ticked");
});

test("the file never holds the contents of a family file: only its name (the grid's red row)", () => {
  const f = RF.buildBackup(progress(), {}, 0, Object.assign(extras(), { gedcoms: [{ name: "example.ged", saved: "2026-12-01", people: [{ name: "Anna Example" }], text: "0 HEAD" }] }));
  const s = JSON.stringify(f);
  assert.equal(s.includes("Anna Example") || s.includes("0 HEAD"), false);
});

test("the merge drawings: pages add up, notes are joined, and only marks can come back after a delete", () => {
  /* the page's «pages add up» (a 1–40 and a 30–80 make 1–80) and «notes are joined» are the progress kit's own rules; the kit is a browser script, so read its rule */
  const kit = SRC("../public/js/progress-kit.js");
  assert.match(kit, /a\.done = merge\(\(a\.done \|\| \[\]\)\.concat\(b\.done \|\| \[\]\)\)/, "pages are unioned per line");
  assert.match(kit, /if \(b\.note\) a\.note = joinNotes\(a\.note, b\.note\)/, "notes are joined, not replaced");
  assert.match(SRC("../public/js/stories.js"), /gone/, "stories remember a delete");
  assert.match(SRC("../public/js/errands.js"), /gone/, "errands remember a delete");
  assert.match(SRC("../src/components/ResearchSync.astro"), /a mark you delete on one device can come back from another/, "the sync card says the same thing the drawing does");
  assert.match(page, /bk-m-warn/); assert.match(page, /can return from another/);
});

test("the page uses its width, holds no sentence the grid replaced, and keeps every id its script and the sync card need", () => {
  assert.doesNotMatch(page, /\.bk \{ max-width: 56rem/, "the old 56rem cap left a blank band down the right of an iPad");
  assert.match(page, /\.bk \{ max-width: min\(100%, 80rem\)/);
  for (const id of ["bk-hero", "bk-h", "bk-p", "bk-warn", "bk-fix", "bk-t-here", "bk-t-file", "bk-t-sync", "bk-k-marks", "bk-k-lines", "bk-k-stories", "bk-k-recent", "bk-k-errands", "bk-k-areas", "bk-k-views", "bk-k-canvas", "bk-k-sites", "bk-k-ged", "mr-export", "mr-import", "mr-pfile", "mr-plink", "file", "online", "share", "canvas"])
    assert.ok(page.includes('id="' + id + '"'), "the page has #" + id);
  assert.ok(page.includes("<ResearchSync />"));
  assert.equal(/class="bk-tiles"|id="kept"[^>]*class="bk-card"/.test(page), false, "the old tiles and the old kept card are gone");
});
