/* A collection filed under one country that names a region of another in its title (Slovenia, Prekmurje and Međimurje) is listed on the
   other country's page but offered only to the places inside that region. The first cut put it on all 1,199 Croatian places. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const cols = JSON.parse(fs.readFileSync(path.join(root, "data/collections.json"), "utf8")).collections;
const places = JSON.parse(fs.readFileSync(path.join(root, "data/places.json"), "utf8")).places;

test("collection 1985107 reaches Croatia through Međimurje, and says so", () => {
  const c = cols.find((x) => String(x.cc) === "1985107");
  assert.ok(c, "the collection is in the catalogue");
  assert.deepEqual(c.filedUnder, ["SI"], "FamilySearch files it under Slovenia");
  assert.ok(c.countries.includes("HR") && c.countries.includes("SI"));
  assert.deepEqual(c.crosses, ["HR"]);
  assert.deepEqual(c.alsoIn, { HR: "Međimurje" });
});

test("the region's name is the one Croatian places carry, so the build can find them", () => {
  const inside = places.filter((p) => p.country === "HR" && (p.admin || {}).adm1 === "Međimurje");
  assert.ok(inside.length >= 20, "Čakovec and the county's other places carry adm1 Međimurje");
  assert.ok(inside.some((p) => p.name === "Čakovec"));
});

test("every collection with alsoIn names a country it crosses to, and the build skips places outside the region", () => {
  for (const c of cols.filter((x) => x.alsoIn)) {
    for (const cc of Object.keys(c.alsoIn)) assert.ok(c.countries.includes(cc) && c.crosses.includes(cc), `${c.cc}: ${cc}`);
  }
  const build = fs.readFileSync(path.join(root, "scripts/build.py"), "utf8");
  assert.match(build, /c\.get\("alsoIn"\)/);
  assert.match(build, /fold\(adm\.get\("adm1"\) or ""\) != fold\(also\)/);
});
