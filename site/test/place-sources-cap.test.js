/* A PLACE PAGE LISTS AT MOST TEN SOURCES, COUNTRY-WIDE ONES INCLUDED, AND A SOURCE NOBODY HAS CHECKED GOES AFTER THE ONES SOMEBODY HAS.
 * On 2 Dec 2026 116 notice sites were added; the country-wide limit did not exist and «unsurveyed» sorted first (it is not in RANK), so every
 * place page in 33 countries grew until the place-page byte budget failed (77,027 -> 79,024 bytes on average). Real data, the real function. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/* The library is written for Astro's bundler (a bare JSON import), which node will not load as it stands: load its own text with that one line
   replaced by a read of the same file, so the test runs the real functions, not a copy. */
const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "../src/lib/sources-by-country.js"), "utf8")
  .replace(/import provs from "[^"]+";/, `import fs from "node:fs"; const provs = JSON.parse(fs.readFileSync(${JSON.stringify(path.join(here, "../../data/providers.json"))}, "utf8"));`)
  .replace(/\(await import\("[^"]+world-archives\.json"\)\)\.default\.archives \|\| \[\]/, "[]");
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sbc-")), "sbc.mjs");
fs.writeFileSync(tmp, src);
const { sourcesNear, sourcesFor, NEARBY_LIMIT } = await import(pathToFileURL(tmp).href);

const BIG = ["DE", "FR", "US", "GB", "IT", "AU"];

test("a place page never lists more than the limit of a country's own sources, and keeps room for the archives nearest the reader", () => {
  for (const cc of BIG) {
    const { shown, hidden } = sourcesNear(cc, 50.0, 8.0, NEARBY_LIMIT);
    assert.ok(shown.length <= NEARBY_LIMIT, `${cc}: ${shown.length} shown`);
    assert.equal(shown.length + hidden, sourcesFor(cc).filter((p) => !p.worldwide).length, `${cc}: nothing lost, only counted as hidden`);
  }
});

test("unchecked sources sort after checked ones within a kind", () => {
  for (const cc of BIG) {
    const list = sourcesFor(cc).filter((p) => !p.worldwide);
    const byKind = {};
    for (const p of list) (byKind[p.kind] ||= []).push(p.access);
    for (const [k, acc] of Object.entries(byKind)) {
      const firstUnchecked = acc.indexOf("unsurveyed");
      if (firstUnchecked >= 0) assert.ok(acc.slice(firstUnchecked).every((a) => a === "unsurveyed"), `${cc} ${k}: a checked source follows an unchecked one`);
    }
  }
});

test("a place page lists up to 25 sources, ten with their description and the rest by name, and the nearest local archives are always among the ten", () => {
  for (const cc of BIG) {
    const { shown, detailed, hidden } = sourcesNear(cc, 50.0, 8.0, 25, 10);
    const total = sourcesFor(cc).filter((p) => !p.worldwide).length;
    assert.ok(shown.length <= 25, `${cc}: ${shown.length} shown`);
    assert.ok(detailed <= 10 && detailed > 0, `${cc}: ${detailed} in full`);
    assert.equal(shown.length + hidden, total, `${cc}: nothing lost`);
    const locals = shown.slice(0, detailed).filter((p) => p.km != null);
    assert.ok(locals.length >= 1, `${cc}: no nearby local archive among the ten in full`);
  }
});

test("the place page prints the short lines only after the ten in full", () => {
  const page = fs.readFileSync(path.join(here, "../src/pages/place/[id].astro"), "utf8");
  assert.match(page, /sourcesNear\(place\.country, place\.lat, place\.lon, 25, 10\)/);
  assert.match(page, /i >= nationalDetailed \?/);
});
