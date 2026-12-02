#!/usr/bin/env python3
"""The volumes themselves — the level below «a collection covers this place».

WHAT THIS MAP HAS SAID UNTIL NOW is «Croatia, Church Books, 1516–1994 covers
Gračišće», which is true, useful, and still one step short of the thing a
researcher needs: WHICH BOOK, FOR WHICH YEARS, AND WHERE IS IT. The Defranceski
archive answers that for Croatia — «Births (Rođeni) 1798–1858», with a link —
and this atlas did not.

SUPERSEDED IN PART — SEE scripts/harvest-fs-waypoints.py. What follows was
half right and the wrong half mattered. The CATALOGUE is indeed gated. But
api.familysearch.org/platform/records/collections/<id>/waypoints answers 200
to an ordinary identified request, with no token and no browser, and walks
down to the individual book. I recorded the door as shut having tried only
one of them — the same mistake as declaring Scotland's parishes closed when
data.gov.uk had had them all along. This script still does its job: it
imports the Croatian walk that was already done, at a depth and quality the
API does not match, including confession and film numbers.

THE CATALOGUE CANNOT BE HARVESTED FROM HERE, AND THAT MUCH IS NOT EFFORT.
FamilySearch's catalogue and waypoint tree are behind a security service; every
path answers 404 or a challenge to anything that is not a signed-in browser.
The Defranceski archive's own ingest script says so in its header: «the harvest
itself is done in the browser, because FamilySearch's security service blocks
the in-app browser's egress IP and only David's own Chrome gets through».

So this imports the walk that has already been done — 1,339 Croatian parishes
and their books — rather than pretending to repeat it. Croatia becomes the
worked example at volume depth, and the shape it proves is the shape every
other country's walk would land in.

    python3 scripts/import-fs-catalogue.py

WHAT COMES ACROSS: the volume title, the years it covers, the record kinds it
names, and the waypoint that opens the images. WHAT DOES NOT: people, progress,
or anything about who has read what. That is the family archive's business.
"""
import json, os, re, sys, unicodedata, collections

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(_ROOT)
sys.path.insert(0, os.path.join(_ROOT, "scripts"))
import district_names as dn
import fs_book_places  # data/fs-book-places.json: books their own pages put elsewhere
SRC = os.path.join(os.path.dirname(_ROOT), "Defranceski Family",
                   "data", "fs-catalogue.json")

CONF = {"rc": "Roman Catholic", "orth": "Orthodox", "gc": "Greek Catholic",
        "jew": "Jewish", "mil": "Military", "ref": "Reformed",
        "civil": "Civil", "ev": "Evangelical"}

# CONFESSIONS THE WALK GOT WRONG, BY WAYPOINT. The walk filed 9R2S-7M3 under
# «Bribir (Šibenik)» in its Roman Catholic layer; opened, it is the Orthodox
# parish of Bribir near Skradin (Arhiv Hrvatske, roll 14, Orthodox priests,
# Comune di Scardona). The place is fixed by giving data/places.json's
# bribir-skradin the alias «Bribir (Šibenik)», so the exact name matches before
# the bracket is stripped; the confession cannot be fixed that way.
CONF_FIX = {"9R2S-7M3": "Orthodox"}

# A volume title is a run of «Event (Hrvatski) years» clauses, so one book can
# be births AND marriages AND deaths, and its true span is the whole run.
EVENT = re.compile(r"(Births|Baptisms|Marriages|Deaths|Church Census|Confirmations|Index)"
                   r"\s*\([^)]*\)")
# «Baptisms (Krsteni)» IS FILED UNDER BIRTHS, as the rest of the atlas files it.
# While the word was not read, a baptism book showed under «Other», or only
# under the marriages and deaths bound with it. The title still says Baptisms.
KIND_OF_WORD = {"Baptisms": "Births"}
# EVERY YEAR THE TITLE PRINTS COUNTS, WHATEVER WORD COMES BEFORE IT. Years were
# once read only after the words above, so «Baptisms» years were dropped:
# Županja 9R23-BZH showed 1717-1880 on a title that runs to 1913. A year cut
# short in print («1858-91») is not completed.
YEAR = re.compile(r"\b(1[5-9]\d\d|20[0-2]\d)\b")


def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower().strip()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", fold(s)).strip("-")[:60]


def parse(title):
    kinds = [KIND_OF_WORD.get(m.group(1), m.group(1)) for m in EVENT.finditer(title or "")]
    years = [int(y) for y in YEAR.findall(title or "")]
    return sorted(set(kinds)), (min(years), max(years)) if years else (None, None)


