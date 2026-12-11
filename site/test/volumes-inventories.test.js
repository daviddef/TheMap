/* VOLUMES INVENTORIES: the Riksarkivet (Sweden) and Côtes-d'Armor adapters, run on trimmed copies of what the sources really send
   (scripts/_fixtures/volumes-inventories/), and the two committed claim files held to the shape build.py reads. No network. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.join(SITE, "..");
const py = (code) => JSON.parse(execFileSync("python3", ["-I", "-c", code], { cwd: ROOT, encoding: "utf8" }));
const load = (file, name) => `import importlib.util, json, sys
sys.path.insert(0, "scripts")
spec = importlib.util.spec_from_file_location("${name}", "scripts/${file}")
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
`;
const SE = load("harvest-riksarkivet-kyrkoarkiv.py", "se");
const FR = load("harvest-cotes-darmor-opendata.py", "fr");
const FIX = "scripts/_fixtures/volumes-inventories/";

test("a series title is a register of persons or it is nothing: accounts, minutes and supporting papers are never taken", () => {
  const got = py(SE + `t = ["Födelse- och dopböcker", "Husförhörslängder", "Lysnings- och vigselböcker", "Död- och begravningsböcker", "Pålysningsböcker",
    "Konfirmationsböcker", "Inflyttningslängder", "Bilagor till död- och begravningsboken", "Räkenskaper för kyrka. Räkenskapsböcker",
    "Kyrkorådets protokoll", "Kartor och ritningar", "Personregister Nätra kyrkoarkiv, död- och begravningsböcker", "Emigrantregister", "Gravböcker och gravregister"]
print(json.dumps([m.classify(x) for x in t]))`);
  assert.deepEqual(got, ["births", "household", "marriages", "deaths", "marriages", "confirmations", "moves", null, null, null, null, null, "emigration", "graves"]);
});

test("years are read from what the volume prints, and a volume with no date adds none", () => {
  const got = py(SE + `print(json.dumps([m.years(x) for x in ["1809--1859", "1780--1862 odat", "1765", "Odat.", "", None, "1991--1999"]]))`);
  assert.deepEqual(got, [[1809, 1859], [1780, 1862], [1765, 1765], [null, null], [null, null], [null, null], [1991, 1999]]);
});

test("one EAD answer becomes the register series of one parish archive, with volume counts and first and last year", () => {
  const e = py(SE + `print(json.dumps(m.parse_ead(open("${FIX}ead-natra-trimmed.xml", encoding="utf-8").read())))`);
  assert.equal(e.title, "Nätra kyrkoarkiv");
  assert.equal(e.ref, "SE/HLA/1010149");
  assert.equal(e.creator, "Nätra församling");
  const by = Object.fromEntries(e.registers.map((r) => [r.series, r]));
  assert.deepEqual(by["Födelse- och dopböcker"], { kind: "births", series: "Födelse- och dopböcker", ref: "C", volumes: 14, from: 1809, to: 1991 });
  assert.equal(by["Lysnings- och vigselböcker"].volumes, 7);
  assert.equal(by["Död- och begravningsböcker"].from, 1861);
  assert.equal(by["Husförhörslängder"].kind, "household");
  assert.equal(by["Kommunionlängder"].kind, "confirmations");
  assert.ok(!Object.keys(by).some((k) => /Räkenskaper|Bilagor/.test(k)), "accounts and supporting papers are not registers");
});

test("an OAI error is an error, not an empty archive", () => {
  const r = py(SE + `try:
    m.parse_ead('<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/"><error code="idDoesNotExist">no</error></OAI-PMH>')
    print(json.dumps("no error"))
except ValueError as e:
    print(json.dumps(str(e)))`);
  assert.match(r, /idDoesNotExist/);
});

test("the archive's genitive is mapped to the gazetteer's nominative only when the gazetteer has it; a claim names the parish, its county and its volumes", () => {
  const r = py(SE + `g = m.Gazetteer([{"n": "Älvdalen", "y": 61.2, "x": 14.0}, {"n": "Karlstad", "y": 59.4, "x": 13.5}, {"n": "Torsås", "y": 56.4, "x": 16.0}])
ead = m.parse_ead(open("${FIX}ead-natra-trimmed.xml", encoding="utf-8").read())
out = {"resolve": [[m.parish_base(x)] + [m.Gazetteer.resolve(g, m.parish_base(x))[0], m.Gazetteer.resolve(g, m.parish_base(x))[2]] for x in
        ["Älvdalens församling", "Karlstads domkyrkoförsamling", "Torsås församling", "Nätra församling"]]}
claim, cands = m.build_claim({"url": "https://sok.riksarkivet.se/arkiv/x", "institution": "Riksarkivet i Härnösand"}, ead, "Västernorrlands län", g)
out["claim"] = claim; out["cands"] = len(cands)
print(json.dumps(out, ensure_ascii=False))`);
  assert.deepEqual(r.resolve, [["Älvdalens", "Älvdalen", "genitive -ens"], ["Karlstads", "Karlstad", "genitive -s"], ["Torsås", "Torsås", "as written"], ["Nätra", "Nätra", "not in the gazetteer"]]);
  const c = r.claim;
  assert.equal(c.provider, "riksarkivet-se");
  assert.deepEqual(c.countries, ["SE"]);
  assert.equal(c.kind, "CHURCH_RECORD");
  assert.equal(c.records, 0, "records are not published, and the file says so rather than inventing a number");
  assert.equal(c.places[0].short, "Nätra");
  assert.deepEqual(c.filedUnder, ["Västernorrlands län"]);
  assert.equal(c.from, 1768, "the earliest volume of any register series: the communion rolls");
  assert.equal(c.volumes, c.registers.reduce((a, x) => a + x.volumes, 0));
  assert.match(c.title, /parish records/);
});

test("Côtes-d'Armor books become one claim per commune per inventory, with years, images and shelfmarks", () => {
  const r = py(FR + `out = {}
for key in ("par", "civ", "cen"):
    ds = next(d for d in m.DATASETS if d["key"] == key)
    books = m.read_rows(open("${FIX}" + key + ".csv", encoding="utf-8").read(), ds)
    out[key] = m.claims_for(books, ds, "https://example.test/" + key)
print(json.dumps(out, ensure_ascii=False))`);
  for (const k of ["par", "civ", "cen"]) {
    assert.ok(r[k].length >= 1);
    for (const c of r[k]) {
      assert.equal(c.provider, "ad-cotes-d-armor");
      assert.deepEqual(c.countries, ["FR"]);
      assert.equal(c.volumes, c.books.length);
      assert.equal(c.images, c.books.reduce((a, b) => a + b.images, 0));
      assert.ok(c.from <= c.to);
    }
  }
  assert.equal(r.par[0].kind, "CHURCH_RECORD");
  assert.equal(r.civ[0].kind, "VITAL");
  assert.equal(r.cen[0].kind, "CENSUS");
  assert.match(r.par[0].title, /parish registers/);
  assert.ok(!/parish|church/i.test(r.civ[0].title), "a civil register must not be filed as a church register by its title");
});

for (const f of ["coverage-claims-riksarkivet-kyrkoarkiv.json", "coverage-claims-cotes-darmor.json"]) {
  test(`${f} (when present) has the shape build.py reads and states its licence`, { skip: !fs.existsSync(path.join(ROOT, "data", f)) }, () => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
    assert.ok(d.source && d.licence && d.harvested && d.endpoint, "source, licence, harvested, endpoint");
    assert.ok(Array.isArray(d.collections) && d.collections.length > 100);
    const ids = new Set();
    for (const c of d.collections) {
      for (const k of ["id", "provider", "title", "url", "from", "to", "records", "images", "kind", "countries", "filedUnder", "crosses", "places"]) assert.ok(k in c, `${c.id}: ${k}`);
      assert.ok(!ids.has(c.id), `duplicate id ${c.id}`);
      ids.add(c.id);
      assert.ok(c.places.length && c.places.every((p) => p.short && p.name && p.type), c.id);
      assert.equal(c.records, 0);
      if (c.from && c.to) assert.ok(c.from <= c.to && c.from >= 1000 && c.to <= 2030, `${c.id} years ${c.from}-${c.to}`);
    }
    const providers = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "data", "providers.json"), "utf8")).providers.map((p) => p.id));
    for (const p of new Set(d.collections.map((c) => c.provider))) assert.ok(providers.has(p), `provider ${p} is a catalogue row`);
    for (const p of d.promote || []) assert.ok(p.id && p.country && typeof p.lat === "number" && typeof p.lon === "number", `promote row ${p.id}`);
  });
}
