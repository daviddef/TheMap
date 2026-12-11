#!/usr/bin/env python3
"""Contacts from the State Library of Queensland's Public Libraries Connect directory: every public library branch, community library and
local-studies collection in Queensland, with telephone, postal address, opening hours (for each day, as the library states them), position and,
where the library publishes a mailbox, its e-mail address. Into data/contacts/au-qld-libraries/AU.json.gz.

LICENCE. Creative Commons Attribution 4.0 (CC BY 4.0), as stated on the dataset's own page at the Queensland Government Open Data Portal,
https://www.data.qld.gov.au/dataset/public-libraries ("State Library of Queensland - Queensland public libraries directory", licence
cc-by-4, also given by the data.gov.au catalogue entry "public-libraries"). Its description reads «Directory of names, addresses, opening hours,
contacts, and geographic coordinates for all the public library branches in Queensland.» Attribution: State Library of Queensland.

WHAT IS KEPT. Branch types Branch, Community, Local studies collection and Other. Mobile libraries (no building) and Administration offices are
left out. A mailbox that reads as a person (first.last@) is dropped by core.make_row; only role mailboxes remain.

POLITE. One request for the CSV file named on that page (www.data.qld.gov.au robots.txt disallows /api/ and /storage/, not /dataset/*/download).
The URL of the current resource is read from the data.gov.au catalogue entry (its /data/api/ path is the one data.gov.au's robots.txt allows).

    python3 scripts/contacts/harvest_au_qld_libraries.py
    python3 scripts/contacts/harvest_au_qld_libraries.py --from-csv saved/opendata_2026_public_library_directory_.csv     # no network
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
from contacts.anglo_text import desk_emails  # noqa: E402

CATALOGUE = "https://data.gov.au/data/api/3/action/package_show?id=public-libraries"
FALLBACK = ("https://www.data.qld.gov.au/dataset/537ff4c4-b49a-41f6-8c56-489b8bc731af/resource/0cfcb57e-4cfc-41ca-a337-39ce1cb99344/download/"
            "opendata_2026_public_library_directory_.csv")
PAGE = "https://www.data.qld.gov.au/dataset/public-libraries"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
KEEP = ("Branch", "Community", "Local studies collection", "Other")
DAYS = (("Monday", "Mon"), ("Tuesday", "Tue"), ("Wednesday", "Wed"), ("Thursday", "Thu"), ("Friday", "Fri"), ("Saturday", "Sat"), ("Sunday", "Sun"))
EXPECT = 250


def blank(v):
    v = " ".join(str(v or "").split())
    return "" if v in ("-", "--") else v


def phone(v):
    d = re.sub(r"\D", "", blank(v))
    if d.startswith("61"):
        d = "0" + d[2:]
    if re.fullmatch(r"1[38]00\d{6}", d):                       # 1300 and 1800 numbers are dialled as written, with no country code
        return f"{d[:4]} {d[4:7]} {d[7:]}"
    if re.fullmatch(r"13\d{4}", d):
        return f"{d[:2]} {d[2:]}"
    return f"+61 {d[1]} {d[2:6]} {d[6:]}" if re.fullmatch(r"0[2-478]\d{8}", d) else ""


def hours_text(rec):
    """Each day as the library words it. A day's note after an asterisk is left off when the whole would pass 300 characters."""
    days = [(short, blank(rec.get(full))) for full, short in DAYS]
    if not any(t for _, t in days):
        return ""
    text = "; ".join(f"{short} {t}" for short, t in days if t)
    if len(text) > 300:
        text = "; ".join(f"{short} {t.split('*')[0].strip()}" for short, t in days if t)
    return text if len(text) <= 300 else ""


def row_from(rec):
    if blank(rec.get("Branch Type")) not in KEEP:
        return None
    try:
        y, x = float(rec["Latitude (Decimal)"]), float(rec["Longitude (Decimal)"])
    except (KeyError, ValueError):
        return None
    if not (-45 < y < -9 and 110 < x < 155):
        return None
    url = blank(rec.get("Directory URL"))
    url = "https://" + url.split("https://")[-1] if "https://" in url else PAGE      # the file repeats the host three times
    slug = url.split("/directory/")[-1] if "/directory/" in url else blank(rec.get("Branch Name")).lower().replace(" ", "-")
    street = ", ".join(p for p in (blank(rec.get("Address Line 1")), blank(rec.get("Address Locality")), "QLD " + blank(rec.get("Address Postcode"))) if p and p != "QLD ")
    return core.make_row({
        "id": f"au-qld-libraries:{slug}", "kind": "library", "name": blank(rec.get("Branch Name")), "y": y, "x": x, "cc": "AU",
        "ids": [f"au-qld-libraries:{slug}"], "email": desk_emails([blank(rec.get("Email"))]), "tel": [phone(rec.get("Phone"))],
        "post": street, "operator": blank(rec.get("Name of Library Service")), "hours": hours_text(rec), "url": url})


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
    ap = argparse.ArgumentParser(description="Harvest the Queensland public libraries directory (State Library of Queensland).")
    ap.add_argument("--from-csv", help="a saved copy of the directory CSV instead of asking")
    args = ap.parse_args(argv)
    try:
        if args.from_csv:
            with open(args.from_csv, "rb") as fh:
                data = fh.read()
        else:
            try:
                res = json.loads(get(CATALOGUE))["result"]["resources"]
                url = next(r["url"] for r in res if r.get("format", "").upper() == "CSV" and "opendata" in r["url"].lower())
            except Exception:
                url = FALLBACK
            time.sleep(3)
            data = get(url)
        records = list(csv.DictReader(io.StringIO(data.decode("utf-8-sig"))))
        rows = rows_from(records)
        if len(rows) < EXPECT and not args.from_csv:
            raise RuntimeError(f"only {len(rows)} rows from {len(records)} branches, expected at least {EXPECT}")
    except Exception as e:
        sys.exit(f"AU-QLD not harvested ({e}); nothing written")
    if not rows:
        sys.exit("AU-QLD: no rows, so nothing is written")
    path = core.write_source("au-qld-libraries", "AU", rows, time.strftime("%Y-%m-%d"))
    print(len(records), "branches ->", core.read_file(path)["counts"], sum("hours" in r for r in rows), "with hours")


if __name__ == "__main__":
    main()
