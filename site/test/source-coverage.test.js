/* SOURCES THAT COVER ONE PLACE, NOT A COUNTRY. Brett Farley, 2 Dec 2026: the eGGSA registers of Grahamstown were not on Grahamstown's page, because
 * providers.json only says which COUNTRY a source covers. scripts/source_coverage.py is the model (places, near, bbox) and the rules the data gate
 * runs. These tests run it on invented places and rows, and check the shipped file and the place page. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8");
const py = (body) => JSON.parse(execFileSync("python3", ["-c", `
import sys, json
sys.path.insert(0, "../scripts")
import source_coverage as sc
${body}`], { cwd: path.join(here, ".."), encoding: "utf8" }));

const GOOD = `{"id":"x-y","name":"A transcription","url":"https://example.invalid/a","kinds":["baptisms"],"from":1800,"to":1900,
  "places":["p1"],"evidence":{"url":"https://example.invalid/a","seen":"2026-12-02"}}`;

test("a row reaches a place by id, by distance, and by box, and nothing else", () => {
  const out = py(`
places = [{"id":"p1","lat":0.0,"lon":0.0},{"id":"p2","lat":0.0,"lon":0.1},{"id":"p3","lat":5.0,"lon":5.0},{"id":"p4","lat":None,"lon":None}]
by_id = {"id":"a","places":["p3"]}
near = {"id":"b","near":{"lat":0,"lon":0,"km":20}}
box = {"id":"c","bbox":[4,4,6,6]}
print(json.dumps({r["id"]: [p["id"] for p in places if sc.covers(r, p)] for r in (by_id, near, box)}))`);
  assert.deepEqual(out, { a: ["p3"], b: ["p1", "p2"], c: ["p3"] });
});

test("a row reached through a district is a one-line entry; a row that names the place keeps its full text", () => {
  const out = py(`
rows = [{"id":"a","name":"N","url":"https://e.invalid/","kinds":["baptisms"],"what":"long text","places":["p1"],"evidence":{"url":"https://e.invalid/","seen":"2026-12-02"}},
        {"id":"b","name":"M","url":"https://e.invalid/","kinds":["gravestones"],"what":"long text","bbox":[-1,-1,1,1],"evidence":{"url":"https://e.invalid/","seen":"2026-12-02"}}]
got = sc.attach(rows, [{"id":"p1","lat":0,"lon":0},{"id":"p2","lat":0.5,"lon":0.5}])
print(json.dumps(got))`);
  assert.equal(out.p1.find((r) => r.name === "N").what, "long text");
  assert.equal(out.p1.find((r) => r.name === "M").area, true);
  assert.equal(out.p1.find((r) => r.name === "M").what, undefined);
  assert.equal(out.p2.length, 1);
});

test("the data gate refuses a claim with no page behind it, no ground, a made-up kind, a missing provider, or a person in the prose", () => {
  const bad = py(`
good = ${GOOD}
def bad(**kw):
    r = dict(good); r.update(kw); return sc.problems([r], provider_ids={"real"}, place_ids={"p1"})
print(json.dumps({
  "ok": sc.problems([good], provider_ids={"real"}, place_ids={"p1"}),
  "noEvidence": bad(evidence={"url": "http://x", "seen": "yesterday"}),
  "noGround": bad(places=[]),
  "kind": bad(kinds=["stuff"]),
  "provider": bad(provider="ghost"),
  "place": bad(places=["nowhere"]),
  "wide": bad(places=None, near={"lat": 0, "lon": 0, "km": 900}),
  "years": bad(**{"from": 1950, "to": 1900}),
  "person": bad(what="He was born here"),
}))`);
  assert.deepEqual(bad.ok, []);
  for (const k of Object.keys(bad).filter((k) => k !== "ok")) assert.ok(bad[k].length > 0, `${k} should be refused`);
});

test("the shipped file is sound, and every row carries the page that shows it", () => {
  const out = py(`rows = sc.load(); print(json.dumps({"n": len(rows), "bad": sc.problems(rows, provider_ids={p["id"] for p in json.load(open("../data/providers.json"))["providers"]})}))`);
  assert.ok(out.n >= 5);
  assert.deepEqual(out.bad, []);
});

test("the build attaches the rows to places and the place page prints them above the country's sources", () => {
  const build = read("../scripts/build.py");
  assert.match(build, /cov_of = source_coverage\.attach/);
  assert.match(build, /detail\["local"\] = cov_of/);
  const page = read("src/pages/place/[id].astro");
  assert.ok(page.indexOf('id="held-here"') > 0 && page.indexOf('id="held-here"') < page.indexOf("The sources for {countryName}"));
  assert.match(read("src/pages/data.astro"), /`local` lists sources that cover this place/);
});

test("the gap report matches a tree's place name to the atlas by name, other name and country, and never picks between namesakes", () => {
  const out = py(`
sys.path.insert(0, "../scripts")
import gap_report as g
by = g.index({"places": [["g-grahamstown-za","Grahamstown","ZA","Eastern Cape","",["Makhanda"]], ["grahamstown-au","Grahamstown","AU","","",[]]]})
print(json.dumps({"other": g.match(by, "makhanda, ZA")[0], "both": len(g.match(by, "Grahamstown")[0]), "none": g.match(by, "Atlantis, ZA")[1], "accent": len(g.match(by, "GRAHAMSTOWN , au")[0])}))`);
  assert.equal(out.other[0][0], "g-grahamstown-za");
  assert.equal(out.both, 2);
  assert.match(out.none, /not in the atlas/);
  assert.equal(out.accent, 1);
});

test("a row can ask for a town the atlas has no page for: drawn from the gazetteer under the usual id, refused when the name is ambiguous or unknown", () => {
  const out = py(`
gaz = [{"n":"Fort Beaufort","k":"ZA","y":-32.77,"x":26.63},{"n":"Springfield","k":"US","y":39.8,"x":-89.6},{"n":"Springfield","k":"US","y":42.1,"x":-72.5},{"n":"Zürich","k":"CH","y":47.37,"x":8.54}]
ok = sc.promotions([{"id":"a","promote":[{"name":"Fort Beaufort","cc":"za"},{"name":"Zurich","cc":"CH"}]}], gaz)
def refused(name, cc, **kw):
    try: sc.promotions([{"id":"b","promote":[dict(name=name, cc=cc, **kw)]}], gaz); return None
    except ValueError as e: return str(e)
print(json.dumps({"ok": [p["id"] for p in ok], "ambiguous": refused("Springfield","US"), "unknown": refused("Nowhere","ZA"),
  "near": [p["id"] for p in sc.promotions([{"id":"c","promote":[{"name":"Springfield","cc":"US","near":{"lat":42.1,"lon":-72.5}}]}], gaz)]}))`);
  assert.deepEqual(out.ok, ["g-fort-beaufort-za", "g-zurich-ch"]);
  assert.match(out.ambiguous, /matches 2 gazetteer rows/);
  assert.match(out.unknown, /matches 0 gazetteer rows/);
  assert.deepEqual(out.near, ["g-springfield-us"]);
});
