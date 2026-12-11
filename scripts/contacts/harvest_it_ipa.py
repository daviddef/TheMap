#!/usr/bin/env python3
"""Contacts from IndicePA (IPA), Italy's register of public administrations (AgID): every comune's ordinary (non-PEC) e-mail, website and
address, and the telephone of its organisational area (AOO), plus the public universities. Into data/contacts/it-ipa/IT.json.gz.

LICENCE. Creative Commons Attribution 4.0 (CC-BY-4.0), stated by the register's own dataset pages and API (`license_id: CC-BY-4.0`):
    https://indicepa.gov.it/ipa-dati/dataset/enti      https://indicepa.gov.it/ipa-dati/dataset/aoo
IPA carries no position. A comune's point is the one GeoNames (CC BY 4.0) gives its municipality (feature ADM3), joined on the six-digit ISTAT
code that both carry, never on a name. It is the comune's centre, not the town hall's door; the row says nothing finer.

WHAT IS NOT KEPT. The register names each ente's responsabile (mayor, headteacher): no name or address of a person is read into a row. PEC
(certified mail) addresses are not stored as `email`: an ordinary message to them is usually refused, and the row shape has no place for
the difference. The number of comuni that publish only a PEC is printed.

POLITE. Two API calls and two downloads from indicepa.gov.it (3 s apart), one from download.geonames.org. indicepa.gov.it/robots.txt answers
503 («App offline»), as does any path it does not serve; the CKAN API and the download links are the register's published open-data route.

    python3 scripts/contacts/harvest_it_ipa.py
    python3 scripts/contacts/harvest_it_ipa.py --from-files enti.xlsx aoo.txt IT.zip      # saved copies; no network
"""
import argparse
import collections
import csv
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

CKAN = "https://indicepa.gov.it/ipa-dati/api/3/action/package_show?id="
GEONAMES = "https://download.geonames.org/export/dump/IT.zip"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
COMUNE = re.compile(r"^(Comune|Citt[àa']|Municipio)\b", re.I)
MIN_COMUNI = 7500


def get(url, wait=0):
    time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=180) as fh:
                return fh.read()
        except Exception:
            if attempt == 2:
                raise
            time.sleep(20 * (attempt + 1))


def resource(dataset, fmt):
    pkg = json.loads(get(CKAN + dataset, 3))["result"]
    assert pkg.get("license_id") == "CC-BY-4.0", f"{dataset}: licence is now {pkg.get('license_id')}"
    return next(r["url"] for r in pkg["resources"] if r["format"] == fmt)


def xlsx_rows(data):
    """The first sheet of an .xlsx as dicts keyed by its header row; the standard library only."""
    z = zipfile.ZipFile(io.BytesIO(data))
    strings = ["".join(t.text or "" for t in si.iter(NS + "t")) for si in ET.parse(z.open("xl/sharedStrings.xml")).getroot()]
    rows = []
    for _, el in ET.iterparse(z.open("xl/worksheets/sheet1.xml")):
        if el.tag == NS + "row":
            row = {}
            for c in el:
                letters = "".join(ch for ch in c.get("r") if ch.isalpha())
                v = c.find(NS + "v")
                if v is not None:
                    row[letters] = strings[int(v.text)] if c.get("t") == "s" else v.text
            rows.append(row)
            el.clear()
    head = rows[0]
    return [{head[k]: v for k, v in r.items() if k in head} for r in rows[1:]]


def geonames_comuni(data):
    """ISTAT code -> (name, lat, lon) from the ADM3 features of GeoNames' Italy file."""
    z = zipfile.ZipFile(io.BytesIO(data))
    out = {}
    for line in io.TextIOWrapper(z.open("IT.txt"), encoding="utf-8"):
        f = line.rstrip("\n").split("\t")
        if len(f) > 12 and f[7] == "ADM3" and re.fullmatch(r"\d{6}", f[12]):
            out[f[12]] = (f[1], float(f[4]), float(f[5]))
    return out


