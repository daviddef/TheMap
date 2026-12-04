#!/usr/bin/env python3
"""Give a county's parish books their parish: data/place-layers/GB-parishes-<county>.json and data/fs-book-parishes.json.

THE GAP (Brett Farley, 2 Dec 2026: «In Cambridgeshire the volumes are named after parishes, so I couldn't tell whether Soham was among them ...
making each parish its own place would let a lookup reach the parish. That alone would cover most of my 910 county-only English places»).
FamilySearch files Cambridgeshire's 166 parish registers under the county, each titled by its parish; the atlas draws a place only when a register
points at it, so the county holds 166 books and none of the 166 parishes is a place. The same shape holds in nearly every country
(scripts/container_gap.py): 99% of the United States's books sit in places that hold more than 60.

WHAT THIS DOES, FOR ONE COUNTY AT A TIME.
  1. One Wikidata query (CC0): the civil parishes inside the county (P31 civil parish, P131 within the county, with coordinates).
  2. The county's books (the published pv/<county>.json, or a saved copy): each is titled by its parish.
  3. A book is given to a parish only when its title, folded (case, accents, punctuation, St/Saint), equals exactly ONE parish's name inside the
     county. Two parishes of one name (Sutton, Orwell), a title with no parish of that name (a Cambridge church, an extinct hamlet, a spelling
     Wikidata does not carry) are left on the county and listed in the report; a name that only nearly matches is never guessed.
  4. Only the parishes that received a book are drawn (data/place-layers), and the match is written to data/fs-book-parishes.json: waypoint ->
     parish, with the title it matched. build.py moves those books to those places (as data/fs-book-places.json does for books its pages placed),
     and the data gate checks every row again: the place exists, and the title still folds to its name.
Nothing about a person is read or written.

    python3 scripts/parish_books.py cambridgeshire Q23112 [--pv pv.json] [--parishes saved-query.json]
"""
import json, os, re, sys, unicodedata, urllib.parse, urllib.request, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "RecordAtlas/1.0 (+https://recordatlas.org; a genealogy atlas drawing the civil parishes of England from Wikidata)"
ENDPOINT = "https://query.wikidata.org/sparql"
PINS = os.path.join(ROOT, "data", "fs-book-parishes.json")
ENGLAND_BBOX = [49.8, -6.5, 55.9, 2.0]


def fold(s):
    s = unicodedata.normalize("NFKD", (s or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"\b(saint|st)\b\.?", "st", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", fold(s)).strip("-")


def base(waypoint):
    return (waypoint or "").split(":")[0]


def query(county_q):
    return f"""SELECT ?item ?label ?coord ?gss WHERE {{
  ?item wdt:P31 wd:Q1115575 ; wdt:P131+ wd:{county_q} ; wdt:P625 ?coord ; rdfs:label ?label . FILTER(LANG(?label) = "en")
  OPTIONAL {{ ?item wdt:P836 ?gss . }}
}}"""


def fetch(county_q):
    req = urllib.request.Request(ENDPOINT, data=urllib.parse.urlencode({"query": query(county_q)}).encode(),
                                 headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
    with urllib.request.urlopen(req, timeout=170) as r:
        return json.loads(r.read().decode("utf-8"))


def parishes(result):
    """{folded name: [parish dicts]}"""
    out, seen = {}, set()
    for b in result["results"]["bindings"]:
        q = b["item"]["value"].rsplit("/", 1)[1]
        if q in seen:
            continue
        m = re.match(r"Point\((-?[\d.]+) (-?[\d.]+)\)", b["coord"]["value"])
        if not m:
            continue
        seen.add(q)
        lon, lat = float(m.group(1)), float(m.group(2))
        out.setdefault(fold(b["label"]["value"]), []).append(
            {"q": q, "name": b["label"]["value"], "lat": round(lat, 4), "lon": round(lon, 4), "gss": (b.get("gss") or {}).get("value")})
    return out


def match(books, by_name):
    """books: [[title, from, to, waypoint, collection, ...]]. Returns (matched [(book, parish)], ambiguous [title], none [title])."""
    got, amb, none = [], [], []
    for b in books:
        c = by_name.get(fold(b[0]))
        if not c:
            none.append(b[0])
        elif len(c) > 1:
            amb.append(b[0])
        else:
            got.append((b, c[0]))
    return got, amb, none


def layer_rows(matched, county_name):
    rows, used = [], set()
    for _b, p in matched:
        if p["q"] in used:
            continue
        used.add(p["q"])
        row = {"id": f"w-{slug(p['name'])}-gb-{p['q'].lower()}", "name": p["name"], "country": "GB", "lat": p["lat"], "lon": p["lon"],
               "wikidata": p["q"], "in": county_name}
        if p["gss"]:
            row["numbers"] = [p["gss"]]
        rows.append(row)
    return sorted(rows, key=lambda r: r["id"])


def main():
    import argparse
    ap = argparse.ArgumentParser(description="Give a county's parish books their parish")
    ap.add_argument("county"); ap.add_argument("wikidata_county"); ap.add_argument("--pv"); ap.add_argument("--parishes")
    args = ap.parse_args()
    county, cq = args.county, args.wikidata_county
    pv = json.load(open(args.pv, encoding="utf-8")) if args.pv else json.load(urllib.request.urlopen(
        urllib.request.Request(f"https://recordatlas.org/pv/{county}.json", headers={"User-Agent": "RecordAtlas-tools/1.0 (+https://recordatlas.org)"}), timeout=120))
    result = json.load(open(args.parishes, encoding="utf-8")) if args.parishes else fetch(cq)
    got, amb, none = match(pv["volumes"], parishes(result))
    today = datetime.date.today().isoformat()
    name = county.replace("-", " ").title()
    rows = layer_rows(got, name)
    id_of = {r["wikidata"]: r["id"] for r in rows}
    layer = {"note": f"Civil parishes of {name} that received a book, drawn from Wikidata (CC0). A parish here is a civil parish inside the county with coordinates whose name is "
                     f"exactly the title of a book FamilySearch files under {name}. Written only by scripts/parish_books.py.",
             "source": {"name": "Wikidata", "url": "https://www.wikidata.org/", "licence": "CC0-1.0", "class": "Q1115575", "retrieved": today},
             "skipped": {"ambiguous title": len(amb), "no parish of that name": len(none)}, "places": rows}
    path = os.path.join(ROOT, "data", "place-layers", f"GB-parishes-{county}.json")
    json.dump(layer, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=0, separators=(",", ":"))
    pins = json.load(open(PINS, encoding="utf-8")) if os.path.exists(PINS) else {"note": "", "books": {}}
    pins["note"] = ("Books FamilySearch files under a county, titled by their parish, given to that parish by an exact name match inside the county "
                    "(scripts/parish_books.py). Not read from the pages: a book is moved only when its title equals one parish's name, and the data gate checks it again.")
    pins["books"] = {k: v for k, v in pins["books"].items() if v.get("county") != county}
    for b, p in got:
        pins["books"][base(b[3])] = {"place": id_of[p["q"]], "title": b[0], "county": county, "matched": today}
    json.dump(pins, open(PINS, "w", encoding="utf-8"), ensure_ascii=False, indent=1, sort_keys=True)
    print(f"{county}: {len(pv['volumes'])} books; {len(got)} given to {len(rows)} parishes; {len(amb)} ambiguous (left on the county); {len(none)} with no parish of that name")
    print("ambiguous:", "; ".join(sorted(set(amb))))
    print("no parish of that name:", "; ".join(sorted(set(none))))


if __name__ == "__main__":
    main()
