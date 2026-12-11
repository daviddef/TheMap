#!/usr/bin/env python3
"""Contacts from the U.S. National Archives and Records Administration's own pages: its research facilities (the National Archives in Washington
and at College Park, and the regional archives), with address, telephone, mailbox, research-room hours as the page words them, and position.
Into data/contacts/us-nara/US.json.gz.

LICENCE. NARA's Privacy Policy page, https://www.archives.gov/global-pages/privacy.html, read 11 December 2026: «Works of the U.S. Government that
have been produced by the National Archives and Records Administration are in the public domain and may be copied and distributed without
permission. These works are available for worldwide use and reuse...». The facts are NARA's own statements about itself, kept with their page.

POSITION. The pages give no coordinates. Each street address is looked up once in the U.S. Census Bureau's public Geocoder
(https://geocoding.geo.census.gov, a federal service, public domain), which interpolates along the street range: good to some tens of metres, not
the doorstep. A facility whose address is not matched has no position and is not stored.

READ BY SCRIPT from the facility's own page («Hours and Address»); where a field cannot be read from the page it is left out, never guessed.
Only a role mailbox at nara.gov is kept (core.make_row's rules). Federal Records Centers (not research rooms) and Presidential Libraries
(their own sites) are not covered here.

POLITE. archives.gov's robots.txt asks for «Crawl-delay: 10» and disallows no /locations or facility path: one page every 10 s, about 15 pages.

    python3 scripts/contacts/harvest_us_nara.py
    python3 scripts/contacts/harvest_us_nara.py --from-folder saved/    # locations.html, <slug>.html and geo.json, no network
"""
import argparse
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

BASE = "https://www.archives.gov"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
GEO = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
FACILITY = re.compile(r'<li class="facility\s+research[^"]*"[^>]*>\s*<h3>(.*?)</h3>\s*<p>(.*?)<a href="([^"]+)"', re.S)
CUT = re.compile(r"\s*(?:Please (?:email|see|call|check|note)|Research Our Records|Find links|Enlarge|View enlarged|Directions|Highlights)", re.I)


def text_of(page):
    t = re.sub(r"<script.*?</script>|<style.*?</style>", "", page, flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t)))


def facilities(listing):
    out = []
    for name, addr, href in FACILITY.findall(listing):
        url = urllib.parse.urljoin(BASE + "/locations", href.strip())
        out.append({"name": " ".join(html.unescape(re.sub(r"<[^>]+>", "", name)).split()),
                    "address": " ".join(html.unescape(addr).split()), "url": url})
    return out


def read_page(page):
    """Address, telephone, mailbox and research hours from a facility page's «Hours and Address» block (its layout differs a little from page
    to page); a field the block does not show is absent."""
    t = text_of(page)
    split = r"\s+(?:Phone|Telephone|Toll[- ]?[Ff]ree|Fax|E-?mail|Email|Truck|Customer|Hours|Lost|See the)\b"
    block, a, found = t[:12000], "", False     # a page with no address block: only a telephone number or mailbox it states in so many words
    for m in re.finditer(r"\bAddress:?\s+(?=.{0,60}?\d)", t):
        cand = t[m.end():m.end() + 2500]
        head = re.split(split, cand)[0].strip()
        if re.search(r"\d", head) and len(head) < 160 and "Address" not in head:
            block, a, found = cand, head, True
            break
    out = {}
    if found:
        out["address"] = a
    m = re.search(r"(?:Phone|Telephone):\s*\(?(\d{3})\)?[-. ]\s*(\d{3})[-. ](\d{4})", block)
    if m:
        out["tel"] = f"+1 {m.group(1)} {m.group(2)} {m.group(3)}"
    m = re.search(r"E-?mail:\s*([A-Za-z0-9._-]+@nara\.gov)", block)
    if m:
        out["email"] = m.group(1)
    m = re.search(r"\b(?:Research Room )?Hours:?\s+(?!and\b)(.+)", block)
    if m and found:
        h = CUT.split(m.group(1))[0].strip()
        kept = ""
        for sentence in re.split(r"(?<=[.!?])\s+(?=[A-Z])", h):          # whole sentences only, up to 300 characters
            if len(kept) + len(sentence) + 1 > 300:
                break
            kept = f"{kept} {sentence}".strip()
        if re.search(r"\d", kept):
            out["hours"] = kept
    return out


