#!/usr/bin/env python3
"""Contacts from OpenStreetMap: places of worship, burial grounds, archives, libraries, museums, universities and town halls that carry an
e-mail, telephone, website, or the organisation that runs them. One country at a time, into data/contacts/osm/<CC>.json.gz.

LICENCE. ODbL 1.0, (c) OpenStreetMap contributors: these rows stay in their own files all the way to the browser.

POLITE. Overpass is a free service run for everybody: ONE query at a time, at least PAUSE seconds between queries, our name in the
User-Agent, retries that back off, a mirror used only when the one before it errors or times out, and a stop if a server keeps saying 429.

A country too large for one query is split by its first-level regions (the OpenStreetMap relations carrying an ISO3166-2 code at the
shallowest admin_level): `--split always` does it at once, `--split auto` (the default) does it after a whole-country query fails or comes back
partial. A region that still fails is cut into quarters of its bounding box. The country is written ONLY when every part has answered; the answers
of finished parts are kept in --cache so that a stopped run resumes without asking again.

    python3 scripts/contacts/harvest_osm.py HR SI
    python3 scripts/contacts/harvest_osm.py DE --split always --cache /path/to/cache
    python3 scripts/contacts/harvest_osm.py HR --from-json saved.json     # a saved Overpass answer; no network
"""
import argparse
import json
import os
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

# Tried in this order; one that errors is left alone for COOLDOWN seconds. overpass-api.de is the project's own server and slow; overpass.openstreetmap.fr is the French community's public one.
MIRRORS = ["https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter",
           "https://overpass-api.de/api/interpreter", "https://overpass.openstreetmap.fr/api/interpreter"]
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
PAUSE = 15         # seconds between two queries, whichever server
COOLDOWN = 1800
TAGS = "^(contact:)?(email|phone|website)$|^operator(:wikidata)?$"
FILTER = """  nwr%(where)s["amenity"~"^(place_of_worship|grave_yard|archive|library|townhall|university)$"][~"%(tags)s"~"."]%(box)s;
  nwr%(where)s["landuse"="cemetery"][~"%(tags)s"~"."]%(box)s;
  nwr%(where)s["tourism"="museum"][~"%(tags)s"~"."]%(box)s;"""
QUERY = """[out:json][timeout:300];
%(area)s->.a;
(
%(filter)s
);
out center tags;"""
COUNTRY_AREA = 'area["ISO3166-1"="%s"]["admin_level"="2"]'
REGIONS = """[out:json][timeout:120];
rel["ISO3166-2"~"^%s-"]["boundary"="administrative"];
out tags;"""


class Stop(Exception):
    """A server keeps refusing us: the run ends here, nothing more is asked."""


class Failed(Exception):
    """A query the server took and could not finish (out of time or memory): a smaller one may succeed, so the caller may split it."""


class Unavailable(Exception):
    """No server answered after the retries. Splitting would only mean asking more times, so nothing splits on this."""


state = {"queries": 0, "last": 0.0, "bad": {}, "log": None, "rate_limited": 0}


def say(msg):
    line = time.strftime("%H:%M:%S ") + msg
    print(line, flush=True)
    if state["log"]:
        with open(state["log"], "a", encoding="utf-8") as fh:
            fh.write(line + "\n")


def query_text(area, box=None):
    where = "(area.a)"
    return QUERY % {"area": area, "filter": FILTER % {"where": where, "tags": TAGS, "box": "(%s,%s,%s,%s)" % box if box else ""}}


