/* PLACES FROM AN OFFICIAL LIST. Brett Farley's Norwegian parishes (Sandar, Høvåg, Vestre Moland, Herad, Spind, Farsund) were not places in the
 * atlas, so nothing could attach to them. scripts/harvest-wikidata-places.py draws a country's municipalities from Wikidata and
 * scripts/place_layers.py merges them into the build. Tests run both on invented query results; one checks the shipped Norway layer. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const py = (body) => JSON.parse(execFileSync("python3", ["-c", `
import sys, json, importlib.util
sys.path.insert(0, "scripts")
spec = importlib.util.spec_from_file_location("h", "scripts/harvest-wikidata-places.py"); h = importlib.util.module_from_spec(spec); spec.loader.exec_module(h)
import place_layers as pl
${body}`], { cwd: root, encoding: "utf-8" }));

const bind = (q, label, nr, coord, extra = {}) => `{"item":{"value":"http://www.wikidata.org/entity/${q}"},"itemLabel":{"value":${JSON.stringify(label)}},"nr":{"value":"${nr}"}${coord ? `,"coord":{"value":"${coord}"}` : ""}${Object.entries(extra).map(([k, v]) => `,"${k}":{"value":${JSON.stringify(v)}}`).join("")}}`;

test("the harvest keeps every official number, strips the suffix, folds ø, and skips an item with no point or a point outside the country", () => {
  const out = py(`
res = {"results": {"bindings": [
  ${bind("Q1", "Høvåg kommune", "0927", "Point(8.2472 58.1697)", { inc: "1865-01-01T00:00:00Z", dis: "1961-01-01T00:00:00Z", parentLabel: "Aust-Agder" })},
  ${bind("Q2", "Farsund kommune", "1003", "Point(6.7528 58.0828)")},
  ${bind("Q2", "Farsund kommune", "4206", "Point(6.7528 58.0828)")},
  ${bind("Q3", "Nowhere kommune", "9999", null)},
  ${bind("Q4", "Paris kommune", "9998", "Point(2.35 48.85)")}
]}}
d = h.derive(res, "NO", "2026-12-03")
print(json.dumps({"places": d["places"], "skipped": d["skipped"]}))`);
  assert.deepEqual(out.places.map((p) => p.id), ["w-hovag-no-0927", "w-farsund-no-1003"]);
  assert.deepEqual(out.places[1].numbers, ["1003", "4206"]);
  assert.equal(out.places[0].from, 1865); assert.equal(out.places[0].to, 1961); assert.equal(out.places[0].in, "Aust-Agder");
  assert.equal(out.places[0].name, "Høvåg");
  assert.equal(out.skipped["no coordinates"], 1); assert.equal(out.skipped["outside the country"], 1);
});

test("a layer row is skipped when the atlas already draws that ground under the same name, and kept when the namesake is far away", () => {
  const out = py(`
existing = [{"id": "g-x", "name": "Sandefjord", "country": "NO", "lat": 59.13, "lon": 10.22}, {"id": "g-y", "name": "Herad", "country": "NO", "lat": 65.0, "lon": 12.0}]
rows = [{"id": "w-sandefjord-no-0706", "name": "Sandefjord", "country": "NO", "lat": 59.131, "lon": 10.23, "wikidata": "Q1", "numbers": ["0706"]},
        {"id": "w-herad-no-1039", "name": "Herad", "country": "NO", "lat": 58.156, "lon": 6.795, "wikidata": "Q2", "numbers": ["1039"], "from": 1838, "to": 1964}]
new, dup = pl.merge(existing, rows)
print(json.dumps({"new": new, "dup": dup}))`);
  assert.equal(out.dup, 1);
  assert.equal(out.new.length, 1);
  assert.equal(out.new[0].via, "wikidata");
  assert.deepEqual(out.new[0].official, { wikidata: "Q2", numbers: ["1039"], from: 1838, to: 1964 });
});

test("the shipped Norway layer is sound and holds every municipality number Brett Farley cited", () => {
  const out = py(`
n, d = next(x for x in pl.layers() if x[0] == "NO-municipalities.json")
nums = {x for p in d["places"] for x in p["numbers"]}
print(json.dumps({"problems": pl.problems(n, d, {"NO": [57.0, 4.0, 81.5, 35.0]}), "n": len(d["places"]), "has": [c for c in ["0724","0706","0927","0926","1039","1040","1003"] if c in nums]}))`);
  assert.deepEqual(out.problems, []);
  assert.ok(out.n > 700);
  assert.equal(out.has.length, 7);
});

test("the build merges the layers and the place page says what the unit is", () => {
  assert.match(fs.readFileSync(path.join(root, "scripts/build.py"), "utf-8"), /place_layers\.merge\(places, _ldoc\["places"\]\)/);
  assert.match(fs.readFileSync(path.join(here, "../src/pages/place/[id].astro"), "utf-8"), /det\.official && \(/);
});
