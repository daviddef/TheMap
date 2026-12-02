#!/usr/bin/env python3
"""The time zone of every gazetteer place, kept as the few facts that are not obvious.

WHY IT EXISTS. Samesun (a meeting planner that reads this Atlas) needs «what time is it in Pazin, and is that
the same clock as Zagreb?» for ANY place the search box can find. A country is not enough: the United States,
Russia, Canada, Australia, Brazil, Mexico, Indonesia and Kazakhstan each straddle several zones.

HOW IT IS DERIVED. From the coordinates, against the IANA tz boundary polygons (the `timezonefinder` package, which
packages the timezone-boundary-builder data). Nothing is looked up by name and nothing is guessed from the country.
The zone is where the point is TODAY: a register of 1750 was kept under a different clock (local mean time, and
before 1884 no standard time at all), so the answer is for planning a call now, never a finding about a record.

HOW IT IS STORED. Not in data/gazetteer.json.gz, which is 40 MB and would cost a new 40 MB blob in .git each time a
field changed. A sidecar, `data/place-timezones.json.gz`, holds:
    zones     the IANA names that occur, sorted, so an index is stable between runs of the same data
    country   {cc: index of that country's most common zone}  — the DEFAULT for a place in that country
    delta     [[row, index], ...] only for the rows whose zone differs from their country's default;
              index -1 means «no zone» (open sea, polar points), which a reader must not replace with the default
    rows      how many gazetteer rows it was computed for
    guard     sha1 of every row's «country|lat|lon» in order. build.py refuses the sidecar if the gazetteer has
              moved under it, instead of writing the wrong zone against the wrong place.
In Croatia, Italy, Zimbabwe and most countries `delta` is empty, so a tz costs nothing there; only the multi-zone
countries pay, and only for places outside their majority zone.

    python3 scripts/place_tz.py            # compute and write the sidecar (a few minutes)
    python3 scripts/place_tz.py --check    # exit 1 if the sidecar no longer matches the gazetteer

Needs `pip install timezonefinder` for the compute step only. Reading the sidecar (build.py, the check) needs nothing.
"""
import collections
import gzip
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gazetteer as _gazetteer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIDECAR = os.path.join(ROOT, "data", "place-timezones.json.gz")


def guard_of(rows):
    h = hashlib.sha1()
    for r in rows:
        h.update(f"{r.get('k', '')}|{r.get('y')}|{r.get('x')}\n".encode())
    return h.hexdigest()


def load_sidecar():
    """The sidecar document, or None when there is none."""
    if not os.path.exists(SIDECAR):
        return None
    with gzip.open(SIDECAR, "rt", encoding="utf-8") as fh:
        return json.load(fh)


def lookup_for(doc, rows):
    """A function row_index -> IANA name, or None if the sidecar does not belong to these rows.

    Refusing is the point: a zone written against the wrong place is worse than no zone.
    """
    if not doc or doc.get("rows") != len(rows) or doc.get("guard") != guard_of(rows):
        return None
    zones, default = doc["zones"], doc["country"]
    over = {i: z for i, z in doc["delta"]}

    def zone(i):
        if i in over:
            return zones[over[i]] if over[i] >= 0 else None
        d = default.get(rows[i].get("k", ""))
        return zones[d] if d is not None else None

    return zone


def compute(rows):
    from timezonefinder import TimezoneFinder
    import importlib.metadata as md
    tf = TimezoneFinder()
    found = [None] * len(rows)
    for i, r in enumerate(rows):
        try:
            found[i] = tf.timezone_at(lat=r["y"], lng=r["x"])
        except Exception:
            found[i] = None
        if i and i % 200000 == 0:
            print(f"  {i:,} / {len(rows):,}", file=sys.stderr)
    # Open-sea polygons come back as fixed-offset «Etc/GMT-1» style zones, which have NO daylight saving: a Croatian
    # islet in the Adriatic would be an hour wrong all summer. They count as «no polygon» and read the country default.
    found = [None if (z and z.startswith("Etc/")) else z for z in found]
    zones = sorted({z for z in found if z})
    ix = {z: i for i, z in enumerate(zones)}
    by_country = collections.defaultdict(collections.Counter)
    for r, z in zip(rows, found):
        if z:
            by_country[r.get("k", "")][z] += 1
    country = {cc: ix[c.most_common(1)[0][0]] for cc, c in by_country.items()}
    delta = []
    for i, (r, z) in enumerate(zip(rows, found)):
        if not z:
            delta.append([i, -1])        # -1: no zone. An islet at sea must not borrow its country's mainland clock
        elif ix[z] != country.get(r.get("k", "")):
            delta.append([i, ix[z]])
    # A place that fell in no polygon (open sea, a polar point) has NO zone: it is stored as -1, never as its
    # country's default (the Northwestern Hawaiian Islands are not on New York time). 23 on 2 Dec 2026.
    unzoned = sum(1 for z in found if not z)
    return {
        "note": "IANA time zone per gazetteer place, derived from coordinates (today's zone; not the clock of a historical record).",
        "built": __import__("datetime").date.today().isoformat(),
        "method": "timezonefinder " + md.version("timezonefinder") + " (timezone-boundary-builder polygons)",
        "rows": len(rows), "guard": guard_of(rows), "unzoned": unzoned,
        "zones": zones, "country": country, "delta": delta,
    }


def main(argv):
    rows = _gazetteer.places()
    if not rows:
        print("no gazetteer", file=sys.stderr); return 2
    if "--check" in argv:
        doc = load_sidecar()
        ok = lookup_for(doc, rows) is not None
        print("place-timezones.json.gz matches the gazetteer" if ok else
              "place-timezones.json.gz is missing or out of step with data/gazetteer.json.gz: run scripts/place_tz.py")
        return 0 if ok else 1
    doc = compute(rows)
    with gzip.open(SIDECAR, "wt", encoding="utf-8", compresslevel=9) as fh:
        json.dump(doc, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(rows):,} places, {len(doc['zones'])} zones, {len(doc['delta']):,} off their country's default, "
          f"{doc['unzoned']} with none; {os.path.getsize(SIDECAR):,} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
