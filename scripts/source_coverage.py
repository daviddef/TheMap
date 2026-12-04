#!/usr/bin/env python3
"""Sources that cover ONE place or district, not a whole country: data/source-coverage.json.

providers.json says a source covers a COUNTRY. That is true of a national archive and wrong for most of what a family researcher needs:
the baptism registers of one town's Anglican churches, a province's gravestone photographs, a county's probate index. Those used to
have nowhere to live, so a place page listed the country's national sources and said nothing of the transcriptions made for that town
(Brett Farley, 2 Dec 2026: «my main places have nothing yet», with the eGGSA registers of Grahamstown sitting on the web).

A row here says: this page, at this source, holds these kinds of record, for this ground, for these years. The ground is one of
  places  a list of atlas place ids      (exact: the page for that place)
  near    {lat, lon, km}                 (every place whose point lies within km of it)
  bbox    [south, west, north, east]     (every place whose point lies inside; for a province or county with no id of its own)
`promote` (optional) is a list of {name, cc[, near: {lat, lon}]}: towns the source names that the atlas has no place page for yet. The build draws
each from the gazetteer (it must find exactly one exact-name match in that country, or one within 5 km of `near`; otherwise the build and the data
gate refuse) under the same id scheme as every other gazetteer place, g-<name>-<cc>, so `places` can then name it. A source that names a town is a
reason to draw the town, as a register that names one is.
`provider` (optional) is the id of the source's row in providers.json, so access class, address and survey come from there once.
`evidence` is the page that shows the source holds this, with the day it was read. No person is named; only places, kinds and years.

    python3 scripts/source_coverage.py check              # the rules the data gate runs
    python3 scripts/source_coverage.py attach PLACE_ID    # what the build would put on that place (needs data/places.json)
"""
import json, math, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(ROOT, "data", "source-coverage.json")
KINDS = {"baptisms", "marriages", "burials", "births", "deaths", "censuses", "gravestones", "newspapers", "wills and probate",
         "land records", "military", "immigration", "church records", "civil registration", "directories", "maps", "other"}
ACCESS = {"free", "account", "index", "mixed", "paid", "catalogue", "onsite", "unsurveyed"}


def load(path=FILE):
    """The hand-written rows, plus any rows a script wrote beside them (data/source-coverage-*.json, one file per source and each says which script
    wrote it): a thousand municipalities of one source are not hand-written."""
    rows = json.load(open(path, encoding="utf-8")).get("rows", [])
    if path == FILE:
        import glob
        for f in sorted(glob.glob(os.path.join(os.path.dirname(FILE), "source-coverage-*.json"))):
            rows = rows + json.load(open(f, encoding="utf-8")).get("rows", [])
    return rows


def km(a, b, c, d):
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def covers(row, place):
    """Does this row's ground include this place? place: dict with id, lat, lon."""
    if place["id"] in (row.get("places") or []):
        return True
    lat, lon = place.get("lat"), place.get("lon")
    if lat is None or lon is None:
        return False
    n = row.get("near")
    if n and km(n["lat"], n["lon"], lat, lon) <= n["km"]:
        return True
    b = row.get("bbox")
    return bool(b and b[0] <= lat <= b[2] and b[1] <= lon <= b[3])


def _fold(x):
    import unicodedata
    x = unicodedata.normalize("NFKD", x or "")
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in x if not unicodedata.combining(c)).lower()).strip()


def place_id(name, cc):
    """g-<ascii name>-<cc>: the id every gazetteer-drawn place has (g-barkly-west-za)."""
    slug = re.sub(r"[^a-z0-9]+", "-", _fold(name).replace(" ", "-")).strip("-")
    return f"g-{slug}-{cc.lower()}"


def promotions(rows, gaz):
    """The places the rows ask to have drawn: [{id, name, country, lat, lon, from: 'gazetteer'}]. Raises ValueError, naming the row, when a town
    is not found in the gazetteer or is found more than once (two Adelaides in one country are two places; say which with `near`)."""
    out, seen = [], set()
    for r in rows:
        for pr in r.get("promote") or []:
            name, cc = pr.get("name"), (pr.get("cc") or "").upper()
            if not name or len(cc) != 2:
                raise ValueError(f"{r.get('id')}: promote needs name and a two-letter cc")
            want = _fold(name)
            hits = [g for g in gaz if g.get("k") == cc and (_fold(g["n"]) == want or want in [_fold(a) for a in (g.get("a") or [])[:12]])]
            n = pr.get("near")
            if n:
                hits = [g for g in hits if km(n["lat"], n["lon"], g["y"], g["x"]) <= 5]
            if len(hits) != 1:
                raise ValueError(f"{r.get('id')}: {name} ({cc}) matches {len(hits)} gazetteer rows; need exactly one (add near: {{lat, lon}} to say which)")
            g = hits[0]
            pid = place_id(g["n"], cc)
            if pid not in seen:
                seen.add(pid)
                out.append({"id": pid, "name": g["n"], "country": cc, "lat": round(g["y"], 4), "lon": round(g["x"], 4), "from": "gazetteer"})
    return out


