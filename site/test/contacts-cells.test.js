/* THE ONE-DEGREE SQUARES AND THEIR LIMIT. No file under public/contacts may weigh more than build.LIMIT (81,920 bytes), the build says so and stops
   rather than write one, and it never drops a row to fit: a dense square is cut into quarters (scripts/contacts/build.py tile()), and the reader
   (public/js/contacts-near.js filesFor) walks down to only the quarters round the place. A dot, a digit: 0 south-west, 1 south-east, 2 north-west, 3 north-east. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.join(SITE, "..");
const mod = { exports: {} };
new Function("module", fs.readFileSync(path.join(SITE, "public/js/contacts-near.js"), "utf8"))(mod);
const C = mod.exports;
const py = (code) => JSON.parse(execFileSync("python3", ["-c", `import json, os, sys, random, tempfile\nsys.path.insert(0, "scripts")\nfrom contacts import core, build\n${code}`],
  { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }));

// A dense square: 9,000 share-alike rows in one degree (a town centre holding a third of them), a thin one beside it, an open-source one, and a pile on ONE point
// that no cutting can part, a single row at the north-east corner of its square, and a square of a negative longitude and latitude.
const BUILD = `
random.seed(7)
reg = core.sources()
rows = []
def add(src, i, y, x, tag):
    rows.append((src, {"id": f"{tag}:{i}", "kind": "church", "name": f"Parish church of the {tag} number {i}", "y": y, "x": x, "ids": [f"{tag}:{i}"],
                       "email": [f"parish{i}@{tag}.example"], "tel": ["+385 34 111 222"], "post": f"Main street {i}, 10000 Town", "web": [f"https://{tag}.example/{i}"]}))
for i in range(6000): add("osm", i, 45 + random.random(), 17 + random.random(), "dense")
for i in range(3000): add("osm", 6000 + i, 45.5 + random.random() * 0.02, 17.5 + random.random() * 0.02, "dense")
for i in range(200): add("osm", i, 46.3 + random.random() * 0.5, 17.3 + random.random() * 0.5, "thin")
for i in range(900): add("osm", i, 47.25, 17.75, "pile")
add("osm", 0, 48.9999, 17.9999, "corner")
for i in range(1500): add("osm", i, -33 + random.random() - 1, -71 - random.random(), "south")
for i in range(40): add("wikidata", i, 45.2 + random.random() * 0.1, 17.2 + random.random() * 0.1, "open")
d = tempfile.mkdtemp()
index = build.write_cells(rows, reg, d)
files = {}
for g in ("open", "odbl"):
    for f in os.listdir(os.path.join(d, g)):
        files[g + "/" + f] = json.load(open(os.path.join(d, g, f)))
sizes = {g + "/" + f: os.path.getsize(os.path.join(d, g, f)) for g in ("open", "odbl") for f in os.listdir(os.path.join(d, g))}
print(json.dumps({"index": index, "files": files, "sizes": sizes, "limit": build.LIMIT, "n": len(rows), "rows": [[s, r["id"], r["y"], r["x"]] for s, r in rows]}))`;
const built = py(BUILD);

test("no file is over the limit, and every row is in exactly one file of the group of its licence", () => {
  assert.equal(built.limit, 81920);
  const over = Object.entries(built.sizes).filter(([, n]) => n > built.limit);
  assert.deepEqual(over, [], "every file fits");
  const got = {};
  for (const [f, doc] of Object.entries(built.files)) for (const r of doc.rows) { const k = f.split("/")[0] + "|" + r.id; got[k] = (got[k] || 0) + 1; }
  assert.equal(Object.keys(got).length, built.n, "no row dropped");
  assert.ok(Object.values(got).every((n) => n === 1), "no row twice");
  assert.ok(built.rows.every(([s, id]) => got[(s === "osm" ? "odbl" : "open") + "|" + id] === 1));
  assert.ok(Object.keys(built.files).filter((f) => f.startsWith("open/")).every((f) => built.files[f].rows.every((r) => r.src === "wikidata")), "licences stay apart");
});

test("a dense square is cut into quarters and the index says which; a thin one stays one file", () => {
  const cut = built.index.splits.odbl;
  assert.ok(cut.includes("45_17"), "the dense square is cut");
  assert.ok(cut.some((s) => s.startsWith("45_17.3.")), "and its crowded corner again");
  assert.ok(!cut.includes("46_17"), "a thin square is not");
  assert.equal(built.index.groups.odbl["46_17"], 1);
  assert.ok(!("45_17" in built.index.groups.odbl), "a cut square has no file of its own");
  assert.ok(built.files["odbl/45_17.0.json"] || Object.keys(built.files).some((f) => f.startsWith("odbl/45_17.")));
  assert.equal(built.index.splits.open, undefined, "nothing is cut where nothing is dense");
});

test("rows on one point, which no cutting can part, continue in parts and none is lost", () => {
  const pile = Object.keys(built.files).filter((f) => /^odbl\/47_17(\.|-|\.json)/.test(f));
  assert.ok(pile.length >= 2, "more than one file: " + pile.join());
  assert.equal(pile.reduce((n, f) => n + built.files[f].rows.length, 0), 900);
  const stems = Object.keys(built.index.groups.odbl).filter((s) => s.startsWith("47_17"));
  assert.ok(stems.every((s) => !s.includes("-")));
  assert.ok(stems.some((s) => built.index.groups.odbl[s] > 1), "the finest tile says how many parts");
});

test("the reader finds every row within the radius, reading only the quarters its circle touches", () => {
  const km = (a, b, c, d) => { const p = Math.PI / 180, x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(x)); };
  const spots = [[45.51, 17.51], [45.99, 17.99], [45.0, 17.0], [46.5, 17.5], [47.25, 17.75], [48.9999, 17.9999], [-33.5, -71.5], [-34.0, -71.0], [44.95, 16.95], [45.5, 17.5]];
  const bytes = (files) => files.reduce((n, f) => n + built.sizes[f], 0);
  const square = Object.keys(built.files).filter((f) => /^odbl\/45_17[.-]/.test(f) || f === "odbl/45_17.json");
  const squareBytes = bytes(square);
  for (const [lat, lon] of spots) {
    const files = C.filesFor(lat, lon, 20, built.index);
    assert.ok(files.every((f) => built.files[f]), "every file asked for exists: " + files.filter((f) => !built.files[f]).join());
    assert.equal(new Set(files).size, files.length);
    const read = new Set(files.flatMap((f) => built.files[f].rows.map((r) => r.id)));
    for (const [s, id, y, x] of built.rows) if (km(lat, lon, y, x) <= 20) assert.ok(read.has(id), `${id} at ${y},${x} is within 20 km of ${lat},${lon} and was not read`);
  }
  // A spot in the thin corner of the dense square reads a small part of it, where an uncut square makes every place in it read all of it.
  const corner = C.filesFor(45.05, 17.05, 20, built.index).filter((f) => square.includes(f));
  assert.ok(bytes(corner) < squareBytes * 0.3, `the corner reads ${bytes(corner)} of the square's ${squareBytes} bytes`);
  assert.ok(C.filesFor(48.9999, 17.9999, 20, built.index).length <= 4, "a lone row in a far corner costs a few files");
});

test("a row too big for any file stops the build; it is never dropped", () => {
  const out = py(`reg = core.sources()
try:
    build.write_cells([("osm", {"id": "osm:n1", "kind": "church", "y": 1.5, "x": 1.5, "email": ["a@b.example"], "post": "x" * 90000})], reg, tempfile.mkdtemp())
    print(json.dumps("written"))
except ValueError as e:
    print(json.dumps(str(e)))`);
  assert.match(out, /one contact row is [\d,]+ bytes, over the 81,920/);
});

test("a square with nothing cut reads as before (the index has no `splits`)", () => {
  const index = { groups: { open: { "45_17": 2, "46_17": 1, "10_10": 1 }, odbl: { "45_16": 1 } } };
  assert.deepEqual(C.filesFor(45.5, 17.5, 20, index), ["open/45_17.json", "open/45_17-1.json"]);
  assert.deepEqual(C.filesFor(45.5, 17.01, 20, index).sort(), ["odbl/45_16.json", "open/45_17-1.json", "open/45_17.json"]);
});
