#!/usr/bin/env python3
"""Apply data/_corpus24h/providers-death-notices.json (death-notice, obituary, burial and memorial sources) to data/providers.json.

Idempotent: an id already present is left alone, and a row whose host is already held by another row is skipped and named
(so a re-run after the coordinator merged other tracks never creates a second row for one site). Rows are appended in file order.
Every row must carry a surveyed access class, a survey source and a quote; an 'unsurveyed' row is refused (the ceiling must not rise).
Standard library only.    python3 scripts/apply-corpus24h-providers-death-notices.py [--dry-run]
"""
import json
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROVIDERS = ROOT / "data" / "providers.json"
ROWS = ROOT / "data" / "_corpus24h" / "providers-death-notices.json"


def host(u):
    h = urllib.parse.urlsplit(u if "//" in u else "//" + u).netloc.lower()
    return h[4:] if h.startswith("www.") else h


def main(dry):
    data = json.loads(PROVIDERS.read_text(encoding="utf-8"))
    rows = data["providers"]
    by_id = {r["id"]: r for r in rows}
    hosts = {}
    for r in rows:
        for u in [r["url"], r.get("deepLink")] + list(r.get("hosts") or []):
            if u:
                hosts.setdefault(host(u), r["id"])
    added, skipped = [], []
    for new in json.loads(ROWS.read_text(encoding="utf-8")):
        if new["access"] == "unsurveyed" or not new.get("surveySource") or not new.get("surveyQuote"):
            sys.exit("refusing a row without a survey: " + new["id"])
        if new["id"] in by_id:
            continue
        h = host(new["url"])
        if h in hosts:
            skipped.append((new["id"], hosts[h]))
            continue
        rows.append(new)
        by_id[new["id"]] = new
        hosts[h] = new["id"]
        added.append(new["id"])
    ids = [r["id"] for r in rows]
    if len(ids) != len(set(ids)):
        sys.exit("duplicate ids after applying")
    for i, other in skipped:
        print("  skipped", i, "- host already held by", other)
    if dry:
        print("dry run:", len(added), "rows would be added;", len(skipped), "skipped for a host already held")
        return
    if added:
        PROVIDERS.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print("added", len(added), "rows;", len(skipped), "skipped;", len(rows), "rows in all" if added else "rows in all (nothing to do)")


if __name__ == "__main__":
    main("--dry-run" in sys.argv)
