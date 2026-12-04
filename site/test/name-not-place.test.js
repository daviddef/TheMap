/* «BORIS SELAJ» IS A PERSON, NOT SELANGOR (David, 4 Dec 2026). The map's search box took the tail word «selaj», found it inside another place's alias,
 * and answered with a place; the name card never appeared. And «Say your name» said "no catalogued family holds selaj" and offered nothing to type. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8");

test("a tail word counts as a place for a given-name head only when a place is called exactly that", () => {
  const map = read("src/components/RecordMap.astro");
  assert.match(map, /headCat\.g && pw\.slice\(0, wi\)\.every\(function \(w\) \{ return ncGiven\(headCat, w\); \}\)/);
  assert.match(map, /fold\(r\[0\]\) === ft \|\| \(r\[5\] \|\| ""\)\.split\(" "\)\.indexOf\(ft\) > -1/);
  /* the guard sits inside the tail loop, before the hits are taken */
  const i = map.indexOf("headCat.g &&"), j = map.indexOf("hits = th; pterm = tail; break;");
  assert.ok(i > 0 && j > i);
});

test("the name card says a surname the catalogue lacks is not a finding, and offers forms to try", () => {
  const map = read("src/components/RecordMap.astro");
  assert.match(map, /Not in the surname catalogue\. That is not a finding about the name/);
  assert.match(map, /if \(!sh && found && c\.f && P\.sur\)/);
  assert.match(map, /window\.raSurnameRules \? window\.raSurnameRules\.forms\(P\.sur\)/);
});

test("Say your name offers the same forms where it used to offer nothing, and loads the rules", () => {
  assert.match(read("src/pages/your-name.astro"), /js\/surname-rules\.js/);
  for (const f of ["src/components/SayYourFullName.astro", "src/components/SayYourSurname.astro"]) {
    const s = read(f);
    assert.match(s, /raSurnameRules\?\.forms/);
    assert.match(s, /none is known to be your family's until a record shows it/);
  }
});

test("the gazetteer's own substring match is what the guard rules out: «selaje» sits inside an alias of Celje", () => {
  const f = (hay, needle) => hay.indexOf(needle) > -1;
  const alias = "cai lie cehle cel'e cele celeia celje celle chelle se leiy selaje sele selje".split(" ");
  assert.ok(alias.some((a) => f(a, "selaj")), "a substring hit exists");
  assert.ok(!alias.includes("selaj"), "and no alias is exactly that word");
});
