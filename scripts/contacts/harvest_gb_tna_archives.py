#!/usr/bin/env python3
"""Contacts from The National Archives' directory of UK archives (the «ARCHON» repositories, served by Discovery): every record office, local-
studies archive, university special collection and other repository in the UK and Crown Dependencies, with its address, telephone, e-mail,
website and, where it has given them, the opening times of its search room. Into data/contacts/gb-tna-archives/{GB,IM,JE,GG}.json.gz.

LICENCE. The National Archives states on every page of its sites, discovery.nationalarchives.gov.uk included (checked 11 December 2026):
«All content is available under the Open Government Licence v3.0, except where otherwise stated»
(https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The repository details were written by the repositories and
published by TNA; no page reached says otherwise. The Atlas gives: «Contains public sector information licensed under the Open Government
Licence v3.0. The National Archives, Discovery, archive directory.» NOT ESTABLISHED: a separate Discovery API terms page (the API's own
documentation page answers HTTP 500 and the terms URLs tried answer 404), so the OGL footer is what is relied on.

POSITION. Discovery gives no coordinates. Each repository's postcode is looked up in postcodes.io (a free service built on the ONS Postcode
Directory, itself under the OGL), in batches of 100. A repository whose postcode is not found has no position and is not stored.

HOW. 1) A sweep of Discovery's repository search by first letter (the way scripts/harvest-tna-archives.py does), 2 s apart, to list ids.
2) One request per UK repository to /API/repository/v1/details/{id} (contactDetails, accessInformation), 2 s apart; the cache folder given by
--cache keeps the trimmed answers, so an interrupted run resumes (about 2,500 repositories: some 85 minutes). 3) Postcodes in batches.
Discovery's robots.txt lists no /API path; the existing harvest notes a fast sweep once made it stop answering, so the pace is 2 s and any
non-JSON answer is a stop, not a retry loop.

E-mail: only a mailbox whose name says it is a desk (anglo_text.desk_emails), then core.make_row's own rules. Nothing about a person.

    python3 scripts/contacts/harvest_gb_tna_archives.py --cache ~/some/folder
    python3 scripts/contacts/harvest_gb_tna_archives.py --from-cache ~/some/folder --geo-cache ~/some/pc.json     # no network for Discovery
"""
import argparse
import gzip
import html
import json
import os
import re
import string
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402
from contacts.anglo_text import desk_emails  # noqa: E402

API = "https://discovery.nationalarchives.gov.uk/API"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
PAUSE = 2.0
PC = re.compile(r"\b([A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})\b")
CC = {"England": "GB", "Scotland": "GB", "Wales": "GB", "Northern Ireland": "GB", "Isle of Man": "IM", "Jersey": "JE", "Guernsey": "GG"}
_last = [0.0]


def get(url, data=None):
    gap = time.time() - _last[0]
    if gap < PAUSE:
        time.sleep(PAUSE - gap)
    _last[0] = time.time()
    headers = {"User-Agent": UA, "Accept": "application/json", "Accept-Encoding": "gzip"}   # a repository answer is up to 1 MB of registry records
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, headers=headers, data=data)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as fh:
                body = fh.read()
                if fh.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
                return json.loads(body.decode("utf-8"))
        except ValueError:
            raise RuntimeError(f"not JSON from {url}: Discovery may be asking us to stop")   # a challenge page is a stop
        except Exception as e:
            if getattr(e, "code", 0) in (403, 404) or attempt == 2:
                raise
            time.sleep(15 * (attempt + 1))


def list_ids():
    seen = {}
    for ch in list(string.ascii_uppercase) + list("0123456789"):
        mark = "*"
        while True:
            d = get(f"{API}/search/archives?sps.searchQuery=*&sps.titleFirstLetter={ch}&sps.resultsPageSize=1000&sps.batchStartMark={mark}")
            for r in d.get("repositories") or []:
                seen[r["id"]] = {"id": r["id"], "title": r.get("title") or "", "address": r.get("address") or ""}
            nxt = d.get("nextBatchMark") or ""
            if not d.get("repositories") or not nxt or nxt == mark:
                break
            mark = nxt
    return seen


def trimmed(d):
    c, a = d.get("contactDetails") or {}, d.get("accessInformation") or {}
    keep = lambda o, ks: {k: o.get(k) for k in ks if o.get(k)}      # noqa: E731
    return {"id": d["id"], "title": d.get("title"), "contactDetails": keep(c, ("addressCountry", "addressLine1", "addressLine2", "addressTown", "email", "postCode", "telephone", "url")),
            "accessInformation": keep(a, ("appointment", "openingHours", "holidays"))}


def tel(v):
    v = " ".join(str(v or "").replace("(0)", "").split())
    international = bool(re.match(r"^\+\s*44", v))
    v = re.sub(r"^\+?\s*44\s*", "", v) if international else v
    if v.startswith("0"):
        v = v[1:]
    elif not international:
        return ""
    return "+44 " + v if v else ""


def kind_of(name):
    if re.search(r"archiv|record office|records|record centre|studies", name, re.I):
        return "archive"
    if re.search(r"museum", name, re.I):
        return "museum"
    if re.search(r"universit|college", name, re.I) and not re.search(r"librar", name, re.I):
        return "archive"
    if re.search(r"librar", name, re.I):
        return "library"
    return "archive"


