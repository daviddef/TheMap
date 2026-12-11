#!/usr/bin/env python3
"""Contacts from the German ISIL address file: the libraries, archives and museums that hold an ISIL (or Sigel), in Germany mostly, with a few in
Austria, Switzerland and Liechtenstein. One download, no per-record requests, into data/contacts/dnb-isil/<CC>.json.gz.

SOURCE. The Deutsche ISIL-Agentur's address file (Deutsche ISIL-Agentur und Sigelstelle, Staatsbibliothek zu Berlin), published by the Deutsche
Nationalbibliothek as "ISIL-Verzeichnis / ISIL- and Library Code Directory Online", profile LDS, one file:
    https://data.dnb.de/opendata/bib_lds.jsonld.gz        (stable link to the current full extract, about 3.4 MB, about 22,000 records)
LICENCE. CC0 1.0. Read on its own pages on 11 December 2026:
    https://d-nb.info/datasets/bib   every distribution carries  dct:license <http://dcat-ap.de/def/licenses/cc-zero>
    https://data.dnb.de/opendata/002_ReadMe.txt   "Metadata is provided under Creative Commons Zero (CC0 1.0) terms, unless otherwise stated"
    and every record in the file carries dcterms:license <http://creativecommons.org/publicdomain/zero/1.0/>.
It is a published bulk download that the DNB offers for reuse, so nothing is crawled: one request.

WHAT IS IN A ROW. The file gives a name, ISIL, postal address, coordinates, telephone, fax, e-mail, website and (for about a quarter) opening hours as
the institution gave them to the ISIL agency. It does NOT say what kind of institution it is, so `kind` is read from the words of the name
(Archiv, Bibliothek/Bücherei, Museum/Gedenkstätte ...) and an institution that none of them describes is not stored. Entries marked «früher:» (the
institution no longer exists under that name), records without coordinates (a row must have a position) and the «ZDB-» product identifiers are skipped.
Opening hours are what the file says; whether a reading room needs an appointment is not a field in it, and nothing is inferred.

    python3 scripts/contacts/harvest_dnb_isil.py                    # downloads the current extract
    python3 scripts/contacts/harvest_dnb_isil.py --from-file saved.jsonld.gz
"""
import argparse
import gzip
import json
import os
import re
import shutil
import sys
import tempfile
import time
import unicodedata
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

SOURCE = "dnb-isil"
URL = "https://data.dnb.de/opendata/bib_lds.jsonld.gz"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
COUNTRIES = ("DE", "AT", "CH", "LI")
BOX = {"DE": (47.0, 55.2, 5.5, 15.2), "AT": (46.3, 49.1, 9.4, 17.2), "CH": (45.7, 47.9, 5.9, 10.6), "LI": (47.0, 47.3, 9.4, 9.7)}   # s, n, w, e
FOAF, VC, GEO, DC = "http://xmlns.com/foaf/0.1/", "http://www.w3.org/2006/vcard/ns#", "http://www.opengis.net/ont/geosparql#", "http://purl.org/dc/elements/1.1/"
SCHEMA, RDF_VALUE, RDFS_COMMENT = "http://schema.org/", "http://www.w3.org/1999/02/22-rdf-syntax-ns#value", "http://www.w3.org/2000/01/rdf-schema#comment"

KINDS = (
    ("archive", re.compile(r"archiv")),
    ("library", re.compile(r"bibliothek|bücherei|buecherei|mediothek|bibliothèque|biblioteca|library|bibliotek|lesehalle|lesesaal")),
    ("museum", re.compile(r"museum|museen|gedenkstätte|gedenkstaette|heimatstube|heimathaus|ausstellung|galerie|kunsthalle|kunsthaus|kunstsammlung|"
                          r"dokumentationszentrum")),
)


def kind_of(name):
    """The kind a name's words give; where it holds several («Stadtarchiv und Stadtbibliothek»), the one that comes first. None: not stored."""
    low = name.lower()
    best = None
    for kind, rx in KINDS:
        m = rx.search(low)
        if m and (best is None or m.start() < best[0]):
            best = (m.start(), kind)
    return best[1] if best else None


def values(node, key):
    """The file is in decomposed Unicode (u + a combining diaeresis); every text is composed again, or «Bücherei» would not match «bücherei»."""
    return [unicodedata.normalize("NFC", v["@value"]) for v in node.get(key, []) if "@value" in v]


def refs(node, key, graph):
    return [graph[v["@id"]] for v in node.get(key, []) if v.get("@id") in graph]


def isil_of(org):
    for v in values(org, DC + "identifier"):
        m = re.fullmatch(r"\(ISIL\)(\S+)", v)
        if m:
            return m.group(1)
    return None