def public(row, providers=None):
    """The row as a place file carries it: what a reader needs, not the bookkeeping."""
    out = {k: row[k] for k in ("name", "url", "kinds", "from", "to", "what") if row.get(k) not in (None, "", [])}
    if row.get("provider"):
        out["provider"] = row["provider"]
        pr = (providers or {}).get(row["provider"])
        if pr:
            out["access"] = pr.get("access")
    if row.get("access"):
        out["access"] = row["access"]
    out["seen"] = (row.get("evidence") or {}).get("seen")
    out["evidence"] = (row.get("evidence") or {}).get("url")
    return out


def attach(rows, places, providers=None, indexed=None):
    """{place id: [public rows]}. `indexed` is optional (a precomputed lat-sorted list); the row count is small, a scan per row is fine."""
    got = {}
    for r in rows:
        for p in places:
            if covers(r, p):
                row = public(r, providers)
                if p["id"] not in (r.get("places") or []):
                    # Reached through a district, not named: the page prints a one-line entry, because a province's row sits on thousands of pages
                    # and the place-page byte budget (check-built.py) counts every byte of it. The full text is in the row's own page.
                    row = {k: row[k] for k in ("name", "url", "kinds", "from", "to", "access", "provider") if row.get(k) not in (None, "", [])}
                    row["area"] = True
                got.setdefault(p["id"], []).append(row)
    for v in got.values():
        v.sort(key=lambda x: (x.get("from") or 9999, x["name"].lower()))
    return got


def problems(rows, provider_ids=None, place_ids=None):
    bad, seen = [], set()
    for i, r in enumerate(rows):
        w = f"source-coverage row {i} ({r.get('id')})"
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", r.get("id") or ""):
            bad.append(f"{w}: id must be kebab-case"); continue
        if r["id"] in seen:
            bad.append(f"{w}: duplicate id")
        seen.add(r["id"])
        if not r.get("name"):
            bad.append(f"{w}: no name")
        if not str(r.get("url") or "").startswith("https://"):
            bad.append(f"{w}: url must be https")
        ev = r.get("evidence") or {}
        if not str(ev.get("url") or "").startswith("https://") or not re.fullmatch(r"\d{4}-\d\d-\d\d", ev.get("seen") or ""):
            bad.append(f"{w}: evidence needs an https page and the day it was read (a source that was not looked at is not a coverage claim)")
        if not (r.get("places") or r.get("near") or r.get("bbox")):
            bad.append(f"{w}: says where? give places, near or bbox")
        n = r.get("near")
        if n and not (isinstance(n, dict) and all(isinstance(n.get(k), (int, float)) for k in ("lat", "lon", "km")) and 0 < n["km"] <= 300):
            bad.append(f"{w}: near needs numeric lat, lon and km (at most 300; use bbox or places for more)")
        b = r.get("bbox")
        if b and not (len(b) == 4 and b[0] < b[2] and b[1] < b[3] and -90 <= b[0] and b[2] <= 90 and -180 <= b[1] and b[3] <= 180):
            bad.append(f"{w}: bbox is [south, west, north, east]")
        for pr in r.get("promote") or []:
            if not (isinstance(pr, dict) and pr.get("name") and re.fullmatch(r"[A-Za-z]{2}", pr.get("cc") or "")):
                bad.append(f"{w}: promote entries are {{name, cc}}")
        if not r.get("kinds") or any(k not in KINDS for k in r["kinds"]):
            bad.append(f"{w}: kinds must be from {sorted(KINDS)}")
        for k in ("from", "to"):
            if r.get(k) is not None and not (isinstance(r[k], int) and 500 <= r[k] <= 2100):
                bad.append(f"{w}: {k} must be a year")
        if r.get("from") and r.get("to") and r["from"] > r["to"]:
            bad.append(f"{w}: from is after to")
        if r.get("access") and r["access"] not in ACCESS:
            bad.append(f"{w}: access {r['access']!r} is not a class")
        if provider_ids is not None and r.get("provider") and r["provider"] not in provider_ids:
            bad.append(f"{w}: provider {r['provider']} is not in providers.json")
        if place_ids is not None:
            for pid in r.get("places") or []:
                if pid not in place_ids:
                    bad.append(f"{w}: place {pid} is not an atlas place")
        if re.search(r"\b(born|died|his|her)\b", r.get("what") or "", re.I):
            bad.append(f"{w}: `what` reads like a person; say the kind of record, the place and the years")
    return bad


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"
    rows = load()
    if cmd == "check":
        pids = {p["id"] for p in json.load(open(os.path.join(ROOT, "data", "providers.json")))["providers"]}
        bad = problems(rows, provider_ids=pids)
        print("\n".join(bad) or f"{len(rows)} coverage rows, sound")
        sys.exit(1 if bad else 0)
    if cmd == "attach":
        pl = [p for p in json.load(open(os.path.join(ROOT, "data", "places.json")))["places"] if p["id"] == sys.argv[2]]
        print(json.dumps(attach(rows, pl), indent=1, ensure_ascii=False))
