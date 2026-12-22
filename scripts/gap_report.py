#!/usr/bin/env python3
"""Which of YOUR places has the atlas got nothing for? A tree's place names, matched to the atlas, with what each place's file holds.

    python3 scripts/gap_report.py "Grahamstown, ZA" "Bergen, NO" "Cape Town, ZA"
    python3 scripts/gap_report.py --file places.txt            # one place per line: «name, CC» (CC optional)
    python3 scripts/gap_report.py --gedcom tree.ged            # every PLAC of a GEDCOM, counted once (nothing about a person is read)
    python3 scripts/gap_report.py --base http://localhost:4321/TheMap ...   # a local build instead of recordatlas.org

It does what Brett Farley did by hand on 2 Dec 2026 (his tree against the published files): looks the name up in /place-ids.json, fetches
/p/<id>.json and reports, per place, how many books are listed, how many FamilySearch collections reach it at rank 0-2 (its own name, its
county, its region: see /data/), and how many sources are held for the place itself (`local`, from data/source-coverage.json). A place with
none of the three is a GAP; that line is the one to send to the atlas (record the source with scripts/source_coverage.py, or the
record-atlas-feedback skill). It reads only the published JSON files, one request each, with a generic client name.
"""
import argparse, json, re, sys, unicodedata, urllib.request

UA = "RecordAtlas-gap-report/1.0 (+https://recordatlas.org)"


def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c)).lower()).strip()


def get(base, path):
    with urllib.request.urlopen(urllib.request.Request(base.rstrip("/") + path, headers={"User-Agent": UA}), timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def index(ids):
    by = {}
    for pid, name, cc, a1, a2, others in ids["places"]:
        for n in [name] + list(others or []):
            by.setdefault(fold(n), []).append((pid, name, cc, a1, a2))
    return by


def match(by, query):
    """name, optionally «, CC» or «, Region, CC». Returns (candidates, note). Several places of one name are all returned: never a guess."""
    parts = [x.strip() for x in query.split(",") if x.strip()]
    if not parts:
        return [], "empty"
    name, cc = parts[0], (parts[-1].upper() if len(parts) > 1 and re.fullmatch(r"[A-Za-z]{2}", parts[-1]) else None)
    c = by.get(fold(name), [])
    if cc:
        c = [x for x in c if x[2] == cc]
    return c, ("not in the atlas under that name" if not c else ("%d places of that name" % len(c) if len(c) > 1 else ""))


def inspect(base, pid):
    d = get(base, "/p/%s.json" % pid)
    near = [f for f in d.get("fs") or [] if not f.get("p") and f.get("rank") is not None and f["rank"] <= 2]
    return {"books": d.get("volumesTotal") if d.get("volumesTotal") is not None else len(d.get("volumes") or []),
            "reaching": len(near), "reachingTotal": d.get("nfs"), "local": [r["name"] for r in d.get("local") or []], "aka": d.get("aka") or []}


def gedcom_places(path):
    seen = {}
    for line in open(path, encoding="utf-8-sig", errors="replace"):
        m = re.match(r"\s*\d+\s+PLAC\s+(.+)", line)
        if m:
            parts = [x.strip() for x in m.group(1).split(",") if x.strip()]
            if parts:
                seen[m.group(1).strip()] = parts
    return list(seen)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("places", nargs="*")
    ap.add_argument("--file"); ap.add_argument("--gedcom"); ap.add_argument("--base", default="https://recordatlas.org")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    qs = list(a.places)
    if a.file:
        qs += [l.strip() for l in open(a.file, encoding="utf-8") if l.strip() and not l.startswith("#")]
    if a.gedcom:
        qs += gedcom_places(a.gedcom)
    if not qs:
        ap.error("give place names, --file or --gedcom")
    by = index(get(a.base, "/place-ids.json"))
    rows, gaps = [], 0
    for q in qs:
        cands, note = match(by, q)
        if not cands:
            rows.append({"query": q, "status": "unmatched", "note": note}); gaps += 1; continue
        for pid, name, cc, a1, a2 in cands[:5]:
            r = inspect(a.base, pid)
            gap = not (r["books"] or r["reaching"] or r["local"])
            gaps += gap
            rows.append({"query": q, "id": pid, "name": name, "country": cc, "admin": " / ".join(x for x in (a2, a1) if x), "status": "GAP" if gap else "held", "note": note, **r})
    if a.json:
        print(json.dumps(rows, indent=1, ensure_ascii=False)); return
    for r in rows:
        if r["status"] == "unmatched":
            print(f"UNMATCHED  {r['query']}  ({r['note']})"); continue
        print(f"{r['status']:5}  {r['query']}  ->  {r['id']} ({r['name']}, {r['country']}{', ' + r['admin'] if r['admin'] else ''})"
              f"  books {r['books']}  collections at rank 0-2: {r['reaching']}  held for the place: {len(r['local'])}" + (f"  [{r['note']}]" if r['note'] else ""))
    print(f"\n{len(rows)} lines, {gaps} with nothing at all. A gap is a source nobody has told the atlas about yet, not proof there is none.")


if __name__ == "__main__":
    main()
