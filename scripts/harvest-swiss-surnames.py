#!/usr/bin/env python3
"""Swiss surnames, from the Federal Statistical Office (BFS), as data/frequencies/ch.json.

WHAT THE SOURCE IS. «Nachnamen der ständigen Wohnbevölkerung nach Gemeinde», 2025 (BFS ts-x-01.04.00.15, on opendata.swiss as
nachnamen-der-standigen-wohnbevolkerung-nach-gemeinde3). One row per surname per commune: LASTNAME, GDENR, GDENAME, VALUE. BFS lists a surname
in a commune only where 8 or more residents bear it, so the file is a LOWER BOUND: the commune sums below cover about 3.0 million of Switzerland's
residents, and a name borne by 7 people in each of many communes is not in it at all. A name absent from this file is not absent from Switzerland.

LICENCE, read on the dataset record (CKAN `rights` of every resource) on 4 Dec 2026: https://opendata.swiss/terms-of-use#terms_by, free use with
the source named. The older 2023 and 2025 versions of the dataset carry the same label.

WHAT A SWISS REGISTER ENTRY MEANS HERE. It says where the name is NOW. Switzerland has a large Albanian-speaking, Portuguese, Italian, Turkish and
Serbo-Croatian-speaking population: of the 25,236 surnames below, hundreds end in -aj (Ajetaj, Alilaj) and are Albanian families living in
Switzerland. The origin derivation therefore never nominates Switzerland from this register alone (scripts/derive-surname-origins.py, SETTLEMENT).

    python3 scripts/harvest-swiss-surnames.py [--csv PATH]     # downloads the asset when no path is given
"""
import argparse, collections, csv, datetime, io, json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSET = "https://dam-api.bfs.admin.ch/hub/api/dam/assets/36752523/master"
LANDING = "https://www.bfs.admin.ch/asset/de/ts-x-01.04.00.15"
UA = "RecordAtlas/1.0 (+https://recordatlas.org)"


def read(path):
    if path:
        return open(path, encoding="utf-8-sig", newline="").read()
    req = urllib.request.Request(ASSET, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read().decode("utf-8-sig")


def build(text, today):
    people, communes, years = collections.Counter(), set(), set()
    for r in csv.DictReader(io.StringIO(text)):
        if r.get("OBS_STATUS") not in (None, "", "A"):
            continue
        people[r["LASTNAME"].strip()] += int(r["VALUE"])
        communes.add(r["GDENR"]); years.add(r["TIME_PERIOD"])
    rows = [{"n": n, "c": c} for n, c in sorted(people.items(), key=lambda kv: (-kv[1], kv[0]))]
    return {
        "country": "CH",
        "source": "Nachnamen der ständigen Wohnbevölkerung nach Gemeinde, " + "/".join(sorted(years)) + " (BFS ts-x-01.04.00.15)",
        "url": LANDING,
        "licence": "OPEN-BY: free use with the source named (opendata.swiss terms_by). https://opendata.swiss/terms-of-use#terms_by",
        "licenceUrl": "https://opendata.swiss/terms-of-use#terms_by",
        "licenceChecked": "2026-12-04",
        "attribution": "Source: Federal Statistical Office (FSO / BFS), surnames of the permanent resident population by commune, " + "/".join(sorted(years)) + ".",
        "basis": "residents",
        "counted": True,
        "note": "A LOWER BOUND. BFS lists a surname in a commune only where 8 or more residents bear it, so `c` is the sum over the communes that list it "
                "and the file covers about a third of the residents. A name that is absent is not absent from Switzerland. It says where people live now, "
                "not where a name is from: Albanian, Portuguese, Italian, Turkish and Serbo-Croatian families are in it, so Switzerland is never nominated "
                "as a name's origin from this register alone (scripts/derive-surname-origins.py).",
        "harvested": today,
        "counts": {"surnames": len(rows), "people": sum(people.values()), "communes": len(communes)},
        "surnames": rows,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv")
    a = ap.parse_args()
    doc = build(read(a.csv), datetime.date.today().isoformat())
    out = os.path.join(ROOT, "data", "frequencies", "ch.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=1); fh.write("\n")
    print(f"CH: {doc['counts']['surnames']} surnames, {doc['counts']['people']} people, {doc['counts']['communes']} communes -> {out}")


if __name__ == "__main__":
    main()
