/* WHICH OFFICE HOLDS THE RECORDS FOR A PLACE (corpus-24h, 11 Dec 2026). scripts/held_by.py writes `held_by` on a place's detail file from the
 * official texts in data/jurisdictions; lib/held-by.js turns it into the lines the place page prints. The sentence names the source and the day
 * it was read and never says «nearest». These tests run the Python builder on a small fixture, the page's lines on its output, and check the shipped
 * data stands on its floors and the page carries the section. No build is run. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { heldByLines, readOn } from "../src/lib/held-by.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const py = (body) => JSON.parse(execFileSync("python3", ["-c", `
import sys, json
sys.path.insert(0, "scripts")
import held_by as H
${body}`], { cwd: root, encoding: "utf8" }));

const FIXTURE = `
doc = {"read": "2026-12-11", "sets": [{"id": "hr-matični-uredi", "source": {"title": "Uredba o područjima matičnih ureda (fixture)"}, "offices": [
  {"id": "hr-mu-x", "kind": "registry office", "name": "Matični ured X", "source_url": "https://example.invalid/nn",
   "covers": [{"level": "matično područje", "name": "X", "within": "Z", "places": ["p1"]}, {"level": "matično područje", "name": "Y", "within": "Z"}]}]}]}
got = H.build({"HR": doc}, {"p1", "p2"})`;

test("the builder gives a joined place its office and an unjoined one nothing", () => {
  const out = py(`${FIXTURE}\nprint(json.dumps(got))`);
  assert.deepEqual(Object.keys(out), ["p1"]);
  assert.equal(out.p1[0].office, "Matični ured X");
  assert.equal(out.p1[0].read, "2026-12-11");
});

test("the page's lines say what the source says, with the day it was read, and never «nearest»", () => {
  const lines = heldByLines(py(`${FIXTURE}\nprint(json.dumps(got["p1"]))`));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].read, "11 December 2026");
  assert.equal(lines[0].source, "Uredba o područjima matičnih ureda (fixture)");
  assert.ok(!/nearest/i.test(JSON.stringify(lines)));
  assert.equal(lines[0].about, "");   // no provider id, no link
});

test("an entry with no source, no url or no date is not printed", () => {
  const ok = { office: "O", source: "S", url: "https://example.invalid/", read: "2026-12-11" };
  assert.equal(heldByLines([ok, { ...ok, source: "" }, { ...ok, url: "" }, { ...ok, read: "" }, { ...ok, office: "" }, null]).length, 1);
  assert.deepEqual(heldByLines(undefined), []);
});

test("an office linked to a source by provider id links to the Atlas page for it; a contact is only said where one is held", () => {
  const l = heldByLines([{ office: "A", source: "S", url: "https://example.invalid/", read: "2026-12-11", provider: "zal-ljubljana", contact: "own:zal-ljubljana" }], (x) => "/base" + x);
  assert.equal(l[0].about, "/base/archive/zal-ljubljana/");
  assert.equal(l[0].contact, true);
});

test("dates read as the day they were read", () => {
  assert.equal(readOn("2026-01-05"), "5 January 2026");
  assert.equal(readOn("not a date"), "not a date");
});

test("the shipped data: floors stand, HR and SI only, every line sourced", () => {
  const out = py(`
import json as j
places = {p["id"]: p for p in j.load(open("data/places.json", encoding="utf-8"))["places"]}
got = H.build(H.load_docs(), set(places), H.load_links())
print(json.dumps({"n": H.place_counts(got, places), "ex": got["lupoglav"]}))`);
  const floors = JSON.parse(read("data/_floors.json")).floors;
  assert.ok(out.n.HR.places >= floors.heldByPlacesHR);
  assert.ok(out.n.SI.places >= floors.heldByPlacesSI);
  assert.deepEqual(Object.keys(out.n).sort(), ["HR", "SI"]);
  const l = heldByLines(out.ex);
  assert.match(l[0].url, /^https:\/\/narodne-novine\.nn\.hr\//);
});

test("the floors are counted by the data gate, so a join that stops joining stops the build", () => {
  const gate = read("scripts/check-data.py");
  for (const k of ["heldByPlacesHR", "heldByPlacesSI", "heldByArchivePlacesSI", "heldByCoverRowsHR"]) {
    assert.ok(gate.includes(`count("${k}"`), k);
    assert.ok(k in JSON.parse(read("data/_floors.json")).floors, k);
  }
  assert.match(gate, /held_by_gate\(\)/);
});

test("the build puts held_by on the detail file and the place page prints it in the existing list style", () => {
  const build = read("scripts/build.py");
  assert.match(build, /detail\["held_by"\] = held_of\[p\["id"\]\]/);
  const page = read("site/src/pages/place/[id].astro");
  assert.match(page, /heldByLines\(det\.held_by/);
  assert.match(page, /id="held-by"/);
  assert.match(page, /Records for this place are held by/);
  assert.match(page, /stated by <a href=\{r\.url\}/);
  assert.ok(!/nearest/i.test(page.slice(page.indexOf('id="held-by"'), page.indexOf('id="held-here"'))));
  assert.match(page, /#held-by \.vols li \{ overflow-wrap: anywhere; \}/);   // phone-friendly: a long act title wraps
  assert.ok(page.indexOf('id="held-by"') < page.indexOf('id="held-here"'));
});
