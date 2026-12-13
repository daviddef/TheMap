/* WIKIDATA CONTACTS FOR EVERY INSTITUTION (scripts/contacts/harvest_wikidata.py). Saved, made-up SPARQL answers (fixtures/wikidata-contacts.json:
   stage A = the items with a property, stage B = their country and labels) become the rows the store may hold. No network. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.join(SITE, "..");
const FIXTURE = JSON.parse(fs.readFileSync(path.join(SITE, "test/fixtures/wikidata-contacts.json"), "utf8"));
const py = (code, input) => JSON.parse(execFileSync("python3", ["-c", `import json, sys\nsys.path.insert(0, "scripts")\nfrom contacts import core, build, harvest_wikidata as h\n${code}`],
  { cwd: ROOT, input: JSON.stringify(input ?? null), encoding: "utf8" }));
const ROWS = `d = json.load(sys.stdin)
items = h.collect_a([(x["kind"], x["prop"], x["bindings"]) for x in d["stageA"]])
rows, dropped = h.rows_from(items, h.collect_b([d["stageB"]]))
`;

test("a Wikidata answer becomes rows, a country each: organisation mailboxes only, the local name, the kind by priority", () => {
  const { rows, dropped } = py(ROWS + "print(json.dumps({'rows': rows, 'dropped': dropped}))", FIXTURE);
  assert.deepEqual(Object.keys(rows).sort(), ["AT", "HR", "SI"]);
  const q1 = rows.HR.find((r) => r.id === "wd:Q1");
  assert.equal(q1.kind, "archive", "an archive that is also a library is stored as an archive");
  assert.equal(q1.name, "Hrvatski državni arhiv", "the local-language label before the English one");
  assert.deepEqual(q1.email, ["info@arhiv.example.hr"], "a mailbox that names a person is left out");
  assert.deepEqual(q1.tel, ["+385 1 480 1999"], "«12» is not a number");
  assert.equal(q1.post, "Marulićev trg 21, 10000 Zagreb", "the address in the country's own language");
  assert.deepEqual(q1.ids, ["wd:Q1"]);
  assert.equal(q1.url, "https://www.wikidata.org/wiki/Q1");
  assert.deepEqual([q1.y, q1.x], [45.81, 15.97]);
  assert.equal(rows.SI[0].id, "wd:Q2", "no P17: the country of its P131");
  assert.deepEqual(rows.HR.map((r) => r.id), ["wd:Q1", "wd:Q3"], "a cemetery with only a named operator is kept; a church with only a person's mailbox is not");
  assert.equal(rows.HR[1].operator, "Gradska groblja d.o.o.");
  assert.equal(rows.AT[0].operator, undefined, "two operators: which runs the place is not guessed");
  assert.deepEqual(dropped, { "no-country": 1, "no-row": 1 }, "an item with no country is counted, and so is one that left nothing; a coordinate off the Earth never enters");
});

test("what is stored passes the store's own check, is written the same bytes twice, and joins the providers' Wikidata rows on the Q-id", () => {
  const out = py(ROWS + `import tempfile
folder = tempfile.mkdtemp()
for cc, rs in rows.items():
    core.write_source("wikidata", cc, rs, "2026-01-01", folder)
first = {cc: open(core.write_source("wikidata", cc, rs, "2026-01-01", folder), "rb").read() for cc, rs in rows.items()}
second = {cc: open(core.write_source("wikidata", cc, list(reversed(rs)), "2026-02-02", folder), "rb").read() for cc, rs in rows.items()}
stored = [("wikidata", r) for rs in rows.values() for r in rs]
P = [{"id": "dah", "name": "Hrvatski državni arhiv", "kind": "national-archive", "countries": ["HR"], "url": "https://a.example/", "at": {"lat": 45.81, "lon": 15.97}, "wikidata": "Q1"}]
mine = build.atlas_rows(P, {}, {"Q1": {"tel": "+385 1 480 1999"}})
known = [("archive", ["provider:dah", "wd:Q1"])]
cov = build.coverage(known, mine + stored)
print(json.dumps({"same": first == second, "problems": core.check(folder), "registered": core.sources()["wikidata"]["stored"],
                  "archives": [c for c in cov if c["kind"] == "archive"], "ids": sorted({r["id"] for _, r in mine + stored if "wd:Q1" in r.get("ids", [])})}))`, FIXTURE);
  assert.equal(out.same, true, "no new rows, no new bytes");
  assert.equal(out.registered, true, "sources.json says the Wikidata rows are stored");
  assert.deepEqual(out.problems.filter((p) => !/no registered source/.test(p)), [], "make_row() would write every stored row as it stands");
  assert.deepEqual(out.ids, ["wd:Q1", "wikidata:dah"], "the provider's row and the stored row are two rows of one source");
  assert.deepEqual([out.archives[0].known, out.archives[0].reach, out.archives[0].email], [1, 1, 1], "joined on the Q-id: one archive, not two");
});

test("a time-out splits the query by country; a block is not worked round", () => {
  const out = py(`calls = []
class Slow:
    def __call__(self, q):
        calls.append(q)
        n = q.count("wd:Q") - 1     # the class
        if "VALUES ?k" not in q or q.split("VALUES ?k {")[1].split("}")[0].count("wd:") > 2:
            raise h.TooLong("t")
        return [{"item": {"value": "http://www.wikidata.org/entity/Q9"}}]
r = h.ask_property(Slow(), "P968", "Q166118", ["Q1", "Q2", "Q3", "Q4", "Q5"], log=lambda s: None)
class Gone:
    def __call__(self, q):
        raise h.TooLong("t")
try:
    h.ask_property(Gone(), "P968", "Q166118", ["Q1", "Q2"], log=lambda s: None)
    err = ""
except h.Declined as e:
    err = str(e)
print(json.dumps({"answers": len(r), "queries": len(calls), "err": err}))`);
  assert.ok(out.answers >= 2, "every half was asked");
  assert.match(out.err, /too long even alone/);
});

test("what is kept: every item with an e-mail or a number; a church, ground or museum with only a website only in a story country, and none with only an address", () => {
  const out = py(`def item(kind, cc, **have):
    base = {"kinds": {kind}, "at": (1, 1), "cc": set(cc), "email": set(), "tel": set(), "web": set(), "post": {}, "operator": set()}
    base.update(have)
    return base
items = {"Q1": item("church", ["ES"], email={"mailto:info@x.example"}), "Q2": item("church", ["ES"], web={"https://a.example"}),
         "Q3": item("church", ["IT"], web={"https://b.example"}), "Q4": item("church", [], web={"https://c.example"}),
         "Q5": item("archive", ["ES"], web={"https://d.example"}), "Q6": item("cemetery", ["ES"], operator={"Q9"}),
         "Q7": item("museum", ["HR"], post={"": {"Trg 1, Zagreb"}}), "Q8": item("museum", ["HR"], web={"https://e.example"}, post={"": {"Trg 1, Zagreb"}})}
kept, left = h.keep(items)
print(json.dumps({"kept": sorted(kept), "left": left}))`);
  assert.deepEqual(out.kept, ["Q1", "Q3", "Q5", "Q6", "Q8"]);
  assert.equal(out.left, 3, "Spain's church with a website, the one with no country, and the museum with only an address");
});

/* THE STORED WIKIDATA ROWS FIT THE CELL LIMIT. Every row held in data/contacts/wikidata/ is run through the real cell writer (build.write_cells) into a
   temporary folder: no file may weigh more than build.LIMIT (81,920 bytes), and every row must be in exactly one file, so nothing is dropped to fit. */
