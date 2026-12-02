/* A PLACE'S WHOLE LIST OF BOOKS, ITS OTHER NAMES, AND WHERE THE IDS ARE LISTED. Brett Farley ran his own tree against the published data files and
 * found three things a script cannot get round: the place file lists 60 books however many there are, a place drawn from the gazetteer says `names: []`
 * when the gazetteer knows another name, and the ids are not guessable. These tests run the build's own helpers. Places, books and names are invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8");
function py(body) {
  const code = `
import sys, json
sys.path.insert(0, "../scripts")
import importlib.util
spec = importlib.util.spec_from_file_location("b", "../scripts/build.py"); b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
${body}`;
  return JSON.parse(execFileSync("python3", ["-c", code], { cwd: path.join(here, ".."), encoding: "utf8" }));
}

test("every book of a place is listed as a short row, oldest first, a book with no dates last, and the address is rebuilt from the row", () => {
  const out = py(`
fsurl = lambda col, wp: b._fs_image_url(col, wp)
vols = [
  {"t": "Zeta", "from": None, "to": None, "waypoint": "ZZ01-AAA:1,2", "url": fsurl("111", "ZZ01-AAA:1,2")},
  {"t": "Alpha", "from": None, "to": None, "waypoint": "ZZ02-BBB:3,4", "url": fsurl("111", "ZZ02-BBB:3,4")},
  {"t": "Births 1850-1860", "from": 1850, "to": 1860, "waypoint": "ZZ03-CCC", "url": "https://example.invalid/not-familysearch"},
  {"t": "Deaths 1700", "from": 1700, "to": 1750, "waypoint": "ZZ04-DDD:5,6", "url": fsurl("222", "ZZ04-DDD:5,6")},
]
rows = b.paged_rows(vols)
back = [b._fs_image_url(r[4], r[3]) for r in rows if len(r) == 5]
sys.stdout.write(json.dumps({"rows": rows, "back": back, "same": [v["url"] for v in vols if v["t"] in ("Zeta", "Alpha", "Deaths 1700")], "max": b.PAGED_MAX}))`);
  assert.deepEqual(out.rows.map((r) => r[0]), ["Deaths 1700", "Births 1850-1860", "Alpha", "Zeta"]);
  assert.deepEqual(out.rows[0], ["Deaths 1700", 1700, 1750, "ZZ04-DDD:5,6", "222"], "a FamilySearch book is five fields: the address is the collection and the waypoint");
  assert.deepEqual(out.rows[1], ["Births 1850-1860", 1850, 1860, "ZZ03-CCC", null, "https://example.invalid/not-familysearch"], "any other address travels whole");
  assert.deepEqual(out.back.sort(), out.same.sort(), "the rebuilt address is the one the place file holds");
  assert.equal(out.max, 2000);
});

test("a place drawn from the gazetteer carries the gazetteer's other names, from the right place only, and never its own name again", () => {
  const out = py(`
wanted = [{"id": "g-town-za", "name": "Town", "country": "ZA", "lat": -33.30, "lon": 26.53},
          {"id": "g-other-za", "name": "Other", "country": "ZA", "lat": -30.0, "lon": 25.0},
          {"id": "g-nocoord-za", "name": "Nocoord", "country": "ZA", "lat": None, "lon": None}]
rows = [{"n": "Town", "k": "ZA", "y": -33.3042, "x": 26.5328, "a": ["Newname", "TOWN", "Oldname", "Ténow"]},
        {"n": "Town", "k": "ZA", "y": -10.0, "x": 10.0, "a": ["Elsewhere"]},
        {"n": "Town", "k": "NO", "y": -33.30, "x": 26.53, "a": ["Wrongcountry"]},
        {"n": "Nocoord", "k": "ZA", "y": 1, "x": 1, "a": ["x"]}]
sys.stdout.write(json.dumps(b.gazetteer_aka(wanted, rows)))`);
  assert.deepEqual(out, { "g-town-za": ["Newname", "Oldname", "Ténow"] });
});

test("the build writes the list files and the ids file, and the data page says what each holds", () => {
  const b = read("../scripts/build.py"), d = read("src/pages/data.astro");
  assert.match(b, /"volumesAt"\] = "pv\/"/);
  assert.match(b, /place-ids\.json/);
  assert.match(b, /if detail\["volumesTotal"\] <= PAGED_MAX/);
  for (const must of ["/pv/<place-id>.json", "/place-ids.json", "volumesAt", "`rank`", "`km` is the distance", "`aka`", "ONLY THE OUTLINE"]) assert.ok(d.includes(must), must);
  assert.ok(!/its archives, and what this atlas holds there/.test(d), "the country files do not hold archives");
});
