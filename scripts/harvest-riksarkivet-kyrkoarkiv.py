#!/usr/bin/env python3
"""Sweden's parish archives (kyrkoarkiv) held by Riksarkivet, as coverage claims: which parish, which register series, which years, how many volumes.

WHY THIS ONE. Sweden had 23 places on this map and no register inventory at all, and the Swedish National Archives publishes exactly
the thing a researcher needs next, as OPEN DATA, for machines: the archival inventory of every parish archive it holds, down to the
volume and the years that volume covers. Nothing here is read from a search form or a viewer.

LICENCE (read 11 December 2026, on the archive's own page):
    https://sok.riksarkivet.se/en/data-api/api/anvandarvillkor-api  (updated 2022-04-04)
    «The text of the archival inventories and the associated structured metadata mostly have the rights statement CC0 1.0 universell.
     Exceptions use other Creative Commons licenses.» and «The public APIs of the National Archives require neither authentication
     nor an API key.»   The same page says the APIs return only data older than 110 years or data the Archives deem GDPR-compliant,
     and that a client which burdens other users may be blocked temporarily: hence one request at a time and a pause between them.
    data.riksarkivet.se answers /robots.txt with 404 (no rules); riksarkivet.se's own robots.txt is `Allow: /`.

WHAT IS TAKEN.
  1. The Search API (https://data.riksarkivet.se/api/records, documented at github.com/Riksarkivet/dataplattform/wiki) lists the parish
     archives: facet ObjectType:RecordSet;Type:Fonds with the word «kyrkoarkiv» in the caption (about 3,100, thirty-odd pages), and the
     parishes of the Archives' own topography (facet ObjectType:Topography;Type:Parish, with the county each belongs to).
  2. OAI-PMH (https://oai-pmh.riksarkivet.se/OAI/, the protocol the Archives name for harvesting), verb GetRecord, format oai_ra_ead,
     once per parish archive: one EAD document with every series and volume of that archive. Gzip is asked for.
  From the EAD: each series whose title is a register of persons (births and baptisms, marriages and banns, deaths and burials,
  household examination rolls and parish books, moves in and out, confirmations and communion rolls, emigrant lists, grave books),
  the number of volumes in it and the first and last year its volumes print. Accounts, minutes, maps and the like are NOT taken.

WHAT IS NOT TAKEN, and why it matters when reading a nil: parish archives that Riksarkivet does not administer (the Stockholm city
archives, Regionarkivet in Gothenburg, other regional and church-held archives are «not accessible in Search-API» by the Archives' own
statement) are absent; and a parish with NO claim here may simply be filed elsewhere. Which volumes are scanned is not read. No image,
no name, no record is fetched. `records: 0` means NOT PUBLISHED, not none.

    python3 scripts/harvest-riksarkivet-kyrkoarkiv.py [--cache DIR] [--limit N] [--out FILE]

--cache keeps every answer on disk so a stopped run resumes; the cache is never committed. A partial or failed run writes nothing.
"""
import argparse, gzip, hashlib, json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request, zlib
import xml.etree.ElementTree as ET

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
API = "https://data.riksarkivet.se/api/records"
OAI = "https://oai-pmh.riksarkivet.se/OAI/"
TERMS = "https://sok.riksarkivet.se/en/data-api/api/anvandarvillkor-api"
OUT = "data/coverage-claims-riksarkivet-kyrkoarkiv.json"
PROVIDER = "riksarkivet-se"
PAUSE = 1.5
EAD_NS = {"e": "http://xml.ra.se/EAD"}

# What a series is, from its title. First match wins. Order matters: «Bilagor till …» (supporting papers) and registers OF the registers are
# never taken, and «Pålysningsböcker» (banns books) are marriages, not household rolls.
SKIP = re.compile(r"bilag|handling|register till|personregister|^register\b|räkenskap|protokoll|karta|ritning|prästval|skrivelse|"
                  r"verifikation|obefintlig|personakt|inventarie|\bkassa", re.I)