def ask(text, timeout=330):
    """The answer to one Overpass query. One request at a time, PAUSE seconds after the last, backing off; a mirror only after an error."""
    delay = 20
    for attempt in range(6):
        live = [m for m in MIRRORS if state["bad"].get(m, 0) < time.time()] or MIRRORS[-1:]
        mirror = live[0]
        wait = state["last"] + PAUSE - time.time()
        if wait > 0:
            time.sleep(wait)
        state["queries"] += 1
        body = urllib.parse.urlencode({"data": text}).encode()
        try:
            req = urllib.request.Request(mirror, data=body, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as fh:
                raw = fh.read()
            state["last"] = time.time()
            answer = json.loads(raw)   # an HTML error page (a mirror whose database is gone) raises here
            if "remark" in answer:
                # 200 with a remark: out of time or memory. A partial answer is not a small country; the same server will say it again.
                raise Failed(answer["remark"])
            state["rate_limited"] = 0
            return answer
        except Failed:
            raise
        except (TimeoutError, socket.timeout) as e:
            state["last"] = time.time()
            say(f"  {mirror}: no answer in {timeout}s; the query is too heavy for one go")
            raise Failed("timed out")
        except urllib.error.HTTPError as e:
            state["last"] = time.time()
            if e.code == 429:
                state["rate_limited"] += 1
                if state["rate_limited"] >= 3:
                    raise Stop(f"{mirror} answered 429 {state['rate_limited']} times running")
                pause = int(e.headers.get("Retry-After") or 0) or 90 * state["rate_limited"]
                say(f"  429 from {mirror}: waiting {pause}s")
                time.sleep(pause)
                continue
            say(f"  {mirror}: HTTP {e.code} (attempt {attempt + 1})")
            if e.code == 504:   # the server took it and gave up: a heavy query, the caller's to split
                raise Failed("HTTP 504")
        except Exception as e:
            state["last"] = time.time()
            say(f"  {mirror}: {type(e).__name__} {str(e)[:100]} (attempt {attempt + 1})")
            state["bad"][mirror] = time.time() + COOLDOWN
        time.sleep(delay)
        delay = min(delay * 2, 240)
    raise Unavailable("no answer after 6 tries")


ISIL = re.compile(r"[A-Z]{1,4}-[A-Za-z0-9:/\-]{1,30}")


# Opening hours are kept for the places a visitor goes to the desk of, and only as OpenStreetMap's opening_hours text (its own small alphabet).
HOURS_KINDS = ("town-hall", "archive", "library", "museum", "university", "diocese", "society")
HOURS = re.compile(r"[A-Za-z0-9 :;,.+\-–/()\[\]\"'<>=*|&]{3,200}")


def hours_of(kind, value):
    t = " ".join(str(value or "").split())
    ok = kind in HOURS_KINDS and HOURS.fullmatch(t) and (any(c.isdigit() for c in t) or "appointment" in t.lower())
    return t if ok else ""


def kind_of(tags):
    if tags.get("amenity") == "grave_yard" or tags.get("landuse") == "cemetery":
        return "cemetery"
    return {"place_of_worship": "church", "archive": "archive", "library": "library", "townhall": "town-hall",
            "university": "university"}.get(tags.get("amenity")) or ("museum" if tags.get("tourism") == "museum" else None)


def address(tags):
    street = tags.get("addr:street") or tags.get("addr:place")
    town = " ".join(x for x in (tags.get("addr:postcode"), tags.get("addr:city")) if x)
    if not street or not town:
        return ""
    return f"{street} {tags.get('addr:housenumber', '')}".strip() + ", " + town


def row_from(element, cc):
    tags = element.get("tags") or {}
    kind = kind_of(tags)
    at = element if "lat" in element else element.get("center") or {}
    if not kind or "lat" not in at:
        return None
    oid = element["type"][0] + str(element["id"])
    ids = [f"osm:{oid}"]
    wd = tags.get("wikidata", "")
    if wd.startswith("Q") and wd[1:].isdigit():
        ids.append(f"wd:{wd}")
    isil = (tags.get("ref:isil") or "").strip()   # an archive's or library's international identifier, an exact id like the others
    if ISIL.fullmatch(isil):
        ids.append(f"isil:{isil}")

    def both(key):
        return [tags[k] for k in (key, f"contact:{key}") if tags.get(k)]

    return core.make_row({"id": f"osm:{oid}", "kind": kind, "name": tags.get("name"), "y": at["lat"], "x": at["lon"], "cc": cc, "ids": ids,
                          "email": both("email"), "tel": both("phone"), "web": both("website"), "post": address(tags),
                          "operator": tags.get("operator"), "operator_wd": tags.get("operator:wikidata"),
                          "fax": both("fax"), "hours": hours_of(kind, tags.get("opening_hours")), "url": f"https://www.openstreetmap.org/{element['type']}/{element['id']}"})


def rows_from(answer, cc):
    rows = {}
    for element in answer.get("elements", []):
        row = row_from(element, cc)
        if row:
            rows[row["id"]] = row
    return list(rows.values())




# Countries whose first-level divisions sit at more than one admin_level. France: the overseas regions are level 3, the metropolitan ones level 4,
# so the shallowest level alone gives only the overseas part (a mistake made once, caught because FR held 300 rows; its file was discarded).
LEVELS = {"FR": (3, 4)}


def regions_of(cc):
    """[(relation id, ISO3166-2 code, name)] of the country's first-level divisions: the ISO3166-2 relations at the shallowest admin_level
    (or at the levels LEVELS names for the country)."""
    found = []
    for el in ask(REGIONS % cc).get("elements", []):
        t = el.get("tags") or {}
        level = t.get("admin_level", "")
        if el.get("type") == "relation" and level.isdigit() and t.get("ISO3166-2", "").startswith(cc + "-"):
            found.append((int(level), el["id"], t["ISO3166-2"], t.get("name", "")))
    if not found:
        return []
    top = LEVELS.get(cc) or (min(f[0] for f in found),)
    return sorted((i, code, name) for level, i, code, name in found if level in top)


def bbox_of(relation):
    for el in ask("[out:json][timeout:60];rel(%d);out bb;" % relation).get("elements", []):
        b = el.get("bounds")
        if b:
            return b["minlat"], b["minlon"], b["maxlat"], b["maxlon"]
    raise Failed(f"no bounding box for relation {relation}")


def tiles(area, box, depth=0):
    """Elements of an area, asked for in quarters of its bounding box, each quarter cut again if it will not answer."""
    s, w, n, e = box
    out = []
    for qs, qn in ((s, (s + n) / 2), ((s + n) / 2, n)):
        for qw, qe in ((w, (w + e) / 2), ((w + e) / 2, e)):
            try:
                out += ask(query_text(area, (round(qs, 4), round(qw, 4), round(qn, 4), round(qe, 4)))).get("elements", [])
            except Failed as f:
                if depth >= 4:
                    raise Failed(f"tile {qs:.2f},{qw:.2f},{qn:.2f},{qe:.2f} will not answer: {f}")
                out += tiles(area, (qs, qw, qn, qe), depth + 1)
    return out


def region_elements(rel):
    area = "area(id:%d)" % (3600000000 + rel)
    try:
        return ask(query_text(area)).get("elements", [])
    except Failed as f:
        say(f"  region {rel}: {f}; asking by quarters")
        return tiles(area, bbox_of(rel))


def harvest(cc, split="auto", cache=None):
    """Every row of a country, or an exception: nothing partial comes back. Returns (rows, number of elements, how it was asked)."""
    if split != "always":
        try:
            answer = ask(query_text(COUNTRY_AREA % cc))
            return rows_from(answer, cc), len(answer.get("elements", [])), "whole"
        except Failed as f:
            if split == "never":
                raise
            say(f"{cc}: whole-country query failed ({f}); splitting by region")
    regions = regions_of(cc)
    if not regions:
        raise Failed(f"{cc}: no first-level regions found to split by")
    say(f"{cc}: {len(regions)} regions: " + " ".join(code for _, code, _ in regions))
    rows, n = {}, 0
    for rel, code, name in regions:
        path = os.path.join(cache, cc, f"{code}.json") if cache else None
        if path and os.path.exists(path):
            with open(path, encoding="utf-8") as fh:
                part = json.load(fh)
        else:
            elements = region_elements(rel)
            part = {"n": len(elements), "rows": rows_from({"elements": elements}, cc)}
            if path:
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path + ".tmp", "w", encoding="utf-8") as fh:
                    json.dump(part, fh, ensure_ascii=False)
                os.replace(path + ".tmp", path)
        n += part["n"]
        for r in part["rows"]:
            rows[r["id"]] = r
        say(f"  {code} {name}: {part['n']:,} elements, {len(part['rows']):,} rows")
    return list(rows.values()), n, f"{len(regions)} regions"


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest contacts from OpenStreetMap, a country at a time.")
    ap.add_argument("countries", nargs="+", help="two-letter country codes")
    ap.add_argument("--from-json", help="read a saved Overpass answer instead of asking (one country)")
    ap.add_argument("--split", choices=("auto", "always", "never"), default="auto", help="how to ask for a country too big for one query")
    ap.add_argument("--cache", help="a folder (outside the repository) holding finished regions, so a stopped run resumes")
    ap.add_argument("--log", help="append progress to this file")
    args = ap.parse_args(argv)
    state["log"] = args.log
    failed = []
    for cc in (c.upper() for c in args.countries):
        try:
            if args.from_json:
                with open(args.from_json, encoding="utf-8") as fh:
                    answer = json.load(fh)
                rows, n, how = rows_from(answer, cc), len(answer.get("elements", [])), "saved"
            else:
                rows, n, how = harvest(cc, args.split, args.cache)
        except Stop as e:
            say(f"STOP: {e}")
            sys.exit(f"stopped: {e}")
        except Exception as e:
            say(f"{cc}: not harvested ({e})")
            failed.append(cc)
            continue
        if not rows:
            say(f"{cc}: the answer held no rows, so nothing is written")
            failed.append(cc)
            continue
        path = core.write_source("osm", cc, rows, time.strftime("%Y-%m-%d"))
        say(f"{cc}: {n:,} elements ({how}), {core.read_file(path)['counts']}, {os.path.getsize(path):,} bytes; {state['queries']} queries so far")
    if failed:
        sys.exit("not harvested: " + " ".join(failed))


if __name__ == "__main__":
    main()
