/* WHO TO CONTACT: the store and its adapters (scripts/contacts/) and the reader the pages use (public/js/contacts-near.js). Made-up rows,
   except the last two, which hold the committed store to its own rules and check that the page still asks for the script. No network. */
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
const py = (code, input) => JSON.parse(execFileSync("python3", ["-c", `import json, sys\nsys.path.insert(0, "scripts")\nfrom contacts import areas, core, harvest_osm, harvest_osm_areas, build\n${code}`],
  { cwd: ROOT, input: JSON.stringify(input ?? null), encoding: "utf8" }));

const OSM = { elements: [
  { type: "node", id: 1, lat: 45.1, lon: 17.2, tags: { amenity: "townhall", name: "Općina Primjer", "contact:email": "info@primjer.example;ana.horvat@primjer.example",
    phone: "+385 34 111 222; 12", website: "www.primjer.example", "addr:street": "Trg", "addr:housenumber": "1", "addr:postcode": "10000", "addr:city": "Primjer", wikidata: "Q5" } },
  { type: "way", id: 2, center: { lat: 45.2, lon: 17.3 }, tags: { landuse: "cemetery", operator: "Komunalac d.o.o." } },
  { type: "way", id: 3, center: { lat: 45.2, lon: 17.3 }, tags: { amenity: "grave_yard", operator: "Ivan Horvat" } },
  { type: "node", id: 4, lat: 45.1, lon: 17.2, tags: { amenity: "place_of_worship", "contact:email": "marko.horvat@gmail.com" } },
  { type: "node", id: 5, lat: 45.1, lon: 17.2, tags: { amenity: "cafe", email: "info@cafe.example" } }] };

test("an OpenStreetMap answer becomes rows: organisations and their own mailboxes, never a person", () => {
  const rows = py("print(json.dumps(sorted(harvest_osm.rows_from(json.load(sys.stdin), 'HR'), key=lambda r: r['id'])))", OSM);
  assert.deepEqual(rows.map((r) => r.id), ["osm:n1", "osm:w2"], "a person's name, a free-mail address and a café leave nothing");
  const hall = rows[0];
  assert.deepEqual(hall.email, ["info@primjer.example"]);
  assert.deepEqual(hall.tel, ["+385 34 111 222"]);
  assert.deepEqual(hall.web, ["https://www.primjer.example"]);
  assert.equal(hall.post, "Trg 1, 10000 Primjer");
  assert.deepEqual(hall.ids, ["osm:n1", "wd:Q5"]);
  assert.equal(hall.kind, "town-hall");
  assert.equal(rows[1].operator, "Komunalac d.o.o.");
});

test("opening hours, fax, the operator's Wikidata number and an ISIL come from OpenStreetMap, kept where they may be, and a country is split by region", () => {
  const out = py(`rows = {r["id"]: r for r in harvest_osm.rows_from({"elements": [
  {"type": "node", "id": 7, "lat": 46.0, "lon": 14.5, "tags": {"amenity": "archive", "name": "Arhiv", "email": "info@arhiv.example", "fax": "+386 1 222 3334", "opening_hours": "Mo-Fr 08:00-15:00; PH off",
   "operator": "Mestna občina Primjer", "operator:wikidata": "Q99", "ref:isil": "SI-AB1"}},
  {"type": "node", "id": 8, "lat": 46.0, "lon": 14.5, "tags": {"amenity": "place_of_worship", "name": "Cerkev", "email": "zupnija@cerkev.example", "opening_hours": "Su 09:00-12:00", "operator:wikidata": "Q98"}},
  {"type": "node", "id": 9, "lat": 46.0, "lon": 14.5, "tags": {"amenity": "library", "name": "Knjiznica", "website": "https://knjiznica.example", "opening_hours": "see http://x.example/@me"}}]}, "SI")}
# a country asked region by region: the regions, then one answer for each, nothing written by harvest()
calls = []
def fake(text, timeout=0):
    calls.append(text)
    if "ISO3166-2" in text:
        return {"elements": [{"type": "relation", "id": 11, "tags": {"ISO3166-2": "XX-A", "admin_level": "4", "name": "A"}},
                             {"type": "relation", "id": 12, "tags": {"ISO3166-2": "XX-B", "admin_level": "4", "name": "B"}},
                             {"type": "relation", "id": 13, "tags": {"ISO3166-2": "XX-B1", "admin_level": "6", "name": "B-one"}}]}
    n = 100 if "3600000011" in text else 200
    return {"elements": [{"type": "node", "id": n, "lat": 1.0, "lon": 2.0, "tags": {"amenity": "townhall", "name": "Hall", "email": "info@hall.example"}}]}
harvest_osm.ask = fake; harvest_osm.say = lambda m: None
got, n, how = harvest_osm.harvest("XX", "always")
print(json.dumps({"rows": rows, "ids": sorted(r["id"] for r in got), "n": n, "how": how, "calls": len(calls), "bad": core.check()}))`);
  assert.deepEqual(out.rows["osm:n7"].fax, ["+386 1 222 3334"]);
  assert.equal(out.rows["osm:n7"].hours, "Mo-Fr 08:00-15:00; PH off");
  assert.equal(out.rows["osm:n7"].operator_wd, "Q99");
  assert.deepEqual(out.rows["osm:n7"].ids, ["isil:SI-AB1", "osm:n7"]);
  assert.equal(out.rows["osm:n8"].hours, undefined, "hours are kept for the places a visitor goes to the desk of, not for every church");
  assert.equal(out.rows["osm:n8"].operator_wd, undefined, "an operator's number without an operator that reads as an organisation is dropped");
  assert.equal(out.rows["osm:n9"].hours, undefined, "text that is not opening hours is dropped");
  assert.deepEqual(out.ids, ["osm:n100", "osm:n200"]);
  assert.equal(out.how, "2 regions", "only the shallowest level of ISO3166-2 regions");
  assert.equal(out.calls, 3);
});

