/* A story that says «Orthodox» (or Serbian) gets one plain note about separate register books; a story that does not, none.
   The family is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const T = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/story-todo.js"), "utf8"))(m); return m.exports; })();
const DEPS = { base: "/", spansOf: () => [], providers: [], archives: [], cemeteries: null, mort: null, pickVolumes: () => [] };

async function planOf(text) { const { g } = await h.read(text); return { g, plan: T.build(g, DEPS) }; }

test("a story that says Orthodox carries the faith and gets the note about separate books", async () => {
  const { g, plan } = await planOf("My grandparents were Serbian Orthodox, from Kruševo near Obrovac. My grandfather was born in 1901 and left for Chicago in 1923.");
  assert.equal(g.facts.faith, "orthodox");
  assert.ok(plan.notes.some((n) => /Orthodox parishes kept their own register books/.test(n)), JSON.stringify(plan.notes));
  assert.ok(plan.notes.some((n) => /Zadar and Šibenik/.test(n) && /collections held elsewhere/.test(n)), "the Dalmatian archives are named for a Croatian place");
});

test("a story that does not say it gets no such note", async () => {
  const { g, plan } = await planOf("My grandfather was born in Kruševo near Obrovac in 1901 and left for Chicago in 1923.");
  assert.equal(g.facts.faith, "");
  assert.ok(!plan.notes.some((n) => /Orthodox/.test(n)), JSON.stringify(plan.notes));
});

test("a surname that looks Serbian says nothing about faith", async () => {
  const { g } = await planOf("My grandfather Stevo Marković was born in Kruševo in 1901.");
  assert.equal(g.facts.faith, "");
});
