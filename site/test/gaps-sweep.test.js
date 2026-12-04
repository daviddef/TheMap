/* THE GAPS SWEEP (4 Dec 2026), after Brett Farley's report: Digitalarkivet attached to Norwegian municipalities, the gazetteer's other names in
 * place-ids.json, and a measure of where the books sit. Python scripts run on invented input, then the shipped file is checked against the layer. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const py = (body) => JSON.parse(execFileSync("python3", ["-c", `
import sys, json
sys.path.insert(0, "../scripts")
${body}`], { cwd: root, encoding: "utf8" }));

test("the form's municipality numbers are read from its own checkboxes, with the name it shows", () => {
  const out = py(`
import digitalarkivet_municipalities as d
html = '<input type="checkbox" name="m[]" class="x" value="0724" data-filter="municipality" data-name="Sandar" checked /><input name="m[]" value="0706" data-name="Sandefjord"/><input name="c[]" value="1910">'
print(json.dumps(d.codes_in(html)))`);
  assert.deepEqual(out, { "0724": "Sandar", "0706": "Sandefjord" });
});

test("a municipality gets a row only for numbers the form lists, and the row claims no records", () => {
  const out = py(`
import digitalarkivet_municipalities as d
layer = [{"id":"w-sandar-no-0724","name":"Sandar","country":"NO","lat":59.1,"lon":10.2,"numbers":["0724"]},
         {"id":"w-gone-no-9999","name":"Gone","country":"NO","lat":60.0,"lon":10.0,"numbers":["9999"]},
         {"id":"w-kragero-no-0801","name":"Kragerø","country":"NO","lat":58.8,"lon":9.4,"numbers":["0801","0815","1234"]}]
rows = d.rows_for(layer, {"0724":"Sandar","0801":"Kragerø","0815":"Kragerø"}, "2026-12-04")
print(json.dumps(rows))`);
  assert.deepEqual(out.map((r) => r.places[0]), ["w-sandar-no-0724", "w-kragero-no-0801"]);
  assert.match(out[0].url, /\?m%5B%5D=0724$/);
  assert.match(out[1].url, /m%5B%5D=0801&m%5B%5D=0815$/);
  assert.ok(out.every((r) => r.kinds.join() === "other" && r.from === undefined && /does not say what is held/.test(r.what)));
});

test("a municipality the atlas already draws under another id is attached to that id, so the build never names a place it lacks", () => {
  const out = py(`
import digitalarkivet_municipalities as d
layer = [{"id":"w-bergen-no-1201","name":"Bergen","country":"NO","lat":60.39,"lon":5.32,"numbers":["1201"]}]
existing = [{"id":"bergen","name":"Bergen","country":"NO","lat":60.4,"lon":5.3}]
print(json.dumps(d.rows_for(layer, {"1201":"Bergen"}, "2026-12-04", existing)))`);
  assert.deepEqual(out[0].places, ["bergen"]);
});

test("the shipped Digitalarkivet rows pass the coverage rules and name only places the build will draw", () => {
  const out = py(`
import source_coverage as sc, place_layers as pl
rows = sc.load()
bad = sc.problems(rows, provider_ids={p["id"] for p in json.load(open("../data/providers.json"))["providers"]})
places = json.load(open("../data/places.json"))["places"]
new, dup = pl.merge(places, json.load(open("../data/place-layers/NO-municipalities.json"))["places"])
have = {p["id"] for p in places} | {p["id"] for p in new}
da = [r for r in rows if r["id"].startswith("digitalarkivet-")]
print(json.dumps({"bad": bad, "n": len(da), "missing": [p for r in da for p in r["places"] if p not in have], "ids": len({r["id"] for r in rows}) == len(rows)}))`);
  assert.deepEqual(out.bad, []);
  assert.ok(out.n > 700, `expected hundreds of rows, got ${out.n}`);
  assert.deepEqual(out.missing, []);
  assert.equal(out.ids, true);
});

test("where the books sit: a place holding more than 60 is a container, and the share is of that country's books", () => {
  const out = py(`
import container_gap as c
index = {"places":[{"cc":"GB","v":166},{"cc":"GB","v":4},{"cc":"GB","v":0},{"cc":"ZA","v":10}]}
ids = {"places":[["a","A","GB","","",[]],["b","B","GB","","",[]],["c","C","ZA","","",[]]]}
print(json.dumps(c.measure(index, ids)))`);
  const gb = out.find((r) => r.cc === "GB");
  assert.equal(gb.holders, 2); assert.equal(gb.containers, 1); assert.equal(gb.container_books, 166); assert.equal(gb.pages, 2);
  assert.ok(Math.abs(gb.share - 166 / 170) < 1e-9);
  assert.equal(out.find((r) => r.cc === "ZA").containers, 0);
});

test("the place-ids file carries the gazetteer's other names, and never the place's own", () => {
  const b = fs.readFileSync(path.join(root, "..", "scripts", "build.py"), "utf8");
  assert.match(b, /aka_of\.get\(p\["id"\]\)/);
  assert.match(b, /n != p\["name"\]/);
});

test("a county book goes to the parish its title names only when exactly one parish bears that name", () => {
  const out = py(`
import parish_books as p
by = {}
for n, q in [("Soham","Q1"),("Saint Mary","Q2"),("Saint Mary","Q3"),("Ely","Q4")]:
    by.setdefault(p.fold(n), []).append({"q": q, "name": n, "lat": 52.0, "lon": 0.1, "gss": None})
books = [["Soham"],["St. Mary"],["ELY"],["Nowhere"]]
got, amb, none = p.match(books, by)
print(json.dumps({"got": [[b[0], c["q"]] for b, c in got], "amb": amb, "none": none}))`);
  assert.deepEqual(out.got, [["Soham", "Q1"], ["ELY", "Q4"]]);
  assert.deepEqual(out.amb, ["St. Mary"]);
  assert.deepEqual(out.none, ["Nowhere"]);
});

test("a parish layer row carries its Wikidata item in its id and draws each parish once", () => {
  const out = py(`
import parish_books as p
a = {"q": "Q2148571", "name": "Soham", "lat": 52.33, "lon": 0.34, "gss": None}
print(json.dumps(p.layer_rows([(["Soham"], a), (["Soham again"], a)], "Cambridgeshire")))`);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "w-soham-gb-q2148571");
  assert.equal(out[0].wikidata, "Q2148571");
});

test("the shipped parish layer passes the layer rules, and every derived pin points at a parish that layer draws", () => {
  const out = py(`
import place_layers as pl
doc = json.load(open("../data/place-layers/GB-parishes-cambridgeshire.json"))
pins = json.load(open("../data/fs-book-parishes.json"))["books"]
have = {r["id"] for r in doc["places"]}
print(json.dumps({"bad": pl.problems("GB-parishes-cambridgeshire", doc), "n": len(pins), "missing": [b["place"] for b in pins.values() if b["place"] not in have]}))`);
  assert.deepEqual(out.bad, []);
  assert.ok(out.n > 100);
  assert.deepEqual(out.missing, []);
});

test("a pin its pages settled wins over a title match, and a derived pin says it was not read from the pages", () => {
  const out = py(`
import fs_book_places as f
d = f.load_derived()
wp = next(iter(d))
print(json.dumps({"n": len(d), "derived": d[wp]["derived"], "filed": d[wp]["filed"]}))`);
  assert.ok(out.n > 100);
  assert.equal(out.derived, true);
  assert.match(out.filed, /not read from the book's pages/);
  const b = fs.readFileSync(path.join(root, "..", "scripts", "build.py"), "utf8");
  assert.match(b, /\{\*\*fs_book_places\.load_derived\(\), \*\*fs_book_places\.load\(\)\}/);
});

test("the derived-pin gate counts the parishes a place layer will draw, since data/places.json does not hold them (deploy 47249355116 failed 117 pins on that)", () => {
  const c = fs.readFileSync(path.join(root, "..", "scripts", "check-data.py"), "utf8");
  const fn = c.slice(c.indexOf("def book_parish_pins_valid"), c.indexOf("def flag_seams"));
  assert.match(fn, /place_layers\.layers\(\)/);
  assert.match(fn, /place_layers\.merge\(drawn, _doc\["places"\]\)/);
  const out = py(`
import place_layers as pl
places = json.load(open("../data/places.json"))["places"]
doc = json.load(open("../data/place-layers/GB-parishes-cambridgeshire.json"))
pins = json.load(open("../data/fs-book-parishes.json"))["books"]
ids = {p["id"] for p in places}
new, dup = pl.merge(places, doc["places"])
print(json.dumps({"inBase": sum(1 for b in pins.values() if b["place"] in ids), "afterLayers": sum(1 for b in pins.values() if b["place"] in ids | {p["id"] for p in new}), "n": len(pins)}))`);
  assert.equal(out.inBase, 0);
  assert.equal(out.afterLayers, out.n);
});
