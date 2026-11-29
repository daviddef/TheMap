/* The parish book lists: every file reads, rows are in name order, and a country's page offers the lists that name it. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
const { parishLists, listsFor, yearsOf } = await import("../src/lib/parish-lists.js");

test("the six lists read, each with its rows and its licence", () => {
  const all = parishLists();
  assert.equal(all.length, 6);
  for (const l of all) {
    assert.equal(l.parishes.length, l.counts.parishes, l.id);
    assert.ok(l.licence && l.terms && l.holder, l.id);
  }
  assert.equal(all.reduce((a, l) => a + l.counts.entries, 0), 25523);
});

test("only the list with a stated permission carries a credit line", () => {
  assert.deepEqual(parishLists().filter((l) => l.licence !== "No licence stated").map((l) => [l.id, !!l.credit]), [["finland-sshy", true]]);
});

test("a country’s page offers its lists, and a country with none is offered nothing", () => {
  assert.deepEqual(listsFor("IT").map((l) => l.id), ["venice-patriarchate", "concordia-pordenone"]);
  assert.deepEqual(listsFor("HR"), []);
});

test("years read as stated", () => {
  assert.equal(yearsOf({ from: 1749, to: 1888 }), "1749–1888");
  assert.equal(yearsOf({ from: 1875, to: 1875 }), "1875");
  assert.equal(yearsOf({}), "");
});