KINDS = [
    ("emigration", "Emigrant lists", re.compile(r"emigrant|utvandr", re.I)),
    ("confirmations", "Confirmations and communion rolls", re.compile(r"konfirmation|kommunion|nattvard|kommunikant", re.I)),
    ("marriages", "Marriages and banns", re.compile(r"lysning|vigsel|äktenskap|brudb", re.I)),
    ("deaths", "Deaths and burials", re.compile(r"död|begravning|dödbok", re.I)),
    ("births", "Births and baptisms", re.compile(r"födelse|dopbo|dopböck|döpta", re.I)),
    ("moves", "Moves in and out", re.compile(r"flyttning|inflytt|utflytt|avgångs|ankomst", re.I)),
    ("household", "Household examination rolls and parish books",
     re.compile(r"husförhör|församlingsbo|församlingsböck|församlingsliggare|församlingsregister|kyrkobok|själalängd|mantalslängd", re.I)),
    ("graves", "Grave books", re.compile(r"gravbok|gravböck|gravregister", re.I)),
]
YEAR = re.compile(r"\b(1[0-9]{3}|20[0-2][0-9])\b")


def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c)).lower()).strip()


def classify(title):
    """The kind of register a series title names, or None (accounts, minutes, maps, indexes, supporting papers)."""
    t = (title or "").strip()
    if not t or SKIP.search(t):
        return None
    for key, _label, rx in KINDS:
        if rx.search(t):
            return key
    return None


def years(text):
    ys = [int(y) for y in YEAR.findall(text or "")]
    return (min(ys), max(ys)) if ys else (None, None)


def _txt(el, path):
    x = el.find(path, EAD_NS)
    return (x.text or "").strip() if x is not None and x.text else ""


def _leaves(c):
    kids = c.findall("e:c", EAD_NS)
    if not kids:
        yield c
    for k in kids:
        yield from _leaves(k)


def _series(c, out):
    """Collect register series under component `c`: a series whose title classifies takes every leaf volume below it; otherwise look inside."""
    for k in c.findall("e:c", EAD_NS):
        did = k.find("e:did", EAD_NS)
        title = _txt(did, "e:unittitle") if did is not None else ""
        kind = classify(title)
        if kind and k.get("level") == "series":
            vols = [v for v in _leaves(k) if v is not k]
            ys = [years(_txt(v.find("e:did", EAD_NS), "e:unitdate")) for v in vols if v.find("e:did", EAD_NS) is not None]
            fr = [a for a, _ in ys if a]
            to = [b for _, b in ys if b]
            out.append({"kind": kind, "series": re.sub(r"\s+", " ", title).strip(), "ref": _txt(did, "e:unitid"),
                        "volumes": len(vols), "from": min(fr) if fr else None, "to": max(to) if to else None})
        elif not kind and not SKIP.search(title or ""):
            _series(k, out)
        # a skipped series (accounts, minutes) is not opened


def parse_ead(xml_text):
    """One EAD document (the body of an OAI GetRecord answer) -> {title, ref, creator, registers:[...]}. Raises ValueError on an OAI error."""
    root = ET.fromstring(xml_text.lstrip("﻿"))
    err = root.find("{http://www.openarchives.org/OAI/2.0/}error")
    if err is not None:
        raise ValueError(f"OAI error {err.get('code')}: {(err.text or '').strip()}")
    ead = root.find(".//e:ead", EAD_NS)
    if ead is None:
        raise ValueError("no EAD in the answer")
    arch = ead.find("e:archdesc", EAD_NS)
    did = arch.find("e:did", EAD_NS)
    regs = []
    dsc = arch.find("e:dsc", EAD_NS)
    if dsc is not None:
        _series(dsc, regs)
    return {"title": _txt(did, "e:unittitle"), "ref": _txt(ead, ".//e:eadid"), "dates": _txt(did, "e:unitdate"),
            "creator": _txt(did, "e:origination/e:corpname"), "registers": regs}