test("the Overpass client reads robots.txt in code, waits for a free slot, and refuses regions at two admin levels it was not told about", () => {
  const out = py(`import io, time, urllib.error, urllib.request
harvest_osm.say = lambda m: None
pages = {"https://b.example/api/status": ["Rate limit: 2\\nSlot available after: 2026-12-13T04:50:51Z, in 7 seconds.\\n", "Rate limit: 2\\n2 slots available now.\\n"], "https://a.example/robots.txt": "User-agent: *\\nDisallow: /api/\\n", "https://b.example/robots.txt": None, "https://c.example/robots.txt": 403}
def fake(req, timeout=0):
    body = pages[req.full_url]
    if isinstance(body, list):
        body = body.pop(0)
    if body is None:
        raise urllib.error.HTTPError(req.full_url, 404, "no", {}, None)
    if isinstance(body, int):
        raise urllib.error.HTTPError(req.full_url, body, "no", {}, None)
    return io.BytesIO(body.encode())
urllib.request.urlopen = fake
ok = [harvest_osm.robots_allows(u) for u in ("https://a.example/api/interpreter", "https://b.example/api/interpreter", "https://c.example/api/interpreter")]
slept = []
time.sleep = slept.append
harvest_osm.wait_for_slot("https://b.example/api/interpreter")
def regions(text, timeout=0):
    return {"elements": [{"type": "relation", "id": 1, "tags": {"ISO3166-2": "ZZ-A", "admin_level": "3", "name": "A"}},
                         {"type": "relation", "id": 2, "tags": {"ISO3166-2": "ZZ-B", "admin_level": "4", "name": "B"}}]}
harvest_osm.ask = regions
try:
    harvest_osm.regions_of("ZZ"); refused = False
except harvest_osm.Failed as e:
    refused = "LEVELS" in str(e)
harvest_osm.LEVELS["ZZ"] = (3, 4)
print(json.dumps({"ok": ok, "refused": refused, "slept": slept, "told": [c for _, c, _ in harvest_osm.regions_of("ZZ")]}))`);
  assert.deepEqual(out.ok, [false, true, false], "a disallowed path, no robots.txt, and a robots.txt that cannot be read (not asked)");
  assert.deepEqual(out.slept, [8], "the status page said a slot is free in 7 s: wait that long, then ask again and find one");
  assert.equal(out.refused, true);
  assert.deepEqual(out.told, ["ZZ-A", "ZZ-B"]);
});

