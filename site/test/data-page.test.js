/* /data/: the files as cards you can filter, the read API, the licences kept word for word. A table whose path column broke «/index.json» into single letters was the fault. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const d = fs.readFileSync(path.join(here, "../src/pages/data.astro"), "utf8");

test("the files are cards, A to Z, each with its path, size, licence chip and a folded shape, and there is a filter", () => {
  assert.ok(!/class="ra-files"/.test(d), "the table is gone");
  assert.match(d, /const SORTED = \[\.\.\.FILES\]\.sort\(\(a, b\) => a\.path\.localeCompare\(b\.path\)\)/);
  for (const c of ["dt-path", "dt-size", "dt-lic", "dt-what", "dt-shape"]) assert.ok(d.includes('class="' + c) || d.includes("class=\"" + c), c);
  assert.match(d, /id="dt-q"/); assert.match(d, /data-t=\{/); assert.match(d, /grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, 460px\), 1fr\)\)/);
  assert.match(d, /title=\{f\.lic \|\| "This file declares no licence"\}/, "the file's own words stay in the hover");
});

test("the text of a file is escaped before backticks become code, so no markup in a source string can run", () => {
  assert.match(d, /const esc = \(x\) => String\(x\)\.replace\(\/&\/g, "&amp;"\)\.replace\(\/<\/g, "&lt;"\)\.replace\(\/>\/g, "&gt;"\)/);
  assert.match(d, /const fmt = \(x\) => esc\(x\)\.replace/);
});

test("the read API is on the page, with the connector address, and the page no longer says there is no query endpoint", () => {
  assert.match(d, /id="api"/); assert.match(d, /https:\/\/api\.recordatlas\.org\/mcp/); assert.match(d, /GET \/v1\/surname\/Lerena/);
  assert.ok(!/there is no query\s+endpoint/.test(d), "the old claim is gone");
  const readme = fs.readFileSync(path.join(here, "../../workers/api/README.md"), "utf8");
  for (const m of d.matchAll(/\["GET (\/v1\/[a-z-]+)/g)) assert.ok(readme.includes(m[1].replace(/\/$/, "")), m[1] + " is in the API's own README");
});

test("the licence wording is still on the page in full", () => {
  for (const must of ["ODbL 1.0, © OpenStreetMap contributors", "CC0 1.0", "No licence stated", "Openly readable is not openly\n        licensed", "HR-HDA-883"]) assert.ok(d.includes(must), must);
});
