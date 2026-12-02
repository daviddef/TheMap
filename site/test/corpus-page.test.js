/* /corpus/ is the measured scoreboard. It must read corpus-state.json, not invent numbers. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "../..");
const page = readFileSync(path.join(here, "../src/pages/corpus.astro"), "utf8");
const nav = readFileSync(path.join(here, "../src/lib/nav.js"), "utf8");

test("corpus page reads the generated state file", () => {
  assert.match(page, /corpus-state\.json/);
  assert.match(page, /_floors\.json/);
  assert.match(page, /scripts\/corpus_state\.py/);
  assert.ok(existsSync(path.join(root, "data/corpus-state.json")));
});

test("corpus page is linked from the About menu and the footer", () => {
  assert.match(nav, /\[\"\/corpus\/\", \"State of the corpus\"\]/);
});

test("start page demos name+year, not year alone", () => {
  const start = readFileSync(path.join(here, "../src/pages/start.astro"), "utf8");
  assert.match(start, /q=Gallignana&year=1863/);
  assert.match(start, /q=Gallignana&year=1930/);
});
