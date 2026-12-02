/* A walked book's years are the years its title prints (scripts/import-fs-catalogue.py, parse). Years were once read only after a
   list of event words, so «Baptisms» and «Military census» years were dropped and Županja's book stopped 33 years short. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");

/* [[kinds, [from, to]], …] from the importer's own parser, one per title. */
const parse = (titles) => JSON.parse(execFileSync("python3", ["-c",
  "import json,sys,importlib.util; sys.dont_write_bytecode=True; sys.path.insert(0,sys.argv[2]); " +
  "s=importlib.util.spec_from_file_location('imp',sys.argv[1]); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); " +
  "json.dump([m.parse(t) for t in json.load(sys.stdin)],sys.stdout)",
  path.join(root, "scripts", "import-fs-catalogue.py"), path.join(root, "scripts")],
  { input: JSON.stringify(titles), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }));

test("years after «Baptisms» or any other word the title uses are part of the book's span", () => {
  const got = parse([
    "Births (Rođeni) 1809-1880 Baptisms (Krsteni) 1840-1913 Marriages (Vjenčani) 1717-1746",
    "Deaths (Umrli) 1792-1831 Baptisms (Krsteni) 1845, 1846, 1841",
    "Military census (Vojna bolnica) 1906-1907 Deaths (Umrli) 1915-1918",
  ]);
  assert.deepEqual(got.map((g) => g[1]), [[1717, 1913], [1792, 1846], [1906, 1918]]);
  assert.deepEqual(got[0][0], ["Births", "Marriages"]);
});

test("nothing the title does not print: a cut-short year is not completed, and no year means no span", () => {
  const got = parse(["Marriages (Vjenčani) 1858-91 Deaths (Umrli) 1858-1874", "Marriages (Vjenčani) 1734-17", "Matricula (Matrikula)"]);
  assert.deepEqual(got.map((g) => g[1]), [[1858, 1874], [1734, 1734], [null, null]]);
});

test("every walked book in data/fs-volumes.json carries the years its title prints", () => {
  const rows = Object.entries(JSON.parse(fs.readFileSync(path.join(root, "data", "fs-volumes.json"), "utf8")).byPlace)
    .flatMap(([place, books]) => books.map((b) => ({ place, ...b })));
  const got = parse(rows.map((r) => r.t));
  const wrong = rows.flatMap((r, i) => {
    const [from, to] = got[i][1];
    return (r.from ?? null) === from && (r.to ?? null) === to ? [] : [`${r.place} ${r.waypoint}: ${r.from}-${r.to}, title ${from}-${to}`];
  });
  assert.deepEqual(wrong, []);
});
