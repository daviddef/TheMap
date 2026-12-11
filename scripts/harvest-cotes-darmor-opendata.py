#!/usr/bin/env python3
"""Côtes-d'Armor's online registers, commune by commune, from the département's own open data, as coverage claims.

WHY THIS ONE. French civil and parish registers are kept by département, and almost no département says in data which commune's books it
has online and for which years. The Archives départementales des Côtes-d'Armor do: three CSV inventories on data.gouv.fr and on the
département's own open-data portal, one row per book with its commune, its first and last year, the kind of act, the number of images and
its shelfmark.

LICENCE (read 11 December 2026): data.gouv.fr lists all three datasets with licence `lov2` = Licence Ouverte / Open Licence v2.0
(Etalab; free reuse, including commercial, on condition that the source is named). Dataset pages:
  https://www.data.gouv.fr/datasets/archives-departementales-des-cotes-darmor-inventaire-de-la-collection-des-registres-paroissiaux-accessible-en-ligne
  https://www.data.gouv.fr/datasets/archives-departementales-des-cotes-darmor-inventaire-de-la-collection-des-registres-detat-civil-accessible-en-ligne
  https://www.data.gouv.fr/datasets/archives-departementales-des-cotes-darmor-inventaire-de-la-collection-des-listes-nominatives-du-recensement-de-population-accessible-en-ligne
The files are fetched from datarmor.cotesdarmor.fr, whose robots.txt reads `User-agent: * / Allow: /`. Three requests in all.
Source named on every claim: «Archives départementales des Côtes-d'Armor (open data, Licence Ouverte v2.0)».

WHAT IS TAKEN. One claim per commune per inventory (parish registers, civil registers, census lists), with the years and number of images
of every book. NOT TAKEN: the images, and any index. A commune with no row here is NOT established as having no registers: it only has
none in these three inventories. `records` is 0 (not published); `images` is the sum of the books' image counts.

    python3 scripts/harvest-cotes-darmor-opendata.py [--out FILE] [--dir DIR]   (--dir reads CSVs already on disk, for the fixture test)
"""
import argparse, csv, io, json, os, re, sys, time, unicodedata, urllib.request

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
OUT = "data/coverage-claims-cotes-darmor.json"
PROVIDER = "ad-cotes-d-armor"
HOME = "https://archives.cotesdarmor.fr/"
RAW = "https://datarmor.cotesdarmor.fr/data-fair/api/v1/datasets/{slug}/raw"
PAGE = "https://www.data.gouv.fr/datasets/{slug}"
PREFIX = "archives-departementales-des-cotes-darmor-inventaire-de-la-collection-des-"
DATASETS = [
    {"key": "par", "slug": PREFIX + "registres-paroissiaux-accessible-en-ligne", "kind": "CHURCH_RECORD",
     "what": "parish registers (baptisms, marriages, burials)", "act": {"BMS": "baptisms, marriages, burials", "B": "baptisms", "M": "marriages", "S": "burials"}},
    {"key": "civ", "slug": PREFIX + "registres-detat-civil-accessible-en-ligne", "kind": "VITAL",
     "what": "civil registration (births, marriages, deaths)", "act": {"N": "births", "M": "marriages", "D": "deaths", "TD": "ten-year tables"}},
    {"key": "cen", "slug": PREFIX + "listes-nominatives-du-recensement-de-population-accessible-en-ligne", "kind": "CENSUS",
     "what": "census lists (listes nominatives)", "act": {}},
]
# The département's own extent, to pick the right commune where GeoNames holds several of one name (there are many Saint-Michel).
BBOX = (47.95, -3.75, 48.9, -1.85)   # lat min, lon min, lat max, lon max


def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c)).lower()).strip()


def place_id(name, cc):
    return "g-" + re.sub(r"[^a-z0-9]+", "-", fold(name).replace(" ", "-")).strip("-") + "-" + cc.lower()


ART = re.compile(r"^(.+?)\s*\((L'|Le|La|Les)\)$", re.I)


def norm_commune(name):
    """The inventory writes «Motte (La)» for La Motte, and once «motte (La)». The article moved back in front is a convention, not a guess."""
    n = re.sub(r"\s+", " ", (name or "").strip())
    m = ART.match(n)
    if m:
        art = m.group(2)
        n = (art if art.endswith("'") else art + " ") + m.group(1)
    return n[:1].upper() + n[1:] if n else n


def _int(x):
    x = (x or "").strip()
    return int(x) if x.isdigit() else None


def read_rows(text, ds):
    """CSV text -> books [{commune, parish, from, to, act, images, cote, note}]. Rows with no commune are dropped and counted by the caller."""
    out = []
    for r in csv.DictReader(io.StringIO(text.lstrip("﻿"))):
        com = norm_commune(r.get("Nom COMMUNE"))
        if not com:
            continue
        note = (r.get("NOTE") or "").strip()
        par = (r.get("Nom PAROISSE") or "").strip()
        b = {"commune": com, "from": _int(r.get("ANNEE DEBUT")), "to": _int(r.get("ANNEE FIN")),
             "images": _int(r.get("NOMBRE D'IMAGES")) or 0, "cote": (r.get("COTEMICROFILM_PLL") or "").strip()}
        act = (r.get("TYPE ACTE") or "").strip()
        if act:
            b["act"] = act
        if par and par != "_":
            b["parish"] = par
        if note and note != "_":
            b["note"] = note
        out.append(b)
    return out


