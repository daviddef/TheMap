#!/usr/bin/env python3
"""Build data/_corpus24h/providers-death-notices.json from the spec files in data/_corpus24h/death-notices-spec/*.py.

Each spec file defines ROWS, a list of dicts with: id, name, url, kind, access, countries, what, quote, qsrc (the page the quote was read on),
note (what was observed), optional at=(lat, lon, place), optional deep.  This script
  * refuses an id already in data/providers.json, and a host already held by a row (url, deepLink or hosts), or repeated inside the spec;
  * checks that every quote really occurs (whitespace/quote-folded) in the text this track's fetcher cached for qsrc on the day;
  * fills the row shape of providers-sources-empty.json and writes the file sorted by id (temp file, then move).
Run after the fetcher has cached the pages.  Standard library only.   python3 data/_corpus24h/build-death-notices.py [--strict]
"""
import glob, hashlib, json, re, sys, os, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
CACHE = ROOT / ".tmp" / "death-notices-cache"
TODAY = "2026-12-11"
ACCESS = {"free", "account", "index", "mixed", "paid", "catalogue", "onsite"}  # never "unsurveyed" here


def fold(s):
    s = s.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"').replace(" ", " ")
    return re.sub(r"\s+", " ", s).strip().lower()


def host(u):
    h = urllib.parse.urlsplit(u).netloc.lower()
    return h[4:] if h.startswith("www.") else h


def cached(url):
    k = hashlib.sha1(url.encode()).hexdigest() + ".txt"
    p = CACHE / k
    if p.exists():
        return p.read_text(encoding="utf-8")
    for f in CACHE.glob("*.txt"):
        with f.open(encoding="utf-8") as fh:
            fh.readline(); second = fh.readline().strip()
        if second == url:
            return f.read_text(encoding="utf-8")
    return None


def main(strict):
    prov = json.loads((ROOT / "data" / "providers.json").read_text(encoding="utf-8"))["providers"]
    ids = {r["id"] for r in prov}
    hosts = {}
    for r in prov:
        for u in [r["url"], r.get("deepLink")] + list(r.get("hosts") or []):
            if u:
                hosts.setdefault(host(u if "//" in u else "//" + u), r["id"])
    rows, problems, seenid, seenhost = [], [], set(), {}
    for f in sorted(glob.glob(str(ROOT / "data/_corpus24h/death-notices-spec/*.py"))):
        ns = {}
        exec(compile(open(f, encoding="utf-8").read(), f, "exec"), ns)
        for s in ns["ROWS"]:
            i = s["id"]
            if i in ids or i in seenid:
                problems.append(f"{i}: id already present"); continue
            h = host(s["url"])
            if h in hosts:
                problems.append(f"{i}: host {h} already held by {hosts[h]}"); continue
            if h in seenhost:
                problems.append(f"{i}: host {h} repeated in spec ({seenhost[h]})"); continue
            if s["access"] not in ACCESS:
                problems.append(f"{i}: access {s['access']!r} not a surveyed class"); continue
            txt = cached(s["qsrc"])
            if txt is None:
                problems.append(f"{i}: page {s['qsrc']} not in the fetch cache"); continue
            if fold(s["quote"]) not in fold(txt):
                problems.append(f"{i}: quote NOT found on {s['qsrc']}: {s['quote'][:70]}"); continue
            if re.search(r"@|\b\d{3,}[ -]\d{3,}", s["quote"]):
                problems.append(f"{i}: quote holds an address/number"); continue
            seenid.add(i); seenhost[h] = i
            row = {
                "id": i, "name": s["name"], "url": s["url"], "kind": s["kind"], "access": s["access"], "countries": s["countries"],
                "what": s["what"], "deepLink": s.get("deep"), "checked": TODAY,
                "at": ({"lat": s["at"][0], "lon": s["at"][1], "place": s["at"][2]} if s.get("at") else None),
                "wikidata": s.get("wikidata"), "triage": "read",
                "triageNote": f"Surveyed {TODAY} by the corpus-24h death-notices track: opened {s['qsrc']} (200) with a robots-checked, identified reader and no sign-in. {s['note']} Page says: «{s['quote']}»",
                "surveyedBy": "an AI agent (Claude Code), not a person", "surveySource": s["qsrc"], "surveyQuote": s["quote"], "surveyNote": s["note"],
            }
            rows.append(row)
    for p in problems:
        print("PROBLEM", p)
    rows.sort(key=lambda r: r["id"])
    out = ROOT / "data" / "_corpus24h" / "providers-death-notices.json"
    if strict and problems:
        sys.exit("strict: not writing")
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(rows, indent=1, ensure_ascii=False, sort_keys=False) + "\n", encoding="utf-8")
    os.replace(tmp, out)
    import collections
    print(len(rows), "rows written;", len(problems), "problems;", dict(collections.Counter(r["access"] for r in rows)))


if __name__ == "__main__":
    main("--strict" in sys.argv)
