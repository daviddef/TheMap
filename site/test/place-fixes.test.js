/* data/place-fixes.json: corrections to shelf places, each with its evidence. places.json must keep carrying them, whatever script last wrote it. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const data = (f) => JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../data", f), "utf8"));
const places = new Map(data("places.json").places.map((p) => [p.id, p]));
const fixes = data("place-fixes.json");

test("every correction is still on the shelf", () => {
  for (const f of fixes.fixes) {
    const p = places.get(f.id);
    assert.ok(p, f.id);
    assert.ok(f.evidence && f.evidence.length > 40, f.id + " states its evidence");
    for (const [k, v] of Object.entries(f.set)) {
      if (k === "names") for (const n of v) assert.ok((p.names || []).some((x) => x.n === n.n), f.id + " keeps the name " + n.n);
      else assert.deepEqual(p[k], v, f.id + "." + k);
    }
    for (const n of f.drop || []) assert.ok(!(p.names || []).some((x) => x.n === n), f.id + " no longer lists " + n);
    for (const k of f.unset || []) assert.equal(p[k], undefined, f.id + " has no " + k);
  }
});

test("every place added by hand is still on the shelf, where it was put", () => {
  for (const a of fixes.add) {
    const p = places.get(a.id);
    assert.ok(p, a.id);
    assert.deepEqual([p.name, p.lat, p.lon], [a.name, a.lat, a.lon]);
  }
});

test("a row merged into another is gone, and the other holds its name and takes its parish", () => {
  const parishes = Object.values(data("parish-places.json").parishes);
  for (const m of fixes.merge) {
    assert.ok(m.evidence && m.evidence.length > 40, m.from + " states its evidence");
    assert.equal(places.get(m.from), undefined, m.from);
    assert.ok(places.get(m.into), m.into);
    assert.ok(!parishes.some((v) => v.place === m.from), m.from + " is still a parish's home");
  }
  const slatina = places.get("slatina");
  assert.ok(slatina.names.some((n) => n.n === "Podravska Slatina"));
  assert.equal(slatina.collections.length, 4);
});

test("a town's walked volumes are on its own row, not on the county marker of the same name", () => {
  const walked = data("fs-volumes.json").byPlace;
  for (const town of ["zagreb", "karlovac", "varazdin"]) {
    assert.equal((walked[town + "-hr"] || []).length, 0, town);
    assert.ok(walked[town].length > 0, town);
  }
});

test("Baljke and Albanasi do not carry the outside ids of Drniš and Zadar", () => {
  const ids = data("place-ids.json").ids;
  for (const [id, town] of [["baljke", "drnis"], ["albanasi", "zadar"]]) assert.notEqual(ids[id]?.wikidata, ids[town].wikidata, id);
});

test("the two Drežniks are two places, and the old address still names the Zagreb one", () => {
  assert.equal(places.get("dreznik").name, "Drežnik Brezovički");
  assert.match(places.get("drezniknovagradiska").name, /^Drežnik \(Nova Gradiška\)$/);
  assert.match(places.get("dreznik").question, /None is listed/);
});

test("the book of deaths filed «Drežnik» is on Drežnica, whose church its pages name", () => {
  const books = (id) => places.get(id).collections.filter((c) => /wc=9R2W-VZC/.test(c.url));
  assert.equal(books("dreznica").length, 1);
  assert.equal(books("dreznik").length + books("drezniknovagradiska").length, 0);
});