def claims_for(books, ds, dataset_page):
    by, shown = {}, {}
    for b in books:
        k = fold(b["commune"])
        by.setdefault(k, []).append(b)
        shown.setdefault(k, b["commune"])
    out = []
    for k in sorted(by):
        com = shown[k]
        bs = sorted(by[k], key=lambda b: (b["from"] or 0, b["to"] or 0, b["cote"]))
        fr = [b["from"] for b in bs if b["from"]]
        to = [b["to"] for b in bs if b["to"]]
        span = f", {min(fr)}-{max(to)}" if fr and to else ""
        out.append({
            "id": f"ad22-{ds['key']}-{re.sub(r'[^a-z0-9]+', '-', fold(com))}",
            "provider": PROVIDER,
            "title": f"France, Côtes-d'Armor, {com}: {ds['what']}{span}",
            "url": HOME,
            "dataset": dataset_page,
            "from": min(fr) if fr else None,
            "to": max(to) if to else None,
            "records": 0,
            "images": sum(b["images"] for b in bs),
            "kind": ds["kind"],
            "countries": ["FR"],
            "filedUnder": ["Côtes-d'Armor"],
            "crosses": [],
            "holder": "Archives départementales des Côtes-d'Armor",
            "volumes": len(bs),
            "books": [{k: v for k, v in b.items() if k != "commune"} for b in bs],
            "places": [{"name": f"{com}, Côtes-d'Armor, FR", "short": com, "type": "MUNICIPALITY", "lat": None, "lon": None}],
        })
    return out


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read().decode("utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--dir", help="read par.csv, civ.csv, cen.csv from here instead of the network")
    a = ap.parse_args()
    os.chdir(_ROOT)
    sys.path.insert(0, os.path.join(_ROOT, "scripts"))
    import gazetteer
    fr = {}
    for p in gazetteer.load()["places"]:
        if p.get("k") == "FR" and BBOX[0] <= p["y"] <= BBOX[2] and BBOX[1] <= p["x"] <= BBOX[3]:
            for n in [p["n"]] + list(p.get("a") or []):
                fr.setdefault(fold(n), {})[(p["n"], p["y"], p["x"])] = p
    claims, nbooks, unplaced = [], 0, 0
    for ds in DATASETS:
        if a.dir:
            text = open(os.path.join(a.dir, ds["key"] + ".csv"), encoding="utf-8").read()
        else:
            text = get(RAW.format(slug=ds["slug"]))
            time.sleep(2)
        books = read_rows(text, ds)
        nbooks += len(books)
        claims += claims_for(books, ds, PAGE.format(slug=ds["slug"]))
    claims.sort(key=lambda c: c["id"])
    have = {fold(p["name"]) for p in json.load(open("data/places.json"))["places"] if p.get("country") == "FR"}
    promote, seen = [], set()
    for c in claims:
        nm = c["places"][0]["short"]
        cand = list(fr.get(fold(nm), {}).values())
        if len(cand) == 1 and fold(nm) not in have:
            pid = place_id(nm, "FR")
            if pid not in seen:
                seen.add(pid)
                promote.append({"id": pid, "name": nm, "country": "FR", "lat": cand[0]["y"], "lon": cand[0]["x"], "from": "gazetteer"})
        if not cand:
            unplaced += 1
    promote.sort(key=lambda p: p["id"])
    doc = {
        "source": "Archives départementales des Côtes-d'Armor, inventories of the registers online (data.gouv.fr / datarmor.cotesdarmor.fr)",
        "endpoint": "https://datarmor.cotesdarmor.fr/data-fair/api/v1/datasets/",
        "licence": "Licence Ouverte v2.0 (Etalab) — as listed for all three datasets on data.gouv.fr; the source is named: Archives départementales des Côtes-d'Armor, open data. Inventories only: no image and no index is fetched.",
        "harvested": time.strftime("%Y-%m-%d"),
        "note": "One claim per commune per inventory (parish registers, civil registers, census lists), with every book's years, kind of act, image count and shelfmark in `books`. `from`/`to` span the books and are not a promise that every year is present. A commune with no claim is NOT established as having no registers. `records: 0` means NOT PUBLISHED; `images` is the sum of the books' image counts. `promote` draws only communes GeoNames holds exactly once inside the département's extent and the atlas did not already draw by that name; delete the key to attach claims by name only.",
        "counts": {"claims": len(claims), "volumes": nbooks, "FR": len(claims), "records": 0, "recordsNote": "zero means NOT PUBLISHED, not none",
                   "images": sum(c["images"] for c in claims), "communes": len({c["places"][0]["short"] for c in claims}), "promoted": len(promote),
                   "claimsWithNoGazetteerCommune": unplaced},
        "collections": claims,
        "promote": promote,
    }
    tmp = a.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        f.write("\n")
    os.replace(tmp, a.out)
    print(json.dumps(doc["counts"], ensure_ascii=False))


if __name__ == "__main__":
    main()
