/* One book, one row (scripts/volume_merge.py). The browser walk names a book «9R24-ZNY», the records API «9R24-ZNY:tree,parish,book»;
   matching on title and years instead listed 17 books twice on 12 places. The rows below are made up apart from the Pula book's shape. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(here, "..", "..", "scripts");

const run = (existing, harvested) => JSON.parse(execFileSync("python3", ["-c",
  "import json,sys; sys.dont_write_bytecode=True; sys.path.insert(0,sys.argv[1]); import volume_merge as m; d=json.load(sys.stdin); " +
  "f=m.unseen(d['existing'],d['harvested']); json.dump({'existing':d['existing'],'fresh':f},sys.stdout)", scripts],
  { input: JSON.stringify({ existing, harvested }), encoding: "utf8" }));

const T = "Births (Rođeni) 1800-1817 Baptisms (Krsteni) 1773-1825";
const walked = { t: T, from: 1800, to: 1817, waypoint: "AAAA-111", film: "1" };

test("the same book under both ids is listed once, as the walked row with the years the title states", () => {
  const { existing, fresh } = run([walked], [{ t: T, from: 1773, to: 1825, wp: "AAAA-111:1,2,3" }]);
  assert.deepEqual(fresh, []);
  assert.deepEqual(existing, [{ ...walked, from: 1773, to: 1825 }]);
});

test("a narrower or undated harvested row takes no years away, and one that knows them gives them to an undated walked row", () => {
  assert.deepEqual(run([walked], [{ t: "x", from: 1805, to: 1810, wp: "AAAA-111:1" }]).existing, [walked]);
  assert.deepEqual(run([walked], [{ t: "x", from: null, to: null, wp: "AAAA-111:1" }]).existing, [walked]);
  const bare = { t: "y", waypoint: "BBBB-222" };
  assert.deepEqual(run([bare], [{ t: "y", from: 1700, to: 1710, wp: "BBBB-222:1" }]).existing, [{ ...bare, from: 1700, to: 1710 }]);
});

test("another book is added, including one whose id only begins the same way", () => {
  const other = [{ t: "z", from: 1800, to: 1817, wp: "AAAA-1111:1,2" }, { t: "w", from: 1800, to: 1817, wp: "CCCC-333:1,2" }];
  const { existing, fresh } = run([walked], other);
  assert.deepEqual(fresh, other);
  assert.deepEqual(existing, [walked]);
});

test("two harvested rows for one book are added once, with both their years", () => {
  const rows = [{ t: "a", from: 1800, to: 1810, wp: "EEEE-555:1,2" }, { t: "b", from: 1790, to: 1805, wp: "EEEE-555:1,3" }];
  assert.deepEqual(run([], rows).fresh, [{ ...rows[0], from: 1790 }]);
});

test("a row with no waypoint is still matched on title and years", () => {
  const state = { t: "Nati  1871", from: 1871, to: 1871, provider: "antenati" };
  assert.deepEqual(run([state], [{ t: "nati 1871", from: 1871, to: 1871, wp: "DDDD-444:1" }]).fresh, []);
});

const P = path.join(here, "..", "public", "p");
test("no built place file lists one book twice", { skip: fs.existsSync(P) ? false : "run npm run data first" }, () => {
  const twice = [];
  for (const f of fs.readdirSync(P)) {
    if (!f.endsWith(".json")) continue;
    const seen = new Set();
    for (const v of JSON.parse(fs.readFileSync(path.join(P, f), "utf8")).volumes || []) {
      const book = String(v.waypoint || "").split(":")[0];
      if (!book) continue;
      if (seen.has(book)) twice.push(`${f.slice(0, -5)} ${book}`);
      seen.add(book);
    }
  }
  assert.deepEqual(twice, []);
});
