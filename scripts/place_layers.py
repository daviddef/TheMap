#!/usr/bin/env python3
"""Places drawn from an official list rather than from a register: data/place-layers/*.json, written by scripts/harvest-wikidata-places.py.

merge() turns a layer's rows into places the build can append; problems() is what the data gate runs. A layer row is an official
administrative unit (a Norwegian municipality, current or former) with a Wikidata item, coordinates and the years it existed. It becomes a
place with `via: "wikidata"` and the unit's facts under `official`, so a page can say what it is and nothing more. A row is skipped when the
atlas already draws that ground under the same name within 8 km (the existing place keeps its id and its books).
"""
import glob, json, math, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, "data", "place-layers")


def layers(directory=DIR):
    out = []
    for f in sorted(glob.glob(os.path.join(directory, "*.json"))):
        out.append((os.path.basename(f), json.load(open(f, encoding="utf-8"))))
    return out


def _fold(s):
    s = unicodedata.normalize("NFKD", (s or "").lower().translate(str.maketrans({"ø": "o", "æ": "ae", "đ": "d", "ł": "l"})))
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c))).strip()


def _km(a, b, c, d):
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def merge(existing, rows):
    """existing: the atlas's places so far; rows: a layer's places. Returns (new places, how many skipped as already drawn)."""
    known = {p["id"] for p in existing}
    by_name = {}
    for p in existing:
        if p.get("lat") is not None:
            by_name.setdefault((p.get("country"), _fold(p["name"])), []).append(p)
    new, dup = [], 0
    for r in rows:
        if r["id"] in known:
            continue
        near = [p for p in by_name.get((r["country"], _fold(r["name"])), []) if _km(p["lat"], p["lon"], r["lat"], r["lon"]) <= 8]
        if near:
            dup += 1
            continue
        official = {k: r[k] for k in ("wikidata", "numbers", "from", "to", "in") if r.get(k) not in (None, "", [])}
        new.append({"id": r["id"], "name": r["name"], "lat": r["lat"], "lon": r["lon"], "country": r["country"], "names": [],
                    "collections": [], "via": "wikidata", "official": official})
        known.add(r["id"])
    return new, dup


def problems(name, doc, bbox_by_country=None):
    bad = []
    src = doc.get("source") or {}
    if src.get("licence") != "CC0-1.0" or not str(src.get("url") or "").startswith("https://") or not re.fullmatch(r"\d{4}-\d\d-\d\d", src.get("retrieved") or ""):
        bad.append(f"{name}: source needs https url, licence CC0-1.0 and the day it was retrieved")
    seen = set()
    for r in doc.get("places") or []:
        w = f"{name} {r.get('id')}"
        if not re.fullmatch(r"w-[a-z0-9-]+", r.get("id") or ""):
            bad.append(f"{w}: id must be w-<name>-<cc>-<number>"); continue
        if r["id"] in seen:
            bad.append(f"{w}: duplicate id")
        seen.add(r["id"])
        if not r.get("name") or re.fullmatch(r"Q\d+", r["name"]):
            bad.append(f"{w}: no real name")
        if not re.fullmatch(r"Q\d+", r.get("wikidata") or ""):
            bad.append(f"{w}: not a Wikidata item")
        if not (isinstance(r.get("lat"), (int, float)) and isinstance(r.get("lon"), (int, float))):
            bad.append(f"{w}: no coordinates"); continue
        bb = (bbox_by_country or {}).get(r.get("country"))
        if bb and not (bb[0] <= r["lat"] <= bb[2] and bb[1] <= r["lon"] <= bb[3]):
            bad.append(f"{w}: point outside {r.get('country')}")
        if r.get("from") and r.get("to") and r["from"] > r["to"]:
            bad.append(f"{w}: from is after to")
        if not r.get("numbers") and not src.get("class"):      # a class layer (civil parishes) has no number; its rows still need the Wikidata item
            bad.append(f"{w}: no official number")
    if not doc.get("places"):
        bad.append(f"{name}: no places")
    return bad
