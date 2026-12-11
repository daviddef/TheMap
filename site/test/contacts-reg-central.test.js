/* REGISTER CONTACTS FOR GERMANY, THE NETHERLANDS AND THEIR NEIGHBOURS (scripts/contacts/harvest_dnb_isil.py, harvest_nl_oo.py,
   harvest_nl_rce_archives.py). Made-up saved answers (fixtures/dnb-isil-sample.json, fixtures/nl-oo-sample.xml) become the rows the store may hold:
   organisation mailboxes only, nothing about a staff member, positions only where the source or an exact address lookup gave one. No network. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.join(SITE, "..");
const py = (code) => JSON.parse(execFileSync("python3", ["-c", `import json, sys\nsys.path.insert(0, "scripts")\nfrom contacts import core, harvest_dnb_isil as dnb, harvest_nl_oo as oo, harvest_nl_rce_archives as rce, harvest_ch_bl as bl\n${code}`],
  { cwd: ROOT, encoding: "utf8" }));

test("the German ISIL file: the kind is read from the name, former and unplaced institutions and product codes are left out, nobody's own mailbox is kept", () => {
  const out = py(`doc = json.load(open("site/test/fixtures/dnb-isil-sample.json", encoding="utf-8"))
rows, skipped = dnb.rows_from(doc)
print(json.dumps({"rows": rows, "skipped": skipped}))`);
  const ids = Object.fromEntries(Object.entries(out.rows).map(([cc, r]) => [cc, r.map((x) => x.id)]));
  assert.deepEqual(ids.DE, ["isil:DE-9001", "isil:DE-9002", "isil:DE-MUS-9008"]);
  assert.deepEqual(ids.AT, ["isil:AT-9007"]);
  const lib = out.rows.DE[0];
  assert.equal(lib.name, "Stadtbücherei Beispielstadt", "the file's decomposed ü is composed again, so the name is read as a library");
  assert.equal(lib.kind, "library");
  assert.deepEqual(lib.email, ["stadtbuecherei@beispielstadt.example"], "a mailbox that names a person is left out");
  assert.deepEqual(lib.tel, ["+49 6000 12 34-56"], "«… und -57» is a second number written as a tail, and is not stored as a number");
  assert.deepEqual(lib.fax, ["+49 6000 99"]);
  assert.equal(lib.post, "Marktplatz 1, 12345 Beispielstadt");
  assert.equal(lib.hours, "Di und Do 15.00-18.00");
  assert.deepEqual(lib.ids, ["isil:DE-9001"]);
  assert.equal(out.rows.DE[1].kind, "archive");
  assert.equal(out.rows.DE[1].hours, "nach Vereinbarung", "the shared core keeps appointment-only wording as the source gives it (as for «Sur rendez-vous»); the hours are never inferred");
  assert.equal(out.rows.DE[2].kind, "museum", "a Gedenkstätte is a memorial site");
  assert.equal(out.skipped.former, 1);
  assert.equal(out.skipped["no-position"], 1);
  assert.equal(out.skipped["no-kind"], 1);
  assert.equal(out.skipped["outside-country"], 1);
});

test("the Dutch municipality register: the office's own block only, merged-away municipalities and ones without a position are left out", () => {
  const out = py(`orgs = oo.organisations("site/test/fixtures/nl-oo-sample.xml")
geo = {"gm9001": [53.0048, 6.7602]}
rows, missing = oo.rows_from(orgs, geo)
print(json.dumps({"tooi": [o[0] for o in orgs], "rows": rows, "missing": missing, "number": orgs[0][2][1], "postcode": orgs[0][2][2]}))`);
  assert.deepEqual(out.tooi, ["gm9001", "gm9003"], "gm9002 has an end date");
  assert.deepEqual(out.missing, ["gm9003"]);
  assert.equal(out.number, "5A");
  assert.equal(out.postcode, "9461BH");
  const [row] = out.rows;
  assert.equal(row.id, "tooi:gm9001");
  assert.equal(row.kind, "town-hall");
  assert.deepEqual(row.email, ["gemeente@voorbeeld.example"], "the general mailbox; a named mayor's mailbox, nested in the staff list, is never read");
  assert.deepEqual(row.tel, ["14 0592"]);
  assert.equal(row.post, "Spiekersteeg 5A, 9461 BH Gieten");
  assert.deepEqual(row.web, ["https://www.voorbeeld.example"]);
  assert.equal(JSON.stringify(row).includes("Voorbeeld, A"), false);
});

test("the Dutch archive layer: a stable id from what identifies the location, the postcode spaced, a website kept", () => {
  const out = py(`doc = {"features": [
 {"geometry": {"type": "Point", "coordinates": [4.9089, 52.376]}, "properties": {"naam_archief": "Gemeentearchief Voorbeeld", "straatnaam": "Kade", "huisnummer": 151, "toevoeging": " ",
  "postcode": "1011DL", "woonplaats": "Amsterdam", "type_vestiging": "hoofdvestiging", "url_website": "https://archief.example/"}},
 {"geometry": {"type": "Point", "coordinates": [40.0, 10.0]}, "properties": {"naam_archief": "Buiten Nederland", "straatnaam": "X", "huisnummer": 1, "postcode": "1011DL", "woonplaats": "Y"}}]}
a, b = rce.rows_from(doc), rce.rows_from(doc)
print(json.dumps({"a": a, "same": a == b}))`);
  assert.equal(out.a.length, 1, "a point outside the Netherlands is left out");
  assert.equal(out.same, true, "the id does not change between runs");
  assert.match(out.a[0].id, /^nl-rce:[0-9a-f]{12}$/);
  assert.equal(out.a[0].post, "Kade 151, 1011 DL Amsterdam");
  assert.equal(out.a[0].kind, "archive");
});

test("Basel-Landschaft's municipal administrations: the BFS number is the id, the administration's own mailbox is kept, a point outside the canton is not", () => {
  const out = py(`doc = {"features": [
 {"geometry": {"type": "Point", "coordinates": [7.599, 47.465]}, "properties": {"bfs_nummer": "2761", "name": "Gemeinde Beispiel", "post_adresse": "Hauptstrasse 23", "plz": "4147",
  "ort": "Beispiel", "telefon": "061 756 77 77", "fax": "061 756 77 69", "e_mail": "gemeindeverwaltung@beispiel.example", "website": "https://www.beispiel.example/"}},
 {"geometry": {"type": "Point", "coordinates": [2.3, 48.8]}, "properties": {"bfs_nummer": "9999", "name": "Gemeinde Anderswo", "e_mail": "info@anderswo.example"}}]}
print(json.dumps(bl.rows_from(doc)))`);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].id, out[0].kind, out[0].email, out[0].tel, out[0].post], ["bfs:2761", "town-hall", ["gemeindeverwaltung@beispiel.example"], ["061 756 77 77"], "Hauptstrasse 23, 4147 Beispiel"]);
});

test("the stores pass the store's own check, so no adapter writes what another may not", () => {
  const out = py(`print(json.dumps([p for p in core.check() if p.startswith(("contacts dnb-isil", "contacts nl-"))]))`);
  assert.deepEqual(out, []);
});
