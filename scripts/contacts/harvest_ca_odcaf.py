#!/usr/bin/env python3
"""Contacts from Statistics Canada's Open Database of Cultural and Art Facilities (ODCAF, version 1.0): every library, archive and museum the
database lists across Canada, with its street address and position. Into data/contacts/ca-odcaf/CA.json.gz.

LICENCE. The database's own page, https://www.statcan.gc.ca/en/lode/databases/odcaf (read 11 December 2026), says: "The Open Database of
Cultural and Art Facilities (ODCAF) is a collection of open data containing the names, types, and locations of cultural and art facilities
across Canada. It is released under the Open Government License - Canada" (https://open.canada.ca/en/open-government-licence-canada).
The same page says its inputs are provincial, territorial and municipal open-data sets and association lists, listed with their own licences
in the zip's Data_Sources.csv; the Atlas passes on StatCan's compilation under StatCan's stated licence.

WHAT IS KEPT. Facilities typed «library or archives» (kind library, or archive where the name says archives and not library) and «museum».
Galleries, theatres, festival sites, artists (a person might be behind one) and «miscellaneous» are left out, as is any row without a position.
The file has NO telephone number and NO e-mail address: a row is name, street address and position. It was compiled from sources current in
2020 (data collected January-July 2020), so addresses may have moved since; every row's `url` is the ODCAF page, which says so.
The «City» column is unreliable in the file (some towns are mismatched with their coordinates), so the town named in a row is the census
subdivision the position falls in (CSD_Name), not City.

POLITE. One request (the 1.3 MB zip) to www150.statcan.gc.ca, whose robots.txt names some robots (gsa-crawler, HTTrack, AhrefsBot, ...) and
no path for the others.

    python3 scripts/contacts/harvest_ca_odcaf.py
    python3 scripts/contacts/harvest_ca_odcaf.py --from-zip saved/ODCAF_V1.0.zip      # no network
"""
import argparse
import csv
import io
import os
import re
import sys
import time
import urllib.request
import zipfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402
from contacts.anglo_text import smart_title  # noqa: E402

ZIP_URL = "https://www150.statcan.gc.ca/n1/en/pub/21-26-0001/2020001/ODCAF_V1.0.zip"
PAGE = "https://www.statcan.gc.ca/en/lode/databases/odcaf"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
EXPECT = 4000                       # about 5,000 libraries, archives and museums have a position; far fewer and the file was cut short


def blank(v):
    v = " ".join(str(v or "").split())
    return "" if v in ("..", ".", "-") else v


def kind_of(rec):
    t, name = rec.get("ODCAF_Facility_Type"), rec.get("Facility_Name", "")
    if t == "museum":
        return "museum"
    if t == "library or archives":
        return "archive" if re.search(r"archiv", name, re.I) and not re.search(r"librar|biblioth|museum|mus[eé]e", name, re.I) else "library"
    return None


def row_from(rec):
    kind = kind_of(rec)
    try:
        y, x = float(rec["Latitude"]), float(rec["Longitude"])
    except (KeyError, ValueError):
        return None
    if not kind or not (41 < y < 84 and -142 < x < -52):
        return None
    street = " ".join(p for p in (blank(rec.get("Unit")), blank(rec.get("Street_No")), smart_title(blank(rec.get("Street_Name")))) if p)
    place = ", ".join(p for p in (blank(rec.get("CSD_Name")), (blank(rec.get("Prov_Terr")).upper() + " " + blank(rec.get("Postal_Code"))).strip()) if p)
    post = ", ".join(p for p in (street, place) if p)
    idx = blank(rec.get("Index"))
    return core.make_row({"id": f"ca-odcaf:{idx}", "kind": kind, "name": blank(rec.get("Facility_Name")), "y": y, "x": x, "cc": "CA",
                          "ids": [f"ca-odcaf:{idx}"], "post": post if street else "", "url": PAGE})


def rows_from(records):
    rows = {}
    for rec in records:
        row = row_from(rec)
        if row:
            rows[row["id"]] = row
    return list(rows.values())


def read_zip(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        name = next(n for n in z.namelist() if n.lower().endswith(".csv") and "source" not in n.lower())
        text = z.read(name).decode("cp1252", errors="replace")
    return list(csv.DictReader(io.StringIO(text)))


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest StatCan's ODCAF (libraries, archives, museums in Canada).")
    ap.add_argument("--from-zip", help="a saved copy of ODCAF_V1.0.zip instead of asking")
    args = ap.parse_args(argv)
    try:
        if args.from_zip:
            with open(args.from_zip, "rb") as fh:
                data = fh.read()
        else:
            with urllib.request.urlopen(urllib.request.Request(ZIP_URL, headers={"User-Agent": UA}), timeout=300) as fh:
                data = fh.read()
        records = read_zip(data)
        rows = rows_from(records)
        if len(rows) < EXPECT and not args.from_zip:
            raise RuntimeError(f"only {len(rows)} rows from {len(records)} facilities, expected at least {EXPECT}")
    except Exception as e:
        sys.exit(f"CA not harvested ({e}); nothing written")
    if not rows:
        sys.exit("CA: no rows, so nothing is written")
    path = core.write_source("ca-odcaf", "CA", rows, time.strftime("%Y-%m-%d"))
    print(len(records), "facilities ->", core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