SUFFIX = re.compile(r"\s*(?:domkyrko|stads|lands|kyrko)?församling(?:s)?$", re.I)


def parish_base(name):
    """«Nätra församling» -> «Nätra»; «Karlstads domkyrkoförsamling» -> «Karlstads». As the archive writes it, genitive and all."""
    n = SUFFIX.sub("", (name or "").strip()).strip()
    return n


class Gazetteer:
    """GeoNames Sweden (already in the repository) to put a nominative name and a position on a parish the archive writes in the genitive."""

    def __init__(self, rows):
        self.by = {}
        for r in rows:
            for n in [r["n"]] + list(r.get("a") or []):
                self.by.setdefault(fold(n), []).append(r)

    def resolve(self, base):
        """(name, [candidate rows], how). Tries the name as written, then the genitive stripped (Älvdalens -> Älvdalen, Karlstads -> Karlstad).
        A candidate counts only if the gazetteer has it; nothing is invented."""
        tries = [(base, "as written")]
        if base.endswith("ens"):
            tries.append((base[:-1], "genitive -ens"))
        if base.endswith("s"):
            tries.append((base[:-1], "genitive -s"))
        for nm, how in tries:
            c = self.by.get(fold(nm))
            if c:
                # one row per place, not one per alias
                uniq = {(r["n"], r["y"], r["x"]): r for r in c}
                return nm, list(uniq.values()), how
        return base, [], "not in the gazetteer"


def place_id(name, cc):
    slug = re.sub(r"[^a-z0-9]+", "-", fold(name).replace(" ", "-")).strip("-")
    return f"g-{slug}-{cc.lower()}"


def county_of(parts):
    """The current county (län) among a topography row's partOf list: the one dated to 9999, else the last län named."""
    lan = [p for p in parts if (p.get("caption") or "").endswith(" län")]
    cur = [p for p in lan if str(p.get("date") or "").strip().endswith("9999")]
    pick = cur or lan
    return pick[-1]["caption"] if pick else None


def build_claim(fonds, ead, county, gaz):
    """One coverage claim for one parish archive, or None when it holds no register series."""
    regs = ead["registers"]
    if not regs:
        return None
    base = parish_base(ead["creator"]) or re.sub(r"\s*kyrkoarkiv$", "", ead["title"], flags=re.I).strip()
    nm, cands, how = gaz.resolve(base)
    fr = [r["from"] for r in regs if r["from"]]
    to = [r["to"] for r in regs if r["to"]]
    inst = fonds.get("institution") or ""
    place = {"name": ", ".join([nm] + ([county] if county else []) + ["SE"]), "short": nm, "type": "PARISH", "lat": None, "lon": None}
    if base != nm:
        place["writtenAs"] = base
    claim = {
        "id": "ra-se-" + ead["ref"].replace("SE/", "").replace("/", "-"),
        "provider": PROVIDER,
        "title": f"Sweden, {nm} parish records ({ead['title']}), {min(fr)}-{max(to)}" if fr and to else f"Sweden, {nm} parish records ({ead['title']})",
        "url": fonds["url"],
        "from": min(fr) if fr else None,
        "to": max(to) if to else None,
        "records": 0,
        "images": 0,
        "kind": "CHURCH_RECORD",
        "countries": ["SE"],
        "filedUnder": [county] if county else [],
        "crosses": [],
        "holder": inst,
        "volumes": sum(r["volumes"] for r in regs),
        "registers": regs,
        "places": [place],
    }
    return claim, cands


