#!/usr/bin/env python3
"""Apply the two sources-empty patch files in data/_corpus24h/ to data/providers.json.

  providers-sources-empty.json                    11 new rows (appended; an id already present is left alone)
  providers-sources-empty-countries-patch.json    countries added to 6 existing rows (an already-listed country is left alone)

Idempotent: a second run changes nothing and says so. Standard library only.
    python3 scripts/apply-corpus24h-providers.py [--dry-run]
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROVIDERS = ROOT / "data" / "providers.json"
ROWS = ROOT / "data" / "_corpus24h" / "providers-sources-empty.json"
PATCH = ROOT / "data" / "_corpus24h" / "providers-sources-empty-countries-patch.json"


def main(dry):
    data = json.loads(PROVIDERS.read_text(encoding="utf-8"))
    rows = data["providers"]
    by_id = {r["id"]: r for r in rows}
    added = []
    for new in json.loads(ROWS.read_text(encoding="utf-8")):
        if new["id"] in by_id:
            continue
        rows.append(new)
        by_id[new["id"]] = new
        added.append(new["id"])
    touched = []
    for p in json.loads(PATCH.read_text(encoding="utf-8")):
        row = by_id.get(p["id"])
        if row is None:
            sys.exit("countries patch names a row that is not in providers.json: " + p["id"])
        have = row.setdefault("countries", [])
        gained = [c for c in p["addCountries"] if c not in have]
        if gained:
            have.extend(gained)
            touched.append((p["id"], gained))
    ids = [r["id"] for r in rows]
    if len(ids) != len(set(ids)):
        sys.exit("duplicate ids after applying")
    if dry:
        print("dry run:", len(added), "rows would be added;", len(touched), "rows would gain countries")
        return
    if added or touched:
        PROVIDERS.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print("added", len(added), "rows;", len(touched), "rows gained countries;", len(rows), "rows in all" if (added or touched) else "rows in all (nothing to do)")
    for i, g in touched:
        print("  +", i, ",".join(g))


if __name__ == "__main__":
    main("--dry-run" in sys.argv)