# A comune may list a dozen mailboxes and a row keeps three: the desks a family-history enquiry goes to come first.
DESK = re.compile(r"anagraf|demograf|statocivile|stato\.?civile|protocollo|segreteria|urp|^info|^comune|municipio|affarigenerali|affari\.generali")


def best_mails(values, name):
    from provider_contact_rules import emails_in
    ok = emails_in(values, name)
    return sorted(ok, key=lambda a: (not DESK.search(a.split("@")[0].lower()), len(a), a))[:3]


def web_of(v):
    v = (v or "").strip()
    return v if not v or re.match(r"https?://", v, re.I) else "https://" + v


def rows_from(enti, aoo_text, places):
    """(rows, counts). Pure: the three inputs are parsed already."""
    tel = collections.defaultdict(list)
    for a in csv.DictReader(io.StringIO(aoo_text.lstrip("﻿")), delimiter="\t"):
        t = (a.get("Tel") or "").strip()
        if t and t != "null":
            tel[a["cod_amm"]].append((a.get("Comune", "").strip().lower(), t))
    rows, counts = {}, collections.Counter()
    for e in enti:
        name = (e.get("Denominazione_ente") or "").strip()
        if e.get("Codice_Categoria") == "L6" and COMUNE.match(name):
            kind = "town-hall"
        elif e.get("Codice_Categoria") == "L17" and re.match(r"^Universit", name, re.I):
            kind = "university"
        else:
            continue
        counts[kind] += 1
        place = places.get(e.get("Codice_comune_ISTAT", ""))
        if not place:
            counts["no position"] += 1
            continue
        mails = [e.get(f"Mail{i}", "") for i in range(1, 6) if e.get(f"Mail{i}") and (e.get(f"Tipo_Mail{i}") or "").strip().lower() != "pec"]
        if not mails and any(e.get(f"Mail{i}") for i in range(1, 6)):
            counts["only a PEC"] += 1
        here = place[0].lower()
        phones = [t for c, t in tel.get(e["Codice_IPA"], []) if c == here] or [t for _, t in tel.get(e["Codice_IPA"], [])][:1]
        street = (e.get("Indirizzo") or "").strip()
        town = " ".join(p for p in ((e.get("CAP") or "").strip(), place[0]) if p)
        row = core.make_row({
            "id": f"ipa:{e['Codice_IPA']}", "kind": kind, "name": name, "y": place[1], "x": place[2], "cc": "IT", "ids": [f"ipa:{e['Codice_IPA']}"],
            "email": best_mails(mails, name), "tel": phones, "web": [web_of(e.get("Sito_istituzionale"))], "post": f"{street}, {town}" if street else "",
            "url": "https://indicepa.gov.it/ipa-dati/dataset/enti"})
        if row:
            rows[row["id"]] = row
    return list(rows.values()), counts


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest IndicePA: comuni and public universities.")
    ap.add_argument("--from-files", nargs=3, metavar=("ENTI_XLSX", "AOO_TXT", "GEONAMES_IT_ZIP"))
    args = ap.parse_args(argv)
    try:
        if args.from_files:
            blobs = [open(p, "rb").read() for p in args.from_files]
        else:
            blobs = [get(resource("enti", "XLSX"), 3), get(resource("aoo", "TXT"), 3), get(GEONAMES, 3)]
        rows, counts = rows_from(xlsx_rows(blobs[0]), blobs[1].decode("utf-8"), geonames_comuni(blobs[2]))
        if counts["town-hall"] < MIN_COMUNI and not args.from_files:
            raise RuntimeError(f"only {counts['town-hall']} comuni in the register, expected at least {MIN_COMUNI}")
    except Exception as e:
        sys.exit(f"IT not harvested ({e}); nothing written")
    if not rows:
        sys.exit("IT: no rows, so nothing is written")
    path = core.write_source("it-ipa", "IT", rows, time.strftime("%Y-%m-%d"))
    print(dict(counts), core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
