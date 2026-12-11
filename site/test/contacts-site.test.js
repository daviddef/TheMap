/* WHO TO CONTACT, institutions' own sites: scripts/contacts/harvest_site.py run on made-up pages in site/test/fixtures/site/.
   No network, no real person. The fake fetcher records every URL asked for, so the order (robots.txt first, always) can be tested. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const FX = path.join(ROOT, "site", "test", "fixtures", "site");
const PRE = `
import json, sys, os
sys.path.insert(0, "scripts")
from contacts import core, harvest_site as hs
FX = ${JSON.stringify(FX)}
def fx(n): return open(os.path.join(FX, n), encoding="utf-8").read().encode()
class Fake:
    def __init__(self, site, delay=3.0):
        self.site, self.asked, self.sleeps, self.requests, self.delay = site, [], [], 0, delay
    def sleep(self, s): self.sleeps.append(s)
    def get(self, url, wait=None):
        self.asked.append(url)
        r = self.site.get(url)
        if r is None: return 404, {}, b"not found"
        return r
def html(n, status=200, **h): return (status, {"content-type": "text/html; charset=utf-8", **h}, fx(n))
def txt(n): return (200, {"content-type": "text/plain"}, fx(n))
HOME = "https://www.primjer-arhiv.hr"
PROVIDER = {"id": "da-primjer", "name": "Državni arhiv u Primjeru", "url": HOME + "/", "kind": "regional-archive", "countries": ["HR"], "at": {"lat": 45.8, "lon": 15.97}, "wikidata": "Q1"}
`;
const py = (code) => JSON.parse(execFileSync("python3", ["-c", PRE + code], { cwd: ROOT, encoding: "utf8" }));

const OK_SITE = `{HOME + "/robots.txt": txt("robots-open.txt"), HOME + "/": html("home.html"), HOME + "/kontakt/": html("kontakt.html"), HOME + "/impressum": html("noindex.html")}`;

test("robots.txt is the first request to the host, in code; then the home page, then the contact pages the home page links", () => {
  const out = py(`
f = Fake(${OK_SITE})
status, detail, facts, read = hs.read_provider(hs.Reader(f), PROVIDER, "HR", frozenset())
print(json.dumps({"asked": f.asked, "status": status}))`);
  assert.equal(out.asked[0], "https://www.primjer-arhiv.hr/robots.txt");
  assert.deepEqual(out.asked.slice(1), ["https://www.primjer-arhiv.hr/", "https://www.primjer-arhiv.hr/kontakt/", "https://www.primjer-arhiv.hr/impressum"]);
  assert.equal(out.status, "read");
});

test("a role mailbox, the main telephone, the postal address and the hours are kept, as the page words them; a person's are not", () => {
  const out = py(`
f = Fake(${OK_SITE})
status, detail, facts, read = hs.read_provider(hs.Reader(f), PROVIDER, "HR", frozenset())
rows = [core.make_row(r) for r in hs.rows_for(PROVIDER, "HR", facts, "2026-12-11")]
print(json.dumps(rows, ensure_ascii=False))`);
  assert.equal(out.length, 1, "everything came from the contact page, so one row, and its url is that page");
  const r = out[0];
  assert.equal(r.url, "https://www.primjer-arhiv.hr/kontakt/");
  assert.deepEqual(r.email, ["arhiv@primjer-arhiv.hr"]);
  assert.deepEqual(r.tel, ["+385 1 234 5678"]);
  assert.equal(r.post, "Trg slobode 12, 10000 Zagreb");
  assert.match(r.hours, /^Radno vrijeme čitaonice: ponedjeljak - petak 8:00 - 15:00/);
  assert.deepEqual([r.y, r.x], [45.8, 15.97], "the position is the provider's own");
  assert.ok(!JSON.stringify(r).match(/horvat|maric|webdesign|099|2345679/i), "no person, no agency, no fax, no mobile of a named post-holder");
  assert.deepEqual(r.ids, ["provider:da-primjer", "wd:Q1"]);
});

test("a mailbox the page hides from machines is not decoded", () => {
  const out = py(`
p = hs.parse(HOME + "/kontakt/", fx("kontakt.html").decode())
print(json.dumps(hs.extract(p, "HR", "Državni arhiv u Primjeru primjer-arhiv.hr")))`);
  assert.deepEqual(out.email, ["arhiv@primjer-arhiv.hr"]);
});

test("addresses that read as a person, belong to another body, or are known dead are refused", () => {
  const out = py(`
w = "Državni arhiv u Primjeru primjer-arhiv.hr"
site = HOME + "/kontakt/"
print(json.dumps([hs.office_mailbox(a, w, site, frozenset({"info@primjer-arhiv.hr"})) for a in
  ["ivan.horvat@primjer-arhiv.hr", "marko.maric@primjer-arhiv.hr", "webdesign@agency-example.com", "info@primjer-arhiv.hr",
   "tajnistvo@primjer-arhiv.hr", "pisarnica@primjer-arhiv.hr", "mmaric@primjer-arhiv.hr", "arhiv@primjer-arhiv.hr"]]))`);
  assert.deepEqual(out, [null, null, null, null, "tajnistvo@primjer-arhiv.hr", "pisarnica@primjer-arhiv.hr", null, "arhiv@primjer-arhiv.hr"]);
});

test("a page whose meta robots says noindex is not read", () => {
  const out = py(`
f = Fake({HOME + "/robots.txt": txt("robots-open.txt"), HOME + "/": html("noindex.html")})
try:
    hs.Reader(f).get(HOME + "/")
    r = "read"
except hs.OptedOut as e:
    r = "opted out"
f2 = Fake({HOME + "/robots.txt": txt("robots-open.txt"), HOME + "/": html("home.html", **{"x-robots-tag": "noarchive"})})
try:
    hs.Reader(f2).get(HOME + "/")
    r2 = "read"
except hs.OptedOut:
    r2 = "opted out"
print(json.dumps([r, r2]))`);
  assert.deepEqual(out, ["opted out", "opted out"]);
});

test("a robots.txt that disallows the path, or names AI crawlers, ends the provider as declined and asks for nothing else", () => {
  const out = py(`
res = []
for robots, path in (("robots-us.txt", "/kontakt/"), ("robots-ai.txt", "/")):
    f = Fake({HOME + "/robots.txt": txt(robots), HOME + "/": html("home.html"), HOME + "/kontakt/": html("kontakt.html")})
    r = hs.Reader(f)
    page = None
    try:
        page = r.get(HOME + path)
        res.append(["read", f.asked])
    except hs.Declined as e:
        res.append([str(e), f.asked])
print(json.dumps(res))`);
  assert.match(out[0][0], /disallows \/kontakt\//);
  assert.deepEqual(out[0][1], ["https://www.primjer-arhiv.hr/robots.txt"]);
  assert.match(out[1][0], /AI crawlers/);
  assert.deepEqual(out[1][1], ["https://www.primjer-arhiv.hr/robots.txt"]);
});

test("a 403, a 429 or a bot-check page is declined, never retried, and makes no row", () => {
  const out = py(`
res = []
for answer in ((403, {"content-type": "text/html"}, b"no"), (429, {}, b"slow down"), html("bot-check.html")):
    f = Fake({HOME + "/robots.txt": txt("robots-open.txt"), HOME + "/": answer})
    status, detail, facts, read = hs.read_provider(hs.Reader(f), PROVIDER, "HR", frozenset())
    res.append([status, f.asked.count(HOME + "/"), facts])
print(json.dumps(res))`);
  for (const [status, tries, facts] of out) {
    assert.equal(status, "declined");
    assert.equal(tries, 1);
    assert.deepEqual(facts, []);
  }
});

test("a robots.txt that answers 403 is a refusal; one that is missing (404) is not", () => {
  const out = py(`
f = Fake({HOME + "/robots.txt": (403, {}, b"")})
a = hs.read_provider(hs.Reader(f), PROVIDER, "HR", frozenset())[0]
f = Fake({HOME + "/": html("home.html"), HOME + "/kontakt/": html("kontakt.html"), HOME + "/impressum": html("noindex.html")})
b = hs.read_provider(hs.Reader(f), PROVIDER, "HR", frozenset())[0]
print(json.dumps([a, b]))`);
  assert.deepEqual(out, ["declined", "read"]);
});

test("a page that fails or says nothing is 'not established' and makes no row", () => {
  const out = py(`
f = Fake({HOME + "/robots.txt": txt("robots-open.txt"), HOME + "/": (200, {"content-type": "text/html"}, b"<html><body><p>Dobrodosli</p></body></html>")})
status, detail, facts, read = hs.read_provider(hs.Reader(f), PROVIDER, "HR", frozenset())
print(json.dumps([status, hs.rows_for(PROVIDER, "HR", facts, "2026-12-11")]))`);
  assert.deepEqual(out, ["not established", []]);
});

test("requests are spaced at least three seconds apart", () => {
  const out = py(`
import time as _t
t = {"now": 100.0}
class Clock:
    pass
slept = []
fe = hs.Fetcher(delay=3.0, sleep=lambda s: slept.append(s))
# Fetcher.get on an unroutable port fails fast; the pacing is what is under test
fe.opener = type("O", (), {"open": lambda self, req, timeout=0: (_ for _ in ()).throw(OSError("no route"))})()
fe.get("http://127.0.0.1:9/a"); fe.get("http://127.0.0.1:9/b")
print(json.dumps({"slept": len(slept), "gap": round(slept[0], 0) if slept else None, "requests": fe.requests}))`);
  assert.equal(out.requests, 2);
  assert.equal(out.slept, 1);
  assert.ok(out.gap >= 2 && out.gap <= 3);
});

test("an Italian page: the postal code and town, the telephone and the opening hours", () => {
  const out = py(`
p = hs.parse("https://www.diocesi-esempio.it/contatti", fx("it-contatti.html").decode())
print(json.dumps(hs.extract(p, "IT", "Archivio Storico Diocesano diocesi-esempio.it"), ensure_ascii=False))`);
  assert.deepEqual(out.email, ["archivio@diocesi-esempio.it"]);
  assert.equal(out.tel[0], "045 123456");
  assert.equal(out.post, "Via Roma 15, 37121 Verona");
  assert.match(out.hours, /^Orari di apertura: lunedì e giovedì 9\.00-12\.30/);
});

test("a provider with no position is not stored; the others go through core.make_row and core.check", () => {
  const out = py(`
no_at = {**PROVIDER, "id": "x", "at": None}
rows = hs.rows_for(no_at, "HR", [("https://x.hr/kontakt", {"email": ["arhiv@x.hr"]})], "2026-12-11")
made = core.make_row(rows[0])
print(json.dumps({"has_pos": "y" in made, "source": core.sources()["site"]["group"], "stored": core.sources()["site"]["stored"]}))`);
  assert.deepEqual(out, { has_pos: false, source: "open", stored: true });
});

test("providers that are portals, or whose contacts are already held, are not read", () => {
  const out = py(`
provs = [PROVIDER, {**PROVIDER, "id": "hrcak", "name": "Hrcak"}, {**PROVIDER, "id": "a", "name": "A", "wikidata": "Q9", "url": "https://antenati.cultura.gov.it/x"},
         {**PROVIDER, "id": "held", "name": "H", "wikidata": "Q5", "url": "https://h.hr/"}, {**PROVIDER, "id": "vol", "kind": "volunteer"}]
todo, skipped = hs.candidates(provs, ["HR"], {"wd:Q5"})
print(json.dumps([[p["id"] for p, c in todo], [p["id"] for p, w in skipped]]))`);
  assert.deepEqual(out, [["da-primjer"], ["hrcak", "a"]]);
});

test("with several addresses on a page, the one whose town is the institution's own is taken; a branch's or a parent body's is not", () => {
  const out = py(`
page = lambda body: hs.parse("https://www.primjer-arhiv.hr/kontakt", "<html><body>" + body + "</body></html>")
two = page("<p>Podružnica: Cvetkova ulica 1, 9000 Murska Sobota</p><p>Glavni trg 7, 2000 Maribor</p>")
branch_only = page("<p>Podružnica: Cvetkova ulica 1, 9000 Murska Sobota</p>")
parent = page("<p>Ul. Senjskih žrtava 36, 53000 Gospić</p>")
a = hs.find_post(two, "SI", "Pokrajinski arhiv Maribor")
b = hs.find_post(branch_only, "SI", "Pokrajinski arhiv Maribor")          # lone address, no town fits, not a directory: taken
c = hs.find_post(parent, "HR", "Župni ured Otočac", strict=True)         # a page of a larger body's site: refused
d = hs.find_post(page("<p>Ulica 1 1, 9000 Murska Sobota</p><p>Glavni trg 7, 2000 Ljubljana</p>"), "SI", "Pokrajinski arhiv Maribor")  # two, none fits
print(json.dumps([a, b, c, d]))`);
  assert.equal(out[0], "Glavni trg 7, 2000 Maribor");
  assert.ok(out[1]);
  assert.equal(out[2], null);
  assert.equal(out[3], null);
});
