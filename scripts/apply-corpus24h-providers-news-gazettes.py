#!/usr/bin/env python3
"""Apply the news-and-gazettes patch file in data/_corpus24h/ to data/providers.json.

  providers-news-gazettes.json   new rows for digitised-newspaper archives and official gazettes / legal-notice journals

A row is appended only when ALL of these hold; otherwise it is left out and the reason is printed:
  - its id is not already in providers.json (so a second run changes nothing);
  - its url's host is not already the host of an existing row's url or deepLink (the host test, like the id test,
    keeps the catalogue free of duplicates; "www." is ignored);
  - it carries a SURVEYED access class (free / account / index / mixed / paid / catalogue / onsite, never "unsurveyed")
    with a surveySource, a surveyQuote and surveyedBy, because the unsurveyed-share ceiling in data/_floors.json must not rise.

Standard library only.
    python3 scripts/apply-corpus24h-providers-news-gazettes.py [--dry-run]
"""
import json
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
PROVIDERS = ROOT / "data" / "providers.json"
ROWS = ROOT / "data" / "_corpus24h" / "providers-news-gazettes.json"
SURVEYED = {"free", "account", "index", "mixed", "paid", "catalogue", "onsite"}


def host(url):
    return urlparse(url).netloc.lower().removeprefix("www.") if url else None


def apply_rows(data, new_rows):
    """Append the acceptable rows to data["providers"]; return (added ids, [(id, reason), ...])."""
    rows = data["providers"]
    ids = {r["id"] for r in rows}
    hosts = {host(r.get("url")) for r in rows} | {host(r.get("deepLink")) for r in rows}
    hosts.discard(None)
    added, skipped = [], []
    for new in new_rows:
        if new["id"] in ids:
            skipped.append((new["id"], "id already present"))
        elif host(new["url"]) in hosts:
            skipped.append((new["id"], "host already held: " + str(host(new["url"]))))
        elif new.get("access") not in SURVEYED or not (new.get("surveySource") and new.get("surveyQuote") and new.get("surveyedBy")):
            skipped.append((new["id"], "not a surveyed row (needs a surveyed access class, surveySource, surveyQuote, surveyedBy)"))
        else:
            rows.append(new)
            ids.add(new["id"])
            hosts.add(host(new["url"]))
            added.append(new["id"])
    return added, skipped


def main(dry):
    data = json.loads(PROVIDERS.read_text(encoding="utf-8"))
    added, skipped = apply_rows(data, json.loads(ROWS.read_text(encoding="utf-8")))
    n = len(data["providers"])
    if len({r["id"] for r in data["providers"]}) != n:
        sys.exit("duplicate ids after applying")
    for i, why in skipped:
        print("  skipped", i, "-", why)
    if dry:
        print("dry run:", len(added), "rows would be added;", len(skipped), "skipped")
        return
    if added:
        PROVIDERS.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print("added", len(added), "rows;", n, "rows in all" if added else "rows in all (nothing to do)")


if __name__ == "__main__":
    main("--dry-run" in sys.argv)
