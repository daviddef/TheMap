/* BROTHERS AND SISTERS HAVE JOURNEYS OF THEIR OWN, «we» STORIES NAME THE GROUP, A COUPLE TOLD BY NUMBER STILL HAS ITS BOXES (24 Dec 2026). Invented people only; reads as the page does
   (test/story-fuzz/score.mjs) against the built data in public/. The gold stories (story-gold/corpus/siblings-own-journeys.mjs) hold the full truths; these are the plain facts. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readStory } from "./story-fuzz/score.mjs";

const read = async (t) => { const r = await readStory(t, { plan: false }); assert.equal(r.error, null, r.error); return r; };
const kin = (r) => (r.g.facts.kin || []).map((k) => ({ label: k.label, name: k.name, places: (k.stops || []).map((s) => s.info && s.info.name) }));
const route = (r) => (r.g.facts.route || []).map((s) => s.info && s.info.name);

test("«two of the brothers went to Liverpool, the others to Boston»: the father keeps Cork, each group has its own journey", async () => {
  const r = await read("My dad and his three brothers grew up in Cork. Two of the brothers went to Liverpool, the others to Boston.");
  assert.deepEqual(route(r), ["Cork"], "the father's route is Cork alone");
  const k = kin(r);
  assert.equal(k.length, 2, JSON.stringify(k));
  assert.ok(k.some((x) => /two of his brothers/i.test(x.label) && x.places.includes("Liverpool") && !x.places.includes("Boston")), JSON.stringify(k));
  assert.ok(k.some((x) => /one of his brothers/i.test(x.label) && x.places.includes("Boston") && !x.places.includes("Liverpool")), JSON.stringify(k));
  assert.equal((r.g.facts.siblings || []).length, 3, "three brothers are counted");
});

test("«stayed» and «remained» are a place lived in, never a move; «the others» are the remaining named siblings", async () => {
  const r = await read("My dad had 3 brothers: Tomas, Barnaby and Casimir. Tomas stayed in Cork and the others went to Liverpool in 1950.");
  const k = kin(r), by = (n) => k.find((x) => x.name === n);
  assert.deepEqual(by("Tomas").places, ["Cork"]);
  assert.deepEqual(by("Barnaby").places, ["Liverpool"]);
  assert.deepEqual(by("Casimir").places, ["Liverpool"]);
  const stop = (r.g.facts.kin.find((x) => x.name === "Tomas").stops || [])[0];
  assert.equal(stop.role, "lived", "stayed is lived, not move");
});

test("a name that ends in «and» is one name (Rowland), not «Rowl» and a list", async () => {
  const r = await read("My father Osric had four brothers: Aldric, Torvald, Ansel and Rowland.");
  const names = (r.g.facts.siblings || []).map((x) => x.name);
  assert.deepEqual(names, ["Aldric", "Torvald", "Ansel", "Rowland"]);
});

test("«my father Cedric and his brother Lorcan came to Winnipeg in 1951»: both came", async () => {
  const r = await read("My father Cedric and his brother Lorcan came to Winnipeg in 1951.");
  assert.deepEqual(route(r), ["Winnipeg"]);
  assert.ok(kin(r).some((x) => x.name === "Lorcan" && x.places.includes("Winnipeg")));
});

test("a we-story names the group: the parents move, the two brothers move with them, the speaker is no box", async () => {
  const r = await read("My parents Hedda and Ansel and my two brothers and I moved to Toronto in 1964.");
  const names = (r.g.people || []).map((x) => x.name);
  assert.ok(names.includes("Ansel") && names.includes("Hedda"), names.join(","));
  assert.ok(kin(r).some((x) => /two of your brothers|your two brothers/i.test(x.label)), JSON.stringify(kin(r)));
  assert.equal((r.g.facts.siblings || []).length, 2);
  assert.ok(!r.doubt, "no doubt: " + (r.doubt && r.doubt.what));
});

test("«my grandparents had six children»: two grandparent boxes, six children told and not named, no doubt about the boxes", async () => {
  const r = await read("My grandparents had six children.");
  const roles = (r.g.people || []).map((x) => x.role === "self" ? x.rel : x.role === "spouse" ? (x.label || "spouse") : x.role);
  assert.ok(roles.includes("grandfather") && roles.some((x) => /grandmother/.test(x)), roles.join(","));
  assert.equal((r.p.others || []).filter((o) => o.kin === "child").length + (r.g.people || []).filter((x) => x.role === "child").length >= 6, true);
  assert.ok(!r.doubt, "no doubt: " + (r.doubt && r.doubt.what));
});

test("«I only know two of them, Hedda and Ansel»: the named children are children, and what is told of Hedda is hers", async () => {
  const r = await read("My grandparents had six children, but I only know two of them, Hedda and Ansel. Hedda moved to Perth in 1950.");
  const kids = (r.g.people || []).filter((x) => x.role === "child").map((x) => x.name);
  assert.ok(kids.includes("Hedda") && kids.includes("Ansel"), kids.join(","));
  assert.ok(kin(r).some((x) => x.name === "Hedda" && x.places.includes("Perth")));
  assert.deepEqual(route(r), [], "the grandparents have no journey");
});

test("the corpus file for this behaviour is in the gold set", () => {
  const f = path.join(path.dirname(fileURLToPath(import.meta.url)), "story-gold/corpus/siblings-own-journeys.mjs");
  assert.ok(fs.existsSync(f));
});
