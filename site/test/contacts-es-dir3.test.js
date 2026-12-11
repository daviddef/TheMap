/* WHO TO CONTACT, Spain: the adapter scripts/contacts/harvest_es_dir3.py run on made-up records that have the shape DIR3 and the IGN's NGMEP publish.
   No network, no real person. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const py = (code, input) => JSON.parse(execFileSync("python3", ["-c", `import json, sys\nsys.path.insert(0, "scripts")\nfrom contacts import core, harvest_es_dir3 as es\n${code}`],
  { cwd: ROOT, input: JSON.stringify(input ?? null), encoding: "utf8" }));

const unit = (code, name, mail, extra = {}) => ({ C_ID_UD_ORGANICA: code, C_DNM_UD_ORGANICA: name, C_ID_TIPO_ENT_PUBLICA: "AY", C_ID_ESTADO: "V", CONTACTOS: mail, ...extra });
const ent = (codine, nombre, capital, lat, lon, id) => ({ codine, nombre, capital, latitud: lat, longitud: lon, enidpob: id });

test("the INE municipality code is read from the DIR3 code, and only from an ayuntamiento's", () => {
  const out = py("print(json.dumps([es.ine_code(c) for c in ['L01010014', 'L01410914', 'L01510013', 'LA0000008', 'L02010014', 'E00003901', '']]))");
  assert.deepEqual(out, ["01001", "41091", "51001", null, null, null, null]);
});

test("a capital is taken only where the IGN names exactly one for the municipality; none, or two, places nothing", () => {
  const out = py(`ents = json.load(sys.stdin)
one, many = es.capital_points(ents)
print(json.dumps({"one": one, "many": many}))`, [
    ent("01001000101", "Alegría-Dulantzi", "000100", 42.84, -2.51, 1), ent("01001000201", "Estarrona", "000000", 42.85, -2.52, 2),
    ent("24183001901", "Valderrueda", "000110", 42.9, -4.8, 3), ent("24183001101", "Puente Almuhey", "000100", 42.95, -4.9, 4),
    ent("08026000199", "El Brull", "000100", 41.8, 2.3, 5), ent("08026000199", "El Brull", "000100", 41.8001, 2.3001, 5),
    ent("41091000101", "Entity capital only", "000010", 37.1, -5.1, 6), ent("41092000101", "No position", "000100", null, null, 7)]);
  assert.deepEqual(Object.keys(out.one).sort(), ["01001", "08026"], "the second Brull row is the same entity; a concejo's capital (000010) is not the town hall's");
  assert.deepEqual(out.one["01001"].slice(0, 3), ["Alegría-Dulantzi", 42.84, -2.51]);
  assert.deepEqual(out.many, ["24183"]);
});

test("a town hall becomes a row: its desk mailboxes, the capital's point, its INE id; a person's mailbox, a free-mail box, an unplaced town, other units and no mailbox leave no row", () => {
  const out = py(`units = [
 {"C_ID_UD_ORGANICA": "L01010014", "C_DNM_UD_ORGANICA": "Ayuntamiento de Alegría-Dulantzi", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": "ayuntamiento@alegria-dulantzi.example,jose.martinez@alegria-dulantzi.example,aalegria.general@ayto.example"},
 {"C_ID_UD_ORGANICA": "L01080266", "C_DNM_UD_ORGANICA": "Ayuntamiento de Brull, El", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": "brull@diba.example"},
 {"C_ID_UD_ORGANICA": "L01410914", "C_DNM_UD_ORGANICA": "Ayuntamiento de Pruebas", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": "aytopruebas@gmail.com"},
 {"C_ID_UD_ORGANICA": "L01241831", "C_DNM_UD_ORGANICA": "Ayuntamiento de Valderrueda", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": "ayuntamiento@valderrueda.example"},
 {"C_ID_UD_ORGANICA": "L01250011", "C_DNM_UD_ORGANICA": "Ayuntamiento de Sin Correo", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": ""},
 {"C_ID_UD_ORGANICA": "L01010029", "C_DNM_UD_ORGANICA": "Ayuntamiento de Amurrio", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": "jperez@amurrio.example"},
 {"C_ID_UD_ORGANICA": "LA0000008", "C_DNM_UD_ORGANICA": "Institut Municipal", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": "info@institut.example"},
 {"C_ID_UD_ORGANICA": "L01010035", "C_DNM_UD_ORGANICA": "Ayuntamiento de Aramaio", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "E", "CONTACTOS": "udala@aramaio.example"}]
caps = {"01001": ["Alegría-Dulantzi", 42.84, -2.51, "01001000101"], "08026": ["El Brull", 41.8, 2.3, "08026000199"], "41091": ["Pruebas", 37.1, -5.1, "41091000101"],
        "25001": ["Sin Correo", 41.9, 1.1, "25001000101"], "01002": ["Amurrio", 43.05, -3.0, "01002000101"], "01003": ["Aramaio", 43.0, -2.6, "01003000101"]}
rows, counts = es.rows_from(units, caps)
print(json.dumps({"rows": sorted(rows, key=lambda r: r["id"]), "counts": dict(counts)}))`);
  assert.deepEqual(out.rows.map((r) => r.id), ["dir3:L01010014", "dir3:L01080266"]);
  const [hall, brull] = out.rows;
  assert.equal(hall.kind, "town-hall");
  assert.equal(hall.cc, "ES");
  assert.deepEqual(hall.email, ["aalegria.general@ayto.example", "ayuntamiento@alegria-dulantzi.example"], "the named person's mailbox is not kept");
  assert.deepEqual([hall.y, hall.x], [42.84, -2.51]);
  assert.deepEqual(hall.ids, ["dir3:L01010014", "es-ine:01001"]);
  assert.equal(brull.name, "Ayuntamiento de El Brull", "the register files the article last");
  assert.equal(out.counts["town-hall"], 6);
  assert.equal(out.counts["no unique capital"], 1, "Valderrueda has no capital in the table it was given");
  assert.equal(JSON.stringify(out.rows).includes("martinez"), false);
});

test("mailboxes: desk words and the town's own name pass; a person, an initial and a surname and a free-mail box do not", () => {
  const out = py(`name = "Ayuntamiento de Fuentes de Nava"
print(json.dumps({a: es.mailboxes(a, name) for a in ["secretaria@x.example", "alcaldia.fuentesnava@x.example", "ayto-fuentesnava@dip.example", "fuentesnava@dip.example", "mgarcia@x.example",
  "maria.garcia@x.example", "aytofuentes@gmail.com", "info@fuentesdenava.example"]}))`);
  assert.deepEqual(Object.keys(out).filter((a) => out[a].length), ["secretaria@x.example", "alcaldia.fuentesnava@x.example", "ayto-fuentesnava@dip.example", "fuentesnava@dip.example", "info@fuentesdenava.example"]);
});

test("a workbook is read by sheet name, its header labels keyed by the first of a repeated label, and shared strings resolved", () => {
  const out = py(`import io, zipfile
buf = io.BytesIO()
with zipfile.ZipFile(buf, "w") as z:
    z.writestr("xl/workbook.xml", '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Unidades EELL" sheetId="5" r:id="rId9"/></sheets></workbook>')
    z.writestr("xl/_rels/workbook.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Target="worksheets/sheet5.xml"/></Relationships>')
    z.writestr("xl/sharedStrings.xml", '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>C_ID_UD_ORGANICA</t></si><si><t>C_DNM_UD_ORGANICA</t></si><si><t>L01010014</t></si><si><t>Ayuntamiento de X</t></si></sst>')
    z.writestr("xl/worksheets/sheet5.xml", '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
      '<row r="1"><c r="B1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>1</v></c></row>'
      '<row r="2"><c r="B2" t="s"><v>2</v></c><c r="C2" t="s"><v>3</v></c></row></sheetData></worksheet>')
print(json.dumps(es.xlsx_sheet(buf.getvalue(), "Unidades EELL")))`);
  assert.deepEqual(out, [{ C_ID_UD_ORGANICA: "L01010014", C_DNM_UD_ORGANICA: "Ayuntamiento de X" }]);
});

test("the reuse conditions are checked: a page that no longer allows commercial reuse stops the harvest", () => {
  const out = py(`ok = es.check_legal("<p>Las presentes condiciones generales permiten la reutilización de los documentos sometidos a ellas para fines comerciales y no comerciales.</p>")
try:
    es.check_legal("<p>Solo para uso no comercial.</p>")
    refused = False
except RuntimeError:
    refused = True
print(json.dumps({"ok": ok, "refused": refused}))`);
  assert.equal(out.ok, null);
  assert.equal(out.refused, true);
});

test("the drop list: a mailbox on a commercial host is not kept, whole host or subdomain; a row left with none is dropped; stored rows filter to what a re-run gives", () => {
  const out = py(`name = "Ayuntamiento de El Payo"
units = [
 {"C_ID_UD_ORGANICA": "L01370992", "C_DNM_UD_ORGANICA": name, "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": "info@pelayo.com"},
 {"C_ID_UD_ORGANICA": "L01010014", "C_DNM_UD_ORGANICA": "Ayuntamiento de Alegría-Dulantzi", "C_ID_TIPO_ENT_PUBLICA": "AY", "C_ID_ESTADO": "V", "CONTACTOS": "info@mail.pelayo.com,secretaria@alegria.example"}]
caps = {"37099": ["El Payo", 40.2, -6.7, "37099000101"], "01001": ["Alegría-Dulantzi", 42.84, -2.51, "01001000101"]}
rows, _ = es.rows_from(units, caps)
stored = [{"id": "a", "kind": "town-hall", "cc": "ES", "y": 1.0, "x": 2.0, "email": ["info@pelayo.com"]},
          {"id": "b", "kind": "town-hall", "cc": "ES", "y": 1.0, "x": 2.0, "email": ["info@pelayo.com", "secretaria@x.example"]},
          {"id": "c", "kind": "town-hall", "cc": "ES", "y": 1.0, "x": 2.0, "email": ["alcaldia@x.example"]}]
kept, n_mail, n_rows = es.drop_commercial(stored)
print(json.dumps({"ids": [r["id"] for r in rows], "mails": [r["email"] for r in rows], "reason": es.commercial_host("info@pelayo.com"),
  "sub": es.commercial_host("a@MAIL.Pelayo.com"), "other": es.commercial_host("a@notpelayo.com"), "ayto": es.commercial_host("a@ayto.alava.net"),
  "kept": [[r["id"], r["email"]] for r in kept], "n_mail": n_mail, "n_rows": n_rows}))`);
  assert.deepEqual(out.ids, ["dir3:L01010014"], "El Payo's only mailbox is an insurer's, so it leaves no row");
  assert.deepEqual(out.mails, [["secretaria@alegria.example"]]);
  assert.match(out.reason, /insurance/);
  assert.ok(out.sub, "a subdomain of a listed host is listed too");
  assert.equal(out.other, null, "a different host that merely ends in the same letters is not");
  assert.equal(out.ayto, null);
  assert.deepEqual(out.kept, [["b", ["secretaria@x.example"]], ["c", ["alcaldia@x.example"]]]);
  assert.deepEqual([out.n_mail, out.n_rows], [2, 1]);
});

test("the stored Spanish file carries no mailbox on a listed host, so the drop list and the data agree", () => {
  const out = py(`d = core.read_file("data/contacts/es-dir3/ES.json.gz")
print(json.dumps([a for r in d["rows"] for a in r.get("email", []) if es.commercial_host(a)]))`);
  assert.deepEqual(out, []);
});
