/* REGISTER CONTACTS FOR THE ENGLISH-SPEAKING WORLD (scripts/contacts/harvest_us_imls.py, harvest_ca_odcaf.py, harvest_au_qld_libraries.py,
   harvest_gb_ni_libraries.py, harvest_ie_heritage_council.py, harvest_gb_tna_archives.py, geo_grids.py, anglo_text.py). Made-up saved answers
   (fixtures/anglo/) become the rows the store may hold: a desk mailbox and never a person's, positions only where the source gave one, hours as the
   source words them. No network. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.join(SITE, "..");
const py = (code) => JSON.parse(execFileSync("python3", ["-c", `import csv, io, json, sys\nsys.path.insert(0, "scripts")\nfrom contacts import core, geo_grids, anglo_text, harvest_us_imls as us, harvest_ca_odcaf as ca, harvest_au_qld_libraries as qld, harvest_gb_ni_libraries as ni, harvest_ie_heritage_council as ie, harvest_gb_tna_archives as tna, harvest_us_nara as nara\nF = "site/test/fixtures/anglo/"\n${code}`],
  { cwd: ROOT, encoding: "utf8" }));

test("US Public Libraries Survey: buildings only, capitals read as names, territories filed under their own code", () => {
  const rows = py(`recs = list(csv.DictReader(open(F + "us-imls-outlet.csv", encoding="latin-1")))
print(json.dumps(sorted(us.rows_from(recs), key=lambda r: r["id"])))`);
  assert.deepEqual(rows.map((r) => r.id), ["us-imls:AK9001-002", "us-imls:AK9002-002", "us-imls:PR9005-001"],
    "a bookmobile, a temporarily closed outlet, an outlet without a position and one outside the mapped range leave nothing");
  assert.equal(rows[0].name, "Example Point Public Library");
  assert.deepEqual(rows[0].tel, ["+1 907 235 5692"]);
  assert.equal(rows[0].post, "34020 North Fork Road, Example Point, AK 99556");
  assert.equal(rows[1].name, "Dermott O'Toole Memorial Library", "the survey's backtick is an apostrophe");
  assert.equal(rows[1].post, "707 West 1st Avenue, Sampletown, AK 99000");
  assert.equal(rows[0].kind, "library");
  assert.equal(rows[2].cc, "PR");
  assert.equal(rows[0].email, undefined, "the survey has no e-mail column and none is invented");
});

test("Canada's ODCAF: libraries, archives and museums with a position and a street; the town is the census subdivision, not the unreliable City column", () => {
  const rows = py(`recs = ca.read_zip.__globals__["csv"].DictReader(io.StringIO(open(F + "ca-odcaf.csv", "rb").read().decode("cp1252")))
print(json.dumps(sorted(ca.rows_from(list(recs)), key=lambda r: r["id"])))`);
  assert.deepEqual(rows.map((r) => [r.id, r.kind]), [["ca-odcaf:1", "library"], ["ca-odcaf:2", "archive"], ["ca-odcaf:3", "museum"]],
    "an artist, a row with no position and a row with no street are left out");
  assert.equal(rows[0].name, "Bibliothèque De Exemple");
  assert.equal(rows[0].post, "309 Rue Notre-Dame, Exemple-sur-Lac, QC J0H 1W0");
  assert.equal(rows[1].post, "3303 Hillsdale Street, Regina, SK S4S 6W9");
  assert.equal(rows[0].tel, undefined);
});

test("Queensland's public libraries: hours day by day as the library words them, a desk mailbox kept, a person's dropped, mobile libraries left out", () => {
  const rows = py(`recs = list(csv.DictReader(io.StringIO(open(F + "au-qld.csv", encoding="utf-8").read())))
print(json.dumps(sorted(qld.rows_from(recs), key=lambda r: r["id"])))`);
  assert.equal(rows.length, 2);
  const lib = rows.find((r) => r.name === "Example Library");
  assert.equal(lib.id, "au-qld-libraries:example-regional-council/example-library");
  assert.equal(lib.url, "https://plconnect.example.qld.gov.au/directory/example-regional-council/example-library", "the file's tripled host is cut to one");
  assert.deepEqual(lib.email, ["library@example.qld.gov.au"], "sarahl@ is a one-word mailbox that is not a desk, so it is not kept");
  assert.deepEqual(lib.tel, ["+61 7 4902 1501"]);
  assert.match(lib.hours, /^Mon 9:00am-1:00pm; 2:00-5:00pm; Tue 9:00am-5:00pm;/);
  assert.match(lib.hours, /Sun Closed$/);
  assert.equal(lib.post, "71 Springs Road, Example Heads, QLD 4677");
  assert.equal(lib.operator, "Example Regional Council");
  const studies = rows.find((r) => r.name === "Local Studies Room");
  assert.equal(studies.email, undefined, "first.last@ names a person");
  assert.equal(studies.hours, "Mon By appointment only");
  assert.deepEqual(studies.tel, ["+61 7 4902 1502"]);
});

test("Northern Ireland's libraries: Irish Grid to WGS84 lands on the building, placeholder rows are dropped", () => {
  const rows = py(`recs = list(csv.DictReader(io.StringIO(open(F + "ni-libraries.csv", encoding="utf-8").read())))
print(json.dumps(ni.rows_from(recs)))`);
  assert.equal(rows.length, 1);
  const [r] = rows;
  assert.ok(Math.abs(r.y - 54.6027) < 0.002 && Math.abs(r.x + 5.9315) < 0.003, `Belfast Central Library is at 54.6027, -5.9315, got ${r.y}, ${r.x}`);
  assert.deepEqual(r.tel, ["+44 28 9050 9150"]);
  assert.equal(r.post, "124 Royal Avenue, Belfast, BT1 1EA");
  assert.equal(r.cc, "GB");
  assert.match(r.operator, /^Libraries NI/);
});

test("Irish Transverse Mercator: a known point converts to degrees", () => {
  const [lat, lon] = py(`print(json.dumps(geo_grids.itm_to_wgs84(711300, 940638)))`);
  assert.ok(Math.abs(lat - 55.2004) < 0.001 && Math.abs(lon + 6.2516) < 0.001);
});

test("Heritage Council museums, collections and archives: kind from the name, Northern Ireland entries under GB, desk mailboxes only, free mail only where it names the place", () => {
  const rows = py(`recs = list(csv.DictReader(io.StringIO(open(F + "ie-heritage-council.csv", "rb").read().decode("cp1252"))))
print(json.dumps(sorted(ie.rows_from(recs), key=lambda r: r["id"])))`);
  assert.deepEqual(rows.map((r) => [r.id, r.kind, r.cc]), [["ie-heritage-council:1", "museum", "GB"], ["ie-heritage-council:2", "archive", "IE"], ["ie-heritage-council:3", "museum", "IE"]],
    "the row without a position is left out");
  assert.deepEqual(rows[0].tel, ["+44 28 2076 2942"]);
  assert.deepEqual(rows[1].email, ["info@example.ie"], "jbloggs@ is not a desk");
  assert.deepEqual(rows[1].tel, ["074 9153900"]);
  assert.deepEqual(rows[1].web, ["http://www.example.ie/archives/"]);
  assert.deepEqual(rows[2].tel, ["+353 21 555 0101"]);
  assert.equal(rows[2].email, undefined, "a free-mail address that does not name the institution");
});

test("The National Archives' directory: UK repositories with a postcode found, hours and appointment words kept, desk mailbox only", () => {
  const rows = py(`details = json.load(open(F + "gb-tna-details.json", encoding="utf-8"))
pos = {"EX1 3FE": (53.139674, -1.55184), "EH1 1AA": (55.95, -3.19)}
print(json.dumps(sorted([r for r in (tna.row_from(d, pos) for d in details) if r], key=lambda r: r["id"])))`);
  assert.deepEqual(rows.map((r) => r.id), ["gb-tna-archives:A9001", "gb-tna-archives:A9002"],
    "a repository outside the UK and one whose postcode has no position are left out");
  const [ro, uni] = rows;
  assert.equal(ro.kind, "archive");
  assert.deepEqual(ro.email, ["record.office@exampleshire.example.gov.uk"]);
  assert.deepEqual(ro.tel, ["+44 1629 538 347"]);
  assert.equal(ro.hours, "Tuesday-Friday 9.30-5; last Saturday of month 9.30-12, 1-4; Book in advance");
  assert.equal(ro.post, "New Street, Exampleton, EX1 3FE");
  assert.equal(ro.url, "https://discovery.nationalarchives.gov.uk/details/a/A9001");
  assert.equal(uni.email, undefined, "j.smith@ names a person");
  assert.deepEqual(uni.tel, ["+44 131 555 0101"]);
});

test("NARA's own pages: research facilities only, address, telephone, role mailbox and research hours read from the page, and no position means no row", () => {
  const out = py(`facs = nara.facilities(open(F + "us-nara-locations.html", encoding="utf-8").read())
info = nara.read_page(open(F + "us-nara-page.html", encoding="utf-8").read())
print(json.dumps({"facs": facs, "info": info, "row": nara.row_from(facs[0], info, (33.5, -84.3)), "none": nara.row_from(facs[0], info, None)}))`);
  assert.equal(out.facs.length, 1, "a Federal Records Center is not a research room");
  assert.equal(out.facs[0].url, "https://www.archives.gov/exampleton/");
  assert.equal(out.info.tel, "+1 555 010 0199");
  assert.equal(out.info.email, "exampleton.archives@nara.gov");
  assert.equal(out.info.hours, "The research room is open by appointment only, Monday–Friday, 9 a.m. to 4 p.m.");
  assert.equal(out.row.id, "us-nara:exampleton");
  assert.equal(out.row.kind, "archive");
  assert.deepEqual(out.row.email, ["exampleton.archives@nara.gov"]);
  assert.equal(out.none, null);
});

test("a stored file of these sources is written the same way twice and passes the store's own check", () => {
  const out = py(`import tempfile
d = tempfile.mkdtemp()
recs = list(csv.DictReader(io.StringIO(open(F + "ni-libraries.csv", encoding="utf-8").read())))
rows = ni.rows_from(recs)
p = core.write_source("gb-ni-libraries", "GB", rows, "2026-01-01", d); a = open(p, "rb").read()
core.write_source("gb-ni-libraries", "GB", list(reversed(rows)), "2026-02-02", d)
print(json.dumps({"same": a == open(p, "rb").read(), "problems": core.check(d)}))`);
  assert.equal(out.same, true);
  assert.deepEqual(out.problems, []);
});

test("TNA Discovery: the editors' line breaks and links become plain words", () => {
  const out = py(`print(json.dumps([tna.plain("Library <br /><br />Royal Welsh College<br />Castle Grounds", ", "), tna.plain('See <a href="https://x.example/h" target="_blank">website</a> &amp; ask')]))`);
  assert.equal(out[0], "Library, Royal Welsh College, Castle Grounds");
  assert.equal(out[1], "See website & ask");
});