def one_number(v):
    """«+49 228 91 22-217 und -216» is two numbers written as one; the first is a number, the second is not stored."""
    return re.split(r"\s+(?:und|oder|bzw\.?|u\.)\s+|\s*/\s*(?=\+)", str(v).strip())[0]


def address_of(org, graph):
    for a in refs(org, VC + "adr", graph):
        if VC + "Pref" in a.get("@type", []) and VC + "Address" in a.get("@type", []):
            street, post, town = (values(a, VC + k) for k in ("street-address", "postal-code", "locality"))
            if street and town:
                return f"{street[0]}, {(post[0] + ' ') if post else ''}{town[0]}"
    return ""


def position_of(org, graph):
    for g in refs(org, GEO + "location", graph):
        lat, lon = values(g, GEO + "lat"), values(g, GEO + "long")
        if lat and lon:
            try:
                return float(lat[0]), float(lon[0])
            except ValueError:
                return None
    return None


def rows_from(doc):
    """{CC: [row, ...]} from the parsed JSON-LD (a list of lists of expanded nodes). Also the counts of what was left out, for the log."""
    graph = {n["@id"]: n for part in doc for n in part}
    out, skipped = {c: {} for c in COUNTRIES}, {"no-kind": 0, "former": 0, "no-position": 0, "no-contact": 0, "outside-country": 0, "other-country": 0}
    for org in graph.values():
        if FOAF + "Organization" not in org.get("@type", []):
            continue
        isil = isil_of(org)
        names = values(org, FOAF + "name")
        cc = (isil or "").split("-")[0]
        if not isil or not names or cc in ("ZDB",) or cc not in COUNTRIES:
            skipped["other-country"] += 1
            continue
        name = " ".join(names[0].split())
        if re.match(r"(früher|ehemals|ehem\.)\b", name, re.I):
            skipped["former"] += 1
            continue
        kind = kind_of(name)
        name = name[:160].rstrip()   # core cuts at 160 and does not strip: a name ending in a space would not survive a second pass
        if not kind:
            skipped["no-kind"] += 1
            continue
        at = position_of(org, graph)
        if not at:
            skipped["no-position"] += 1
            continue
        s, n, w, e = BOX[cc]
        if not (s <= at[0] <= n and w <= at[1] <= e):
            skipped["outside-country"] += 1
            continue
        tels, faxes = [], []
        for t in refs(org, VC + "tel", graph):
            (faxes if VC + "Fax" in t.get("@type", []) else tels).extend(one_number(v) for v in values(t, RDF_VALUE))
        hours = ""
        for spec in refs(org, SCHEMA + "openingHoursSpecification", graph):
            text = values(spec, RDFS_COMMENT)
            if text:
                hours = text[0]
                break
        mail = [v["@id"] for v in org.get(VC + "email", []) if v.get("@id", "").startswith("mailto:")]
        web = [v["@id"] for v in org.get(FOAF + "homepage", [])]
        row = core.make_row({"id": f"isil:{isil}", "kind": kind, "name": name, "y": at[0], "x": at[1], "cc": cc, "ids": [f"isil:{isil}"],
                             "email": mail, "tel": tels, "fax": faxes, "web": web, "post": address_of(org, graph), "hours": hours,
                             "url": f"https://isil.staatsbibliothek-berlin.de/isil/{isil}"})
        if row:
            out[cc][row["id"]] = row
        else:
            skipped["no-contact"] += 1   # a record with nothing to reach it by: not a row
    return {cc: sorted(rows.values(), key=lambda r: r["id"]) for cc, rows in out.items()}, skipped


def fetch(path=None):
    if path:
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            return json.load(fh)
    req = urllib.request.Request(URL, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=180) as fh:
        raw = fh.read()
    return json.loads(gzip.decompress(raw).decode("utf-8"))


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest contacts from the German ISIL address file (CC0).")
    ap.add_argument("--from-file", help="a saved bib_lds.jsonld.gz instead of downloading")
    args = ap.parse_args(argv)
    rows, skipped = rows_from(fetch(args.from_file))
    if not rows["DE"]:
        sys.exit("the file held no German rows, so nothing is written")
    stamp = time.strftime("%Y-%m-%d")
    tmp = tempfile.mkdtemp()
    try:
        # Written to a scratch store first and moved into place only when every country wrote, so a failed run leaves the repository as it was.
        written = {cc: core.write_source(SOURCE, cc, r, stamp, tmp) for cc, r in rows.items() if r}
        folder = os.path.join(core.STORE, SOURCE)
        os.makedirs(folder, exist_ok=True)
        for cc, path in written.items():
            shutil.move(path, os.path.join(folder, f"{cc}.json.gz"))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    for cc, r in rows.items():
        if r:
            print(cc, core.read_file(os.path.join(core.STORE, SOURCE, f"{cc}.json.gz"))["counts"])
    print("left out:", skipped)


if __name__ == "__main__":
    main()
