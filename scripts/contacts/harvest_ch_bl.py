#!/usr/bin/env python3
"""Contacts for the 86 municipal administrations of the canton of Basel-Landschaft (Switzerland), from the canton's open-data portal. One download,
into data/contacts/ch-bl-gemeinden/CH.json.gz. The only canton whose municipal contact list was found as an open file with positions (see the report).

SOURCE. «Adressen der Gemeindeverwaltungen», Kanton Basel-Landschaft (data.bl.ch dataset 10510, listed on opendata.swiss):
    https://opendata.swiss/de/dataset/adressen-der-gemeindeverwaltungen        file: https://data.bl.ch/api/v2/catalog/datasets/10510/exports/geojson
TERMS. opendata.swiss «Nutzungsbedingungen: Freie Nutzung. Quellenangabe ist Pflicht» (terms_by; commercial use allowed, the source must be named), read
on its own page on 11 December 2026: https://opendata.swiss/terms-of-use#terms_by . data.bl.ch's robots.txt closes only /logout, /login, /publish, /backoffice.
The file's fields are the administration's own: name, address, general telephone and mailbox, website, BFS municipality number, UID.

    python3 scripts/contacts/harvest_ch_bl.py [--from-json saved.geojson]
"""
import argparse
import json
import os
import shutil
import sys
import tempfile
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

SOURCE = "ch-bl-gemeinden"
URL = "https://data.bl.ch/api/v2/catalog/datasets/10510/exports/geojson"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
BOX = (47.3, 47.6, 7.3, 8.0)   # s, n, w, e: the canton and a margin


def rows_from(doc):
    rows = {}
    for f in doc.get("features", []):
        p, g = f.get("properties") or {}, f.get("geometry") or {}
        bfs = str(p.get("bfs_nummer") or "").strip()
        if not bfs.isdigit() or g.get("type") != "Point":
            continue
        lon, lat = g["coordinates"][:2]
        if not (BOX[0] <= lat <= BOX[1] and BOX[2] <= lon <= BOX[3]):
            continue
        name = " ".join(f"{p.get('name') or ''}".split())[:160].rstrip()
        street = " ".join(str(p.get("post_adresse") or "").split())
        post = f"{street}, {p.get('plz') or ''} {p.get('ort') or ''}".replace("  ", " ") if street and p.get("ort") else ""
        row = core.make_row({"id": f"bfs:{bfs}", "kind": "town-hall", "name": name, "y": lat, "x": lon, "cc": "CH", "ids": [f"bfs:{bfs}"],
                             "email": [p.get("e_mail") or ""], "tel": [p.get("telefon") or ""], "fax": [p.get("fax") or ""], "web": [p.get("website") or ""],
                             "post": post, "url": "https://opendata.swiss/de/dataset/adressen-der-gemeindeverwaltungen"})
        if row:
            rows[row["id"]] = row
    return list(rows.values())


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest the municipal administrations of Basel-Landschaft (open data, source named).")
    ap.add_argument("--from-json", help="a saved GeoJSON file instead of downloading")
    args = ap.parse_args(argv)
    if args.from_json:
        with open(args.from_json, encoding="utf-8") as fh:
            doc = json.load(fh)
    else:
        with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": UA}), timeout=120) as fh:
            doc = json.load(fh)
    rows = rows_from(doc)
    if len(rows) < 80:
        sys.exit(f"only {len(rows)} rows (86 expected): nothing is written")
    tmp = tempfile.mkdtemp()
    try:
        written = core.write_source(SOURCE, "CH", rows, time.strftime("%Y-%m-%d"), tmp)
        os.makedirs(os.path.join(core.STORE, SOURCE), exist_ok=True)
        shutil.move(written, os.path.join(core.STORE, SOURCE, "CH.json.gz"))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(core.read_file(os.path.join(core.STORE, SOURCE, "CH.json.gz"))["counts"])


if __name__ == "__main__":
    main()
