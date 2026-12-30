/* «Print my plan» on the story page (public/js/story-plan-view.js): the pure parts. The sheets themselves are drawn in a browser and checked there. Invented people. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f) => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js", f), "utf8"))(m); return m.exports; };
const V = load("story-plan-view.js");
const person = (role, name, extra) => Object.assign({ role, name, events: [], me: role === "self" }, extra || {});

test("the tree puts grandparents, parents, you with brothers and sisters, and children in their own rows", () => {
  const g = { people: [person("self", ""), person("father", "Pero"), person("mother", "Dana"), person("grandfather", "Luka"), person("grandmother", "Anna")],
    facts: { siblings: [{ rel: "brother", name: "Anton", label: "your brother" }, { rel: "brother", name: "Paul", label: "his brother" }] },
    others: [{ poss: "", kin: "son", name: "Tom" }, { poss: "", kin: "daughter", name: "Eve" }, { poss: "", kin: "wife", name: "Sue" }] };
  const t = V.treeModel(g);
  assert.deepEqual(t.gp.map((x) => x.name).sort(), ["Anna", "Luka"]);
  assert.deepEqual(t.par.map((x) => x.name), ["Pero", "Dana"]);
  assert.deepEqual(t.me.map((x) => x.name), ["You", "Anton"], "a brother of the teller; «his brother» belongs to someone else");
  assert.equal(t.spouse.name, "Sue");
  assert.deepEqual(t.kids.map((x) => x.name), ["Tom", "Eve"]);
});

test("a parent the story does not name is a dashed, empty box, not a guess", () => {
  const t = V.treeModel({ people: [person("self", ""), person("father", "Pero")], facts: {} });
  assert.equal(t.par[0].name, "Pero");
  assert.equal(t.par[1].empty, true);
  assert.equal(t.par[1].name, "Name not given");
});

test("a story with nobody named has no tree", () => {
  assert.equal(V.treeModel({ people: [person("self", "")], facts: {} }), null);
  assert.equal(V.treeModel({ people: [], facts: {} }), null);
});

test("given-name forms are the reader's own, records and rules first and leads printed apart, never repeated", () => {
  const given = { canon: "Giovanni", typed: "Ivan", groups: [
    { lang: "german", forms: ["Johann"], leads: [] }, { lang: "croatian", forms: ["Ivan", "Ive"], leads: ["Janko", "Ivan"] },
    { lang: "latin", forms: ["Joannes"], leads: [] }, { lang: "icelandic", forms: [], leads: ["Hannes"] } ] };
  const f = V.givenForms(given);
  assert.deepEqual(f.groups.map((x) => x.lang), ["latin", "croatian", "german"], "the clerk's languages first");
  assert.deepEqual(f.leads, ["Janko"], "a lead that is already a form is not offered again, and only the register languages' leads are");
  assert.equal(V.givenForms({ canon: "X", groups: [{ lang: "latin", forms: [], leads: ["a"] }] }), null);
  assert.equal(V.givenForms(null), null);
});

test("a place's older names are those the Atlas dates, the ones inside the story's years first", () => {
  const file = { places: [{ id: "senj", name: "Senj", names: [
    { name: "Segna", from: 1469, to: 1918, status: "attested" }, { name: "Zengg", from: 1469, to: 1881, status: "attested" }, { name: "Senia", from: 1200, to: 1400, status: "attested" }, { name: "Guess", status: "lead" } ] }] };
  const d = V.datedNames(file, "Senj", "senj", { lo: 1900, hi: 1950 });
  assert.equal(d[0].name, "Segna");
  assert.equal(d[0].inside, true, "Segna ran to 1918, inside 1900-1950");
  assert.deepEqual(d.slice(1).map((n) => [n.name, n.inside]), [["Senia", false], ["Zengg", false]], "the rest by their first year, not inside");
  assert.ok(!d.some((n) => n.name === "Guess"), "a lead has no dates and is not offered");
});

test("a lead is never offered as a dated name", () => {
  const d = V.datedNames({ places: [{ id: "a", name: "A", names: [{ name: "B", status: "lead" }] }] }, "A", "a", null);
  assert.deepEqual(d, []);
});

test("the ticks of one story do not collide with another's", () => {
  assert.notEqual(V.hash("1978 marriage|1938 arrival"), V.hash("1923 marriage|1955 move"));
  assert.equal(V.hash("same"), V.hash("same"));
});
