#!/usr/bin/env python3
"""Draw a country's old administrative places from Wikidata: data/place-layers/<CC>-<layer>.json.

    python3 scripts/harvest-wikidata-places.py NO            # one query to query.wikidata.org, writes the layer
    python3 scripts/harvest-wikidata-places.py NO --from-file q.json   # re-derive from a saved query result (no request)

THE PROBLEM. The atlas draws a place only when a FamilySearch register points at it, so a country with many sources and few registers is nearly
empty: Norway had 16 places, and none of a family tree's parishes and former municipalities (Sandar, Høvåg, Vestre Moland, Herad, Spind), which
are the units Norway's church books are filed by (Brett Farley, 2 Dec 2026). The gazetteer (GeoNames cities of 5,000+) has none of them either.

THE SOURCE. Wikidata (CC0) holds every Norwegian municipality, current and former, with its official municipality number (P2504, the code
the National Archives files church books under), its coordinates (P625), the years it existed (P571, P576) and the county (P131). One query,
a descriptive client name, no personal details. Only an item WITH coordinates becomes a place: a name without a point is not drawn.
No person is read or written. The layer says where it came from and when, and the build gate checks it.
"""
import json, os, re, sys, unicodedata, urllib.request, urllib.parse, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "RecordAtlas/1.0 (+https://recordatlas.org; a genealogy atlas drawing the municipalities of a country from Wikidata)"
ENDPOINT = "https://query.wikidata.org/sparql"

LAYERS = {
    "NO": {"file": "NO-municipalities.json", "prop": "P2504", "what": "Norwegian municipalities, current and former",
           "bbox": [57.0, 4.0, 81.5, 35.0], "strip": r"\s+(kommune|herad)$", "numlabel": "municipality number (kommunenummer)"},
}


def query(prop):
    return f"""SELECT ?item ?itemLabel ?nr ?coord ?inc ?dis ?parentLabel WHERE {{
  ?item p:{prop}/ps:{prop} ?nr .   # every statement, not only the current one: Farsund is 4206 now and was 1003 in 1947
  OPTIONAL {{ ?item wdt:P625 ?coord . }}
  OPTIONAL {{ ?item wdt:P571 ?inc . }}
  OPTIONAL {{ ?item wdt:P576 ?dis . }}
  OPTIONAL {{ ?item wdt:P131 ?parent . }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "nb,en,no". }}
}}"""


def fetch(prop):
    req = urllib.request.Request(ENDPOINT, data=urllib.parse.urlencode({"query": query(prop)}).encode(),
                                 headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


_LETTERS = str.maketrans({"ø": "o", "æ": "ae", "œ": "oe", "đ": "d", "ð": "d", "þ": "th", "ł": "l", "ß": "ss"})


def slug(s):
    s = unicodedata.normalize("NFKD", s.lower().translate(_LETTERS))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def derive(result, cc, today):
    lay = LAYERS[cc]
    items = {}
    for b in result["results"]["bindings"]:
        q = b["item"]["value"].rsplit("/", 1)[1]
        it = items.setdefault(q, {"q": q, "label": b["itemLabel"]["value"], "nr": set(), "coord": None, "inc": [], "dis": [], "par": set()})
        it["nr"].add(b["nr"]["value"])
        if b.get("coord"):
            it["coord"] = b["coord"]["value"]
        for k in ("inc", "dis"):
            m = re.match(r"-?(\d{4})", b.get(k, {}).get("value", ""))
            if m:
                it[k].append(int(m.group(1)))
        if b.get("parentLabel"):
            it["par"].add(b["parentLabel"]["value"])
    south, west, north, east = lay["bbox"]
    out, used, skipped = [], set(), {"no coordinates": 0, "outside the country": 0, "no usable name": 0}
    for q in sorted(items, key=lambda x: int(x[1:])):
        it = items[q]
        m = re.match(r"Point\((-?[\d.]+) (-?[\d.]+)\)", it["coord"] or "")
        if not m:
            skipped["no coordinates"] += 1; continue
        lon, lat = float(m.group(1)), float(m.group(2))
        if not (south <= lat <= north and west <= lon <= east):
            skipped["outside the country"] += 1; continue
        name = re.sub(lay["strip"], "", it["label"]).strip() if re.sub(lay["strip"], "", it["label"]).strip() else it["label"]
        if not name or re.fullmatch(r"Q\d+", name):
            skipped["no usable name"] += 1; continue
        nums = sorted(it["nr"])
        pid = f"w-{slug(name)}-{cc.lower()}-{nums[0]}"
        if pid in used:
            pid = f"{pid}-{q.lower()}"
        used.add(pid)
        row = {"id": pid, "name": name, "country": cc, "lat": round(lat, 4), "lon": round(lon, 4), "wikidata": q, "numbers": nums}
        if it["inc"]:
            row["from"] = min(it["inc"])
        if it["dis"]:
            row["to"] = max(it["dis"])
        if it["par"]:
            row["in"] = " / ".join(sorted(it["par"]))
        out.append(row)
    return {"note": f"{lay['what']}, drawn from Wikidata (CC0) so that sources and registers filed under them have a place to attach to. A place here is "
                    f"an official administrative unit with a {lay['numlabel']}; `from` and `to` are the years it existed, where Wikidata gives them. "
                    f"No person is named. Written only by scripts/harvest-wikidata-places.py.",
            "source": {"name": "Wikidata", "url": "https://www.wikidata.org/", "licence": "CC0-1.0", "property": lay["prop"], "retrieved": today},
            "skipped": skipped, "places": out}


def main():
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    if not a or a[0] not in LAYERS:
        sys.exit(f"usage: harvest-wikidata-places.py {{{'|'.join(LAYERS)}}} [--from-file RESULT.json]")
    cc = a[0]
    if "--from-file" in sys.argv:
        result = json.load(open(sys.argv[sys.argv.index("--from-file") + 1], encoding="utf-8"))
    else:
        result = fetch(LAYERS[cc]["prop"])
    doc = derive(result, cc, datetime.date.today().isoformat())
    os.makedirs(os.path.join(ROOT, "data", "place-layers"), exist_ok=True)
    path = os.path.join(ROOT, "data", "place-layers", LAYERS[cc]["file"])
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=0, separators=(",", ":"))
        fh.write("\n")
    print(f"{len(doc['places'])} places written to {os.path.relpath(path, ROOT)}; skipped {doc['skipped']}")


if __name__ == "__main__":
    main()
