/* A walked book's record kinds are the ones its title prints (scripts/import-fs-catalogue.py, parse). «Baptisms» was not one of the
   words read, so a baptism book showed under «Other», or only under the marriages and deaths bound in the same volume. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");

/* The kinds the importer's own parser reads, one list per title. */
const kindsOf = (titles) => JSON.parse(execFileSync("python3", ["-c",
  "import json,sys,importlib.util; sys.dont_write_bytecode=True; sys.path.insert(0,sys.argv[2]); " +
  "s=importlib.util.spec_from_file_location('imp',sys.argv[1]); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); " +
  "json.dump([m.parse(t)[0] for t in json.load(sys.stdin)],sys.stdout)",
  path.join(root, "scripts", "import-fs-catalogue.py"), path.join(root, "scripts")],
  { input: JSON.stringify(titles), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }));

test("«Baptisms» is filed under Births, alone or bound with other events, and never twice", () => {
  assert.deepEqual(kindsOf([
    "Baptisms (Krsteni) 1897-1987",
    "Marriages (Vjenčani) 1815-1857 Baptisms (Krsteni) 1859, 1863, 1874",
    "Births (Rođeni) 1800-1817 Baptisms (Krsteni) 1773-1825",
  ]), [["Births"], ["Births", "Marriages"], ["Births"]]);
});

test("a title that prints no event word gets no kind", () => {
  assert.deepEqual(kindsOf(["Matricula (Matrikula) 1638-1818", "Memorial mass (Spomen mise)"]), [[], []]);
});

test("every walked book in data/fs-volumes.json carries the kinds its title prints", () => {
  const rows = Object.entries(JSON.parse(fs.readFileSync(path.join(root, "data", "fs-volumes.json"), "utf8")).byPlace)
    .flatMap(([place, books]) => books.map((b) => ({ place, ...b })));
  const got = kindsOf(rows.map((r) => r.t));
  const wrong = rows.flatMap((r, i) => String(r.kinds ?? []) === String(got[i]) ? []
    : [`${r.place} ${r.waypoint}: [${r.kinds ?? ""}], title [${got[i]}]`]);
  assert.deepEqual(wrong, []);
});
