/* WHO TO CONTACT, the Archivi di Stato: scripts/contacts/harvest_it_ipa_archivi.py on a made-up register extract, and the Wikidata P856 step of
   scripts/contacts/harvest_site.py on a fake fetcher. No network, no real person. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const py = (code) => JSON.parse(execFileSync("python3", ["-c", "import json, sys\nsys.path.insert(0, 'scripts')\nfrom contacts import core, harvest_site as hs, harvest_it_ipa_archivi as ia\n" + code], { cwd: ROOT, encoding: "utf8" }));

const HEAD = "cod_amm\tcod_aoo\tdes_aoo\tdat_istituz\tComune\tCap\tProvincia\tRegione\tIndirizzo\tTel\tnome_resp\tcogn_resp\tmail_resp\ttel_resp\tfax\tmail1\ttipo_mail1\tmail2\ttipo_mail2\tmail3\ttipo_mail3";
const REG = [
  HEAD,
  "m_bac\tmbac-as-ex\tArchivio di Stato di Esempio\t2009-08-01\tEsempio\t12345\tEX\tNowhere\tVia dei Test, 1 \t0111222333\tAda\tRossi\tas-ex@cultura.gov.it\t0111222333\t0111222333\tas-ex@pec.cultura.gov.it\tPec\tnull\tnull\tnull\tnull",
  "m_bac\tmbac-as-pr\tArchivio di Stato di Prova\t2009-08-01\tProva\t23456\tPR\tNowhere\tPiazza Piazza Unica, 2\t0222333444\tAda\tRossi\tada.rossi@cultura.gov.it\t0222333444\t0222555666\tas-pr@pec.cultura.gov.it\tPec\tnull\tnull\tnull\tnull",
  "m_bac\tmbac-as-mo\tArchivio di Stato di Altrove\t2009-08-01\tAltrove\t34567\tAL\tNowhere\tCorso Vuoto 3\t\t\t\tas-al@pec.cultura.gov.it\t\t\tas-al@pec.cultura.gov.it\tPec\tnull\tnull\tnull\tnull",
  "m_bac\tmbac-as-xx\tArchivio di Stato di Quasi\t2009-08-01\tQuasi\t45678\tQU\tNowhere\tVia Lunga 4\t0333444555\t\t\tas-xx@cultura.gov.it\t\t\tas-qq@pec.cultura.gov.it\tPec\tnull\tnull\tnull\tnull",
  "comune_x\tc1\tArchivio di Stato di Falso\t2009\tEsempio\t12345\tEX\tN\tVia Falsa 9\t0999\t\t\t\t\t\t\t\t\t\t\t",
].join("\n");
const PROVIDERS = `[
 {"id":"asd-esempio","name":"Archivio di Stato di Esempio","url":"https://antenati.cultura.gov.it/archivio/archivio-di-stato-di-esempio/","kind":"regional-archive","countries":["IT"],"at":{"lat":41.5,"lon":12.5,"place":"Esempio, Italy"}},
 {"id":"asd-prova","name":"Archivio di Stato di Prova","url":"https://antenati.cultura.gov.it/archivio/archivio-di-stato-di-prova/","kind":"regional-archive","countries":["IT"],"at":{"lat":42.5,"lon":12.6,"place":"Prova, Italy"}},
 {"id":"asd-altrove","name":"Archivio di Stato di Altrove","url":"https://antenati.cultura.gov.it/archivio/x/","kind":"regional-archive","countries":["IT"],"at":{"lat":43.5,"lon":12.6,"place":"Altrove, Italy"}},
 {"id":"asd-quasi","name":"Archivio di Stato di Quasi","url":"https://antenati.cultura.gov.it/archivio/y/","kind":"regional-archive","countries":["IT"],"at":{"lat":44.5,"lon":12.6,"place":"Elsewhere, Italy"}},
 {"id":"asd-esempio-sezione-di-vicino","name":"Archivio di Stato di Esempio — sezione di vicino","url":"https://antenati.cultura.gov.it/archivio/z/","kind":"regional-archive","countries":["IT"],"at":{"lat":41.6,"lon":12.5,"place":"Vicino, Italy"}},
 {"id":"asd-tenuto","name":"Archivio di Stato di Tenuto","url":"https://antenati.cultura.gov.it/archivio/t/","kind":"regional-archive","countries":["IT"],"at":{"lat":41.6,"lon":12.5,"place":"Tenuto, Italy"}},
 {"id":"mazza-site","name":"Not an Antenati archive","url":"https://example.org/","kind":"regional-archive","countries":["IT"],"at":{"lat":1,"lon":2,"place":"Esempio, Italy"}}
]`;

test("an Archivio di Stato gets its address, telephone, fax and office mailbox from the register, never the responsabile's", () => {
  const out = py(`
rows, skipped = ia.build_rows(json.loads(${JSON.stringify(PROVIDERS)}), ia.aoo_records(${JSON.stringify(REG)}), {"provider:asd-tenuto"})
print(json.dumps({"rows": rows, "skipped": skipped}, ensure_ascii=False))`);
  const byId = Object.fromEntries(out.rows.map((r) => [r.ids[1], r]));
  assert.deepEqual(Object.keys(byId).sort(), ["provider:asd-altrove", "provider:asd-esempio", "provider:asd-prova"]);
  const c = byId["provider:asd-altrove"];
  assert.deepEqual([c.email, c.tel, c.post], [undefined, undefined, "Corso Vuoto 3, 34567 Altrove"], "an address alone is a row; a PEC is never an e-mail");
  const a = byId["provider:asd-esempio"];
  assert.deepEqual(a.email, ["as-ex@cultura.gov.it"], "the office mailbox whose local part is the PEC's");
  assert.equal(a.post, "Via dei Test, 1, 12345 Esempio");
  assert.deepEqual(a.tel, ["0111222333"]);
  assert.equal(a.fax, undefined, "no fax is kept");
  assert.deepEqual([a.y, a.x], [41.5, 12.5], "the position is the provider's own");
  assert.equal(a.url, "https://indicepa.gov.it/ipa-dati/dataset/aoo");
  const b = byId["provider:asd-prova"];
  assert.equal(b.email, undefined, "the responsabile's own mailbox is never read");
  assert.equal(b.post, "Piazza Unica, 2, 23456 Prova");
  assert.equal(b.fax, undefined);
  assert.ok(!JSON.stringify(out.rows).match(/ada|rossi|pec\\./i), "no person, no PEC address");
  const why = Object.fromEntries(out.skipped);
  assert.match(why["asd-quasi"], /not the town/, "the register's comune must be the provider's own town");
  assert.match(why["asd-esempio-sezione-di-vicino"], /section/);
  assert.match(why["asd-tenuto"], /already holds/);
  assert.ok(!("mazza-site" in why), "a provider whose url is not an Antenati archive page is not this source's business");
});

test("the Wikidata API step stops at robots.txt: a disallowed /w/ means no API request at all", () => {
  const out = py(`
class F:
    def __init__(self, site): self.site, self.asked = site, []
    def sleep(self, s): pass
    def get(self, url, wait=None):
        self.asked.append(url)
        return self.site.get(url, (404, {}, b""))
f = F({"https://www.wikidata.org/robots.txt": (200, {"content-type": "text/plain"}, b"User-agent: *\\nDisallow: /w/\\nAllow: /w/load.php?\\n")})
try:
    hs.wikidata_official_sites(f, ["Q1", "Q2"])
    res = "no error"
except hs.Declined as e:
    res = "declined: " + str(e)
print(json.dumps({"asked": f.asked, "res": res}))`);
  assert.deepEqual(out.asked, ["https://www.wikidata.org/robots.txt"]);
  assert.match(out.res, /^declined/);
});

test("where robots.txt allows the API, P856 comes back as https URLs only, deprecated claims left out, ids batched", () => {
  const out = py(`
ent = lambda rank, v: {"rank": rank, "mainsnak": {"datavalue": {"value": v}}}
doc = {"entities": {"Q1": {"claims": {"P856": [ent("normal", "https://a.example/"), ent("deprecated", "https://old.example/"), ent("normal", "http://insecure.example/")]}}, "Q2": {"claims": {}}}}
class F:
    def __init__(self): self.asked = []
    def sleep(self, s): pass
    def get(self, url, wait=None):
        self.asked.append(url)
        if url.endswith("/robots.txt"): return 200, {"content-type": "text/plain"}, b"User-agent: *\\nAllow: /\\n"
        return 200, {}, json.dumps(doc).encode()
f = F()
res = hs.wikidata_official_sites(f, ["Q2", "Q1"])
print(json.dumps({"res": res, "n": len(f.asked), "has_maxlag": "maxlag=5" in f.asked[1], "no_sparql": all("sparql" not in u for u in f.asked)}))`);
  assert.deepEqual(out.res, { Q1: ["https://a.example/"] });
  assert.equal(out.n, 2);
  assert.ok(out.has_maxlag && out.no_sparql);
});