test("all stored Wikidata rows build into cells at or under the limit, with no row dropped", () => {
  const out = JSON.parse(execFileSync("python3", ["-c", `
import json, os, sys, tempfile
sys.path.insert(0, "scripts")
from contacts import core, build
reg = core.sources()
rows = [(s, r) for s, p in core.stored_files() if s == "wikidata" for r in core.read_file(p)["rows"]]
d = tempfile.mkdtemp()
build.write_cells(rows, reg, d)
n_placed = sum(1 for _, r in rows if "y" in r)
seen = {}
big = []
for g in os.listdir(d):
    gd = os.path.join(d, g)
    if not os.path.isdir(gd) or g != "open": continue
    for f in os.listdir(gd):
        p = os.path.join(gd, f)
        if not f.endswith(".json") or not os.path.isfile(p): continue
        if os.path.getsize(p) > build.LIMIT: big.append(f)
        for r in json.load(open(p))["rows"]: seen[r["id"]] = seen.get(r["id"], 0) + 1
print(json.dumps({"rows": len(rows), "placed": n_placed, "stored": len(seen), "twice": sum(1 for v in seen.values() if v > 1), "big": big, "limit": build.LIMIT}))
`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }));
  assert.equal(out.limit, 81920);
  assert.deepEqual(out.big, [], "no cell over the limit");
  assert.ok(out.rows > 200000, "the whole set is read");
  assert.equal(out.stored, out.placed, "every placed row is in a cell");
  assert.equal(out.twice, 0);
});

/* NOTHING ABOUT A PERSON. Every stored Wikidata address is read again by core.personal_mailbox() with the given-name catalogue as it stands now (the
   harvest ran against a smaller one; scripts/contacts/rescrub.py drops what a larger one flags). None may read as a person's. */
test("no stored Wikidata e-mail address reads as a person's", () => {
  const out = JSON.parse(execFileSync("python3", ["-c", `
import json, sys
sys.path.insert(0, "scripts")
from contacts import core
bad, n = [], 0
for s, p in core.stored_files():
    if s != "wikidata": continue
    for r in core.read_file(p)["rows"]:
        for e in r.get("email", []):
            n += 1
            if core.personal_mailbox(e, f"{r.get('name', '')} {r.get('operator', '')}", r.get("post", "")): bad.append([r["id"], e])
print(json.dumps({"n": n, "bad": bad}))
`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }));
  assert.ok(out.n > 60000, "the addresses are read");
  assert.deepEqual(out.bad, []);
});