class Client:
    def __init__(self, cache=None, pause=PAUSE):
        self.cache, self.pause, self.last, self.calls = cache, pause, 0.0, 0
        if cache:
            os.makedirs(cache, exist_ok=True)

    def _path(self, url):
        return os.path.join(self.cache, hashlib.sha1(url.encode()).hexdigest() + ".txt") if self.cache else None

    def get(self, url):
        p = self._path(url)
        if p and os.path.exists(p):
            return open(p, encoding="utf-8").read()
        wait = 30
        for attempt in range(6):
            gap = self.pause - (time.time() - self.last)
            if gap > 0:
                time.sleep(gap)
            self.last = time.time()
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip"})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    raw = r.read()
                    enc = (r.headers.get("Content-Encoding") or "").lower()
                self.calls += 1
                if enc == "gzip":
                    raw = gzip.decompress(raw)
                elif enc == "deflate":
                    raw = zlib.decompress(raw, -zlib.MAX_WBITS) if raw[:1] != b"x" else zlib.decompress(raw)
                txt = raw.decode("utf-8")
                if p:
                    with open(p + ".tmp", "w", encoding="utf-8") as f:
                        f.write(txt)
                    os.replace(p + ".tmp", p)
                return txt
            except urllib.error.HTTPError as e:
                if e.code in (429, 500, 502, 503, 504):
                    print(f"  HTTP {e.code}; backing off {wait}s", file=sys.stderr)
                    time.sleep(wait)
                    wait *= 2
                    continue
                raise
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                print(f"  {e.__class__.__name__}; backing off {wait}s", file=sys.stderr)
                time.sleep(wait)
                wait *= 2
        raise RuntimeError("gave up on " + url)


