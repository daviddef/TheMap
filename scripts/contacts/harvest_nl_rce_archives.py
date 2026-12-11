#!/usr/bin/env python3
"""The archives listed on archieven.nl, with their postal address and website, from the Rijksdienst voor het Cultureel Erfgoed's open WFS layer
«Archieven in Nederland». One request, into data/contacts/nl-rce-archives/NL.json.gz.

SOURCE. Rijksdienst voor het Cultureel Erfgoed (RCE), layer Veiligheid_van_Erfgoed:archieven_in_nederland, 549 archive locations with the position
of each building taken from the BAG:
    https://services.rce.geovoorziening.nl/Veiligheid_van_Erfgoed/wfs   (WFS 2.0.0, GeoJSON)
LICENCE. «Publiek domein» (Creative Commons Public Domain Mark 1.0), read on its own pages on 11 December 2026:
    https://data.overheid.nl/en/dataset/82435-archieven-in-nederland  ("License: Publiek domein", link to creativecommons.org/publicdomain/mark/1.0/deed.nl)
    https://www.nationaalgeoregister.nl/geonetwork/srv/api/records/3a31d973-6595-4526-bbfb-ff55532bd5e3  (the metadata record)
WHAT IS IN A ROW. Name, postal address, website. The layer carries no telephone or e-mail: a row says where the archive is and where its own site is.
`type_organisatie` is not stored (the layer's own kind, e.g. «Overheidsarchief», is not one of ours); `externe_beheerder` is a name only where the
layer gives one and is not stored.

    python3 scripts/contacts/harvest_nl_rce_archives.py
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

SOURCE = "nl-rce-archives"
WFS = "https://services.rce.geovoorziening.nl/Veiligheid_van_Erfgoed/wfs"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
BOX = (50.7, 53.7, 3.3, 7.3)


def fetch():
    q = urllib.parse.urlencode({"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": "Veiligheid_van_Erfgoed:archieven_in_nederland",
                                "outputFormat": "application/json", "srsName": "EPSG:4326"})
    with urllib.request.urlopen(urllib.request.Request(WFS + "?" + q, headers={"User-Agent": UA}), timeout=120) as fh:
        return json.load(fh)


def rows_from(doc):
    rows = {}
    for f in doc.get("features", []):
        p, g = f.get("properties") or {}, f.get("geometry") or {}
        name = " ".join(str(p.get("naam_archief") or "").split())[:160].rstrip()
        if not name or g.get("type") != "Point":
            continue
        lon, lat = g["coordinates"][:2]
        if not (BOX[0] <= lat <= BOX[1] and BOX[2] <= lon <= BOX[3]):
            continue
        number = f"{p.get('huisnummer') or ''}{(p.get('toevoeging') or '').strip()}"
        street = " ".join(x for x in (p.get("straatnaam"), number) if x)
        postcode = re.sub(r"^(\d{4})([A-Z]{2})$", r"\1 \2", str(p.get("postcode") or "").strip())
        post = f"{street}, {postcode} {p.get('woonplaats') or ''}".replace("  ", " ") if street and p.get("woonplaats") else ""
        # The layer has no stable identifier (its feature numbers are a running count), so the id is made from what identifies the location.
        key = "|".join((name, str(p.get("postcode") or ""), str(p.get("huisnummer") or ""), str(p.get("type_vestiging") or "")))
        rid = "nl-rce:" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]
        row = core.make_row({"id": rid, "kind": "archive", "name": name, "y": lat, "x": lon, "cc": "NL", "ids": [rid], "web": [p.get("url_website") or ""],
                             "post": post, "url": "https://www.archieven.nl/"})
        if row:
            rows[rid] = row
    return list(rows.values())


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest archives in the Netherlands from the RCE layer (public domain).")
    ap.add_argument("--from-json", help="a saved GeoJSON answer instead of asking")
    args = ap.parse_args(argv)
    if args.from_json:
        with open(args.from_json, encoding="utf-8") as fh:
            doc = json.load(fh)
    else:
        doc = fetch()
    rows = rows_from(doc)
    if len(rows) < 400:
        sys.exit(f"only {len(rows)} rows: nothing is written")
    tmp = tempfile.mkdtemp()
    try:
        written = core.write_source(SOURCE, "NL", rows, time.strftime("%Y-%m-%d"), tmp)
        os.makedirs(os.path.join(core.STORE, SOURCE), exist_ok=True)
        shutil.move(written, os.path.join(core.STORE, SOURCE, "NL.json.gz"))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(core.read_file(os.path.join(core.STORE, SOURCE, "NL.json.gz"))["counts"])


if __name__ == "__main__":
    main()
