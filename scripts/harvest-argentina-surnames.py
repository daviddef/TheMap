#!/usr/bin/env python3
"""Argentine surnames by province from RENAPER / Datos Argentina.

data/frequencies/_refused.json recorded Argentina as found and licensed
(CC BY 4.0) but the host would not complete TLS. Rechecked 2026-12-03:
https://datosabiertos.renaper.gob.ar/apellidos_cantidad_personas_provincia.csv
opens and returns the December 2021 table (surnames with more than ten
bearers in a province). National totals are summed from the province
rows the same way Belgium is summed from communes.

The province grain is kept in data/argentina-by-province.json.
"""
import collections
import csv
import json
import os
import time
import urllib.request

CSV = ("https://datosabiertos.renaper.gob.ar/"
       "apellidos_cantidad_personas_provincia.csv")
PAGE = ("https://datos.gob.ar/dataset/"
        "distribucion-de-apellidos-en-argentina")
UA = ("RecordAtlas/1.0 (+https://recordatlas.org; "
      "a map of genealogical sources)")
CACHE = "data/.argentina-apellidos-provincia.csv"
OUT = "data/frequencies/ar.json"
OUT_PROV = "data/argentina-by-province.json"


def fetch():
    if os.path.exists(CACHE) and os.path.getsize(CACHE) > 500000:
        return CACHE
    req = urllib.request.Request(CSV, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=240) as r:
        blob = r.read()
    if b"apellido" not in blob[:200].lower():
        raise SystemExit(f"unexpected CSV header: {blob[:80]!r}")
    open(CACHE, "wb").write(blob)
    return CACHE


def main():
    path = fetch()
    national = collections.Counter()
    by_prov = collections.defaultdict(list)
    names = {}
    rows = skipped = 0
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            name = (row.get("apellido") or "").strip()
            try:
                c = int(row.get("cantidad") or "")
            except ValueError:
                skipped += 1
                continue
            pid = (row.get("provincia_id") or "").strip()
            pname = (row.get("provincia_nombre") or "").strip()
            if not name or not pid:
                skipped += 1
                continue
            rows += 1
            national[name] += c
            names[pid] = pname
            by_prov[pid].append([name, c])

    if not rows:
        raise SystemExit("CSV parsed to nothing — the layout has changed")

    surnames = sorted(national.items(), key=lambda r: (-r[1], r[0]))
    out = {
        "country": "AR",
        "source": ("Apellidos por provincia de residentes en Argentina, "
                   "December 2021 (RENAPER / Datos Argentina)"),
        "url": PAGE,
        "licence": "CC BY 4.0 (RENAPER / Datos Argentina)",
        "note": ("National totals summed from RENAPER's per-province table "
                 "(only surnames with more than ten bearers in a province). "
                 "A name borne in several provinces is counted once per "
                 "province row, so the national figure is the sum of those "
                 "rows. Province grain is in data/argentina-by-province.json."),
        "harvested": time.strftime("%Y-%m-%d"),
        "counts": {
            "surnames": len(surnames),
            "people": sum(national.values()),
            "provinces": len(by_prov),
            "rows": rows,
            "unparsed": skipped,
        },
        "surnames": [{"n": n, "c": c} for n, c in surnames],
    }
    json.dump(out, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))

    prov = {
        "note": ("Argentine surnames per province, CC BY 4.0 (RENAPER, "
                 "December 2021). `p` is the province id and name; `s` is "
                 "[surname, people]. Only surnames with more than ten "
                 "bearers in the province are listed."),
        "source": out["source"],
        "licence": out["licence"],
        "harvested": out["harvested"],
        "counts": dict(out["counts"]),
        "provinces": [
            {
                "p": pid,
                "name": names[pid],
                "s": sorted(v, key=lambda r: (-r[1], r[0])),
            }
            for pid, v in sorted(by_prov.items(), key=lambda kv: names[kv[0]])
        ],
    }
    json.dump(prov, open(OUT_PROV, "w"), ensure_ascii=False,
              separators=(",", ":"))

    print(f"{OUT}: {len(surnames):,} surnames, "
          f"{sum(national.values()):,} people")
    print(f"{OUT_PROV}: {len(by_prov):,} provinces, {rows:,} rows"
          + (f", {skipped:,} unparsed" if skipped else ""))
    for n, c in surnames[:8]:
        print(f"  {c:>7,}  {n}")


if __name__ == "__main__":
    main()
