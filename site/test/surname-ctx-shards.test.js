/* Wave 4: Wikidata surname context must ride in the surname shards, not only on the surname page. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const build = readFileSync(path.join(here, "../../scripts/build.py"), "utf8");
const map = readFileSync(path.join(here, "../src/components/RecordMap.astro"), "utf8");
const eras = readFileSync(path.join(here, "../../scripts/build-eras.py"), "utf8");

test("build.py merges surname-context into shard rows as ctx", () => {
  assert.match(build, /surname-context\.json/);
  assert.match(build, /rec\["ctx"\]/);
});

test("the map panel renders Wikidata ctx chips, not in the atlas's voice", () => {
  assert.match(map, /r\.ctx/);
  assert.match(map, /Named after/);
  assert.match(map, /a name's language is not where a family is from/);
});

test("eras.json carries surveyed and unsurveyed denominators", () => {
  assert.match(eras, /surveyed/);
  assert.match(eras, /unsurveyed/);
  assert.match(eras, /filedUnder/);
  assert.match(eras, /site\/public\/eras\.json/);
});
