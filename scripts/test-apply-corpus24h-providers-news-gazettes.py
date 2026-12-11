#!/usr/bin/env python3
"""Fixture test for apply-corpus24h-providers-news-gazettes.py (no network, no real data).

  - a good surveyed row is added; a second pass over the same data adds nothing (idempotent)
  - an id already present is skipped; a host already held is skipped (www. ignored, deepLink counts)
  - an "unsurveyed" row, and a surveyed row with no quotation, are skipped (the ceiling must not rise)

    python3 scripts/test-apply-corpus24h-providers-news-gazettes.py
"""
import copy
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("ang", os.path.join(HERE, "apply-corpus24h-providers-news-gazettes.py"))
ang = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ang)

failures = []


def check(name, got, want):
    if got != want:
        failures.append(f"{name}\n    got  {got!r}\n    want {want!r}")


def row(i, url, access="free", **kw):
    r = {"id": i, "name": i, "url": url, "kind": "aggregator", "access": access, "countries": ["XX"], "what": "w", "deepLink": None,
         "checked": "2026-12-11", "surveyedBy": "an AI agent (Claude Code), not a person", "surveySource": url, "surveyQuote": "free"}
    r.update(kw)
    return r


data = {"providers": [row("held", "https://www.held.example/"), row("deep", "https://x.example/", deepLink="https://deep.example/p")]}
new = [
    row("good", "https://news.example/"),
    row("held", "https://other.example/"),            # id present
    row("samehost", "https://held.example/archive"),  # host present (www. ignored)
    row("viadeep", "https://www.deep.example/"),      # host of a deepLink
    row("unsurveyed", "https://u.example/", access="unsurveyed"),
    row("noquote", "https://q.example/", surveyQuote=None),
]
d = copy.deepcopy(data)
added, skipped = ang.apply_rows(d, new)
check("added", added, ["good"])
check("skipped ids", sorted(i for i, _ in skipped), ["held", "noquote", "samehost", "unsurveyed", "viadeep"])
check("rows after", len(d["providers"]), 3)
added2, skipped2 = ang.apply_rows(d, new)
check("second pass adds nothing", added2, [])
check("second pass skips all six", len(skipped2), 6)

if failures:
    print("FAIL")
    print("\n".join(failures))
    sys.exit(1)
print("ok: news-gazettes applier fixture (6 cases)")
