#!/usr/bin/env python3
"""Contacts from the United States' Public Libraries Survey (IMLS, the Institute of Museum and Library Services): every public library
building (central and branch libraries) in the country, with its street address, telephone number and position. Into
data/contacts/us-imls/US.json.gz.

LICENCE. The survey is a work of the U.S. Government. IMLS's own Privacy & Terms of Use page (https://www.imls.gov/privacyterms), read
on 11 December 2026, says: "Most, but not all, material on IMLS's website is considered a work of the U.S. Government, meaning the work
was prepared by an IMLS officer or employee in the scope of their employment (17 U.S.C. § 105). These works are in the public domain,
not subject to copyright restrictions, and may be copied and distributed without permission". Acknowledgment is "appreciated", not
required; the Atlas gives it. The data files are the public-use files of the survey, listed on
https://www.imls.gov/research-evaluation/surveys/public-libraries-survey-pls (the page also says the survey's own reports are public domain).

WHAT IS KEPT. The outlet file (`pls_fy24_outlet_pud24i.csv`): type CE (central library) and BR (branch library). Bookmobiles (BS) and
books-by-mail outlets (BM) have no building to visit and are left out, as are outlets the survey records as temporarily closed
(STATSTRU 23) and any without a position. The file carries no e-mail address and no opening times (HOURS is the hours opened in a year),
so rows are telephone + postal address + position; nothing else is invented.

POLITE. One request (the CSV zip, ~20 MB) to www.imls.gov, whose robots.txt disallows only admin, search and user paths.

    python3 scripts/contacts/harvest_us_imls.py
    python3 scripts/contacts/harvest_us_imls.py --from-zip saved/pls_fy2024_csv.zip      # no network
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

ZIP_URL = "https://www.imls.gov/sites/default/files/2026-06/pls_fy2024_csv.zip"
PAGE = "https://www.imls.gov/research-evaluation/surveys/public-libraries-survey-pls"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
EXPECT = 15000                      # the survey lists some 17,600 outlets; fewer rows than this and the answer was cut short
TERRITORY = {"PR": "PR", "GU": "GU", "AS": "AS", "MP": "MP", "VI": "VI"}   # a territory is filed under its own country code
def phone(value):
    d = re.sub(r"\D", "", str(value or ""))
    if len(d) == 11 and d.startswith("1"):
        d = d[1:]
    return f"+1 {d[:3]} {d[3:6]} {d[6:]}" if len(d) == 10 and d != "0" * 10 else ""


def row_from(rec):
    if rec.get("C_OUT_TY") not in ("CE", "BR") or rec.get("STATSTRU") == "23":
        return None
    try:
        y, x = float(rec["LATITUDE"]), float(rec["LONGITUD"])
    except (KeyError, ValueError):
        return None
    if not (17 < y < 72 and -180 < x < -60) or (y == 0 and x == 0):
        return None
    libid = f"{rec['FSCSKEY'].strip()}-{rec['FSCS_SEQ'].strip()}"       # LIBID repeats in the FY2024 file; key + sequence does not
    town = ", ".join(p for p in (smart_title(rec.get("CITY")), f"{rec.get('STABR', '').strip()} {rec.get('ZIP', '').strip()}".strip()) if p)
    street = smart_title(rec.get("ADDRESS"))
    return core.make_row({
        "id": f"us-imls:{libid}", "kind": "library", "name": smart_title(rec.get("LIBNAME")), "y": y, "x": x, "cc": TERRITORY.get(rec.get("STABR", "").strip(), "US"),
        "ids": [f"us-imls:{libid}"], "tel": [phone(rec.get("PHONE"))],
        "post": ", ".join(p for p in (street, town) if p), "url": PAGE})


def rows_from(records):
    rows = {}
    for rec in records:
        row = row_from(rec)
        if row:
            rows[row["id"]] = row
    return list(rows.values())


def read_zip(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        name = next(n for n in z.namelist() if "outlet" in n.lower() and n.lower().endswith(".csv"))
        text = z.read(name).decode("latin-1")
    return list(csv.DictReader(io.StringIO(text)))


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest the IMLS Public Libraries Survey outlet file (US public library buildings).")
    ap.add_argument("--from-zip", help="a saved copy of the survey's CSV zip instead of asking")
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
            raise RuntimeError(f"only {len(rows)} rows from {len(records)} outlets, expected at least {EXPECT}")
    except Exception as e:
        sys.exit(f"US not harvested ({e}); nothing written")
    if not rows:
        sys.exit("US: no rows, so nothing is written")
    today = time.strftime("%Y-%m-%d")
    for cc in sorted({r["cc"] for r in rows}):
        path = core.write_source("us-imls", cc, [r for r in rows if r["cc"] == cc], today)
        print(len(records), "outlets ->", cc, core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