test("the store is written the same way twice, and refuses a row an adapter could not have written", () => {
  const out = py(`import tempfile, os
d = tempfile.mkdtemp()
rows = harvest_osm.rows_from(json.load(sys.stdin), "HR")
p = core.write_source("osm", "HR", rows, "2026-01-01", d); a = open(p, "rb").read()
core.write_source("osm", "HR", list(reversed(rows)), "2026-02-02", d); b = open(p, "rb").read()
clean = core.check(d)
rows[0]["email"] = ["ana.horvat@primjer.example"]
core.write_source("osm", "SI", [dict(rows[0], id="osm:n99")], "2026-01-01", d)
print(json.dumps({"same": a == b, "clean": clean, "bad": core.check(d)}))`, OSM);
  assert.equal(out.same, true, "no new rows, no new bytes");
  assert.deepEqual(out.clean, []);
  assert.match(out.bad.join("\n"), /osm\/SI\.json\.gz osm:n99: holds something/);
});

test("the Atlas's own and Wikidata rows keep apart, a dead address is dropped, and coverage joins on identifiers only", () => {
  const out = py(`P = [{"id": "a", "name": "State Archives", "kind": "regional-archive", "countries": ["HR"], "url": "https://a.example/", "at": {"lat": 45, "lon": 16}, "wikidata": "Q1"},
     {"id": "shop", "name": "A shop", "kind": "commercial", "countries": ["HR"], "url": "https://s.example/"}]
own = {"emails": [{"email": "info@a.example", "state": "listed", "providers": ["a"]}, {"email": "old@a.example", "state": "dead", "providers": ["a"]}], "offices": []}
rows = build.atlas_rows(P, own, {"Q1": {"email": "old@a.example", "tel": "+385 1 222 333"}})
known = [("archive", ["wd:Q1"]), ("archive", ["provider:a", "wd:Q1"]), ("cemetery", ["osm:w2"]), ("cemetery", ["wd:Q9"])]
rows.append(("osm", {"id": "osm:w2", "kind": "cemetery", "ids": ["osm:w2"], "operator": "Komunalac d.o.o."}))
print(json.dumps({"rows": rows, "cov": build.coverage(known, rows)}))`);
  assert.deepEqual(out.rows.map((r) => r[0]), ["own", "wikidata", "osm"]);
  assert.deepEqual(out.rows[0][1].email, ["info@a.example"]);
  assert.equal(out.rows[1][1].email, undefined);
  const k = Object.fromEntries(out.cov.map((c) => [c.kind, c]));
  assert.deepEqual([k.archive.known, k.archive.reach, k.archive.email], [1, 1, 1], "one archive, listed twice");
  assert.deepEqual([k.cemetery.known, k.cemetery.reach, k.cemetery.managerOnly], [2, 0, 1]);
});

const SOURCES = { own: { rank: 1, title: "Record Atlas", licence: "x", url: "https://r.example/" }, osm: { rank: 3, title: "OpenStreetMap", licence: "ODbL 1.0", attribution: "© OpenStreetMap contributors", url: "https://o.example/" }, wikidata: { rank: 4, title: "Wikidata", licence: "CC0 1.0", url: "https://w.example/" } };
const ROWS = [
  { id: "wikidata:a", src: "wikidata", kind: "archive", name: "Wikidata name", y: 45.1, x: 17.2, ids: ["provider:a", "wd:Q1"], email: ["INFO@a.example"], tel: ["+385 (1) 222-333"] },
  { id: "osm:n7", src: "osm", kind: "archive", name: "Arhiv", y: 45.1001, x: 17.2001, ids: ["osm:n7", "wd:Q1"], email: ["info@a.example", "reading@a.example"], tel: ["+385 1 222 333"], web: ["https://a.example"] },
  { id: "osm:n8", src: "osm", kind: "church", name: "<img src=x onerror=1>", y: 45.12, x: 17.2, ids: ["osm:n8"], web: ["javascript:alert(1)"], post: ["x"] },
  { id: "osm:n9", src: "osm", kind: "church", name: "Far away", y: 46.5, x: 17.2, ids: ["osm:n9"], email: ["f@far.example"] }];

test("rows sharing an identifier become one institution, values said once, the better source first", () => {
  const list = C.entities(ROWS, SOURCES), arch = list.find((e) => e.kind === "archive");
  assert.equal(list.length, 3);
  assert.equal(arch.name, "Arhiv");
  assert.deepEqual(arch.email.map((h) => [h.v, h.src]), [["info@a.example", "osm"], ["reading@a.example", "osm"]]);
  assert.equal(arch.tel.length, 1);
  assert.deepEqual(arch.srcs, ["osm", "wikidata"]);
});

