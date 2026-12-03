#!/usr/bin/env python3
"""Digitalarkivet's person search, attached to each Norwegian municipality it can be limited to: data/source-coverage-digitalarkivet.json.

Brett Farley (2 Dec 2026): his Norwegian places (Sandar 0724, Sandefjord 0706, Høvåg 0927, Vestre Moland 0926, Farsund 1003) had no source on them,
and the Atlas's digitalarkivet entry had no deep link. The search form's own "Geography" section lists each municipality by its four-digit number
(the 1947 numbering) and takes it as `m[]=NNNN`; the link below pre-ticks it (read on 2026-12-04: `?m[]=0724` came back with Sandar checked).

WHAT A ROW CLAIMS, AND WHAT IT DOES NOT. Only that the search can be limited to this municipality, and that the search covers church books,
censuses, emigration records and other kinds (the form's Category section). It does NOT say that any record exists for the municipality, or
which years: the page does not say, so neither does the row (`kinds` is "other", no years). A municipality whose number is not in the form's
list gets no row. Nothing about a person is read.

    python3 scripts/digitalarkivet_municipalities.py [--offline FORM.html]     # rewrite the data file from the form and the Norwegian place layer
"""
import json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FORM = "https://www.digitalarkivet.no/en/search/persons/advanced"
OUT = os.path.join(ROOT, "data", "source-coverage-digitalarkivet.json")
LAYER = os.path.join(ROOT, "data", "place-layers", "NO-municipalities.json")
UA = "RecordAtlas-tools/1.0 (+https://recordatlas.org)"
WHAT = ("The National Archives of Norway's person search, ticked to this municipality ({n}, the 1947 numbering). The search covers church books, "
        "censuses, emigration records and other kinds; the page does not say what is held for this municipality.")


def codes_in(html):
    """{number: name as the form shows it}"""
    out = {}
    for tag in re.findall(r'<input[^>]*name="m\[\]"[^>]*>', html):
        v, n = re.search(r'value="(\d{4})"', tag), re.search(r'data-name="([^"]*)"', tag)
        if v:
            out[v.group(1)] = n.group(1) if n else ""
    return out


def home_of(p, existing):
    """The id the build will have for this municipality: its own (w-...), or, where the atlas already draws that ground under the same name
    within 8 km, that place's id (place_layers.merge skips the layer row then, and a row naming the skipped id would stop the build)."""
    import place_layers as pl
    for q in existing:
        if q.get("country") == p["country"] and q.get("lat") is not None and pl._fold(q["name"]) == pl._fold(p["name"]) \
                and pl._km(q["lat"], q["lon"], p["lat"], p["lon"]) <= 8:
            return q["id"]
    return p["id"]


def rows_for(places, codes, day, existing=()):
    rows, used = [], set()
    for p in places:
        have = [n for n in p.get("numbers") or [] if n in codes]
        if not have:
            continue
        home = home_of(p, existing)
        if home in used:       # two layer rows (a municipality and its former self) that the atlas draws as one place: one row, the numbers joined
            for r in rows:
                if r["places"] == [home]:
                    more = [n for n in have if n not in r["_have"]]
                    r["_have"] += more
            continue
        used.add(home)
        q = "&".join("m%5B%5D=" + n for n in have)
        rows.append({
            "id": "digitalarkivet-" + home,
            "provider": "digitalarkivet",
            "name": "Digitalarkivet person search, limited to " + p["name"] + " (" + ", ".join(have) + ")",
            "url": FORM + "?" + q,
            "places": [home],
            "_have": list(have),
            "kinds": ["other"],
            "what": WHAT.format(n="number " + ", ".join(have)),
            "evidence": {"url": FORM, "seen": day},
        })
    return rows


def main():
    import datetime
    html = open(sys.argv[2], encoding="utf-8", errors="replace").read() if len(sys.argv) > 2 and sys.argv[1] == "--offline" else \
        urllib.request.urlopen(urllib.request.Request(FORM, headers={"User-Agent": UA}), timeout=120).read().decode("utf-8", "replace")
    codes = codes_in(html)
    if len(codes) < 500:
        sys.exit(f"the form lists {len(codes)} municipalities; expected about 850: the page has changed, read it before writing")
    layer = json.load(open(LAYER, encoding="utf-8"))["places"]
    existing = json.load(open(os.path.join(ROOT, "data", "places.json"), encoding="utf-8"))["places"]
    rows = rows_for(layer, codes, datetime.date.today().isoformat(), existing)
    for r in rows:            # write the numbers each row ended up with (a place drawn once for two layer rows carries both)
        have = r.pop("_have")
        r["url"] = FORM + "?" + "&".join("m%5B%5D=" + n for n in have)
        r["name"] = re.sub(r"\(.*\)$", "(" + ", ".join(have) + ")", r["name"])
        r["what"] = WHAT.format(n=("number " if len(have) == 1 else "numbers ") + ", ".join(have))
    doc = {"note": "Digitalarkivet's person search limited to one Norwegian municipality, for every municipality in data/place-layers/NO-municipalities.json "
                   "whose number the search form lists. Written only by scripts/digitalarkivet_municipalities.py; the claim is that the filter exists, not what is held.",
           "rows": rows}
    json.dump(doc, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(rows)} of {len(layer)} municipalities have a Digitalarkivet row ({len(codes)} numbers on the form)")


if __name__ == "__main__":
    main()
