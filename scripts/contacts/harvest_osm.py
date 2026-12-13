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
import signal
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

# Tried in this order; one that errors is left alone for COOLDOWN seconds. overpass-api.de is the project's own server and slow; overpass.openstreetmap.fr is the French community's public one.
# A host whose robots.txt disallows the interpreter path for us is never asked (robots_allows(), read once per host before the first request):
# on 13 December 2026 overpass-api.de answered `User-agent: *  Disallow: /api/`, so it is in the list but is skipped.
MIRRORS = ["https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter",
           "https://overpass-api.de/api/interpreter", "https://overpass.openstreetmap.fr/api/interpreter"]
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
PAUSE = 60         # seconds between two queries, whichever server (15 and then 30 drew 429s from overpass.openstreetmap.fr after about ten queries in a quarter of an hour)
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
# The Atlas's own code for a place where it is not the ISO 3166-1 one OpenStreetMap tags (Taiwan is CN-TW here).
OSM_CODE = {"CN-TW": "TW"}
REGIONS = """[out:json][timeout:120];
rel["ISO3166-2"~"^%s-"]["boundary"="administrative"];
out tags;"""


class Stop(Exception):
    """A server keeps refusing us: the run ends here, nothing more is asked."""


class Failed(Exception):
    """A query the server took and could not finish (out of time or memory): a smaller one may succeed, so the caller may split it."""


class Unavailable(Exception):
    """No server answered after the retries. Splitting would only mean asking more times, so nothing splits on this."""


state = {"queries": 0, "last": 0.0, "bad": {}, "log": None, "rate_limited": 0, "robots": {}, "fails": {}}