def plain(text, join=" "):
    """Discovery keeps the editors' mark-up (<br />, <a href>): keep the words only, a line break becoming `join`."""
    t = re.sub(r"<br\s*/?>", "\x00", text or "", flags=re.I)
    t = re.sub(r"<[^>]+>", "", t)
    t = html.unescape(t)
    parts = [" ".join(p.split()).strip(" ,") for p in t.split("\x00")]
    return join.join(p for p in parts if p)


def row_from(d, pos):
    c, a = d.get("contactDetails") or {}, d.get("accessInformation") or {}
    cc = CC.get(c.get("addressCountry"))
    pc = (c.get("postCode") or "").upper().replace("  ", " ").strip()
    if not cc or pc not in pos:
        return None
    y, x = pos[pc]
    name = plain(d.get("title"))
    post = ", ".join(p for p in (plain(c.get("addressLine1"), ", "), plain(c.get("addressLine2"), ", "), plain(c.get("addressTown"), ", "), pc) if p)
    hours = plain(a.get("openingHours"))
    if hours and a.get("appointment"):
        hours += f"; {plain(a['appointment'])}"
    elif a.get("appointment"):
        hours = plain(a["appointment"]) if len(plain(a["appointment"])) > 6 else ""
    web = c.get("url") or ""
    return core.make_row({"id": f"gb-tna-archives:{d['id']}", "kind": kind_of(name), "name": name, "y": y, "x": x, "cc": cc, "ids": [f"gb-tna-archives:{d['id']}"],
                          "email": desk_emails([c.get("email") or ""]), "tel": [tel(c.get("telephone"))], "web": [web], "post": post, "hours": hours,
                          "url": f"https://discovery.nationalarchives.gov.uk/details/a/{d['id']}"})


def geocode(postcodes, cache_path):
    cache = {}
    if cache_path and os.path.exists(cache_path):
        cache = json.load(open(cache_path, encoding="utf-8"))
    todo = sorted(p for p in postcodes if p not in cache)
    for i in range(0, len(todo), 100):
        batch = todo[i:i + 100]
        d = get("https://api.postcodes.io/postcodes", json.dumps({"postcodes": batch}).encode())
        for r in d.get("result") or []:
            res = r.get("result")
            cache[r["query"].upper()] = [res["latitude"], res["longitude"]] if res and res.get("latitude") is not None else None
        if cache_path:
            json.dump(cache, open(cache_path, "w", encoding="utf-8"))
    return {k: tuple(v) for k, v in cache.items() if v}


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest the TNA/Discovery directory of UK archives.")
    ap.add_argument("--cache", help="folder that keeps each repository's trimmed details between runs (resumes)")
    ap.add_argument("--from-cache", help="build from this folder only, no request to Discovery")
    ap.add_argument("--geo-cache", help="JSON file that keeps postcode lookups")
    args = ap.parse_args(argv)
    folder = args.from_cache or args.cache
    if folder:
        os.makedirs(folder, exist_ok=True)
    details = {}
    try:
        if args.from_cache:
            for f in os.listdir(folder):
                if f.startswith("A") and f.endswith(".json"):
                    details[f[:-5]] = json.load(open(os.path.join(folder, f), encoding="utf-8"))
        else:
            ids = list_ids()
            uk = [i for i, r in ids.items() if PC.search(r["address"].upper()) and re.search(r"England|Scotland|Wales|Northern Ireland|Isle of Man|Jersey|Guernsey", r["address"])]
            print(f"{len(ids)} repositories listed, {len(uk)} with a UK postcode; details one by one, {PAUSE:.0f} s apart", flush=True)
            for n, rid in enumerate(sorted(uk), 1):
                path = os.path.join(folder, f"{rid}.json") if folder else None
                if path and os.path.exists(path):
                    details[rid] = json.load(open(path, encoding="utf-8"))
                    continue
                d = trimmed(get(f"{API}/repository/v1/details/{rid}"))
                details[rid] = d
                if path:
                    json.dump(d, open(path, "w", encoding="utf-8"))
                if n % 100 == 0:
                    print(f"  {n}/{len(uk)}", flush=True)
        pcs = {(d.get("contactDetails") or {}).get("postCode", "").upper().replace("  ", " ").strip() for d in details.values()}
        pos = geocode({p for p in pcs if PC.fullmatch(p)}, args.geo_cache)
        rows = [r for r in (row_from(d, pos) for d in details.values()) if r]
        if len(rows) < 800 and not args.from_cache:
            raise RuntimeError(f"only {len(rows)} rows from {len(details)} repositories, expected at least 800")
    except Exception as e:
        sys.exit(f"GB archives not harvested ({e}); nothing written")
    if not rows:
        sys.exit("GB archives: no rows, so nothing is written")
    today = time.strftime("%Y-%m-%d")
    for cc in sorted({r["cc"] for r in rows}):
        path = core.write_source("gb-tna-archives", cc, [r for r in rows if r["cc"] == cc], today)
        print(len(details), "repositories ->", cc, core.read_file(path)["counts"], sum("hours" in r for r in rows if r["cc"] == cc), "with hours")


if __name__ == "__main__":
    main()