def main():
    if not os.path.exists(SRC):
        sys.exit(f"the Croatian catalogue walk is not here: {SRC}\n"
                 "This is a HAND-RUN snapshot importer and must never be wired "
                 "into npm run build.")
    cat = json.load(open(SRC, encoding="utf-8"))
    parishes, books = cat["p"], cat["b"]

    doc = json.load(open("data/places.json"))
    hr = [p for p in doc["places"] if p.get("country") == "HR"]
    by_fold = collections.defaultdict(list)
    # EVERY PLACE'S OWN NAME BEFORE ANY PLACE'S OTHER NAME. In one pass the
    # first row in the file won, so «Drniš» went to Baljke (Drniš), which lists
    # «Drnis» among its other names, and «Sesvete» to Požeške Sesvete: 39 books
    # on a second place beside the harvest's correct one.
    for p in hr:
        by_fold[fold(p["name"])].append(p)
    for p in hr:
        for n in p.get("names", []):
            by_fold[fold(n.get("n", ""))].append(p)

    districts = dn.Districts(doc["places"])
    refused = []  # a bare name found only far from the district in the bracket
    pins, drawn = fs_book_places.load(), {p["id"] for p in doc["places"]}
    # PARISHES WHOSE ROW IS SAID OUTRIGHT, by FamilySearch's parish number (data/parish-places.json). A town's
    # parish filed «Zagreb» matches the county's marker of that name as readily as the town's own row.
    homes = json.load(open("data/parish-places.json", encoding="utf-8"))["parishes"]
    byid = {p["id"]: p for p in hr}
    out, matched, unmatched, vols = {}, 0, [], 0
    loose = []  # bracket stripped, bare name taken: a place of that NAME, not necessarily THE place
    for layer, parish, way in parishes:
        rows = books.get(f"{layer}|{parish}") or []
        if not rows:
            continue
        # «Albanasi (Zadar)» — the bracket disambiguates, and the shelf knows
        # the bare name. Try both, widest first.
        bare = re.sub(r"\s*\([^)]*\)\s*$", "", parish).strip()
        number = way.partition(":")[2].split(",")[1:2]
        hit = byid.get(homes.get(number[0], {}).get("place")) if number else None
        for cand in () if hit else (parish, bare):
            for p in by_fold.get(fold(cand), []):
                # The bare name is any place so called. Where the district is a
                # place, one far from it is a namesake, not this parish.
                if cand != parish:
                    d = districts.distance(parish, "HR", p["lat"], p["lon"])
                    if d is not None and d > dn.LIMIT_KM:
                        refused.append((parish, p["id"], round(d)))
                        continue
                hit = p
                break
            if hit:
                if cand is bare and bare != parish:
                    loose.append((parish, hit["id"], (hit.get("admin") or {}).get("adm1")))
                break
        if not hit:
            unmatched.append(parish)
            continue
        matched += 1
        for row in rows:
            title = row[0] if len(row) > 0 else ""
            wp = row[1] if len(row) > 1 else ""
            film = row[2] if len(row) > 2 else ""
            ark = row[3] if len(row) > 3 else ""
            kinds, (a, b) = parse(title)
            rec = {"t": title, "conf": CONF_FIX.get(wp) or CONF.get(layer, layer)}
            if kinds:
                rec["kinds"] = kinds
            if a:
                rec["from"], rec["to"] = a, b
            if wp:
                rec["waypoint"] = wp
                # THE LINK THAT OPENS THE BOOK IS THE FIRST IMAGE'S ARK WITH THE WAYPOINT AS wc=, NOT THE WAYPOINT AS AN ARK.
                # This used to write /ark:/61903/3:1:<waypoint> (9RK1-T3F). A waypoint is a catalogue id, not an image, so
                # FamilySearch opened an empty viewer ("Film #", a grey page) for every one of 4,903 links. David, 22 Nov 2026:
                # «all your links to familysearch going nowhere». Opened in a signed-in browser: .../3:1:3QSQ-G99C-PV4W?wc=9RK1-T3F
                # lands on Senj Births 1734-1755, image 1 of 115. With no image ark the link is left out, never invented.
                if ark:
                    rec["url"] = "https://www.familysearch.org/ark:/61903/" + ark + "?wc=" + wp.split(":")[0]
            if film:
                rec["film"] = film
            if ark:
                rec["ark"] = "https://www.familysearch.org/ark:/61903/" + ark
            # The parish name found a place; a pinned book overrides it.
            out.setdefault(fs_book_places.place_for(pins, wp, hit["id"], drawn), []).append(rec)
            vols += 1

    path = "data/fs-volumes.json"
    json.dump({
        "source": "FamilySearch catalogue walk of the Croatian church-book "
                  "collection, harvested in a browser by the Defranceski archive "
                  "and imported here as a snapshot",
        "why": ("FamilySearch's catalogue cannot be read by a script — every path "
                "answers 404 or a challenge to anything that is not a signed-in "
                "browser. This is the walk that was already done, not a repeat of "
                "it. Every other country needs the same walk, in a browser, and "
                "scripts/ingest-fs-catalogue.py in the Defranceski archive is the "
                "extractor that does it."),
        "note": ("Volume-level detail: which book, for which years, and the link "
                 "that opens its images. UNCHECKED — these are the catalogue's own "
                 "titles and nobody here has opened a single one."),
        "counts": {"places": len(out), "volumes": vols,
                   "parishesWalked": len(parishes),
                   "parishesUnmatched": len(unmatched)},
        "unmatched": sorted(set(unmatched))[:60],
        "byPlace": out,
    }, open(path, "w"), ensure_ascii=False, separators=(",", ":"))

    print(f"{vols:,} volumes across {len(out):,} places -> {path}")
    print(f"  {matched:,} of {len(parishes):,} walked parishes matched a place on "
          f"this shelf; {len(unmatched)} did not")
    if unmatched:
        print("  " + ", ".join(sorted(set(unmatched))[:8]) + " …")
    if refused:
        print(f"  {len(set(refused))} bare-name matches refused, too far from the district in the bracket:")
        for parish, pid, d in sorted(set(refused)):
            print(f"    {parish}  -x->  {pid} ({d} km)")
    if loose:
        # «Bribir (Šibenik)» went onto Bribir in Vinodol this way, and five more
        # parishes onto a same-named place in another county. A bracket that
        # names a town is a different place unless the town is the same one
        # (Osijek (Tvrđa) is Osijek). Give the right place the full name, or an
        # alias of it, in data/places.json; the full name matches first.
        print(f"  {len(set(loose))} parishes took the place of their bare name, bracket ignored — check each:")
        for parish, pid, adm in sorted(set(loose)):
            print(f"    {parish}  ->  {pid} ({adm})")


if __name__ == "__main__":
    main()
