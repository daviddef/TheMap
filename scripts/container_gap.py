#!/usr/bin/env python3
"""Where the books sit, by country: how many of a country's books are held by a place that holds more than 60.

Brett Farley's gap (2 Dec 2026) was one county, not one man: the Atlas draws a place only when a register points at it, so a county such as
Cambridgeshire holds 166 books titled by parish and the 166 parishes are not places. This measures how far that goes in every country, from the
published files only (index.json, index-quiet.json, place-ids.json), so anyone can re-run it and nothing about a person is read.

A place that holds more than 60 books is a CONTAINER: books are listed oldest-first, 60 to a place file, and the rest are paged (pv/). It is
a measure of where the lookup cannot reach the parish, not a verdict that every such place is a county.

    python3 scripts/container_gap.py [--base https://recordatlas.org] [--markdown]
"""
import argparse, collections, json, sys, urllib.request

UA = "RecordAtlas-tools/1.0 (+https://recordatlas.org)"


def get(base, path):
    req = urllib.request.Request(base.rstrip("/") + "/" + path, headers={"User-Agent": UA})
    return json.load(urllib.request.urlopen(req, timeout=120))


def measure(index, place_ids, cap=60):
    pages = collections.Counter(r[2] for r in place_ids["places"])
    agg = collections.defaultdict(lambda: {"holders": 0, "books": 0, "containers": 0, "container_books": 0})
    for r in index["places"]:
        v = r.get("v") or 0
        if not v:
            continue
        g = agg[r.get("cc") or "??"]
        g["holders"] += 1
        g["books"] += v
        if v > cap:
            g["containers"] += 1
            g["container_books"] += v
    out = []
    for cc, g in agg.items():
        out.append({"cc": cc, "pages": pages.get(cc, 0), **g, "share": g["container_books"] / g["books"] if g["books"] else 0.0})
    return sorted(out, key=lambda x: -x["container_books"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="https://recordatlas.org")
    ap.add_argument("--markdown", action="store_true")
    ap.add_argument("--top", type=int, default=30)
    a = ap.parse_args()
    rows = measure(get(a.base, "index.json"), get(a.base, "place-ids.json"))[: a.top]
    head = ("country", "places with a page", "places holding books", "books", "places over 60 books", "books in those", "share")
    if a.markdown:
        print("| " + " | ".join(head) + " |\n|" + "---|" * len(head))
        for r in rows:
            print(f"| {r['cc']} | {r['pages']:,} | {r['holders']:,} | {r['books']:,} | {r['containers']:,} | {r['container_books']:,} | {r['share']:.0%} |")
    else:
        print("  ".join(head))
        for r in rows:
            print(r["cc"], r["pages"], r["holders"], r["books"], r["containers"], r["container_books"], f"{r['share']:.0%}")


if __name__ == "__main__":
    sys.exit(main())