def robots_allows(url):
    """True only where the host's robots.txt, read once in code before the first request to that host, lets our User-Agent fetch `url`.
    No robots.txt (404) means allowed; a robots.txt that cannot be read (403, 5xx, no answer) means we do not ask."""
    parts = urllib.parse.urlsplit(url)
    host = parts.scheme + "://" + parts.netloc
    if host not in state["robots"]:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(host + "/robots.txt", headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as fh:
                rp.parse(fh.read().decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            if 400 <= e.code < 500 and e.code not in (401, 403, 429):
                rp.parse([])            # no robots.txt: everything is allowed
            else:
                rp = None               # cannot establish the rules: do not ask
        except Exception:
            rp = None
        state["robots"][host] = rp
        say(f"robots.txt of {host}: " + ("unreadable, so not used" if rp is None else "read"))
    rp = state["robots"][host]
    ok = bool(rp) and rp.can_fetch(UA, url)
    if rp is not None and not ok:
        say(f"robots.txt of {host} disallows {parts.path} for us; the host is not used")
    return ok


def wait_for_slot(mirror):
    """Read the server's own status page (where robots allow and it answers) and wait until a query slot is free."""
    status = mirror.rsplit("/", 1)[0] + "/status"
    if not robots_allows(status):
        return
    for _ in range(30):
        try:
            req = urllib.request.Request(status, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as fh:
                text = fh.read().decode("utf-8", "replace")
        except Exception:
            return   # no status page: the PAUSE between queries is all we have
        m = re.search(r"(\d+) slots? available now", text)
        if m and int(m.group(1)) > 0:
            return
        after = re.search(r"Slot available after: [^,]*, in (\d+) seconds", text)
        if not after and not re.search(r"Rate limit: [1-9]", text):
            return   # no rate limit announced, or a page we do not read: nothing to wait for
        pause = min(int(after.group(1)) + 1, 120) if after else 30
        say(f"  {mirror}: no free slot; waiting {pause}s")
        time.sleep(pause)


def _deadline(signum, frame):
    raise TimeoutError("no complete answer within the deadline")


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
        mirror = next((m for m in MIRRORS if state["bad"].get(m, 0) < time.time() and robots_allows(m)), None)
        if not mirror:
            raise Unavailable("no mirror is both reachable and allowed by its robots.txt")
        wait = state["last"] + PAUSE - time.time()
        if wait > 0:
            time.sleep(wait)
        wait_for_slot(mirror)
        say(f"  asking {mirror.split('/')[2]} (query {state['queries'] + 1})")
        state["queries"] += 1
        body = urllib.parse.urlencode({"data": text}).encode()
        try:
            req = urllib.request.Request(mirror, data=body, headers={"User-Agent": UA})
            # A socket timeout counts only silence between bytes; a server that trickles could hold us for ever, so the whole answer has a deadline.
            signal.signal(signal.SIGALRM, _deadline)
            signal.alarm(timeout + 60)
            try:
                with urllib.request.urlopen(req, timeout=timeout) as fh:
                    raw = fh.read()
            finally:
                signal.alarm(0)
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
            if e.code in (502, 503) and e.headers.get("Retry-After", "").isdigit():
                time.sleep(min(int(e.headers["Retry-After"]), 300))
            if e.code == 504:   # the server took it and gave up: a heavy query, the caller's to split
                raise Failed("HTTP 504")
        except Exception as e:
            state["last"] = time.time()
            say(f"  {mirror}: {type(e).__name__} {str(e)[:100]} (attempt {attempt + 1})")
            state["fails"][mirror] = state["fails"].get(mirror, 0) + 1
            # A host that answers with something other than Overpass JSON twice is left alone for the rest of the run, not asked again every half hour.
            state["bad"][mirror] = time.time() + (COOLDOWN if state["fails"][mirror] < 2 else 10 ** 10)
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
    for el in ask(REGIONS % OSM_CODE.get(cc, cc)).get("elements", []):
        t = el.get("tags") or {}
        level = t.get("admin_level", "")
        if el.get("type") == "relation" and level.isdigit() and t.get("ISO3166-2", "").startswith(OSM_CODE.get(cc, cc) + "-"):
            found.append((int(level), el["id"], t["ISO3166-2"], t.get("name", "")))
    if not found:
        return []
    shallow = min(f[0] for f in found)
    if cc not in LEVELS:
        # France's mistake, caught before it is made: where the country's divisions sit at more than one admin level up to 4, the
        # shallowest alone would be the overseas part only. The run stops on the country until LEVELS says which levels are the first-level regions.
        near = sorted({f[0] for f in found if f[0] <= 4})
        if len(near) > 1:
            raise Failed(f"{cc}: ISO3166-2 regions at admin levels {near} ({', '.join(str(lv) + ':' + str(sum(f[0] == lv for f in found)) for lv in near)}): "
                         "set LEVELS for it before it is split")
    top = LEVELS.get(cc) or (shallow,)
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
            answer = ask(query_text(COUNTRY_AREA % OSM_CODE.get(cc, cc)))
            how = "whole"
            if not answer.get("elements"):
                # A territory (Macau, Saint-Barthélemy) whose relation carries its ISO 3166-1 code at another admin_level than 2: ask by the code alone.
                # Rows another country's file already holds are left to it when the country is written.
                answer = ask(query_text('area["ISO3166-1"="%s"]' % OSM_CODE.get(cc, cc)))
                how = "whole, by code alone"
            return rows_from(answer, cc), len(answer.get("elements", [])), how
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


def held_elsewhere(cc):
    """OSM ids already stored in the files of other countries (an overseas territory sits inside its sovereign's area as well as in its own)."""
    base = os.path.join(core.STORE, "osm")
    held = {}
    for f in sorted(os.listdir(base)) if os.path.isdir(base) else []:
        if f.endswith(".json.gz") and not f.startswith(".") and f[:-8] != cc:
            for r in core.read_file(os.path.join(base, f))["rows"]:
                held[r["id"]] = f[:-8]
    return held


def record(run_file, cc, entry):
    """One line per country in the run file: what was asked, what came back, and where a stop happened."""
    if not run_file:
        return
    doc = {}
    if os.path.exists(run_file):
        with open(run_file, encoding="utf-8") as fh:
            doc = json.load(fh)
    doc[cc] = entry
    with open(run_file + ".tmp", "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=1, sort_keys=True)
        fh.write("\n")
    os.replace(run_file + ".tmp", run_file)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest contacts from OpenStreetMap, a country at a time.")
    ap.add_argument("countries", nargs="+", help="two-letter country codes")
    ap.add_argument("--from-json", help="read a saved Overpass answer instead of asking (one country)")
    ap.add_argument("--split", choices=("auto", "always", "never"), default="auto", help="how to ask for a country too big for one query")
    ap.add_argument("--cache", help="a folder (outside the repository) holding finished regions, so a stopped run resumes")
    ap.add_argument("--log", help="append progress to this file")
    ap.add_argument("--run-file", help="a JSON file recording, per country, what was written, or why not and where it stopped")
    args = ap.parse_args(argv)
    state["log"] = args.log
    failed, stops = [], 0
    for cc in (c.upper() for c in args.countries):
        queries_before = state["queries"]
        try:
            if args.from_json:
                with open(args.from_json, encoding="utf-8") as fh:
                    answer = json.load(fh)
                rows, n, how = rows_from(answer, cc), len(answer.get("elements", [])), "saved"
            else:
                rows, n, how = harvest(cc, args.split, args.cache)
            stops = 0
        except Stop as e:
            # A server keeps refusing: this country ends here (its finished regions stay in the cache). A second country in a row stops the run.
            say(f"STOP {cc}: {e}")
            record(args.run_file, cc, {"status": "stopped", "why": str(e), "when": time.strftime("%Y-%m-%d %H:%M"), "queries": state["queries"] - queries_before})
            failed.append(cc)
            stops += 1
            if stops >= 2:
                say("two countries in a row stopped by the server: the run ends here")
                break
            state["rate_limited"] = 0
            time.sleep(900)
            continue
        except Exception as e:
            say(f"{cc}: not harvested ({e})")
            record(args.run_file, cc, {"status": "failed", "why": str(e)[:300], "when": time.strftime("%Y-%m-%d %H:%M"), "queries": state["queries"] - queries_before})
            failed.append(cc)
            continue
        if not rows:
            say(f"{cc}: the answer held no rows, so nothing is written")
            record(args.run_file, cc, {"status": "no rows", "elements": n, "how": how, "when": time.strftime("%Y-%m-%d %H:%M"), "queries": state["queries"] - queries_before})
            continue   # an answer with nothing in it is a finding about the answer, not a failure
        held = held_elsewhere(cc)
        dup = sum(r["id"] in held for r in rows)
        rows = [r for r in rows if r["id"] not in held]
        if not rows:
            say(f"{cc}: every row is already stored under another country; nothing is written")
            record(args.run_file, cc, {"status": "all held elsewhere", "elements": n, "how": how, "when": time.strftime("%Y-%m-%d %H:%M")})
            continue
        path = core.write_source("osm", cc, rows, time.strftime("%Y-%m-%d"))
        counts = core.read_file(path)["counts"]
        say(f"{cc}: {n:,} elements ({how}), {counts}, {os.path.getsize(path):,} bytes; {dup} left to the country that holds them; {state['queries']} queries so far")
        record(args.run_file, cc, {"status": "written", "elements": n, "how": how, "rows": counts["rows"], "held_elsewhere": dup, "bytes": os.path.getsize(path),
                                   "when": time.strftime("%Y-%m-%d %H:%M"), "queries": state["queries"] - queries_before})
    if failed:
        sys.exit("not harvested: " + " ".join(failed))


if __name__ == "__main__":
    main()