def street_only(address):
    """«Leo J. Ryan Building, 1000 Commodore Drive, San Bruno, CA»: the building's name is dropped so the street can be found."""
    parts = [p.strip() for p in re.sub(r"\s+,", ",", address).split(",")]
    while len(parts) > 2 and not re.match(r"\d", parts[0]) and any(re.match(r"\d", p) for p in parts[1:-1]):
        parts.pop(0)
    return ", ".join(parts)


def geocode(address):
    q = urllib.parse.urlencode({"address": address, "benchmark": "Public_AR_Current", "format": "json"})
    with urllib.request.urlopen(urllib.request.Request(f"{GEO}?{q}", headers={"User-Agent": UA}), timeout=60) as fh:
        d = json.load(fh)
    m = d["result"]["addressMatches"]
    return (m[0]["coordinates"]["y"], m[0]["coordinates"]["x"]) if m else None


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as fh:
        return fh.read().decode("utf-8", errors="replace")


def row_from(fac, info, pos):
    if not pos:
        return None
    slug = urllib.parse.urlparse(fac["url"]).path.strip("/").replace("/", "-") or "dc"
    post = fac["address"] if re.match(r"\d", street_only(fac["address"])) or not info.get("address") else info["address"]     # no street on the list: the page's
    return core.make_row({"id": f"us-nara:{slug}", "kind": "archive", "name": fac["name"], "y": pos[0], "x": pos[1], "cc": "US", "ids": [f"us-nara:{slug}"],
                          "email": [info["email"]] if info.get("email") else [], "tel": [info["tel"]] if info.get("tel") else [], "web": [fac["url"]],
                          "post": post, "hours": info.get("hours", ""), "operator": "National Archives and Records Administration", "url": fac["url"]})


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest NARA's research facilities from archives.gov.")
    ap.add_argument("--from-folder", help="saved pages instead of asking")
    ap.add_argument("--save", help="keep the pages read (and the position lookups) in this folder, for --from-folder later")
    args = ap.parse_args(argv)
    rows = []
    try:
        if args.from_folder:
            listing = open(os.path.join(args.from_folder, "locations.html"), encoding="utf-8").read()
        else:
            listing = get(f"{BASE}/locations")
            if args.save:
                os.makedirs(args.save, exist_ok=True)
                open(os.path.join(args.save, "locations.html"), "w", encoding="utf-8").write(listing)
        facs = facilities(listing)
        if len(facs) < 10 and not args.from_folder:
            raise RuntimeError(f"only {len(facs)} research facilities on the locations page")
        geo = {}
        if args.from_folder and os.path.exists(os.path.join(args.from_folder, "geo.json")):
            geo = json.load(open(os.path.join(args.from_folder, "geo.json"), encoding="utf-8"))
        for fac in facs:
            slug = urllib.parse.urlparse(fac["url"]).path.strip("/").replace("/", "-") or "dc"
            if args.from_folder:
                page = open(os.path.join(args.from_folder, slug + ".html"), encoding="utf-8").read()
            else:
                time.sleep(10)                                  # archives.gov: Crawl-delay 10
                page = get(fac["url"])
                if args.save:
                    open(os.path.join(args.save, slug + ".html"), "w", encoding="utf-8").write(page)
            info = read_page(page)
            pos = None
            for addr in dict.fromkeys(a for a in (street_only(fac["address"]), info.get("address")) if a):     # the list's street address, then the page's own
                if addr not in geo:
                    time.sleep(2)
                    geo[addr] = geocode(addr)
                pos = geo.get(addr)
                if pos:
                    break
            row = row_from(fac, info, pos)
            if row:
                rows.append(row)
            print(f"  {fac['name']}: {sorted(info)}{'' if row else ' (no position, not stored)'}", flush=True)
    except Exception as e:
        sys.exit(f"US NARA not harvested ({e}); nothing written")
    if len(rows) < 8 and not args.from_folder:
        sys.exit(f"US NARA: only {len(rows)} rows, nothing is written")
    if not rows:
        sys.exit("US NARA: no rows, nothing is written")
    if args.save:
        json.dump(geo, open(os.path.join(args.save, "geo.json"), "w", encoding="utf-8"))
    path = core.write_source("us-nara", "US", rows, time.strftime("%Y-%m-%d"))
    print(core.read_file(path)["counts"], sum("hours" in r for r in rows), "with hours")


if __name__ == "__main__":
    main()