test("the section lists what is near, credits its sources, and writes nothing a source says as markup or as a script link", () => {
  const near = C.near(C.entities(ROWS, SOURCES), 45.1, 17.2, 20);
  assert.deepEqual(near.map((e) => e.kind), ["archive", "church"]);
  const html = C.section(near, SOURCES);
  assert.match(html, /Who to contact near here/);
  assert.match(html, /mailto:info@a\.example/);
  assert.match(html, /OpenStreetMap contributors<\/a> \(ODbL 1\.0\)/);
  assert.ok(!/<img|href="javascript:/i.test(html), html);
  assert.equal(C.section([], SOURCES), "", "nothing held is no heading, not an empty one");
});

test("only the squares the circle touches are asked for, with every part", () => {
  const index = { groups: { open: { "45_17": 2, "46_17": 1, "10_10": 1 }, odbl: { "45_16": 1 } } };
  assert.deepEqual(C.filesFor(45.5, 17.5, 20, index), ["open/45_17.json", "open/45_17-1.json"]);
  assert.deepEqual(C.filesFor(45.5, 17.01, 20, index).sort(), ["odbl/45_16.json", "open/45_17-1.json", "open/45_17.json"]);
});

test("loading reads the index, then those squares, and a square that fails is a failure and not «nobody here»", async () => {
  const asked = [], files = { "/contacts/index.json": { groups: { odbl: { "45_17": 1 } }, sources: SOURCES }, "/contacts/odbl/45_17.json": { rows: ROWS.slice(0, 3) } };
  const get = (u) => { asked.push(u); return files[u] ? Promise.resolve(files[u]) : Promise.reject(new Error(u)); };
  const r = await C.load("/", 45.1, 17.2, 20, get);
  assert.deepEqual(asked, Object.keys(files));
  assert.equal(r.list.length, 2);
  const box = {};
  await C.fill(box, "/", 45.1, 17.2, "wd:Q1", get);
  assert.match(box.innerHTML, /mailto:info@a\.example/);
  delete files["/contacts/odbl/45_17.json"];
  await assert.rejects(C.load("/", 45.1, 17.2, 20, get));
});

/* A square kilometre or so, as the ways of two boundaries: the second does not close. */
const pt = (lon, lat) => ({ lat, lon });
const way = (role, ...p) => ({ type: "way", role, geometry: p });
const BOUNDS = { elements: [
  { type: "relation", id: 10, tags: { boundary: "administrative", admin_level: "7", name: "Općina Primjer" }, members: [
    way("outer", pt(17, 45), pt(17.4, 45), pt(17.4, 45.4)), way("outer", pt(17, 45), pt(17, 45.4), pt(17.4, 45.4)),
    way("inner", pt(17.3, 45.3), pt(17.35, 45.3), pt(17.35, 45.35), pt(17.3, 45.35), pt(17.3, 45.3))] },
  { type: "relation", id: 11, tags: { boundary: "administrative", admin_level: "7", name: "Broken" }, members: [way("outer", pt(18, 45), pt(18.4, 45), pt(18.4, 45.4))] },
  { type: "relation", id: 12, tags: { boundary: "religious_administration", name: "Biskupija Primjer", "contact:email": "biskupija@primjer.example" }, members: [
    way("outer", pt(17, 45), pt(17.4, 45), pt(17.4, 45.4), pt(17, 45.4), pt(17, 45))] },
  { type: "relation", id: 13, tags: { boundary: "religious_administration", name: "Silent diocese" }, members: [
    way("outer", pt(17, 45), pt(17.4, 45), pt(17.4, 45.4), pt(17, 45.4), pt(17, 45))] },
  { type: "relation", id: 14, tags: { boundary: "religious_administration", name: "Neighbour's diocese", email: "biskupija@susjed.example" }, members: [
    way("outer", pt(19, 45), pt(19.4, 45), pt(19.4, 45.4), pt(19, 45.4), pt(19, 45))] }] };

test("an area suggests only the offices its own outline holds, and an outline that does not close suggests nobody", () => {
  const out = py(`halls = [r for r in harvest_osm.rows_from(json.load(sys.stdin)["osm"], "HR") if r["kind"] == "town-hall"]
far = dict(halls[0], id="osm:n50", y=46.5, ids=["osm:n50"])
found, broken = harvest_osm_areas.areas_from(json.loads(${JSON.stringify(JSON.stringify(BOUNDS))}), "HR", halls + [far])
import tempfile
d = tempfile.mkdtemp()
areas.write("osm", "HR", found, "2026-01-01", d)
clean = areas.check(d)
found[0]["rows"][0]["email"] = ["ana.horvat@primjer.example"]
areas.write("osm", "SI", [dict(found[0], id="osm:r99")], "2026-01-01", d)
print(json.dumps({"found": found, "broken": broken, "clean": clean, "bad": areas.check(d)}))`, { osm: OSM });
  assert.deepEqual(out.found.map((a) => [a.id, a.kind, a.rows.map((r) => r.id)]),
    [["osm:r10", "town-hall", ["osm:n1"]], ["osm:r12", "diocese", ["osm:r12"]]]);
  assert.equal(out.broken, 1);
  assert.deepEqual(out.found[0].box, [17, 45, 17.4, 45.4]);
  assert.deepEqual(out.clean, []);
  assert.match(out.bad.join("\n"), /areas osm\/SI\.json\.gz osm:r99 osm:n1: not an office/);
});

const SQUARE = [[17, 45], [17.4, 45], [17.4, 45.4], [17, 45.4], [17, 45]];
const HOLE = [[17.3, 45.3], [17.35, 45.3], [17.35, 45.35], [17.3, 45.35], [17.3, 45.3]];
const HALL = { id: "osm:n1", src: "osm", kind: "town-hall", name: "Općina Primjer", y: 45.1, x: 17.2, ids: ["osm:n1"], email: ["info@primjer.example"] };
const SEE = { id: "osm:r12", src: "osm", kind: "diocese", name: "Biskupija Primjer", y: 45.2, x: 17.2, ids: ["osm:r12"], email: ["biskupija@primjer.example"] };
const FILES = () => ({ "/contacts/index.json": { groups: { odbl: { "45_17": 1 } }, areas: { odbl: ["45_17"] }, sources: SOURCES },
  "/contacts/odbl/45_17.json": { rows: [ROWS[2], HALL] },
  "/contacts/odbl/areas/45_17.json": [["osm-r10", 17, 45, 17.4, 45.4], ["osm-r12", 17, 45, 17.4, 45.4], ["osm-r13", 17.9, 45, 18, 45.4]],
  "/contacts/odbl/area/osm-r10.json": { kind: "town-hall", name: "Općina Primjer", rings: [SQUARE, HOLE], rows: [HALL] },
  "/contacts/odbl/area/osm-r12.json": { kind: "diocese", name: "Biskupija <Primjer>", rings: [SQUARE], rows: [SEE] } });
const from = (files) => (u) => files[u] ? Promise.resolve(files[u]) : Promise.reject(new Error(u));

test("where an office inside carries the area's name, a neighbourhood office beside it is not suggested", () => {
  const out = py(`B = json.loads(${JSON.stringify(JSON.stringify(BOUNDS))})
halls = [{"id": "osm:n1", "kind": "town-hall", "name": "OPĆINA PRIMJER", "y": 45.1, "x": 17.2, "tel": ["+385 34 111 222"]},
         {"id": "osm:n2", "kind": "town-hall", "name": "Mjesni odbor", "y": 45.2, "x": 17.2, "email": ["info@odbor.example"], "tel": ["+385 34 111 333"]}]
found, _ = harvest_osm_areas.areas_from(B, "HR", halls)
print(json.dumps([r["id"] for r in found[0]["rows"]]))`);
  assert.deepEqual(out, ["osm:n1"]);
});

test("a spot is covered by the areas whose outline holds it, holes left out", async () => {
  const get = from(FILES());
  assert.deepEqual((await C.covering("/", 45.1, 17.2, get)).areas.map((a) => a.kind), ["town-hall", "diocese"]);
  assert.deepEqual((await C.covering("/", 45.32, 17.32, get)).areas.map((a) => a.kind), ["diocese"], "in the hole");
  assert.deepEqual((await C.covering("/", 44.1, 17.2, get)).areas, [], "a square with no list asks for nothing more");
});

test("a suggestion is made only where there is no contact, says it is one, and never passes as the ground's own", async () => {
  const files = FILES(), get = from(files), box = {};
  await C.fill(box, "/", 45.1, 17.2, "osm:w2", get, "cemetery");
  assert.match(box.innerHTML, /No contact held for this one yet/);
  assert.match(box.innerHTML, /Suggestion for a burial ground with no contact/);
  assert.match(box.innerHTML, /office&#39;s details|office's details, not the burial ground's own/);
  assert.match(box.innerHTML, /mailto:info@primjer\.example/);
  assert.doesNotMatch(box.innerHTML, /biskupija@/);
  await C.fill(box, "/", 45.1, 17.2, "osm:n8", get, "church");
  assert.match(box.innerHTML, /Suggestion for a parish/);
  assert.match(box.innerHTML, /Biskupija &lt;Primjer&gt;/);
  await C.fill(box, "/", 45.1, 17.2, "osm:n1", get, "cemetery");
  assert.doesNotMatch(box.innerHTML, /Suggestion/, "it has its own contact");
  await C.fill(box, "/", 45.1, 17.2, "wd:Q404", get, "libraries");
  assert.doesNotMatch(box.innerHTML, /Suggestion/);
  delete files["/contacts/odbl/area/osm-r10.json"];
  await C.fill(box, "/", 45.1, 17.2, "osm:n1", get, "church");
  assert.match(box.innerHTML, /mailto:info@primjer/, "a boundary that fails to load costs the suggestion, not the contact");
});

test("the place section suggests for the kinds nothing near answers, and stands on a suggestion alone", async () => {
  const c = await C.covering("/", 45.1, 17.2, from(FILES()));
  const alone = C.section([], SOURCES, c.areas);
  assert.match(alone, /Who might know/);
  assert.match(alone, /Suggestion for a burial ground/);
  assert.match(alone, /Suggestion for a parish/);
  const parish = C.near(C.entities([{ ...ROWS[2], email: ["zupa@primjer.example"] }], SOURCES), 45.1, 17.2, 20);
  const some = C.section(parish, SOURCES, c.areas);
  assert.match(some, /Suggestion for a burial ground/);
  assert.doesNotMatch(some, /Suggestion for a parish/);
  assert.equal(C.section([], SOURCES, []), "");
});

test("the build writes a list for every square a boundary reaches, one file an area, and drops a dead address", () => {
  const out = py(`import tempfile, os
d = tempfile.mkdtemp()
a = {"id": "osm:r10", "kind": "town-hall", "name": "P", "box": [16.9, 45.0, 17.1, 45.2], "rings": [[[16.9, 45], [17.1, 45], [17.1, 45.2], [16.9, 45]]],
     "rows": [{"id": "osm:n1", "kind": "town-hall", "y": 45.1, "x": 17.0, "email": ["old@a.example", "new@a.example"]}]}
gone = dict(a, id="osm:r11", rows=[{"id": "osm:n2", "kind": "town-hall", "y": 45.1, "x": 17.0, "email": ["old@a.example"]}])
index = {}
build.write_areas([("osm", a), ("osm", gone)], core.sources(), d, index, {"old@a.example"})
print(json.dumps({"index": index["areas"], "list": json.load(open(os.path.join(d, "odbl/areas/45_16.json"))), "files": sorted(os.listdir(os.path.join(d, "odbl/area"))),
                  "mail": json.load(open(os.path.join(d, "odbl/area/osm-r10.json")))["rows"][0]["email"]}))`);
  assert.deepEqual(out.index, { odbl: ["45_16", "45_17"] });
  assert.deepEqual(out.list, [["osm-r10", 16.9, 45, 17.1, 45.2]]);
  assert.deepEqual(out.files, ["osm-r10.json"]);
  assert.deepEqual(out.mail, ["new@a.example"]);
});

test("the committed store is sound", () => {
  assert.deepEqual(py("print(json.dumps(core.check() + areas.check()))"), []);
});

test("the place page carries the section and the script, and no contacts of its own", () => {
  const page = fs.readFileSync(path.join(SITE, "src/pages/place/[id].astro"), "utf8");
  assert.match(page, /<section id="contacts-near" data-lat=\{place\.lat\} data-lon=\{place\.lon\}/);
  assert.match(page, /js\/contacts-near\.js/);
});

/* OPENING HOURS (reading rooms): carried by the build, shown under the ways to reach the place, word for word and as text. */
const OPEN_ROW = { id: "francearchives:1", src: "wikidata", kind: "archive", name: "Archives de Rennes", y: 45.1, x: 17.2, ids: ["francearchives:1"], email: ["archives@rennes.example"],
  post: "18 avenue Jules-Ferry, 35000 Rennes", hours: "Le lundi de 13h30 à 17h, du mardi au vendredi de 9h à 17h" };
const APPT_ROW = { id: "francearchives:2", src: "wikidata", kind: "archive", name: "Archives d'Arras", y: 45.11, x: 17.2, ids: ["francearchives:2"], email: ["archives@arras.example"], hours: "Sur rendez-vous" };
const MIXED_ROW = { id: "francearchives:3", src: "wikidata", kind: "archive", name: "Archives de Cher", y: 45.12, x: 17.2, ids: ["francearchives:3"], email: ["archives@cher.example"],
  hours: "mar-ven 09:00-12:00 13:30-17:00 (sur rendez-vous le lundi)" };

test("the build carries `hours` into the one-degree squares, in the group of its own licence, and into an area's office", () => {
  const out = py(`import tempfile, os
d = tempfile.mkdtemp()
reg = core.sources()
rows = [("francearchives", {"id": "francearchives:1", "kind": "archive", "y": 45.1, "x": 17.2, "email": ["archives@rennes.example"], "hours": "Sur rendez-vous"}),
        ("osm", {"id": "osm:n1", "kind": "archive", "y": 45.2, "x": 17.2, "email": ["info@a.example"]})]
index = build.write_cells(rows, reg, d)
cells = {g: {f: json.load(open(os.path.join(d, g, f))) for f in os.listdir(os.path.join(d, g))} for g in ("open", "odbl")}
a = {"id": "osm:r10", "kind": "town-hall", "name": "P", "box": [17, 45, 17.4, 45.4], "rings": [[[17, 45], [17.4, 45], [17.4, 45.4], [17, 45]]],
     "rows": [{"id": "osm:n1", "kind": "town-hall", "y": 45.1, "x": 17.2, "email": ["info@p.example"], "hours": "lun-ven 9h-12h"}]}
build.write_areas([("osm", a)], reg, d, index, set())
print(json.dumps({"cells": cells, "area": json.load(open(os.path.join(d, "odbl/area/osm-r10.json")))["rows"][0],
  "group": [reg["francearchives"]["group"], reg["osm"]["group"]]}))`);
  assert.deepEqual(out.group, ["open", "odbl"]);
  assert.equal(out.cells.open["45_17.json"].rows[0].hours, "Sur rendez-vous");
  assert.equal(out.cells.odbl["45_17.json"].rows[0].hours, undefined, "the share-alike square does not take an open source's row, or its hours");
  assert.equal(out.area.hours, "lun-ven 9h-12h");
});

test("the store keeps `hours` to one line of at most 300 characters, and a row with only hours is still not a contact", () => {
  const out = py(`print(json.dumps([core.make_row({"id": "x:1", "kind": "archive", "email": ["archives@a.example"], "hours": "  Lundi\\n  9h-12h " + "x" * 400}),
                  core.make_row({"id": "x:2", "kind": "archive", "hours": "Sur rendez-vous"})]))`);
  assert.match(out[0].hours, /^Lundi 9h-12h x+$/);
  assert.equal(out[0].hours.length, 300);
  assert.equal(out[1], null);
});

test("an institution's opening hours are shown under how to reach it, labelled as the source's own words, with the source credit unchanged", () => {
  const list = C.near(C.entities([OPEN_ROW], SOURCES), 45.1, 17.2, 20);
  const html = C.section(list, SOURCES);
  assert.match(html, /Opening hours \(as the source states them\):<\/span> Le lundi de 13h30 à 17h, du mardi au vendredi de 9h à 17h<\/div>/);
  assert.ok(html.indexOf("mailto:archives@rennes.example") < html.indexOf("Opening hours"), "under the ways to reach it");
  assert.ok(html.indexOf("Opening hours") < html.indexOf("Source: Wikidata"), "before the credit line, which is the same as ever");
  assert.doesNotMatch(html, /By appointment/, "it gives times: no chip");
  assert.doesNotMatch(C.section(C.near(C.entities([ROWS[1]], SOURCES), 45.1, 17.2, 20), SOURCES), /Opening hours/, "a row with none says nothing about hours");
});

test("«By appointment» is a chip only where the source says so and gives no times", () => {
  const html = (r) => C.section(C.near(C.entities([r], SOURCES), 45.1, 17.2, 20), SOURCES);
  assert.match(html(APPT_ROW), /Sur rendez-vous <span class="ra-appt">By appointment<\/span>/);
  assert.doesNotMatch(html(MIXED_ROW), /By appointment/);
  assert.match(html(MIXED_ROW), /sur rendez-vous le lundi/, "the words are there as written");
  ["Termin nach Vereinbarung", "By appointment only", "su appuntamento", "Mit Termin", "per appuntamento"].forEach((t) => assert.equal(C.byAppointment(t), true, t));
  ["Lundi 9h-12h", "Mon-Fri 9:00-17:00", "Termine und Fristen", "Closed on Sundays", "terminal"].forEach((t) => assert.equal(C.byAppointment(t), false, t));
});

test("hours are text: markup in one is shown, never made; the better source's hours come first and the same words are said once", () => {
  const evil = { ...OPEN_ROW, hours: "<img src=x onerror=1> <script>alert(1)</script> 9h" };
  const html = C.section(C.near(C.entities([evil], SOURCES), 45.1, 17.2, 20), SOURCES);
  assert.ok(!/<img|<script/i.test(html), html);
  assert.match(html, /&lt;img src=x onerror=1&gt;/);
  const e = C.entities([{ ...OPEN_ROW, id: "w", src: "wikidata", ids: ["a", "b"], hours: "Mo 9h" }, { ...OPEN_ROW, id: "o", src: "osm", ids: ["b", "c"], hours: "MO 9H" },
    { ...OPEN_ROW, id: "o2", src: "osm", ids: ["c"], hours: "Mo-Fr 9h-17h" }], SOURCES);
  assert.equal(e.length, 1);
  assert.deepEqual(e[0].hours.map((h) => [h.v, h.src]), [["MO 9H", "osm"], ["Mo-Fr 9h-17h", "osm"]], "the best source first, the same words once");
  assert.match(C.hours(e[0]), /MO 9H/);
});

test("a dot's panel shows the hours inside its paragraph, and the suggested office shows its own", async () => {
  const files = { "/contacts/index.json": { groups: { open: { "45_17": 1 } }, sources: SOURCES }, "/contacts/open/45_17.json": { rows: [OPEN_ROW, APPT_ROW] } };
  const get = (u) => files[u] ? Promise.resolve(files[u]) : Promise.reject(new Error(u));
  const box = {};
  await C.fill(box, "/", 45.1, 17.2, "francearchives:2", get, "archive");
  assert.match(box.innerHTML, /<b>Contact<\/b><br>.*<br><span class="ra-hours">.*Sur rendez-vous <span class="ra-appt">By appointment<\/span><\/span><br><small>Source: Wikidata/);
  assert.doesNotMatch(box.innerHTML, /<div/, "a block would close the paragraph it sits in");
  const area = [{ kind: "diocese", name: "D", rows: [{ ...SEE, hours: "Lun 9h-12h" }] }];
  assert.match(C.suggest(area, "diocese", SOURCES), /Opening hours \(as the source states them\):<\/span> Lun 9h-12h/);
});

test("a mailbox that reads as a person's is never stored, a desk's is: given names, titles, an initial; not «maire», a patron, a town", () => {
  const cases = [["george@casinopc.org.au", "Casino Presbyterian Church", "Canterbury Street", true], ["frjohn@joy.example", "Joy Orthodox Church", "", true],
    ["pastorsteve@woff.example", "Word of Faith Church", "", true], ["peter.watkins4224@pm.me", "Saints Cyril Orthodox Church", "", true],
    ["karel.k@vp.pl", "Kościół pw. św. Michała", "", true], ["david@engage.example", "Engage Otago", "Saint David Street 26", true],
    ["info@casinopc.org.au", "Casino Presbyterian Church", "", false], ["maire@commune.example", "Mairie", "", false], ["grace@gracechurch.org", "Grace Church", "", false],
    ["martin.worb@kathbern.ch", "St. Martin", "3076 Worb", false], ["campbell_manager@sccl.org", "Campbell Express Library", "", false], ["ilia-f24@comune.example", "Comune di Ronchi", "", false],
    ["biblioteca.solaro@csbno.net", "Biblioteca comunale di Solaro", "", false]];
  const out = py("print(json.dumps([core.personal_mailbox(a, n, p) for a, n, p, _ in json.load(sys.stdin)]))", cases);
  assert.deepEqual(out, cases.map((c) => c[3]), JSON.stringify(cases.filter((c, i) => c[3] !== out[i])));
  const row = py("print(json.dumps(core.make_row(json.load(sys.stdin))))", { id: "osm:n9", kind: "church", name: "Casino Presbyterian Church", email: ["george@casinopc.org.au", "office@casinopc.org.au"],
    web: ["https://www.warmshowers.org/user/129037", "https://casinopc.example/"] });
  assert.deepEqual([row.email, row.web], [["office@casinopc.org.au"], ["https://casinopc.example/"]]);
});
