/* SWITZERLAND'S SURNAME REGISTER (BFS, 2025) and the rule that keeps it from naming Switzerland as an Albanian family's origin. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const py = (body) => JSON.parse(execFileSync("python3", ["-c", `
import sys, json, importlib, importlib.util
sys.path.insert(0, "scripts")
${body}`], { cwd: root, encoding: "utf8" }));

test("the harvest sums a surname over the communes that list it, and skips a row that is not an actual observation", () => {
  const out = py(`
spec = importlib.util.spec_from_file_location("h", "scripts/harvest-swiss-surnames.py"); h = importlib.util.module_from_spec(spec); spec.loader.exec_module(h)
csv = 'TIME_PERIOD,LASTNAME,GDENR,GDENAME,RANG_GDE,VALUE,PCT_GDE,OBS_STATUS\\n2025,Meier,1,A,1,12,1,A\\n2025,Meier,2,B,1,10,1,A\\n2025,Ajetaj,2,B,2,9,1,A\\n2025,Zed,3,C,1,99,1,Q\\n'
d = h.build(csv, "2026-12-04")
print(json.dumps({"rows": d["surnames"], "counts": d["counts"], "basis": d["basis"]}))`);
  assert.deepEqual(out.rows, [{ n: "Meier", c: 22 }, { n: "Ajetaj", c: 9 }]);
  assert.deepEqual(out.counts, { surnames: 2, people: 31, communes: 2 });
  assert.equal(out.basis, "residents");
});

test("the shipped file names its licence, its source and its limits, and holds Albanian families living in Switzerland", () => {
  const d = JSON.parse(fs.readFileSync(path.join(root, "data/frequencies/ch.json"), "utf8"));
  assert.equal(d.country, "CH");
  assert.match(d.licence, /OPEN-BY/); assert.match(d.licenceUrl, /terms_by$/); assert.match(d.licenceChecked, /^2026-12-04$/);
  assert.match(d.attribution, /Federal Statistical Office/);
  assert.match(d.note, /LOWER BOUND/); assert.match(d.note, /never nominated/);
  assert.equal(d.counts.surnames, d.surnames.length);
  assert.equal(d.counts.people, d.surnames.reduce((s, r) => s + r.c, 0));
  assert.ok(d.surnames.every((r) => r.n && Number.isInteger(r.c) && r.c >= 8));
  const names = new Set(d.surnames.map((r) => r.n));
  for (const n of ["Müller", "Ajetaj", "Krasniqi"]) assert.ok(names.has(n), n);
  assert.ok(d.surnames.filter((r) => /aj$/i.test(r.n)).length > 300);
});

test("a name only Switzerland lists gets no derived origin; any other signal still votes", () => {
  const out = py(`
d = importlib.import_module("derive-surname-origins")
print(json.dumps({
  "only": d.derive({"n": "Ajetaj", "countries": [{"cc": "CH", "how": "register", "n": 39}]}),
  "unnumbered": d.derive({"n": "Ajetaj", "countries": [{"cc": "CH", "how": "register"}]}),
  "also_pl": d.derive({"n": "Kowalski", "countries": [{"cc": "PL", "how": "register", "n": 1000}, {"cc": "CH", "how": "register", "n": 50}]}),
  "settlement": sorted(d.SETTLEMENT)}))`);
  assert.equal(out.only, null);
  assert.equal(out.unnumbered, null);
  assert.equal(out.also_pl.cc, "PL");
  assert.deepEqual(out.settlement, ["CH"]);
});
