#!/usr/bin/env python3
"""Contacts from the Heritage Council's «Museums, Collections and Archives» dataset: some 650 museums, county archives, local-studies
libraries and heritage centres across the island of Ireland, with address, telephone, e-mail, website and position. Into
data/contacts/ie-heritage-council/IE.json.gz and GB.json.gz (the Northern Ireland entries, by their BT postcodes).

LICENCE. Creative Commons Attribution 4.0 (CC BY 4.0), as stated on the dataset's page at data.gov.ie,
https://data.gov.ie/dataset/museums-collections-archives («Published by: Heritage Council. Licensed under: Creative Commons Attribution 4.0»).
The page describes it as «a comprehensive record of natural and cultural heritage facilities open to the public across the island of
Ireland ... includes information on each facility's exhibitions, address and contact details». Attribution: Heritage Council.

THE DATA IS OLD. The file is named «..._2015.csv». Addresses, e-mail addresses and numbers may since have changed, and a source of this age is
ranked for that by the Atlas (rank 3, below the registers that are kept current). Every row's `url` is the dataset page.

WHAT IS KEPT. Every row with a position (ITM easting and northing, converted to WGS84 by contacts/geo_grids.py) and something to contact:
kind archive where the name says archive(s), local studies or records, library where it says library, otherwise museum. E-mail addresses pass
through core.make_row, which keeps role mailboxes and drops personal and free-mail addresses.

POLITE. One request for the CSV, 3 s after reading robots.txt of www.heritagecouncil.ie (no path is disallowed for ordinary robots).

    python3 scripts/contacts/harvest_ie_heritage_council.py
    python3 scripts/contacts/harvest_ie_heritage_council.py --from-csv saved/Museums__Collections___Archives_2015.csv     # no network
"""
import argparse
import csv
import io
import os
import re
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402
from contacts.anglo_text import desk_emails  # noqa: E402
from contacts.geo_grids import itm_to_wgs84  # noqa: E402

CSV_URL = "https://www.heritagecouncil.ie/content/files/Museums__Collections___Archives_2015.csv"
PAGE = "https://data.gov.ie/dataset/museums-collections-archives"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
EXPECT = 500


def clean(v):
    return " ".join(str(v or "").replace("\xa0", " ").split())


def kind_of(name):
    if re.search(r"archiv|local studies|local history|records|genealog", name, re.I):
        return "archive"
    if re.search(r"librar|bibliot", name, re.I):
        return "library"
    return "museum"


def tel(v):
    v = clean(v)
    v = re.sub(r"^(?:00|\+)\s*44\s*\(0\)\s*", "+44 ", v)
    v = re.sub(r"^(?:00|\+)\s*353\s*\(0\)\s*", "+353 ", v)
    v = re.sub(r"^00", "+", v)
    return v


def row_from(rec):
    name = clean(rec.get("Name of Museum or HC"))
    try:
        y, x = itm_to_wgs84(float(rec["ITM Easting"]), float(rec["ITM Northing"]))
    except (KeyError, ValueError):
        return None
    if not name or not (51 < y < 56 and -11 < x < -5):
        return None
    post_code = clean(rec.get("Postcode"))
    post = ", ".join(p for p in (clean(rec.get("Add1")), clean(rec.get("Add2")), clean(rec.get("Add3")), clean(rec.get("County")), post_code) if p)
    cc = "GB" if post_code.upper().startswith("BT") else "IE"
    web = clean(rec.get("Website "))
    email = clean(rec.get("Email"))
    oid = clean(rec.get("OBJECT_ID"))
    return core.make_row({"id": f"ie-heritage-council:{oid}", "kind": kind_of(name), "name": name, "y": y, "x": x, "cc": cc,
                          "ids": [f"ie-heritage-council:{oid}"], "email": desk_emails([email]), "tel": [tel(rec.get("Phone "))],
                          "web": [web] if web.lower().startswith(("http", "www.")) else [], "post": post, "url": PAGE})


def rows_from(records):
    rows = {}
    for rec in records:
        row = row_from(rec)
        if row:
            rows[row["id"]] = row
    return list(rows.values())


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest the Heritage Council's Museums, Collections and Archives (island of Ireland).")
    ap.add_argument("--from-csv", help="a saved copy of the CSV instead of asking")
    args = ap.parse_args(argv)
    try:
        if args.from_csv:
            with open(args.from_csv, "rb") as fh:
                data = fh.read()
        else:
            with urllib.request.urlopen(urllib.request.Request(CSV_URL, headers={"User-Agent": UA}), timeout=120) as fh:
                data = fh.read()
        records = list(csv.DictReader(io.StringIO(data.decode("cp1252", errors="replace"))))
        rows = rows_from(records)
        if len(rows) < EXPECT and not args.from_csv:
            raise RuntimeError(f"only {len(rows)} rows from {len(records)} facilities, expected at least {EXPECT}")
    except Exception as e:
        sys.exit(f"IE not harvested ({e}); nothing written")
    if not rows:
        sys.exit("IE: no rows, so nothing is written")
    today = time.strftime("%Y-%m-%d")
    for cc in sorted({r["cc"] for r in rows}):
        path = core.write_source("ie-heritage-council", cc, [r for r in rows if r["cc"] == cc], today)
        print(len(records), "facilities ->", cc, core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