def search_all(cl, query, limit=None):
    """Every item of a Search API query, following its own `next` link."""
    url = API + "?" + urllib.parse.urlencode(query)
    out = []
    while url:
        d = json.loads(cl.get(url))
        out += d["items"]
        if limit and len(out) >= limit:
            return out[:limit]
        url = (d.get("_links") or {}).get("next")
        print(f"  {len(out)}/{d['totalHits']}", file=sys.stderr, end="\r")
    print(file=sys.stderr)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache")
    ap.add_argument("--limit", type=int, help="only the first N parish archives (a trial)")
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--no-write", action="store_true")
    a = ap.parse_args()
    os.chdir(_ROOT)
    cl = Client(a.cache)

    print("parish archives…", file=sys.stderr)
    items = search_all(cl, {"text": "kyrkoarkiv", "facet": "ObjectType:RecordSet;Type:Fonds", "only_digitised_materials": "false", "limit": 100})
    fonds = {}
    for i in items:
        cap = (i.get("caption") or "").strip()
        ref = (i.get("metadata") or {}).get("referenceCode")
        if cap.lower().endswith("kyrkoarkiv") and ref:
            inst = ((i["metadata"].get("archivalInstitution") or [{}])[0]).get("caption", "")
            fonds[ref] = {"ref": ref, "caption": cap, "institution": inst, "url": (i.get("_links") or {}).get("html") or f"https://sok.riksarkivet.se/arkiv/{i['id']}"}
    print(f"  {len(fonds)} fonds whose caption ends in kyrkoarkiv (of {len(items)} hits)", file=sys.stderr)

    print("parishes (topography)…", file=sys.stderr)
    topo = search_all(cl, {"text": "församling", "facet": "ObjectType:Topography;Type:Parish", "limit": 100})
    counties = {}
    for t in topo:
        nm = parish_base(t.get("caption") or "")
        c = county_of((t.get("metadata") or {}).get("partOf") or [])
        if nm and c:
            counties.setdefault(fold(nm), set()).add(c)

    import gazetteer
    gz = [p for p in gazetteer.load()["places"] if p.get("k") == "SE"]
    gaz = Gazetteer(gz)

    refs = sorted(fonds)[: a.limit] if a.limit else sorted(fonds)
    claims, cands, skipped, failed = [], {}, [], []
    for n, ref in enumerate(refs, 1):
        url = OAI + "?" + urllib.parse.urlencode({"verb": "GetRecord", "identifier": ref, "metadataPrefix": "oai_ra_ead"}, safe="/")
        try:
            ead = parse_ead(cl.get(url))
        except (ValueError, ET.ParseError) as e:
            failed.append((ref, str(e)[:120]))
            continue
        base = parish_base(ead["creator"]) or re.sub(r"\s*kyrkoarkiv$", "", ead["title"], flags=re.I).strip()
        cs = counties.get(fold(base)) or counties.get(fold(base[:-1])) or set()
        county = next(iter(cs)) if len(cs) == 1 else None
        got = build_claim(fonds[ref], ead, county, gaz)
        if not got:
            skipped.append(ref)
            continue
        claim, cand = got
        claims.append(claim)
        cands[claim["id"]] = cand
        if n % 100 == 0:
            print(f"  {n}/{len(refs)} archives read, {len(claims)} claims, {cl.calls} requests", file=sys.stderr)

    if failed and len(failed) > max(5, len(refs) // 50):
        sys.exit(f"{len(failed)} archives failed ({failed[:3]}); writing nothing")
    claims.sort(key=lambda c: c["id"])

    # places to draw: only where the gazetteer has exactly one such place and the atlas does not already draw one by that name
    have = set()
    pl = json.load(open("data/places.json"))["places"]
    for p in pl:
        if p.get("country") == "SE":
            have.add(fold(p["name"]))
    promote, seen = [], set()
    for c in claims:
        rows = cands[c["id"]]
        nm = c["places"][0]["short"]
        if len(rows) == 1 and fold(nm) not in have:
            r = rows[0]
            pid = place_id(nm, "SE")
            if pid not in seen:
                seen.add(pid)
                promote.append({"id": pid, "name": nm, "country": "SE", "lat": r["y"], "lon": r["x"], "from": "gazetteer"})
    promote.sort(key=lambda p: p["id"])

    vols = sum(c["volumes"] for c in claims)
    doc = {
        "source": "Riksarkivet (the Swedish National Archives), inventories of the parish archives (kyrkoarkiv) it holds, via the Search API and OAI-PMH",
        "endpoint": OAI,
        "licence": "CC0 1.0 — the Archives' terms for their APIs (" + TERMS + ", updated 2022-04-04) give the archival inventories and their structured metadata the rights statement CC0 1.0, with exceptions under other Creative Commons licences; no volume, image or record is fetched, only the inventory.",
        "harvested": time.strftime("%Y-%m-%d"),
        "note": "One claim per parish archive: the register series it holds (births and baptisms, marriages and banns, deaths and burials, household examination rolls and parish books, moves, confirmations and communion rolls, emigrant lists, grave books), each with its volume count and the first and last year its volumes print. `from`/`to` span all of them and are NOT a promise that every year is present: read `registers`. Only parish archives administered by Riksarkivet are in the Archives' open data; the Stockholm city archives, Regionarkivet and church-held archives are not, so a parish with no claim here is NOT established as having no registers. Which volumes are scanned is not read. `records: 0` means NOT PUBLISHED. Names are as the archive writes them; where the archive's genitive (Älvdalens) was found in GeoNames only without it (Älvdalen), `short` is the GeoNames form and `writtenAs` the archive's. `promote` draws only parishes GeoNames holds exactly once and the atlas did not already draw by that name; delete the key to attach claims by name only.",
        "counts": {"claims": len(claims), "volumes": vols, "SE": len(claims), "records": 0,
                   "recordsNote": "zero means NOT PUBLISHED, not none", "archivesRead": len(refs), "archivesWithNoRegisterSeries": len(skipped),
                   "archivesFailed": len(failed), "promoted": len(promote), "requests": cl.calls},
        "collections": claims,
        "promote": promote,
    }
    if a.no_write:
        print(json.dumps(doc["counts"], ensure_ascii=False))
        return
    tmp = a.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        f.write("\n")
    os.replace(tmp, a.out)
    print(json.dumps(doc["counts"], ensure_ascii=False))
    if failed:
        print("failed:", failed[:10], file=sys.stderr)


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    main()
