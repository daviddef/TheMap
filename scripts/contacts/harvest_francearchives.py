#!/usr/bin/env python3
"""Contacts from FranceArchives' «Annuaire des services d'archives publiques en France» (Ministère de la Culture, Service interministériel des
Archives de France): archives départementales, municipales, régionales and nationales, and the archive services of ministries, hospitals,
universities and other public bodies, with e-mail, telephone, postal address, position and the opening times each service states.
Into data/contacts/francearchives/FR.json.gz.

LICENCE. Licence Ouverte 2.0 (Etalab). The dataset page is
    https://www.data.gouv.fr/datasets/portail-francearchives-annuaire-des-services-darchives-publiques-en-france   (license id «lov2»)
and the file is the one it links (a CSV on the Ministry's own storage), not a page of francearchives.gouv.fr itself: that site answers an
honest client with a JavaScript bot check, which this adapter does not go near.

POLITE. One request for one file.

    python3 scripts/contacts/harvest_francearchives.py
    python3 scripts/contacts/harvest_francearchives.py --from-csv annuaire.csv      # no network
"""
import argparse
import csv
import io
import os
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

URL = "https://ministere-culture.s3.sbg.io.cloud.ovh.net/ARCHIVES/annuaire.csv"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
MIN_ROWS = 1000   # the file holds about 1,300; fewer and it was cut short


def row_from(rec):
    try:
        y, x = float(rec["Latitude"]), float(rec["Longitude"])
    except (TypeError, ValueError, KeyError):
        return None
    if (y == 0 and x == 0) or abs(y) > 90 or abs(x) > 180:
        return None
    ids = [f"francearchives:{rec['Id_FranceArchives']}"]
    if rec.get("Identifiant_du_service", "").strip():
        ids.append(f"fr-service:{rec['Identifiant_du_service'].strip()}")
    street = (rec.get("Adresse_du_service") or "").strip().strip(",")
    town = " ".join(p for p in ((rec.get("Code_postal") or "").strip(), (rec.get("Ville") or "").strip()) if p)
    post = (rec.get("Adresse_postale") or "").strip() or ", ".join(p for p in (street, town) if p)
    return core.make_row({
        "id": f"francearchives:{rec['Id_FranceArchives']}", "kind": "archive", "name": rec.get("Nom_du_service"), "y": y, "x": x, "cc": "FR",
        "ids": ids, "email": [rec.get("Courriel", "")], "tel": [rec.get("Telephone", "")], "web": [rec.get("Site_internet", "")], "post": post,
        "hours": rec.get("Horaires_d_ouverture"), "url": rec.get("Lien_FranceArchives")})


def rows_from(text):
    rows = {}
    for rec in csv.DictReader(io.StringIO(text.lstrip("﻿"))):
        row = row_from(rec)
        if row:
            rows[row["id"]] = row
    return list(rows.values())


def fetch():
    req = urllib.request.Request(URL, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=120) as fh:
                return fh.read().decode("utf-8")
        except Exception as e:
            if attempt == 2:
                raise
            time.sleep(20 * (attempt + 1))


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest FranceArchives' directory of archive services.")
    ap.add_argument("--from-csv", help="a saved copy of the file instead of asking")
    args = ap.parse_args(argv)
    try:
        if args.from_csv:
            with open(args.from_csv, encoding="utf-8") as fh:
                text = fh.read()
        else:
            text = fetch()
        rows = rows_from(text)
        if len(rows) < MIN_ROWS and not args.from_csv:
            raise RuntimeError(f"only {len(rows)} rows, expected at least {MIN_ROWS}")
    except Exception as e:
        sys.exit(f"FR not harvested ({e}); nothing written")
    if not rows:
        sys.exit("FR: no rows, so nothing is written")
    path = core.write_source("francearchives", "FR", rows, time.strftime("%Y-%m-%d"))
    print(core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
