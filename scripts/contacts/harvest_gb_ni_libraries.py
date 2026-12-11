#!/usr/bin/env python3
"""Contacts from OpenDataNI's «Library locations in Northern Ireland» (Libraries NI): every static library in Northern Ireland, with its
street address, telephone number and position. Into data/contacts/gb-ni-libraries/GB.json.gz.

LICENCE. UK Open Government Licence v3.0, as stated on the dataset's own page,
https://www.opendatani.gov.uk/dataset/library-locations-ni  («License : UK Open Government Licence (OGL)», publisher OpenDataNI, contact
address at librariesni.org.uk; licence text https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Attribution:
«Contains public sector information licensed under the Open Government Licence v3.0.»

The file gives positions as Irish Grid eastings and northings; they are converted to WGS84 by contacts/geo_grids.py (a few metres).
It has no e-mail address and no opening times, so a row is name, address, telephone and position.

POLITE. One request for the CSV (the file URL is on the dataset page, found through the data.gov.uk catalogue; opendatani's robots.txt
disallows /api/ and /dataset/*/history, not the download).

    python3 scripts/contacts/harvest_gb_ni_libraries.py
    python3 scripts/contacts/harvest_gb_ni_libraries.py --from-csv saved/libraries_2026.csv     # no network
"""
import argparse
import csv
import io
import json
import os
import re
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402
from contacts.geo_grids import ig_to_wgs84  # noqa: E402

CATALOGUE = "https://data.gov.uk/api/action/package_show?id=library-locations-ni"
FALLBACK = ("https://admin.opendatani.gov.uk/dataset/1d3354f4-a72a-45bc-9d39-13ff18f7b9cb/resource/7d088873-e181-423c-a149-a6726eec2179/download/"
            "libraries_2026.csv")
PAGE = "https://www.opendatani.gov.uk/dataset/library-locations-ni"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
OPERATOR = "Libraries NI (Northern Ireland library authority)"
EXPECT = 80


def phone(v):
    d = re.sub(r"\D", "", str(v or ""))
    if d.startswith("0") and len(d) == 11:
        return f"+44 {d[1:3]} {d[3:7]} {d[7:]}"
    return ""


def row_from(rec):
    name = " ".join(str(rec.get("Static Library Name") or "").split())
    try:
        y, x = ig_to_wgs84(float(rec["X COORDINATE"]), float(rec["Y COORDINATE"]))
    except (KeyError, ValueError):
        return None
    if not name or not (53.9 < y < 55.5 and -8.3 < x < -5.3):
        return None
    street = " ".join(p for p in (rec.get("Number", "").strip(), rec.get("Street", "").strip()) if p)
    post = ", ".join(p for p in (street, rec.get("Town", "").strip(), rec.get("Postcode", "").strip()) if p)
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return core.make_row({"id": f"gb-ni-libraries:{slug}", "kind": "library", "name": name, "y": y, "x": x, "cc": "GB",
                          "ids": [f"gb-ni-libraries:{slug}"], "tel": [phone(rec.get("Tel No"))], "post": post, "operator": OPERATOR, "url": PAGE})


def rows_from(records):
    rows = {}
    for rec in records:
        row = row_from(rec)
        if row:
            rows[row["id"]] = row
    return list(rows.values())


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=120) as fh:
        return fh.read()


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest Libraries NI's static library locations (OpenDataNI).")
    ap.add_argument("--from-csv", help="a saved copy of the CSV instead of asking")
    args = ap.parse_args(argv)
    try:
        if args.from_csv:
            with open(args.from_csv, "rb") as fh:
                data = fh.read()
        else:
            try:
                res = json.loads(get(CATALOGUE))["result"]["resources"]
                url = next(r["url"] for r in res if r.get("format", "").upper() == "CSV")
            except Exception:
                url = FALLBACK
            time.sleep(3)
            data = get(url)
        records = list(csv.DictReader(io.StringIO(data.decode("utf-8-sig", errors="replace"))))
        rows = rows_from(records)
        if len(rows) < EXPECT and not args.from_csv:
            raise RuntimeError(f"only {len(rows)} rows from {len(records)} libraries, expected at least {EXPECT}")
    except Exception as e:
        sys.exit(f"GB-NI not harvested ({e}); nothing written")
    if not rows:
        sys.exit("GB-NI: no rows, so nothing is written")
    path = core.write_source("gb-ni-libraries", "GB", rows, time.strftime("%Y-%m-%d"))
    print(len(records), "libraries ->", core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
