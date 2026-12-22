#!/usr/bin/env python3
"""Write what the site serves, out of what the repository holds.

    data/places.json      ->  site/public/index.json     one thin row per place
                              site/public/p/<id>.json    everything about one place
    data/regions.json     ->  site/public/regions.json
    data/providers.json   ->  site/public/providers.json

THE SPLIT IS THE POINT. The family archive this grew out of serves 1,369 places
in a single 2.5 MB file, which is fine for one family's ground and impossible
for the world. Here the map fetches an index that carries only what a marker
needs to be DRAWN and FOUND, and the panel fetches one small file when somebody
actually clicks. Worldwide, the index grows linearly and the panel never does.
"""
import collections, datetime, glob, hashlib, json, math, os, re, shutil, sys, unicodedata
import record_kinds  # one classifier, shared with the other scripts
import dazd_places  # the Zadar archive's register books, joined to places
import fs_book_places  # which place a book belongs on, where its pages settled it
import volume_merge  # one book, one row, across the two FamilySearch walks
import source_coverage  # sources that cover ONE place or district, not a country
import held_by  # which office holds the records for a place (data/jurisdictions: HR, SI)
import place_layers  # places drawn from an official list (Norway's municipalities, from Wikidata)
KIND_BIT = record_kinds.BIT

import os as _os
_ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
_os.chdir(_ROOT)
from geo import in_ring_latlon, region_for
import time
import gazetteer as _gazetteer
THIS_YEAR = time.gmtime().tm_year   # a volume cannot end after today

TODAY = datetime.date.today().isoformat()

# WHEN EACH PLACE LAST CHANGED, remembered across builds.
#
# It is committed on purpose. The point of the file is that it remembers, and
# a CI run regenerating it from nothing would stamp today onto all 21,473
# places every time and turn a useful line into a lie that renews itself.
#
# `since` is the honest caveat: on the first run every place reads first ==
# last == today, which means "this is when we started watching", not "this
# changed today". The page has to say which, and does.
HISTORY = "data/_place-history.json"


def _load_history():
    try:
        with open(HISTORY, encoding="utf-8") as fh:
            h = json.load(fh)
        h.setdefault("places", {})
        h.setdefault("since", TODAY)
        return h
    except (FileNotFoundError, ValueError):
        return {"note": "When each place last changed, by a fingerprint of what "
                        "a reader would notice — its collections, volumes, names, "
                        "parishes and burials. Not the build date: that moves "
                        "whenever anything anywhere moves. `since` is the day "
                        "tracking began, and until a place has changed once, "
                        "first == last == since means «not seen to change», not "
                        "«changed today».",
                "since": TODAY, "places": {}}

OUT = "site/public"

# WHICH SHARDS ARE NOT THREE CHARACTERS, WRITTEN DOWN WHERE THE CLIENT CAN
# READ IT. Filled by `write_shards` and dumped to public/shards.json at the
# end of main(). See that function for why the decision is published rather
# than re-derived on both sides.
SHARDS = {}

# Most-open-wins. A place with one free volume and fifty on paper is a place
# where you CAN see something tonight, and the panel tells the rest of the
# truth. The opposite rule would paint the map the colour of its worst news.
# `unsurveyed` is not an access class at all — it is the absence of one. It
# exists because a place with no volumes and a place whose volumes are all on
# paper were the same colourless dot, and those are completely different
# facts: one says «go to the building», the other says «nobody has looked».
# IT RANKS ABOVE `onsite`, NOT LAST (David, 12 November: «rank unsurveyed above
# onsite»). `onsite` is a known, bad answer: somebody has to go. `unsurveyed`
# is an unknown one, and since the Pazin register import it also covers 963
# registers the archive says are digitised, whose route to the scans nobody has
# walked yet. A place holding both must not be painted «go to the building».
# It is still below every class that was actually surveyed. A place with NO
# collection at all gets `unsurveyed` by default, which is unchanged.
RANK = ["free", "account", "index", "mixed", "paid", "catalogue", "unsurveyed", "onsite"]

# NFKD strips the accents off č ć š ž but not off đ, which is its own letter
# rather than a d with a mark. Croatian place names are full of it.
XLAT = str.maketrans({"đ": "d", "Đ": "D", "ł": "l", "Ł": "L", "ø": "o", "Ø": "O",
                      "ß": "ss", "æ": "ae", "œ": "oe", "ı": "i"})


def _fs_image_url(col, wp):
    """The browse-images link for a waypoint, in the form the site accepts."""
    if not (col and wp):
        return None
    return ("https://www.familysearch.org/search/image/index?owc="
            "https://www.familysearch.org/service/cds/recapi/collections/"
            f"{col}/waypoints/{wp}")


def marked_waypoints(path="record-atlas-research-import.json"):
    """The FamilySearch books the family research sessions have marked, by waypoint."""
    try:
        with open(path, encoding="utf-8") as fh:
            marks = json.load(fh).get("marks") or {}
    except (FileNotFoundError, ValueError):
        return set()
    return {k.split(":", 1)[1].split(":")[0] for k in marks if k.startswith("volume:")}


def cap_volumes(vols, cap, marked):
    """(the books for the place file, and the link of each book left out that a family session has marked).

    The file carries the oldest `cap` books, and every later one from the browser walk (a row with a film number). Those are few, and cut
    they were on no page of the atlas at all: Zadar's 1871 church census, 26 of Pag's books. The harvest's millions of rows stay capped.

    My research links a book's title to its own FamilySearch viewer, looked up by waypoint in the place file, so a marked book left out
    would fall back to the town page; its waypoint and address (never the whole row) travel too."""
    if len(vols) <= cap:
        return vols, []
    ordered = sorted(vols, key=lambda r: (r.get("from") or 9999))
    later = ordered[cap:]
    more = [{"waypoint": r["waypoint"], "url": r["url"]} for r in later
            if not r.get("film") and r.get("url") and str(r.get("waypoint") or "").split(":")[0] in marked]
    return ordered[:cap] + [r for r in later if r.get("film")], more


def gazetteer_aka(wanted, gaz_rows, most=12):
    """{place id: [other names]} for places drawn from the gazetteer, read from the gazetteer's own row for the same name in the same country
    within 0.05 degrees (about 5 km), so a homonym elsewhere lends nothing. A name that is the place's own name once folded is not another name."""
    need = {}
    for p in wanted:
        if p.get("country") and p.get("lat") is not None:
            need.setdefault((fold(p["name"]), p["country"]), []).append(p)
    out = {}
    for r in gaz_rows:
        ps = need.get((fold(r.get("n") or ""), r.get("k")))
        if not ps or not r.get("a"):
            continue
        for p in ps:
            if abs(p["lat"] - r["y"]) < 0.05 and abs(p["lon"] - r["x"]) < 0.05:
                own = {fold(p["name"])}
                names = [a for a in r["a"] if fold(a) not in own and not own.add(fold(a))]
                if names:
                    out[p["id"]] = names[:most]
    return out


# THE WHOLE LIST OF A PLACE'S BOOKS, FOR THE PLACES WHERE IT IS SMALL ENOUGH TO PUBLISH (Brett Farley, 2 Dec 2026, from running his own tree
# against the data files: «p/<id>.json lists only 60 volumes even when volumesTotal is higher: Cape Town has 1,547 and Cambridgeshire 166. In
# Cambridgeshire the volumes are named after parishes, so I couldn't tell whether Soham was among them.»). The place file stays capped, for the
# reason written beside the cap: a click must not download 3 MB. The rest goes in a second, lean file that is fetched only by someone who asks
# for it, one short row a book. Above the limit (Brooklyn has 103,000, Palermo 26,000) the total is still stated and the list is not published:
# there a person needs a search, not a file.
PAGED_MAX = 2000


def paged_rows(vols):
    """Every book of a place as short rows [title, from, to, waypoint, collection] (or [.., url] for a book that is not a FamilySearch book
    with a collection), oldest first and then by title. The address of a FamilySearch book is rebuilt from the collection and the waypoint,
    exactly as the place file builds it, so no row carries a 150-byte prefix."""
    out = []
    for r in sorted(vols, key=lambda r: (r.get("from") or 9999, str(r.get("t") or "").lower())):
        url, wp = r.get("url"), r.get("waypoint")
        m = re.search(r"/collections/(\d+)/waypoints/", url or "")
        row = [r.get("t"), r.get("from"), r.get("to"), wp]
        if m and wp and _fs_image_url(m.group(1), wp) == url:
            row.append(m.group(1))
        elif url:
            row.append(None)
            row.append(url)
        out.append(row)
    return out


def fold(s):
    s = (s or "").translate(XLAT)
    s = unicodedata.normalize("NFKD", s)
    return "".join(c for c in s if not unicodedata.combining(c)).lower()


def shard_key(form):
    """The first three alphanumerics ANYWHERE in the string.

    THE BUILD AND THE CLIENT DISAGREED AND THE CLIENT WAS RIGHT. This used to
    be `"".join(c for c in form[:3] if c.isalnum())` — take three characters,
    then throw away the ones that are not letters. For «d'arcy» that is «d'a»
    and then «da», which is two characters, which is too short to be a shard,
    so nothing was written. The client meanwhile scans the whole string for its
    first three alphanumerics, gets «dar», and fetches a file the build never
    made.

    10,962 surnames were unfindable by their own spelling because of it —
    every name with a separator near the front: O'Brien, D'Angelo, Ah-Sing,
    Le Roy, de Witt. Some were rescued by a variant that happened to shard
    correctly, which is why it looked like it worked.

    AND ASCII, BECAUSE THE CLIENT IS ASCII. `isalnum()` is true of Cyrillic,
    so once the gazetteer started keeping «Тверь» alongside «Tver» this began
    writing shards called «тве.json» — and SmartFind.astro builds its key with
    /[a-z0-9]/, so it can never ask for one. That is thousands of files nobody
    will ever fetch, which is the same build-disagrees-with-client fault as
    above, only wasting bytes instead of losing names.

    AND THE ASCII RESTRICTION IS GONE AGAIN, DELIBERATELY. It was right while
    SmartFind.astro built its key with /[a-z0-9]/ and could never ask for
    «тве.json». Row 83 measured what widening both sides costs — +7,174 files
    and +34.8 MB on a 9,625 MB build — and the client now folds and keys with
    a Unicode letter-or-number class, so the two agree again and 103,255 volumes' worth of Russian,
    Belarusian and Moldovan place names became reachable by the names the
    documents actually use.
    """
    return run_key(form, 3)


def run_key(form, n=3):
    """The first n alphanumerics anywhere in the string, or "" if there are
    fewer than n of them.

    `shard_key` is this at n=3 and is what every shard directory is keyed by.
    Longer n is how a shard that one common prefix has made enormous gets
    split — see `write_shards`.
    """
    k = ""
    for ch in form:
        if ch.isalnum():
            k += ch
            if len(k) == n:
                break
    return k if len(k) == n else ""


def write_shards(path, pairs, byword=False, limit=512 * 1024, maxdepth=12):
    """Write a shard directory, splitting the few that one common prefix has
    made too big to be a search-as-you-type.

    THE MEASUREMENT THAT STARTED THIS. 21 gazetteer shards and 37 surname
    shards were over a megabyte. Typing three letters of «San Giovanni»
    fetched g/san.json at 5.9 MB; «cha» fetched s/cha.json at 3.4. Italy is
    46.4% of this corpus, so that is the hot path and not an edge case.

    ONE RULE, PUBLISHED, NOT TWO RULES THAT HAVE TO AGREE. The Belgian shards
    below considered a four-character key and refused it, correctly: «it puts
    a second sharding rule in the codebase that the client must match exactly,
    which is a bug this project has already had once between build and
    client». That objection is answered rather than overruled. The build
    decides per shard, by measuring, and writes the decision to
    public/shards.json; the client reads the decision instead of re-deriving
    it. A shard that is not listed is three characters, exactly as before.

    NOTHING IS EVER DROPPED BY A SPLIT, AND THE FIRST VERSION OF THIS DROPPED
    THINGS. A record reaches a child through a form long enough to have a
    fourth character, so the form that IS the prefix — the surname «Mer», the
    word «san» — has no child to go to. The first draft let those fall out
    when the loss was under two per cent, and a unit test showed what that
    means: the name «Char» stops being findable by typing C-H-A-R. That is
    the d'arcy bug this file's shard_key docstring is about, where 10,962
    surnames were unfindable by their own spelling. So a split writes the
    prefix's own file too, holding the records whose spelling ends there, and
    the client asks for it only when the query ends there.

    AND THAT LEFTOVER IS ALLOWED TO BE BIG, which the second version refused
    and was wrong to. `san` is the case: 48,024 of its 80,423 rows are there
    because some spelling contains the WORD «san», so splitting leaves 3.5 MB
    sitting at the three-character address. Refusing to split on that ground
    left «Sanremo» and «Santiago» — one word, no other word to key on —
    reachable only through the whole 6 MB. Splitting anyway costs nothing: the
    leftover is fetched by a query of exactly «san» and by nothing else, while
    «sanr» and «sant» became small files. A reader who types three letters
    common to eighty thousand places is the one reader who cannot be given a
    small answer, and is not the reader this is for.

    `byword` SAYS WHICH CORPUS THIS IS, because the two differ in a way the
    client cannot guess. The gazetteer's forms are single words — a place is
    indexed under every word of every spelling it has — so a client should key
    on one word, and «San Giovanni» can ask for `gio` instead of `san`. A
    surname's form is the whole name, spaces and all, and build.py keys «Le
    Roy» as `ler` straight across the space; a client that keyed on «le» there
    would come up two characters short and ask for nothing. Published rather
    than inferred, for the same reason as everything else here.

    Returns (bytes written, deepened keys, keys whose file is over `limit`).
    """
    tree = {}
    for form, rec in pairs:
        k = run_key(form, 3)
        if k:
            tree.setdefault(k, []).append((form, rec))

    deep, fat, total = [], [], 0

    def rows_of(bucket):
        """One row per record, in the order first seen — which for the
        gazetteer is population order, so the head of an oversized leftover is
        still the places most people mean. A record reaches a shard through
        several of its own spellings (Wrocław has seventy-five) and must be
        written once."""
        seen, rows = set(), []
        for _f, rec in bucket:
            i = id(rec)
            if i in seen:
                continue
            seen.add(i)
            rows.append(rec)
        return rows

    def blob_of(rows):
        return json.dumps(rows, ensure_ascii=False, separators=(",", ":"))

    def put(key, rows):
        """Write one shard, and record it as fat if it is over budget.

        FAT MEANS «THIS FILE IS BIG», WHATEVER MADE IT BIG, and the first
        version meant «this prefix could not be split», which turned out to be
        a different and less useful thing. `colonia` is split and still 1.9 MB,
        because the word «colonia» is in thousands of Latin American place
        names and they all land in the leftover. Keying «colonia nueva» on the
        longest word then picked the 1.9 MB file over `nuev`, which is small.
        Measuring the file and saying so lets the client prefer a word that
        leads somewhere smaller — any word will do, because the gazetteer
        indexes a place under every word it has."""
        nonlocal total
        blob = blob_of(rows)
        n = len(blob.encode())
        total += n
        if n > limit:
            fat.append(key)
        with open(os.path.join(path, key + ".json"), "w") as fh:
            fh.write(blob)

    def emit(key, bucket, depth):
        rows = rows_of(bucket)
        blob = blob_of(rows)
        if len(blob.encode()) > limit and depth < maxdepth:
            kids, term = {}, []
            for f, rec in bucket:
                kk = run_key(f, depth + 1)
                if kk:
                    kids.setdefault(kk, []).append((f, rec))
                else:
                    term.append((f, rec))
            if kids:
                deep.append(key)
                # The query that ends here still has an address to ask for,
                # even when nothing is left to put in it: an empty file
                # answers in a few bytes where a 404 is a wasted round trip
                # and a line in everybody's console.
                put(key, rows_of(term))
                for kk, kb in sorted(kids.items()):
                    emit(kk, kb, depth + 1)
                return
        put(key, rows)

    for k, b in sorted(tree.items()):
        emit(k, b, 3)
    return total, sorted(deep), sorted(fat)


def main():
    places = json.load(open("data/places.json"))["places"]

    # PLACES THE VOLUMES BROUGHT WITH THEM. The matcher finds books for
    # settlements this atlas has never drawn — Douglas and Onchan on the Isle
    # of Man, Porto-Novo in Benin — and resolves them against the gazetteer,
    # which knows their coordinates. Those were written to
    # data/fs-volumes-promote.json and then read by nothing at all, so
    # seventeen places with real books existed only in a file. A dot the
    # reader cannot see is not a finding.
    #
    # They are marked `from: "gazetteer"` so nothing later mistakes them for
    # places somebody checked: they are here because a book pointed at them.
    _known = {p["id"] for p in places}
    try:
        _promoted = json.load(open("data/fs-volumes-promote.json"))["places"]
    except FileNotFoundError:
        _promoted = []
    # Antenati names comuni this shelf has not drawn; ISTAT knows where they
    # are. Same rule as the gazetteer promotions — on the map because a
    # register points at them, and labelled as such.
    try:
        _promoted += json.load(open("data/antenati-volumes.json"))["promote"]
    except FileNotFoundError:
        pass
    # Coverage claims may carry the places they name with coordinates (Greenland's parishes: the Atlas surveyed none).
    for _cf in sorted(glob.glob("data/coverage-claims*.json")):
        try:
            _promoted += json.load(open(_cf, encoding="utf-8")).get("promote", [])
        except (FileNotFoundError, ValueError):
            pass
    # A coverage row (data/source-coverage.json) may ask for a town it names to be drawn: the same promotion, from the same gazetteer.
    _gz_cache = None
    _cov_early = source_coverage.load()
    if any(_r.get("promote") for _r in _cov_early):
        _gz_cache = _gazetteer.places()
        _promoted = _promoted + source_coverage.promotions(_cov_early, _gz_cache)
    # PLACES FROM AN OFFICIAL LIST (data/place-layers/*.json): Norway's current and former municipalities, from Wikidata, so that a tree's Sandar
    # or Vestre Moland has a place to attach sources to. A row the atlas already draws under the same name within 8 km is skipped.
    _layer_dup = 0
    for _lname, _ldoc in place_layers.layers():
        _lnew, _ld = place_layers.merge(places, _ldoc["places"])
        places.extend(_lnew)
        _known.update(p["id"] for p in _lnew)
        _layer_dup += _ld
        print(f"place layer {_lname}: {len(_lnew):,} places drawn, {_ld:,} already drawn")
    _added = 0
    for _pl in _promoted:
        if _pl["id"] in _known or _pl.get("lat") is None:
            continue
        places.append({"id": _pl["id"], "name": _pl["name"],
                       "lat": _pl["lat"], "lon": _pl["lon"],
                       "country": _pl["country"], "names": [],
                       "collections": [], "via": "gazetteer"})
        _known.add(_pl["id"])
        _added += 1
    if _added:
        print(f"promoted        {_added} places drawn because a book pointed "
              f"at them, coordinates from the gazetteer")

    # ---- which region a place stands in, decided HERE and not remembered -----
    # This used to be written into data/places.json by whichever importer drew
    # the place, which meant a region could only ever catch the ground that was
    # imported after it. Eleven regions were authored this afternoon — Ireland,
    # Scotland, Alsace-Lorraine, Silesia, the Baltic governorates, Congress
    # Poland, Carniola, Bosnia, Vojvodina, Quebec, Acadia — and every one of
    # them came up empty, because all 4,106 places already existed. The stored
    # field was not wrong; it was stale, which on a map that adds regions is
    # the same thing.
    #
    # The rings are the only source of truth about what is inside them, so the
    # question is asked of the rings, on every build. 4,106 places against 33
    # rings is a few hundred thousand point-in-polygon tests and costs under a
    # second.
    _regions = json.load(open("data/regions.json"))["regions"]
    _moved = 0
    for _p in places:
        _was = _p.get("region")
        _now = region_for(_regions, _p["lat"], _p["lon"], _p.get("country"))
        if _now:
            _p["region"] = _now
        elif _was:
            _p.pop("region")
        if _now != _was:
            _moved += 1
    print(f"{sum(1 for p in places if p.get('region'))} of {len(places)} places "
          f"stand inside a record region ({_moved} changed hands this build)")

    # ---- FamilySearch collections, attached by how specifically they reach ---
    # A collection is a COVERAGE CLAIM over an area, not a volume standing in a
    # town: «Italy, Napoli, Civil Registration, 1809-1936» reaches Arienzo, and
    # so does «Italy, Births and Baptisms», and those are not the same news. So
    # every attachment carries a rank, and the page says which kind it is.
    try:
        FS = json.load(open("data/collections.json"))["collections"]
    except FileNotFoundError:
        FS = []
    # ---- AND THE CLAIMS THAT ARE NOT FAMILYSEARCH'S -----------------------
    # data/collections.json is one harvest from one catalogue, and its header
    # says so. Until today it was also the ONLY source of coverage claims on
    # this map, which is why the colour legend had two colours: a claim is
    # what lets a surveyed provider colour ground, and 555 of 559 providers
    # had never made one. Other holders' claims go in their own file, keeping
    # each harvest honest about where it came from.
    # ONE FILE PER HOLDER, loaded by glob. The first of these was Ireland's
    # and the file was named for the idea rather than the source; the second
    # was Dutch, and a single file holding both would have had to pick one
    # `source` and one `licence` for two holders who do not share either.
    # The licence gate in check-data.py reads them per file, which is the
    # behaviour worth keeping: Ireland states no terms, Open Archieven asks
    # that the holding archive be named, and neither sentence is true of both.
    for _cf in sorted(glob.glob("data/coverage-claims*.json")):
        try:
            _cc = json.load(open(_cf, encoding="utf-8"))
        except (FileNotFoundError, ValueError) as _e:
            print(f"  {_cf}: not read ({_e.__class__.__name__}) — skipped")
            continue
        _rows = _cc.get("collections")
        if not _rows:
            print(f"  {_cf}: no collections in it — skipped")
            continue
        FS = FS + _rows
        # NOT `_cc["counts"]["records"]`. A holder that publishes no record
        # counts has no business being dropped for it, and the first version
        # of this read that key directly: Rigsarkivet carries parish names and
        # no counts, so the line raised a KeyError AFTER the claims were
        # already in FS, and the log said «not usable — skipped» about 139
        # claims the build was using. A report that contradicts the build is
        # worse than no report.
        _n = (_cc.get("counts") or {}).get("records")
        print(f"coverage-claims   {len(_rows):>4} claims, "
              + (f"{_n:>12,} records  " if isinstance(_n, int) and _n
                 else f"{'no counts given':>12}  ")
              + f"{(_cc.get('source') or _cf)[:46]}")
    # WHAT KIND OF RECORD EACH ONE IS. David asked for a church-records
    # filter — "many people really want to look at church records, do we know
    # which are which" — and nothing here knew. The only structured thing a
    # collection carries is its title, so the kind is read out of that, once,
    # here, by the shared classifier every other consumer uses too. About one
    # in six matches nothing and stays unclassified rather than being guessed.
    # NOT `kinds` — THAT NAME IS TAKEN. A volume already carries kinds as
    # single letters for the EVENTS it records: b, d, m, i for births,
    # deaths, marriages and index. This is a different axis entirely — what
    # sort of register the collection is — so it gets its own name rather
    # than quietly shadowing a field 8,557 rows already use.
    for c in FS:
        c["rkinds"] = record_kinds.kinds_of(c["title"])
    fs_by_cc = {}
    for c in FS:
        for cc in c["countries"]:
            fs_by_cc.setdefault(cc, []).append(c)

    def km(a, b, c, d):
        from math import radians, sin, cos, asin, sqrt
        a, b, c, d = map(radians, (a, b, c, d))
        return 12742 * asin(sqrt(sin((c - a) / 2) ** 2
                                 + cos(a) * cos(c) * sin((d - b) / 2) ** 2))

    # ---- the parishes round a place ---------------------------------------
    # A church is a parish and a parish is where a register is kept, so the
    # nearest ones are a real answer rather than decoration: the register of a
    # hamlet with no church of its own is kept at the church it walked to.
    # Only the mapped regions have churches harvested, so only places inside
    # one get this — which the page has to say, or a blank reads as «none».
    try:
        CHURCH = json.load(open("data/churches-wikidata.json"))["features"]
    except FileNotFoundError:
        CHURCH = []
    ch_by_region = {}
    for c in CHURCH:
        ch_by_region.setdefault(c["r"], []).append(c)
    # Ground that used to be drawn inside `kvarner` was harvested under that name.
    # A place now in one of these regions still reads those rows: a parish does
    # not stop being nearby because a ring was redrawn between it and the place.
    ALSO_NEAR = {"gorski-kotar": ("kvarner",), "senj-vinodol-coast": ("kvarner",),
                 "vojna-krajina": ("kvarner",)}

    def regions_near(place):
        own = place.get("region") or ""
        return (own,) + ALSO_NEAR.get(own, ())

    def parishes(place, within=15.0, most=6):
        """The nearest parishes, with the distance shown rather than hidden.

        A six-kilometre cut-off returned nothing for Gračišće, and the reason
        was not that there is no church there — there is, and it is the parish
        the registers were kept in. It is not on Wikidata. Central Istria has
        105 churches on Wikidata and England has 34,612, and a fixed radius
        reads that difference as «no parishes here».

        So: the nearest few, out to fifteen kilometres, each carrying how far
        it is. Eight kilometres to Pazin is a useful fact about Gračišće —
        that is where its registers went — and a reader can weigh it. Silence
        cannot be weighed."""
        near = []
        for c in [c for r in regions_near(place) for c in ch_by_region.get(r, [])]:
            if abs(c["y"] - place["lat"]) > 0.2 or abs(c["x"] - place["lon"]) > 0.28:
                continue                      # cheap box before the real sum
            d = km(place["lat"], place["lon"], c["y"], c["x"])
            if d <= within:
                # WITH COORDINATES, BECAUSE THE PANEL NUMBERS THEM AND THE MAP
                # PINS THEM. David: «why dont i see any eg number 1 to 10 on our
                # map?» Because a parish row carried a name, a Wikidata id and a
                # distance and no position at all — and checkRow only pins a row
                # when `num != null && y != null && x != null`, so every parish
                # and every burial ground failed that test silently. The panel
                # counted 1 to 25 and the map drew 15 to 23. A number in a list
                # with no pin beside it is worse than no number: it tells the
                # reader to look for something that is not there.
                near.append({"n": c["n"], "q": c["q"], "km": round(d, 1),
                             "y": round(c["y"], 5), "x": round(c["x"], 5)})
        near.sort(key=lambda z: z["km"])
        return near[:most]

    # ---- and the burials --------------------------------------------------
    # 48,482 cemeteries have been sitting in this build being drawn as a layer
    # and connected to nothing. A cemetery is the other end of a parish: the
    # register records the burial and the ground holds it, and a family that
    # left no other trace very often left a stone.
    #
    # Two sources, and they overlap. Wikidata names 33,651 and OpenStreetMap
    # 14,831, and a churchyard both of them know about would otherwise appear
    # twice under slightly different names. Deduplicated on «same name within
    # 300 m», which is the case that actually occurs; two genuinely different
    # graveyards of the same name that close together would be a fair mistake
    # to make and is not one that has been seen.
    #
    # THE SAME FIFTEEN-KILOMETRE HONESTY AS THE PARISHES. A short list here
    # means the harvest is thin, not that nobody was buried; the page says so
    # rather than letting a blank imply it.
    CEM = []
    # GZIP FIRST, PLAIN SECOND — the same bargain scripts/gazetteer.py makes
    # and for the same reason: a working tree part-way through a rebuild, or an
    # older checkout, may still hold the plain file, and reading it beats
    # failing. When both exist the compressed one is the newer contract.
    def _cem_open(stem):
        import gzip as _gz
        if os.path.exists(stem + ".gz"):
            return _gz.open(stem + ".gz", "rt", encoding="utf-8")
        return open(stem, encoding="utf-8")
    for _f, _src in (("data/cemeteries-wikidata.json", "wikidata"),
                     ("data/cemeteries-osm.json", "osm")):
        try:
            with _cem_open(_f) as _fh:
                for _c in json.load(_fh)["features"]:
                    _c = dict(_c); _c["src"] = _src; CEM.append(_c)
        except FileNotFoundError:
            pass
    cem_by_region = {}
    for c in CEM:
        cem_by_region.setdefault(c.get("r"), []).append(c)

    def graves(place, within=12.0, most=5):
        near = []
        for c in [c for r in regions_near(place) for c in cem_by_region.get(r, [])]:
            if abs(c["y"] - place["lat"]) > 0.16 or abs(c["x"] - place["lon"]) > 0.24:
                continue
            d = km(place["lat"], place["lon"], c["y"], c["x"])
            if d <= within:
                # Same omission as the parishes above, same consequence: no pin.
                near.append({"n": c.get("n"), "km": round(d, 1), "src": c["src"],
                             "id": c.get("q") or c.get("id"),
                             "y": round(c["y"], 5), "x": round(c["x"], 5)})
        near.sort(key=lambda z: z["km"])
        out = []
        for c in near:
            # TWO UNNAMED GROUNDS ARE NOT THE SAME GROUND. The dedupe is «same
            # name within 300 m», which was safe while every row had a name and
            # is not now: `None == None` is true, so two genuinely different
            # unnamed cemeteries a couple of hundred metres apart would collapse
            # into one. Only a real name can vouch for two rows being the same.
            if c.get("n") and any(o["n"] == c["n"] and
                                  abs(o["km"] - c["km"]) < 0.3 for o in out):
                continue                      # the same ground, twice named
            out.append(c)
            if len(out) >= most:
                break
        return out

    DEANERY_KM = 60
    def deanery_seat(title, cc):
        m = re.search(r",\s*([^,]+?)\s+Deanery\b", title)
        if not m:
            return None
        want = fold(m.group(1))
        return next((p for p in places if p.get("country") == cc and fold(p["name"]) == want and p.get("lat") is not None), None)

    def reach(place):
        """How nearly a collection reaches a place.

          0  it is catalogued under this place by name
          1  it is catalogued under this place's COUNTY or province
          2  under its state or region
          3  somewhere else in the same country, narrower than the country
          4  under the country, and no narrower

        RANK 3 USED TO BE FOLDED INTO RANK 2 and that was a real error, caught
        by Aargau. «Switzerland, Bern, Civil Registration» is narrower than
        Switzerland, so it scored a 2 against Aargau — the same score a
        collection actually covering Aargau's own canton would get — and Aargau
        was then coloured for it. Bern is a different canton with a different
        registry. Being narrower than a country is not the same as being about
        this place, and conflating the two let the map borrow a colour from a
        collection that says nothing about the ground under the dot.

        THE MIDDLE TWO USED TO BE DISTANCE, and distance is the wrong tool for
        an administrative question. «Within 75 km» is wrong in both directions:
        two towns forty kilometres apart can sit in different provinces with
        different archives, and a long thin province can run three hundred
        kilometres end to end while being exactly the filing unit that matters.
        Places now carry their real adm1 and adm2 from GeoNames, and a
        collection's own place chain — «Naples, Naples, Campania, Italy» —
        carries the same names, so the rungs are matched rather than guessed.

        Distance survives as the tie-break inside a rank, which is what it is
        actually good for."""
        out = []
        fn = fold(place["name"])
        adm = place.get("admin") or {}
        f1 = fold(adm.get("adm1") or "") or None
        f2 = fold(adm.get("adm2") or "") or None
        for c in fs_by_cc.get(place.get("country"), []):
            # A COLLECTION THAT REACHES THIS COUNTRY ONLY THROUGH A REGION ITS TITLE NAMES («Slovenia, Prekmurje and Međimurje» reaches Croatia
            # through Međimurje) is listed on the country's page but offered only to the places inside that region (`admin.adm1`).
            also = (c.get("alsoIn") or {}).get(place.get("country"))
            if also and fold(adm.get("adm1") or "") != fold(also):
                continue
            # A DEANERY IS A HANDFUL OF PARISHES, and the catalogue files this one under its country only, so «Delnice Deanery» (Gorski Kotar) was offered
            # for a village near Zagreb and one near Nova Gradiška. Its seat is a place on the shelf: beyond DEANERY_KM of it the collection is not listed.
            seat = deanery_seat(c.get("title", ""), place.get("country"))
            if seat and km(place["lat"], place["lon"], seat["lat"], seat["lon"]) > DEANERY_KM:
                continue
            rank, where, dist = 4, None, None
            for p in c["places"]:
                d = (km(place["lat"], place["lon"], p["lat"], p["lon"])
                     if p.get("lat") is not None else None)
                if p.get("short") and fold(p["short"]) == fn:
                    rank, where, dist = 0, p["name"], d
                    break
                chain = [fold(x.strip()) for x in (p.get("name") or "").split(",")]
                short = fold(p.get("short") or "")
                if f2 and rank > 1 and (f2 in chain or f2 == short):
                    rank, where, dist = 1, p["name"], d
                elif f1 and rank > 2 and (f1 in chain or f1 == short):
                    rank, where, dist = 2, p["name"], d
                elif p.get("type") and p["type"] != "COUNTRY" and rank > 3:
                    # Narrower than a country but not on this place's own
                    # chain: still worth listing, still not this place.
                    rank, where, dist = 3, p["name"], d
                if dist is None:
                    dist = d
            out.append((rank, dist if dist is not None else 1e9,
                        -(c.get("records") or 0), c, where, dist))
        out.sort(key=lambda x: (x[0], x[1], x[2]))
        return out
    regions = json.load(open("data/regions.json"))
    providers = json.load(open("data/providers.json"))
    paccess = {p["id"]: p["access"] for p in providers["providers"]}

    # ---- THE COVERAGE CLAIMS INHERIT THEIR HOLDER'S ACCESS CLASS ----
    # Two different things are called a collection in this build, and only one
    # of them carried an access class.
    #
    #   A PLACE'S OWN collections, written by the harvesters into
    #   data/places.json, already carry `provider` and `access` — familysearch
    #   (account), dapa (onsite), antenati (free), beweb (catalogue). Those are
    #   what colour a dot, and they were never broken.
    #
    #   THE COVERAGE CLAIMS in data/collections.json — «Italy, Napoli, Civil
    #   Registration, 1809-1936» reaching a town it does not stand in — carried
    #   no access at all, so the fallback below had to GUESS «account» for every
    #   division that had nothing of its own.
    #
    # They carry no provider id, only a url, so the join is by host, and it is
    # total: 3,504 of 3,504 match a provider. Where two providers share a host
    # the most open class wins, because the question a colour answers is «can a
    # reader get at this», and the answer is yes if any route is open.
    #
    # This replaces a guess with a derived fact. It does not change a single
    # colour today, because every coverage claim in the file is FamilySearch's
    # and «account» is what the guess already said — the point is that it stops
    # being a coincidence, and that the next provider to publish coverage claims
    # gets its own class instead of FamilySearch's.
    #
    # Derived here rather than written into data/collections.json, so that
    # resurveying a provider recolours its ground on the next build instead of
    # leaving a stale class behind in a second file.
    def _host(u):
        m = re.match(r"^[a-z]+://([^/?#]+)", (u or "").strip().lower())
        h = (m.group(1) if m else "").split(":")[0]
        return h[4:] if h.startswith("www.") else h
    _hacc = {}
    for _p in providers["providers"]:
        _h = _host(_p.get("url"))
        if not _h:
            continue
        _a = _p.get("access")
        if _a not in RANK:
            continue
        if _h not in _hacc or RANK.index(_a) < RANK.index(_hacc[_h]):
            _hacc[_h] = _a
    def _access_for(_u):
        """The provider's class for a url, falling back up the domain.

        A SUBDOMAIN USED TO INHERIT NOTHING, and that is a whole archive's
        worth of ground. Rigsarkivet is listed at www.rigsarkivet.dk and its
        records browse at arkivalieronline.rigsarkivet.dk; matching the host
        exactly, all 139 Danish claims resolved to no provider, carried no
        access class, and would have coloured not one of the 811 dots they
        reach. The claim was right, the provider was right, and the join
        between them was looking for a string match on a hostname.

        So an unmatched host is tried again against its parent domain, one
        label at a time. The public-suffix problem is handled by stopping at
        two labels: «co.uk» can never be reached, because a two-label domain
        is the last thing tried and only matches a provider that actually
        declares it.
        """
        _h = _host(_u)
        while _h and _h.count(".") >= 1:
            if _h in _hacc:
                return _hacc[_h]
            _h = _h.split(".", 1)[1]
        return None

    _stamped, _viaparent = 0, 0
    for _c in FS:
        _exact = _hacc.get(_host(_c.get("url")))
        _a = _exact or _access_for(_c.get("url"))
        if _a:
            _c["access"] = _a
            _stamped += 1
            if not _exact:
                _viaparent += 1
    print(f"collection access: {_stamped:,} of {len(FS):,} stamped from their "
          f"provider, {len(_hacc):,} hosts")

    os.makedirs(OUT, exist_ok=True)
    pdir = os.path.join(OUT, "p")
    shutil.rmtree(pdir, ignore_errors=True)
    os.makedirs(pdir)
    pvdir = os.path.join(OUT, "pv")
    shutil.rmtree(pvdir, ignore_errors=True)
    os.makedirs(pvdir)
    pv_files = pv_rows = 0

    # Loaded before the index is written so a row can say whether its country
    # has one; the file itself is written further down.
    try:
        wa_cc = {r["cc"] for r in json.load(open("data/world-archives.json"))["archives"]}
    except FileNotFoundError:
        wa_cc = set()

    # ---- the volumes themselves, per place --------------------------------
    # The level below «a collection covers this place»: which book, for which
    # years, and the link that opens its images.
    #
    # NO LONGER CROATIA ONLY. The note that used to sit here said FamilySearch
    # will not serve a script, so the Croatian walk done in a browser was all
    # there could ever be. That was true of the catalogue and false of the
    # records API — see scripts/harvest-fs-waypoints.py — and the rest of the
    # world now arrives from there.
    #
    # TWO SOURCES, AND CROATIA'S WINS WHERE THEY OVERLAP. The browser walk
    # carries the microfilm number, which the API does not, and it has been
    # checked by a person. So the richer rows are laid down first and the API
    # only fills what they leave empty, deduped on the waypoint id, which is
    # the book itself.
    #
    # (This comment first claimed the API had no confession either. It does:
    # in Croatia the tree's own first level IS Religion — Civil, Evangelical,
    # Greek Catholic, Jewish, Military, Orthodox, Roman Catholic — so the
    # matcher reads it off the path labels and every country gets it.)
    try:
        fsv = json.load(open("data/fs-volumes.json"))
        vol_by_place = {k: list(v) for k, v in fsv["byPlace"].items()}
        _coltitles = fsv.get("colTitles") or {}
    except FileNotFoundError:
        fsv, vol_by_place, _coltitles = None, {}, {}
    # GZIP FIRST, PLAIN SECOND. The matched volumes outgrow what GitHub will
    # take as plain JSON — 13.4 MB at 5% of the harvest, heading for 275 —
    # and this shape compresses about sixteen to one. Both forms are read so
    # an older checkout still builds.
    # ITS ABSENCE MUST BE LOUD, AND UNTIL NOW IT WAS SILENT.
    #
    # `if world:` below simply skips when this file is missing, and the build
    # goes on to publish a complete-looking atlas with 2.5 million matched volumes
    # quietly absent from it. That was tolerable while the file was committed,
    # because it was always there. It stopped being tolerable the moment the
    # file moved OUT of git to a release asset: a download that fails would
    # produce a smaller atlas and a green build, which is the worst pairing
    # this project has.
    #
    # So a missing file is now an error unless someone says, in an environment
    # variable, that they know. A contributor without the harvest can still
    # build with RA_ALLOW_NO_WORLD=1 and will be told exactly what they are
    # missing; CI never sets it, so a failed download fails the deploy.
    world = None
    for _wf in ("data/fs-volumes-world.json.gz", "data/fs-volumes-world.json"):
        if os.path.exists(_wf):
            if _wf.endswith(".gz"):
                import gzip as _gz
                with _gz.open(_wf, "rt", encoding="utf-8") as _fh:
                    world = json.load(_fh)
            else:
                world = json.load(open(_wf))
            break
    # BOOKS PINNED BY THEIR PAGES (data/fs-book-places.json). Both walks place a book by the parish name in the
    # catalogue; the world file is a release asset made by whenever the matcher last ran, so it is corrected here
    # too, and before the merge, or the old dot would get the book back beside its new one.
    _pins = {**fs_book_places.load_derived(), **fs_book_places.load()}   # a pin its pages settled wins over a title match inside a county
    _drawn = {p["id"] for p in places}
    _re_homed = fs_book_places.rehome(vol_by_place, "waypoint", _pins, _drawn)
    if world:
        _re_homed += fs_book_places.rehome(world["byPlace"], "wp", _pins, _drawn)
    if _re_homed:
        print(f"book pins       {_re_homed} rows moved to the place their pages name")
    # THE MINISTRY'S OWN REGISTERS, which had been harvested in September and
    # read by nothing since. 5,591 volumes from the Antenati OAI feed, of
    # which 4,159 name a comune this atlas can place. They are state civil
    # registration and FamilySearch's Italian collections are a different
    # filming of overlapping ground, so both are kept: deduped on title and
    # years, and each carries the archive that holds it.
    try:
        _ant = json.load(open("data/antenati-volumes.json"))
    except FileNotFoundError:
        _ant = None
    if _ant:
        _an = 0
        for _pid, _rows in _ant["byPlace"].items():
            _seen = {(re.sub(r"\s+", " ", (r.get("t") or "")).strip().lower(),
                      r.get("from"), r.get("to"))
                     for r in vol_by_place.get(_pid, [])}
            for _r in _rows:
                _k = (re.sub(r"\s+", " ", _r["t"]).strip().lower(),
                      _r.get("from"), _r.get("to"))
                if _k in _seen:
                    continue
                vol_by_place.setdefault(_pid, []).append({
                    "t": _r["t"], "from": _r.get("from"), "to": _r.get("to"),
                    "held": _r.get("held"), "provider": "antenati",
                    "rk": record_kinds.kinds_of(_r["t"]),
                    "url": "https://antenati.cultura.gov.it/",
                })
                _an += 1
        print(f"antenati        {_an} registers from the Ministry's open data, "
              f"on {len(_ant['byPlace'])} comuni")

    # ---- TROVE: Australia's digitised newspapers --------------------------
    # There is no parish-register series covering Australia. Civil registration
    # is state by state, closed for a lifetime and mostly not online. What IS
    # online, free and full-text is 2,014 digitised newspapers, and Australian
    # papers printed births, marriages, deaths and obituaries in volume. For
    # most Australian ancestors before 1950 the newspaper IS the record.
    #
    # MATCHED ON TOWN **AND** COUNTRY, which is the whole of the care here.
    # Matching on the town alone looks like it works — 595 hits led by Sydney
    # with 145 titles and Perth with 103. This atlas's Sydney is Sydney, NOVA
    # SCOTIA, and its Perth is Perth, SCOTLAND. That match would have filed 102
    # Western Australian papers in Scotland and 145 Sydney papers in Canada:
    # 151 titles, every one confidently wrong and undetectable on a map,
    # because a dot on Perth looks exactly as right as a dot on Perth.
    #
    # A town this atlas does not hold is NOT invented. Katoomba, Kalgoorlie and
    # Coolgardie are real and the gap is ours, not Trove's.
    #
    # THIRTY DAYS. The Trove API terms permit distributing this metadata inside
    # our own site and cap caching at thirty days. A static site bakes its data
    # in until the next build, so a stale file here is not untidiness — it is
    # falling outside the licence. Hence the hard failure below rather than a
    # warning: the whole argument of this project is that a source is used on
    # the terms it was given under.
    try:
        _tv = json.load(open("data/trove-newspapers.json"))
    except FileNotFoundError:
        _tv = None
    if _tv:
        _age = (datetime.date.today()
                - datetime.date.fromisoformat(_tv["harvested"])).days
        if _age > 30 and os.environ.get("RA_ALLOW_STALE_TROVE") != "1":
            sys.exit(f"FAIL: data/trove-newspapers.json was harvested {_age} days "
                     f"ago and the Trove API terms allow caching for 30. "
                     f"Re-run scripts/harvest-trove.py, or set "
                     f"RA_ALLOW_STALE_TROVE=1 to build without the newspapers.")
        _tby = {}
        for _p in places:
            _cc = _p.get("country")
            for _n in [_p["name"]] + [x.get("n", "")
                                      for x in (_p.get("names") or [])]:
                for _form in {fold(_n), fold(_n.split(",")[0])}:
                    if _form:
                        _tby.setdefault((_form, _cc), _p["id"])
        _tn, _tplaces, _tmiss = 0, set(), 0
        for _t in _tv["titles"]:
            _town, _cc2 = _t.get("town"), _t.get("cc")
            if not _town or not _cc2:
                continue
            _pid = _tby.get((fold(_town), _cc2))
            if not _pid:
                _tmiss += 1
                continue
            _from = int(_t["from"]) if _t.get("from") else None
            _to = int(_t["to"]) if _t.get("to") else None
            _seen2 = {(re.sub(r"\s+", " ", (r.get("t") or "")).strip().lower(),
                       r.get("from"), r.get("to"))
                      for r in vol_by_place.get(_pid, [])}
            if (_t["masthead"].strip().lower(), _from, _to) in _seen2:
                continue
            vol_by_place.setdefault(_pid, []).append({
                "t": _t["masthead"], "from": _from, "to": _to,
                "provider": "trove", "url": _t["url"],
                "held": "National Library of Australia",
                # Set rather than read off the title: «Molong Argus» contains no
                # word any classifier would recognise, and these are newspapers
                # whatever they are called.
                "rk": ["newspaper"],
            })
            _tn += 1
            _tplaces.add(_pid)
        print(f"trove           {_tn} newspaper titles on {len(_tplaces)} places "
              f"({_tmiss} name a town this atlas does not hold yet)")

    if world is None:
        _msg = ("data/fs-volumes-world.json.gz is missing. It holds 2,545,054 "
                "FamilySearch volumes over 15,411 places and the build cannot "
                "reproduce it — its input, data/fs-waypoints.json, is 740 MB "
                "and is not in the repository. It is published as a release "
                "asset; see docs/keeping-it-running.md. Set "
                "RA_ALLOW_NO_WORLD=1 to build a deliberately smaller atlas.")
        if os.environ.get("RA_ALLOW_NO_WORLD") != "1":
            sys.exit("FAIL: " + _msg)
        print("WARNING: " + _msg)

    if world:
        _added = 0
        # A PARISH WITH A ROW OF ITS OWN TAKES ITS BOOKS WITH IT. The walk
        # joins on the name, so one made before the row existed has «Gorica
        # (Zadar)» on whichever Gorica it found — and the shelf split would be
        # undone here on every build. The parish number is in the waypoint:
        # <book>:<collection tree>,<parish>,<book id>.
        try:
            _ph = json.load(open("data/parish-places.json", encoding="utf-8"))
        except FileNotFoundError:
            _ph = {"collection": None, "parishes": {}}
        _by_home = {}
        for _pid, _rows in world["byPlace"].items():
            for _r in _rows:
                _bits = (_r.get("wp") or "").partition(":")[2].split(",")
                _home = (_ph["parishes"].get(_bits[1])
                         if _r.get("col") == _ph["collection"] and len(_bits) > 1 else None)
                _by_home.setdefault(_home["place"] if _home else _pid, []).append(_r)
        world["byPlace"] = _by_home
        # DEDUPE ON THE BOOK. The two walks number waypoints differently — the
        # browser walk has "9R2S-T3N", the API "9R2S-T3N:391644801,…" — and the
        # part before the colon is the book. The walked row is kept, with the
        # widest years of the two: see scripts/volume_merge.py.
        for _pid, _rows in world["byPlace"].items():
            for _r in volume_merge.unseen(vol_by_place.get(_pid, []), _rows):
                vol_by_place.setdefault(_pid, []).append({
                    "t": _r["t"], "from": _r.get("from"), "to": _r.get("to"),
                    # Derived, not stored: the matcher stopped writing a
                    # url that was always this prefix plus the waypoint, and
                    # that was 27% of a 60 MB file.
                    # THE owc PARAMETER TAKES A URL, NOT A WAYPOINT ID.
                    # Every FamilySearch link this atlas has ever published
                    # was "…/search/image/index?owc=" + the bare waypoint,
                    # and every one of them landed on "Something Went Wrong
                    # — we are unable to display the search results". Two
                    # point eight million dead links, on a map whose whole
                    # claim is that it gives you the link that opens the
                    # image.
                    # FamilySearch's own collection page says the shape:
                    #   ?owc=https://www.familysearch.org/service/cds/recapi
                    #        /collections/<collection>/waypoints/<waypoint>
                    # Verified in a browser: that opens the Image Viewer on
                    # «Россия, Татарстанские метрические книги, 1721-1939»,
                    # where the bare-id form errors.
                    "url": (_r.get("url") or _fs_image_url(_r.get("col"), _r.get("wp"))),
                    "waypoint": _r.get("wp"),
                    # The panel has always rendered `conf` for Croatia's
                    # books. It turns out the API gives it too — the tree's
                    # own first level in Croatia is Religion — so the rest of
                    # the world can have it on the same line.
                    "conf": _r.get("conf"),
                    # NOT `kinds`. That field holds the Croatian walk's
                    # EVENT vocabulary — Births, Marriages, Deaths — parsed
                    # from titles written in one language. These titles are
                    # in every language FamilySearch catalogues in
                    # ("Bautismos", "Alistamiento militar", "Rodeni"), so
                    # they carry the record-kind reading instead and the
                    # panel groups by whichever a book has.
                    # colTitle is interned in the file's own colTitles map.
                    "rk": record_kinds.kinds_of(
                        _r["t"], _r.get("colTitle") or _coltitles.get(_r.get("col"))),
                    # Where in FamilySearch's own tree this book was found.
                    # A reader who cannot see why a book is on this dot has
                    # no way to tell a good match from a wrong one.
                    "in": _r.get("in"),
                })
                _added += 1
        print(f"volumes         {_added} from the waypoint API, "
              f"on top of {sum(len(v) for v in (fsv or {}).get('byPlace', {}).values())} walked in Croatia")

    # SAY WHY IT IS HERE. A pinned book's title still carries the catalogue's parish, so the row says what moved it.
    for _pid, _rows in vol_by_place.items():
        for _r in _rows:
            _pin = _pins.get(fs_book_places.base(_r.get("waypoint")))
            if _pin and _pin["place"] == _pid:
                _r["filed"] = _pin["filed"]

    # WHAT YEARS THE PAPER ACTUALLY COVERS, PER COUNTRY.
    #
    # A surname page can say a name is attested in ten countries and cannot
    # say when. The three dated sources it has are all the wrong shape: the
    # Wikidata birth series is people notable enough for an encyclopaedia (22
    # of them for Defranceski), the national registers are undated snapshots,
    # and the archive attestation covers eight archives. So the page tells a
    # reader WHERE and never WHEN, and the movement of a family across a
    # century is exactly the thing it cannot show.
    #
    # This is the honest answer to that, and it is a different question:
    # not «when was your family there», which nothing here can know, but
    # «where could you look, and for which years». Every one of the 2.9
    # million volumes carries a from and a to and sits on a place with a
    # country, so the span is a fact about the holdings rather than an
    # inference about people.
    #
    # Kept coarse on purpose. A decade is the grain the volume dates support —
    # many are «1660-1900» for a whole parish run — and a finer bucket would
    # imply a precision the source does not have.
    _cov = {}
    for _pl in places:
        _pcc = _pl.get("country")
        if not _pcc:
            continue
        for _v in vol_by_place.get(_pl["id"], []):
            _f, _t = _v.get("from"), _v.get("to")
            if not _f:
                continue
            try:
                _f = int(_f); _t = int(_t) if _t else _f
            except (TypeError, ValueError):
                continue
            if _t < _f or _f < 1200 or _f > THIS_YEAR:
                continue
            _e = _cov.setdefault(_pcc, {"from": _f, "to": _t, "volumes": 0,
                                        "places": set(), "decades": {},
                                        "kinds": {}})
            _e["from"] = min(_e["from"], _f)
            _e["to"] = max(_e["to"], _t)
            _e["volumes"] += 1
            _e["places"].add(_pl["id"])
            # A run spanning 1660-1900 is evidence for every decade it covers,
            # not only the one it starts in.
            for _d in range((_f // 10) * 10, (min(_t, THIS_YEAR) // 10) * 10 + 10, 10):
                _e["decades"][_d] = _e["decades"].get(_d, 0) + 1
            for _k in (_v.get("rk") or []):
                _e["kinds"][_k] = _e["kinds"].get(_k, 0) + 1
    _coverage = {}
    for _pcc, _e in _cov.items():
        _coverage[_pcc] = {
            "from": _e["from"], "to": _e["to"], "volumes": _e["volumes"],
            "places": len(_e["places"]),
            "decades": {str(k): v for k, v in sorted(_e["decades"].items())},
            "kinds": [k for k, _ in sorted(_e["kinds"].items(),
                                           key=lambda x: -x[1])[:6]],
        }
    json.dump({"note": ("What years the holdings actually cover, per country. "
                        "NOT when a family was there \u2014 nothing in this atlas "
                        "knows that. This is where you could look and for which "
                        "years, taken from the from/to on every volume."),
               "grain": "decade; a volume spanning several counts in each",
               "countries": _coverage},
              open(os.path.join(OUT, "coverage-by-country.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    print(f"coverage          {len(_coverage)} countries with dated holdings, "
          f"earliest {min((v['from'] for v in _coverage.values()), default=0)}")

    wa_by_cc = {}
    try:
        for _r in json.load(open("data/world-archives.json"))["archives"]:
            wa_by_cc.setdefault(_r["cc"], []).append(
                {k: v for k, v in _r.items()
                 if k in ("name", "url", "kind", "status", "lat", "lon")})
        # AN INSTITUTION THAT MOVED IS NOT TWO INSTITUTIONS. France carried
        # «Archives nationales» twice: once at http://www.archivesnationales…
        # recorded `unreachable`, once at the https://www.archives-nationales…
        # that works. Alphabetically the dead one sorted first, so the panel
        # led with a link that goes nowhere and a reader had no way to tell
        # the two apart — the names are byte-identical. Where a country has
        # the same name both live and dead, the dead address is dropped: the
        # institution is still listed, at the address that answers.
        for _k in wa_by_cc:
            _live = {r["name"] for r in wa_by_cc[_k] if r.get("status") == "ok"}
            wa_by_cc[_k] = [r for r in wa_by_cc[_k]
                            if r.get("status") == "ok" or r["name"] not in _live]
            wa_by_cc[_k].sort(key=lambda r: (r["kind"] != "national-archive", r["name"]))
    except FileNotFoundError:
        pass

    history = _load_history()
    # THE OTHER NAMES THE GAZETTEER HOLDS FOR A PLACE DRAWN FROM IT (Brett Farley, 2 Dec 2026: «the place has no "Makhanda" name variant, so a
    # search for the modern name finds nothing»). The map's search DOES find Makhanda, because the gazetteer shards carry it; but the place's own
    # file said `names: []`, so anything reading p/<id>.json alone saw no variant. They ride in `aka`, not in `names`, because `names` feeds the
    # search text and the fingerprint of «when this place last changed», and a field added to 44,000 places must not move either.
    try:
        gaz_early = _gz_cache if _gz_cache is not None else _gazetteer.places()
    except FileNotFoundError:
        gaz_early = []
    aka_of = gazetteer_aka([p for p in places if p.get("via") == "gazetteer" and not p.get("names")], gaz_early)
    # SOURCES THAT COVER ONE PLACE, NOT A COUNTRY (data/source-coverage.json; scripts/source_coverage.py). A place used to be told only about the
    # national sources of its country. A row there says which page holds which kinds of record, for which years, for which ground; the build
    # puts it in `local` on every place the ground includes, and refuses a row that names a place the atlas does not have.
    _cov_rows = source_coverage.load()
    _have = {p["id"] for p in places}
    _missing = [(r["id"], pid) for r in _cov_rows for pid in (r.get("places") or []) if pid not in _have]
    if _missing:
        raise SystemExit(f"data/source-coverage.json names places the atlas does not have: {_missing}")
    _provmap = {q["id"]: q for q in json.load(open("data/providers.json"))["providers"]}
    cov_of = source_coverage.attach(_cov_rows, places, _provmap)
    # WHICH OFFICE HOLDS THE RECORDS FOR A PLACE (data/jurisdictions/<CC>.json, scripts/held_by.py): `held_by` on the place's detail file, only where an
    # official text names the office AND the place was joined to its area by country and administrative unit. A join naming a place the atlas does not
    # have stops the build. Whether the office's own contact is already in the contacts layer is found by the provider id, never by name.
    from contacts import build as _contacts_build
    held_of = held_by.build(held_by.load_docs(), _have, held_by.load_links(),
                            held_by.contact_ids([r for _, r in _contacts_build.all_rows()[1]]))
    index, nbytes, details = [], 0, []
    # NAMES BY DATE (data/place-names.json, written only through scripts/place_names.py): Salisbury 1890-1982 for Harare.
    # They are search terms (typing Fiume lands on Rijeka's dot) and ride in the detail file as `named`, so the panel can
    # say what the place was called in the year of the record. Absent file = no dated names; the build never invents one.
    pnames = {}
    try:
        with open("data/place-names.json", encoding="utf-8") as _fh:
            pnames = {x["id"]: x["names"] for x in json.load(_fh).get("places", [])}
    except (OSError, ValueError):
        pass
    # «POSITION DOUBTFUL» is worked out here, by the gate's own code, so the
    # browser has no rule of its own. A file of its own, {id: [district, km]},
    # because only the story reader reads it: not a field on every index row.
    import district_names
    with open("data/geocode-checked.json", encoding="utf-8") as _fh:
        dubious = district_names.doubtful(places, json.load(_fh)["checked"])
    with open(os.path.join(OUT, "place-doubt.json"), "w", encoding="utf-8") as _fh:
        json.dump(dubious, _fh, ensure_ascii=False, separators=(",", ":"))
    research_books = marked_waypoints()
    # THE ZADAR ARCHIVE'S OWN BOOKS, on the places the join in data/dazd-378-places.json names. A heading it leaves unmatched goes nowhere.
    zadar_books = dazd_places.by_place(*dazd_places.load())
    for p in places:
        cs = p.get("collections", [])
        acc = min((c["access"] for c in cs if c.get("access") in RANK),
                  key=RANK.index, default="unsurveyed")

        # Every name this place answers to, folded, so that typing "Gallignana"
        # or "gracisce" or "Gračišće" all land on the same dot.
        variants = [p["name"]] + [n["n"] for n in p.get("names", [])] + [n["name"] for n in pnames.get(p["id"], [])]
        q = " ".join(sorted({fold(v) for v in variants}))

        # The span the place can answer for. This has to ride in the INDEX,
        # not only in the detail file: the year control filters markers before
        # anything has been clicked, and a filter that had to fetch 1,239 files
        # to decide what to draw would not be a filter.
        yrs = [(c.get("from"), c.get("to")) for c in cs if c.get("from")]
        span = [min(a for a, _ in yrs), max((b or a) for a, b in yrs)] if yrs else None

        hits = reach(p) if p.get("country") else []
        near_ch = parishes(p) if p.get("region") else []
        near_cm = graves(p) if p.get("region") else []

        # A DIVISION IS NOT UNSURVEYED BECAUSE NOBODY WALKED IT. 1,978 of the
        # places on this shelf are administrative divisions, and none of them
        # carries a walked volume, because nobody has walked the world district
        # by district and nobody is going to. Left alone they all came out the
        # grey of «nobody has walked this one yet», which would have been the
        # map's largest single untruth: 1,920 of them are named, by name or by
        # the division above them, in a collection that exists and can be
        # opened today.
        #
        # So when a place has walked nothing, the colour falls back to the best
        # access among the collections that REACH it — but only from rank 2 up.
        # Rank 3 is «somewhere else in this country» and rank 4 is «the country
        # has a collection», and neither says anything about the ground under
        # this dot; those stay grey, and grey is the honest answer for them.
        by_reach = None
        if not cs:
            near = [c for rank, _, _, c, _, _ in hits if rank <= 2]  # on this place's own chain
            if near:
                # NOT `or "account"`. That default was written when no
                # collection carried an access class at all, so it was the
                # only way to avoid colouring 1,978 divisions grey — but it
                # GUESSED, and it guessed the same thing for every one of
                # them. Now that a coverage claim inherits its provider's
                # class the real value is there, so take it and nothing else, and
                # let an unknown stay the honest grey like everywhere else.
                acc = min((c["access"] for c in near if c.get("access") in RANK),
                          key=RANK.index, default="unsurveyed")
                by_reach = len(near)

        # EVERY BYTE HERE IS FETCHED BY EVERY VISITOR, so the index carries
        # only what the map cannot work out for itself.
        #
        #   `r` and `k` — region and country — were in every row and read by
        #   nothing. 22 KB of dead weight on first paint.
        #
        #   `q` held every folded name form INCLUDING the place's own, which
        #   the client can fold from `n` in a microsecond. It now carries only
        #   the forms that are not derivable — the former names, which are the
        #   whole reason it exists.
        extra = sorted(f for f in q.split(" ") if f and f != fold(p["name"]))
        row = {"i": p["id"], "n": p["name"], "y": p["lat"], "x": p["lon"],
               "c": len(cs)}
        # THE VOLUME COUNT, WHICH THE INDEX HAS NEVER CARRIED.
        # `c` is the number of COLLECTIONS covering a place. The map was
        # summing it and calling the total "record volumes": it told every
        # visitor "26,699 places, 8,557 record volumes" while this atlas held
        # 2,016,426. It also drew a dot hollow — the mark that means "nobody
        # walked it" — whenever `c` was zero, which was true of 19,000 places
        # carrying FamilySearch books.
        # Written only where there are any, so the 5,000 places with none
        # cost nothing on first paint.
        _v = len(vol_by_place.get(p["id"], []))
        if _v:
            row["v"] = _v
        # THE KINDS PRESENT HERE, AS A BITMASK. One small integer per place,
        # rather than a list of words on 7,391 rows — the index has an 800 KB
        # budget and a filter has to work on first paint, before any per-place
        # detail has been fetched. KIND_BIT is written into the index header
        # so the client reads the mapping rather than hard-coding it, which is
        # the mistake the shard keys made.
        kb = 0
        for _c in cs:
            # The confession goes in beside the title: see DENOM in
            # record_kinds. Without it a parish register whose title is three
            # vital words reads as civil registration.
            for _k in (_c.get("rkinds") or record_kinds.kinds_for(
                    _c.get("title", ""), _c.get("denom"))):
                kb |= KIND_BIT[_k]
        if kb:
            row["k"] = kb
        # DOES THIS PLACE'S COUNTRY HAVE A NAMED NATIONAL SOURCE? A hollow grey
        # dot reading «nobody has walked this one yet» is true of almost every
        # place in Africa and it is not the whole truth: 32 African countries
        # have a national archive listed one click away in the panel, and the
        # marker had no way to know. David looked at a continent of grey and
        # reasonably concluded there was nothing there.
        if wa_cc and p.get("country") in wa_cc:
            row["w"] = 1
        # THE COUNTRY, BACK ON THE ROW AFTER BEING REMOVED AS DEAD WEIGHT.
        # The note above is right that `r` and `k` were carried and read by
        # nothing, and removing them was correct at the time. Something reads
        # this now: asking the map «Blazevic Gracisce» has to line a place up
        # against the countries a surname register attests, and the first
        # attempt did it by looking for a country name inside `q` — which
        # fails silently and completely, because `q` holds only the names a
        # place used to have. Gracisce's is the single word "gallignana".
        # Two bytes a row against a question that cannot be answered without
        # them, and no bounding-box guessing.
        if p.get("country"):
            row["cc"] = p["country"]
        if by_reach:
            # The colour is borrowed, and the map has to say so or it is
            # claiming a walk that never happened.
            row["b"] = by_reach
        if extra:
            row["q"] = " ".join(extra)
        if acc:
            # THE ACCESS CLASS AS AN INDEX, NOT A WORD. «unsurveyed» is ten
            # bytes and it was written out 7,391 times — 116 KB of the 822 KB
            # index was eight repeated strings. RANK already rides in the same
            # file and the client already has it, so the word is recoverable
            # for nothing.
            row["a"] = RANK.index(acc)
        if span:
            row["s"] = span
        if hits:
            # `f` held the count of collections reaching this place and
            # nothing ever read it — 59 KB on 10,046 rows, downloaded by
            # every visitor to answer nobody. The detail file carries `nfs`
            # for the panel that actually shows it. The gate that should
            # have caught this was satisfied by `[f.y, f.x]`, where f is a
            # local variable; it now demands a real property read.
            pass
        index.append(row)

        detail = dict(p)
        if aka_of.get(p["id"]):
            detail["aka"] = aka_of[p["id"]]
        if cov_of.get(p["id"]):
            detail["local"] = cov_of[p["id"]]
        if held_of.get(p["id"]):
            detail["held_by"] = held_of[p["id"]]
        if pnames.get(p["id"]):
            detail["named"] = [{k: v for k, v in (("n", n["name"]), ("f", n.get("from")), ("t", n.get("to")), ("k", n["kind"]), ("l", n.get("lang")),
                                                  ("s", n["sources"][0]["url"])) if v is not None} for n in pnames[p["id"]]]
        # Volume-level detail rides in the per-place file, never the index:
        # 4,903 volumes would be a megabyte on every first paint to answer a
        # question nobody has asked until they click.
        # The volumes ride in the DETAIL file only. A count in the index was
        # the obvious next thought and nothing read it — which is exactly how
        # `r` and `k` came to sit in 7,391 rows costing 22 KB of first paint to
        # answer nobody. A field the map does not use is not a small cost, it
        # is a pure one.
        _v = vol_by_place.get(p["id"])
        if _v:
            # CAPPED, BECAUSE THE PANEL SHOWS 25 OF THEM AND THE FETCH IS ON
            # A CLICK. Rio de Janeiro has 12,656 books and its detail file
            # reached 3.4 MB — downloaded in full, the moment somebody taps
            # the marker, to render a couple of dozen lines. São Paulo was
            # 1 MB, Recife another. Across the harvest that put 115 MB into
            # p/ and most of it would never be read by anyone.
            #
            # The oldest books first, because a researcher is nearly always
            # reaching back, and the total is kept so the page can say what
            # it is not showing rather than implying this is all there is.
            # 120, NOT 400. At 400 the detail files were 260 MB and the
            # place pages 570, putting the site at 1,188 MB against a
            # 1,024 MB limit — it would simply have stopped deploying. The
            # panel shows 25 per kind and the page lists the oldest; 120 is
            # still more than anybody reads in one sitting, and the total
            # is stated so nothing pretends this is all of them.
            _cap = 60
            _v, _more = cap_volumes(_v, _cap, research_books)
            if len(vol_by_place[p["id"]]) > _cap:
                detail["volumesTotal"] = len(vol_by_place[p["id"]])
                if detail["volumesTotal"] <= PAGED_MAX:
                    # the other books, in a file of their own (see paged_rows)
                    _rows = paged_rows(vol_by_place[p["id"]])
                    open(os.path.join(pvdir, p["id"] + ".json"), "w").write(json.dumps(
                        {"id": p["id"], "total": len(_rows), "cols": ["t", "from", "to", "waypoint", "collection", "url"], "volumes": _rows},
                        ensure_ascii=False, separators=(",", ":")))
                    detail["volumesAt"] = "pv/" + p["id"] + ".json"
                    pv_files += 1
                    pv_rows += len(_rows)
            if _more:
                detail["moreBooks"] = _more
            detail["volumes"] = _v
        if span:
            detail["span"] = span
        if near_ch:
            detail["parishes"] = near_ch
        if near_cm:
            detail["graves"] = near_cm
        if p["id"] in zadar_books:
            detail["registers"] = zadar_books[p["id"]]
        if hits:
            # `cc` IS A FAMILYSEARCH COLLECTION NUMBER, and a National
            # Archives of Ireland county does not have one. It was required
            # here while every claim on this map came from one catalogue;
            # now that claims come from more than one holder it is absent for
            # some, and absent is the truthful value. Nothing reads it off a
            # place's row — it is carried for the deep link that only
            # FamilySearch rows can build.
            # WHOSE COLLECTION IT IS. collections-full.json is FamilySearch's
            # catalogue with every other holder's coverage claims appended
            # (data/coverage-claims*.json), and each of those rows carries a
            # `provider`; FamilySearch's own rows carry none. This list used to
            # drop it, so the place page headed Rigsarkivet's parish registers
            # «FamilySearch collections» with FamilySearch's note about a free
            # account. `p` is the holder's id (absent = FamilySearch's) and `h`
            # the row's own holder text, which names the holder when the id is
            # not in providers.json. Pages read them through lib/holders.js.
            #
            # `nfs` counts FamilySearch's rows only and `noth` the others', each
            # listed up to 60; of the others only those that reach this ground
            # (rank 0 to 2) are listed, because «elsewhere in the same country»
            # and «the whole country» are the same list on every place of a
            # country and the country page already prints it.
            def _row(rank, c, where, dist):
                r = {"cc": c.get("cc"), "t": c["title"], "from": c.get("from"),
                     "to": c.get("to"), "n": c.get("records") or 0,
                     "img": c.get("images") or 0, "url": c["url"],
                     "rank": rank, "where": where, "k": c.get("rkinds") or [],
                     # WHOSE SHELF IT IS FILED ON, when that is not
                     # this place's country. An 1863 baptism from an
                     # Istrian village is in a Croatian archive and a
                     # 1915 one is filed under «Italy, Pola and
                     # Trieste» — and somebody searching Croatia will
                     # never think to look. Saying it on the row is
                     # the entire thesis of this map.
                     "filed": ([x for x in (c.get("filedUnder") or [])
                                if x != p.get("country")] or None),
                     "km": round(dist) if dist is not None else None}
                if c.get("provider"):
                    r["p"] = c["provider"]
                    if c.get("holder"):
                        r["h"] = c["holder"]
                return r
            _own = [h for h in hits if not h[3].get("provider")]
            _oth = [h for h in hits if h[3].get("provider")]
            detail["fs"] = ([_row(rank, c, where, dist) for rank, _, _, c, where, dist in _own[:60]] +
                            [_row(rank, c, where, dist) for rank, _, _, c, where, dist in _oth if rank <= 2][:60])
            detail["nfs"] = len(_own)
            if _oth:
                detail["noth"] = len(_oth)
        # ---- WHEN THIS PLACE LAST CHANGED -------------------------------
        # A researcher who looked for their parish in March and found four
        # volumes has no way to tell whether to look again. The atlas gains
        # places and volumes most weeks and said so nowhere except a build
        # date in the footer, which moves every time anything anywhere moves
        # and therefore tells them nothing about THEIR place.
        #
        # Fingerprinted on what a reader would notice — the collections, the
        # volumes, the names, the parishes, the burials — and deliberately
        # NOT on the build date or on counts derived from elsewhere, or every
        # place would "change" on every build and the line would be noise.
        # The Zadar books join the fingerprint only where there are some: a key that is empty everywhere would «change» every place.
        noticed = {k: detail.get(k) for k in
                   ("collections", "volumes", "names", "parishes", "graves", "fs")}
        if detail.get("registers"):
            noticed["registers"] = detail["registers"]
        sig = hashlib.sha1(json.dumps(
            noticed, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ).encode()).hexdigest()[:12]
        was = history["places"].get(p["id"])
        if was is None:
            history["places"][p["id"]] = {"first": TODAY, "last": TODAY, "h": sig}
        elif was.get("h") != sig:
            was["last"] = TODAY
            was["h"] = sig
        hrow = history["places"][p["id"]]
        detail["first"] = hrow["first"]
        detail["last"] = hrow["last"]

        details.append(detail)
        blob = json.dumps(detail, ensure_ascii=False, separators=(",", ":"))
        nbytes += len(blob.encode())
        open(os.path.join(pdir, p["id"] + ".json"), "w").write(blob)

    # EVERY PLACE'S ID AND NAME, IN ONE SMALL FILE (Brett Farley, 2 Dec 2026: «Counties and regions are hard to find without the tiles ...
    # A small names file (id, name, variants, country, admin area) would let a script match a place name without downloading tiles», and «place
    # ids are hard to guess: some are bare (cape-town), some prefixed (g-grahamstown-za)»). A script that holds a tree's place names needs the id
    # to fetch p/<id>.json; the ids are not derivable from the name, so they are published. Rows, not objects: [id, name, country, adm1, adm2,
    # [other names]], in id order, so the file is the same bytes on every build that changes nothing.
    _pid_rows = [[p["id"], p["name"], p.get("country") or "", (p.get("admin") or {}).get("adm1") or "", (p.get("admin") or {}).get("adm2") or "",
                  # THE GAZETTEER'S OTHER NAMES TOO (the follow-up to Brett's Makhanda): `aka` sits in the place's own file, but a script or the Ask box
                  # matching names reads THIS file, so Makhanda found nothing. Deduplicated, never the place's own name.
                  list(dict.fromkeys([x["n"] for x in (p.get("names") or []) if x.get("n")] +
                                     [n for n in (aka_of.get(p["id"]) or []) if n and n != p["name"]]))]
                 for p in sorted(places, key=lambda q: q["id"])]
    open(os.path.join(OUT, "place-ids.json"), "w").write(json.dumps(
        {"note": "Every place in the atlas, one row each: the id that names its file (p/<id>.json, place/<id>/), its name, its country (ISO 3166-1 alpha-2), "
                 "the first- and second-level administrative areas it stands in (a county, a province, a state), and the other names it is known by. "
                 "The ids are not made from the names, so they are listed. Counties and regions are places too and are here.",
         "cols": ["id", "name", "country", "adm1", "adm2", "other_names"], "places": _pid_rows},
        ensure_ascii=False, separators=(",", ":")))
    print(f"place-ids.json  {os.path.getsize(os.path.join(OUT, 'place-ids.json'))/1024:8.1f} KB  {len(_pid_rows):,} places")

    # Country names, for the find box. A visitor who types "Ireland" is asking a
    # real question, and answering it with an empty map is a lie by omission:
    # there are no PLACES in the Irish shelf yet, but there are providers that
    # cover Ireland and archives standing in Dublin. Only the countries this
    # map actually mentions are emitted.
    # EVERY country, not only the ones the shelf reaches. The gazetteer answers
    # for the whole world, and a hit that reads "Kaliningrad — RU" has stopped
    # short of the answer. 245 names is five kilobytes.
    # Written back after every place has been fingerprinted. Committed, because
    # the whole value is that it remembers across builds; CI regenerating it
    # from nothing would reset every date to today on every run.
    history["built"] = TODAY
    json.dump(history, open(HISTORY, "w"), ensure_ascii=False,
              separators=(",", ":"), sort_keys=True)
    _tracked = sum(1 for v in history["places"].values() if v["first"] != v["last"])
    print(f"place history  {len(history['places']):>6} places, {_tracked} with a "
          f"change since tracking began on {history['since']}")

    names = json.load(open("data/countries.json"))["countries"]
    cmap = {iso: v["name"] for iso, v in sorted(names.items())}

    idx = {"countries": cmap,
           "note": "One row per place. i=id n=name y=lat x=lon a=access c=collections "
                   "k=bitmask of record kinds present, read against `kinds`. "
                   "a is an index into `rank`, not a word. w=1 when the "
                   "country has a named national archive or library. "
                   "q=folded name variants s=[first year, last year] b=colour borrowed "
                   "from this many collections that reach the place rather than "
                   "from volumes walked in it. "
                   "Detail is fetched per place from p/<id>.json when a marker is clicked.",
           "access": providers["access"],
           "rank": RANK,
           "kinds": KIND_BIT,
           "kindLabels": record_kinds.LABEL,
           "places": index}

    # SPLIT, SO THE MAP DRAWS BEFORE THE QUIET DOTS ARRIVE.
    # index.json is fetched before anything is drawn and had grown to
    # 547 KB over the wire for 20,359 places. There is no fat in the rows —
    # 28 bytes each, and dropping every derivable id saves 3% because gzip
    # already collapses the repetition — so the only honest saving is to
    # stop making the first paint wait for dots that say "nothing here
    # yet".
    # 4,932 of those places carry no volume and no collection. They are
    # real ground and they belong on the map: the difference between "not
    # surveyed" and "nothing here" is one of this atlas's promises. But
    # they are context, not answers, so they come second — index-quiet.json
    # is fetched right after the map draws and adds them.
    quiet = [p for p in index if not (p.get("v") or p.get("c"))]
    loud = [p for p in index if p.get("v") or p.get("c")]
    idx["places"] = loud
    idx["quiet"] = {"file": "index-quiet.json", "places": len(quiet),
                    "note": ("Places with no volume and no collection yet. "
                             "Real ground, correctly placed, nobody has "
                             "walked it. Fetched after the map draws.")}
    # AND SPLIT AGAIN, BY WHERE THE READER IS LOOKING.
    #
    # The quiet split above bought the first paint 124 KB and was the right
    # move while the loud half was 15,566 places. Placing the Cyrillic corpus
    # and thirty countries' villages took it to 42,841, and the eager file
    # with it: 418 KB over the wire became 1,021 KB. audit-site.py's own
    # verdict on that number — "past 700 KB the answer is loading dots by
    # viewport, not trimming fields" — is right, and trimming really is
    # hopeless: the rows are 24 bytes each over the wire, because gzip has
    # already collapsed everything repetitive in them.
    #
    # TOP TWELVE PER FIVE-DEGREE CELL, NOT TOP N BY VOLUME. Ranking the whole
    # world by volume and taking the head gives a first paint that is Italy
    # and the United States, with Scandinavia and the Balkans blank until the
    # rest lands — a map that looks like the atlas has nothing there, which is
    # the one impression this project works hardest not to give. Per cell, the
    # same byte budget covers every corner of the world at once: 2,550 places,
    # 77 KB, and no region empty.
    #
    # The rest ride in cells the client fetches for the viewport it is
    # actually showing, and a background pass picks up the remainder so that
    # SEARCH AND THE FILTER COUNTS ARE NEVER PERMANENTLY PARTIAL. That last
    # part is not optional: the map's search box resolves against every place
    # it holds, and a viewport scheme that left the rest unfetched would make
    # a place findable or not depending on where the reader had panned.
    tail_deg = 5
    groups = {}
    for r in loud:
        key = "%d_%d" % (math.floor(r["y"] / tail_deg) * tail_deg,
                         math.floor(r["x"] / tail_deg) * tail_deg)
        groups.setdefault(key, []).append(r)
    pi = os.path.join(OUT, "pi")
    shutil.rmtree(pi, ignore_errors=True)
    os.makedirs(pi)
    eager, tail_cells, tail_bytes = [], {}, 0
    for key, rows in groups.items():
        # Biggest first WITHIN the cell, so the twelve that ride in the eager
        # file are the twelve a reader zooming there would want first.
        rows.sort(key=lambda r: -(r.get("v") or 0))
        eager.extend(rows[:12])
        rest = rows[12:]
        if not rest:
            continue
        tail_cells[key] = len(rest)
        blob = json.dumps({"places": rest}, ensure_ascii=False,
                          separators=(",", ":"))
        tail_bytes += len(blob.encode())
        open(os.path.join(pi, key + ".json"), "w").write(blob)
    eager.sort(key=lambda r: -(r.get("v") or 0))
    idx["places"] = eager
    idx["tail"] = {"dir": "pi/", "deg": tail_deg,
                   "places": sum(tail_cells.values()),
                   "cells": dict(sorted(tail_cells.items())),
                   "note": ("The places this file does not carry, in cells of "
                            f"{tail_deg} degrees. The map fetches the cells its "
                            "viewport covers, then the rest in the background "
                            "so that search and the filter counts end up "
                            "complete. `cells` maps cell to how many places "
                            "are in it; the cell key is the floor of its "
                            "south-west corner, lat_lon.")}
    json.dump(idx, open(os.path.join(OUT, "index.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    json.dump({"note": idx["quiet"]["note"], "places": quiet},
              open(os.path.join(OUT, "index-quiet.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    print(f"index split      {len(eager):,} drawn first, "
          f"{idx['tail']['places']:,} in {len(tail_cells)} viewport cells, "
          f"{len(quiet):,} quiet dots after")
    print(f"pi/*.json     {tail_bytes/1024:10.1f} KB  {len(tail_cells)} cells, "
          f"biggest {max(tail_cells.values()):,} places")
    json.dump(regions, open(os.path.join(OUT, "regions.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    # WHEN EACH SOURCE ARRIVED, FOR THE «NEW SOURCES» BLOCK ON /providers/.
    # `checked` is when a person last looked, not when the row appeared;
    # scripts/provider-added.py keeps the arrival dates (from git history) in
    # data/provider-added.json. A row with no entry simply carries no `added`
    # and the page falls back to `checked`, so a missed run never hides a source.
    try:
        with open("data/provider-added.json", encoding="utf-8") as fh:
            _added = json.load(fh)
    except FileNotFoundError:
        _added = {}
    # WHO TO E-MAIL, ON EACH PROVIDER. «Where the paper is» shows an e-mail icon
    # on a row whose archive can be written to. scripts/provider_emails.py joins
    # data/provider-emails.json (addresses a family archive actually used or read
    # off the institution's own page) and, where there is none, the address
    # Wikidata states, onto each provider as `em`. A `dead` address never reaches
    # the page.
    import provider_emails
    providers_out = provider_emails.attach(dict(providers, providers=[
        dict(p, added=_added[p["id"]]) if p["id"] in _added else p
        for p in providers["providers"]]))
    json.dump(providers_out, open(os.path.join(OUT, "providers.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    # WHERE TO WRITE, SERVED TO THE BROWSER. /my-research/ shows the letters a
    # reader has out — «written, no reply» against an archive — and a chase-up
    # is useless without the address beside it. The file is keyed by Wikidata
    # id, the same key providers.json already carries, so the two join in the
    # page without a third index.
    try:
        with open("data/provider-contacts.json", encoding="utf-8") as fh:
            json.dump(json.load(fh),
                      open(os.path.join(OUT, "provider-contacts.json"), "w"),
                      ensure_ascii=False, separators=(",", ":"))
    except FileNotFoundError:
        # Not fatal: the harvest is a separate script and the page degrades to
        # naming the archive without its address.
        print("provider-contacts.json missing — /my-research/ will show no addresses")
    # ---- THE SESSIONS' OWN RESEARCH, PUBLISHED SO THE PAGE CAN READ IT ----
    #
    # The eight family archives record what they searched;
    # scripts/import-research-sessions.py gathers all of it into
    # record-atlas-research-import.json. Until now that file sat in the repo
    # and reached /my-research/ only if somebody knew to run the script and
    # then import the file by hand in a browser. David: «is there any way the
    # my research area can just include these sessions in the dropdown rather
    # than…». There is: publish it, and let the page fetch it.
    #
    # IT IS NOT SECRET AND IT IS NOT PERSONAL. A row is a volume, a page range
    # and a surname line — the same shape already on every place page — with no
    # living person, no date of birth and no relationship in it.
    try:
        with open("record-atlas-research-import.json", encoding="utf-8") as fh:
            _rs = json.load(fh)
        json.dump(_rs, open(os.path.join(OUT, "research-sessions.json"), "w"),
                  ensure_ascii=False, separators=(",", ":"))
        print(f"research-sessions.json  {len(_rs.get('marks') or {}):,} marks, "
              f"{len(_rs.get('lines') or {}):,} families, from the archives")
    except FileNotFoundError:
        # Not fatal: the page falls back to whatever is in the reader's browser.
        print("record-atlas-research-import.json missing — /my-research/ will "
              "show only what this browser holds")

    # ---- ERA FLAGS AS FILES, NOT AS INLINE MARKUP -----------------------
    #
    # The «who governed» table on a place page shows the flag that actually
    # flew over that ground in each span. The artwork is ~460 bytes of SVG per
    # flag, which looks free until it is multiplied: eight rows on each of
    # 21,754 place pages is about 80 MB of duplicated markup, on a project
    # that has measured and written down what its pages weigh.
    #
    # So each flag is written ONCE, as its own file, and referenced. Only the
    # flags some regime actually governs with are written — 43 regimes name a
    # handful of countries between them — so this is tens of kilobytes shared
    # and cached, against 500 bytes of <img> per page.
    # READ THE COMMITTED SOURCES, NOT THIS BUILD'S OWN OUTPUT. These three were
    # read from site/public, which this same script writes — flag-eras.json a
    # few hundred lines BELOW here. On a warm cache the files were left over
    # from the last run and it worked; on a cold one, which is every deploy
    # after a data change, the read failed and the build printed «era flags not
    # written … the «who governed» table will show no flags» and carried on.
    # A table shipping without its flags whenever the cache missed, quietly,
    # for as long as this has existed. data/ is tracked and always there.
    from html.entities import html5 as _h5
    try:
        with open("data/flag-eras.json", encoding="utf-8") as fh:
            _fe = json.load(fh)["eras"]
        with open("data/era-flags.json", encoding="utf-8") as fh:
            _fa = json.load(fh)["art"]
        with open("data/regions.json", encoding="utf-8") as fh:
            _rg = json.load(fh).get("regimes", {})
        # Mirrors site/src/lib/flag-slug.js. Kept in step by hand, and named
        # here so the next person to change one knows the other exists.
        _SLUG = {
            "AR": "argentina", "AT": "austria", "AU": "australia",
            "BA": "bosnia", "BE": "belgium", "BY": "belarus", "CA": "canada",
            "CZ": "czechia", "DE": "germany", "DK": "denmark", "EE": "estonia",
            "ES": "spain", "FI": "finland", "GB": "uk", "HR": "croatia",
            "HU": "hungary", "IE": "ireland", "IT": "italy", "LT": "lithuania",
            "LV": "latvia", "NL": "netherlands", "NO": "norway",
            "PL": "poland", "PT": "portugal", "RO": "romania", "RS": "serbia",
            "RU": "russia", "SE": "sweden", "SI": "slovenia", "SK": "slovakia",
            "TR": "turkey", "UA": "ukraine", "US": "united-states",
            "ZA": "south-africa",
        }
        # EVERY COUNTRY, NOT THE THIRTY-FOUR THE REGIMES NAME.
        # This used to write only the slugs reachable from regions.json, which
        # is right for the «who governed» table — that table only ever shows
        # those. It is wrong for the map: the Flags layer draws the flag that
        # flew over EVERY country in the selected year, and 34 of 210 is not a
        # layer, it is a scattering. The whole set is 1,454 images and 0.6 MB,
        # averaging 0.4 KB, because they are small flat SVGs; withholding five
        # sixths of them saved half a megabyte and cost the feature.
        #
        # `_want` is still computed, because the table's own reason for
        # existing has not changed — it is simply no longer what limits the
        # files written.
        _want = set()
        for _r in _rg.values():
            for _cc in (_r.get("archives") or []):
                _b = _SLUG.get(str(_cc).upper())
                if _b:
                    _want.add(_b + "-flags")
        _all = sorted(_fa)
        _fl = os.path.join(OUT, "fl")
        shutil.rmtree(_fl, ignore_errors=True)
        os.makedirs(_fl)
        _n = _bytes = 0
        # AN SVG IN A PAGE IS HTML; AN SVG IN A FILE IS XML, AND XML KNOWS
        # FIVE NAMED ENTITIES. These images were authored inside the flags
        # pages, where `&ndash;` is ordinary and correct. Written out as
        # standalone files they are parsed as XML, where it is undefined and a
        # browser refuses the whole document — check-built caught exactly two,
        # monaco-flags--era-1815 and spanish-empire-flags--era-1808, and only
        # caught them now because until today five sixths of these were never
        # written. Anything not one of XML's own five becomes numeric, which
        # every parser of both kinds reads identically.
        _XMLOK = {"lt", "gt", "amp", "quot", "apos"}

        def _xml_entities(_t):
            def _sub(_m):
                _n = _m.group(1)
                if _n in _XMLOK or _n.startswith("#"):
                    return _m.group(0)
                _cp = _h5.get(_n) or _h5.get(_n + ";")
                return ("&#%d;" % ord(_cp[0])) if _cp else _m.group(0)
            return re.sub(r"&([a-zA-Z][a-zA-Z0-9]*|#\d+|#x[0-9a-fA-F]+);", _sub, _t)

        # AND A STANDALONE SVG NEEDS ITS NAMESPACE, WHICH NONE OF THESE HAD.
        # Inside an HTML page `<svg>` is put in the SVG namespace by the HTML
        # parser and no xmlns is needed, which is why these render perfectly on
        # the flags pages they were authored in. Fetched as a FILE by an <img>
        # they are parsed as XML, where a root element with no namespace is not
        # SVG at all and nothing draws.
        #
        # All 1,454 lacked it, including the 31 countries' worth that have been
        # written here since this block was first added — so the flags in the
        # «who governed» table on every place page (WhereToBegin.astro, which
        # loads them with <img src>) have never once rendered. Verified against
        # the live site, not reasoned about: the served file begins
        # `<svg viewBox="0 0 300 200">` and carries no xmlns.
        _NS = 'xmlns="http://www.w3.org/2000/svg"'

        def _namespaced(_t):
            # The trailing `/` of a self-closing root has to stay last: a
            # first draft of this produced `<svg/ xmlns=...>`, which is worse
            # than the problem it was fixing. None of these flags is
            # self-closing, which is exactly why it would not have been caught.
            _m = re.match(r"(\s*<svg\b)([^>]*?)(\s*/?)>", _t)
            if not _m or "xmlns" in _m.group(2):
                return _t
            return (_m.group(1) + _m.group(2) + " " + _NS + _m.group(3) + ">"
                    + _t[_m.end():])

        _fixed = _nsed = 0
        for _slug in _all:
            for _id, _svg in (_fa.get(_slug) or {}).items():
                _p = os.path.join(_fl, _slug + "--" + _id + ".svg")
                _out = _xml_entities(_svg)
                if _out != _svg:
                    _fixed += 1
                _svg = _out
                _out = _namespaced(_svg)
                if _out != _svg:
                    _nsed += 1
                _svg = _out
                with open(_p, "w", encoding="utf-8") as fh:
                    fh.write(_svg)
                _n += 1
                _bytes += len(_svg.encode())
        print(f"fl/*.svg        {_bytes/1024:8.1f} KB  {_n} era flags for "
              f"{len(_all)} countries ({len(_want)} of them named by a regime, "
              f"which is all the «who governed» table ever shows)"
              + (f"; {_fixed} had an HTML entity XML does not define"
                 if _fixed else "")
              + (f"; {_nsed} needed an xmlns to stand alone" if _nsed else ""))

        # AND THE BLOB THE PAGE ITSELF FETCHES, which is not the shards.
        #
        # Two consumers, and only one of them was being fed. The MAP draws a
        # flag with <img src="fl/xxx.svg"> — those are the files above. The
        # «who governed» table on a place page does something different: it
        # puts the art INLINE, from a single fetch of era-flags.json, because
        # eighteen <img> tags for one Croatian era is eighteen requests for
        # 26x17 pictures.
        #
        # That file used to sit in site/public and was deleted on 10 October
        # by the commit that fixed a real cold-cache bug — build.py had been
        # READING site/public/era-flags.json, a file it also wrote, so a cold
        # deploy read nothing. The read was moved to data/, which was right,
        # and the public copy was removed to prove the fix. The build went
        # green and stayed green: nothing in the pipeline fetches a URL, so
        # nothing noticed that the BROWSER's fetch of era-flags.json had
        # started returning 404 and every flag swatch on every place page had
        # gone blank. David found it in a screenshot of Senj three days later.
        #
        # So it is written here, from the same `_fa` the shards come from,
        # with the same entity repair. Written, never read — the circular
        # dependency that caused the original bug does not come back, because
        # the read above is from data/ and this is output only.
        _blob = {_slug: {_id: _xml_entities(_svg)
                         for _id, _svg in (_fa.get(_slug) or {}).items()}
                 for _slug in _all}
        _bp = os.path.join(OUT, "era-flags.json")
        with open(_bp, "w", encoding="utf-8") as fh:
            json.dump({"note": "Inline flag art for the «who governed» table. "
                               "The map uses fl/*.svg instead; see build.py.",
                       "art": _blob}, fh, ensure_ascii=False, separators=(",", ":"))
        print(f"era-flags.json  {os.path.getsize(_bp)/1024:8.1f} KB  the same "
              f"{_n} images in one fetch, for the inline «who governed» table")
    except (FileNotFoundError, KeyError) as _e:
        # Not fatal: the table degrades to the words it always had.
        print(f"era flags not written ({_e}) — the «who governed» table will "
              f"show no flags")

    # Wikidata's archives, served separately and drawn differently, because
    # 4,929 unchecked rows beside 178 checked ones would make the checked ones
    # mean nothing.
    try:
        wda = json.load(open("data/archives-wikidata.json"))
    except FileNotFoundError:
        wda = {"archives": []}
    json.dump(wda, open(os.path.join(OUT, "archives-wikidata.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    # OpenStreetMap's, in their own file because ODbL is share-alike and
    # everything else here is CC0.
    try:
        osm = json.load(open("data/archives-osm.json"))
    except FileNotFoundError:
        osm = {"archives": []}
    json.dump(osm, open(os.path.join(OUT, "archives-osm.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    # Region-scoped Wikidata features — cemeteries, churches, libraries. Each
    # is its own file and its own toggle, because they answer different
    # questions and a reader should be able to ask one at a time.
    feats = {}
    for name in ("cemeteries", "churches", "libraries"):
        for suffix in ("wikidata", "osm"):
            try:
                v = json.load(open(f"data/{name}-{suffix}.json"))
            except FileNotFoundError:
                continue
            json.dump(v, open(os.path.join(OUT, f"{name}-{suffix}.json"), "w"),
                      ensure_ascii=False, separators=(",", ":"))
            feats[f"{name}-{suffix}"] = v

    # One file the PAGE TEMPLATES read at build time, holding every place in
    # full. It lands in src/, not public/, because it must never be served: the
    # browser fetches p/<id>.json one place at a time and has no use for two
    # and a half megabytes of the other 1,238.
    #
    # This exists because the map was invisible. Every place lived only inside
    # a JSON file that JavaScript fetched, so a crawler — and a reader with no
    # JavaScript, and anyone who wanted to LINK to a place — saw six pages
    # where there are more than a thousand things to say.
    src = os.path.join("site", "src", "data")
    os.makedirs(src, exist_ok=True)
    # WITHOUT THE TWO BIGGEST FIELDS, BECAUSE NINE PAGES IMPORT THIS FILE.
    #
    # places-full.json reached 143 MB and the build died stringifying it:
    # "Zone Allocation failed - process out of memory". 54 MB of it was the
    # volumes and 81 MB the FamilySearch collections — and both already live
    # in public/p/<id>.json, which is fetched per place by the map and read
    # from disk by the place page. Nothing read `volumes` off this file at
    # all, and only the place page read `fs`, which it can take from the
    # detail file it already opens.
    #
    # 143 MB to 8, paid by every one of the nine pages that import it.
    _slim = [{k: v for k, v in d.items() if k not in ("volumes", "fs")}
             for d in details]
    json.dump({"places": _slim}, open(os.path.join(src, "places-full.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    json.dump({"collections": FS}, open(os.path.join(src, "collections-full.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))

    # THE CONTRIBUTED DIRECTORY. David's own CSV of named collections at named
    # repositories — 1,399 rows, of which 969 survived having their links
    # tried. It is kept apart from everything else in this file and labelled
    # as contributed wherever it appears, because its descriptions are his
    # rather than an archive's and nobody has opened the volumes behind them.
    # Optional: the atlas builds perfectly well without it.
    try:
        directory = json.load(open("data/directory.json"))
    except FileNotFoundError:
        directory = {"rows": [], "checked": None, "counts": {}}
    json.dump(directory, open(os.path.join(src, "directory.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    print(f"directory       {len(directory['rows'])} contributed rows "
          f"in {len({c for r in directory['rows'] for c in r['countries']})} countries")

    # ---- the gazetteer, sharded on three letters -------------------------
    # 48,906 places and 212,101 former names will not ride in the index that
    # draws the map, and must not: this is a search corpus, touched only when
    # somebody types something the shelf cannot answer.
    #
    # TWO LETTERS WAS THE OBVIOUS SHARD AND IT WAS WRONG — 44 MB in 824 files,
    # the biggest of them 1.4 MB, which is not a search-as-you-type, it is a
    # download. Three letters, and a place stored ONCE per shard rather than
    # once per name form, is the same corpus in a fraction of the bytes.
    #
    # A place lands in every shard one of its names begins in: Bratislava is in
    # `bra`, `pre`, `poz` and `pos`, which is precisely the point — somebody
    # holding a document that says Pressburg types P-R-E.
    gz = os.path.join(OUT, "g")
    shutil.rmtree(gz, ignore_errors=True)
    os.makedirs(gz)
    gaz = gaz_early
    gpairs = []
    # THE TIME ZONE OF EVERY GAZETTEER PLACE, from the sidecar scripts/place_tz.py writes. It is refused whole
    # (no zone for anything) when it does not belong to this exact gazetteer, rather than put a zone on the wrong
    # place; check-data.py fails on that so it cannot go unnoticed.
    import place_tz as _place_tz
    _tzdoc = _place_tz.load_sidecar()
    _tzfn = _place_tz.lookup_for(_tzdoc, gaz) if gaz else None
    _tzlookup = None
    _tzdelta = 0
    if _tzfn is not None:
        _tzlookup = (_tzdoc, {i: z for i, z in _tzdoc["delta"]})
    elif _tzdoc is not None:
        print("place-timezones   SIDECAR DOES NOT MATCH THE GAZETTEER: no time zones written (run scripts/place_tz.py)")
    for gi, r in enumerate(gaz):
        # TWO LISTS, BECAUSE THEY ARE TWO DIFFERENT JOBS, and conflating them
        # caused this bug twice running. `a` is what a reader SEES: a curated
        # dozen, de-duplicated so that six spellings of Breslavia do not crowd
        # out Boroszlo. `q` is what the search MATCHES: every form GeoNames
        # knows, all seventy-five of Wrocław's, folded.
        #
        # Curating the match list is what lost Breslau and Pressburg — the
        # cluster representative is the shortest form, which is usually right
        # for display and catastrophic for matching, because "Breslu" is not
        # the word on anybody's certificate and "Breslau" is.
        rec = [r["n"], r["y"], r["x"], r["k"], r["a"], r["q"]]
        # A SEVENTH SLOT, ADDED ONLY WHEN THERE IS SOMETHING TO PUT IN IT.
        # Every reader of this array indexes it positionally, so appending is
        # the one safe change: an older shard is six long and reads exactly as
        # it did. `isl` says the row is an island rather than a town.
        #
        # THEN TWO MORE, FOR THE PLACE-SEARCH API (workers/api, `atlas_place`), trimmed from the right so a row
        # that has nothing to say in them stays as short as it was:
        #   [7] population size, as the NUMBER OF DIGITS of the GeoNames population (0 = none recorded; 4 = a
        #       town of 1,000 to 9,999; 7 = a city of millions). It orders namesakes (Salisbury) and nothing
        #       else; it is not a count, and the shard does not carry one.
        #   [8] the IANA time-zone index (into /timezones.json `zones`), present ONLY when the place's zone is
        #       not its country's default. Croatia, Italy, Zimbabwe: never present. Mexico, the US, Russia: often.
        #       A row with no [8] reads /timezones.json `country[cc]`.
        # Slot 6 is "" when only 7 or 8 is wanted, which every reader treats as «not an island».
        if _tzlookup is not None:
            _zi = _tzlookup[1].get(gi)
            if _zi is not None:
                _tzdelta += 1
        else:
            _zi = None
        _digits = len(str(int(r["p"]))) if r.get("p") else 0
        # Trim from the right, but a zone index of 0 is a real zone (Africa/Abidjan) and -1 means «no zone»: only
        # None, a zero size and an empty island flag are «nothing to say».
        _tail = [r.get("f") or "", _digits, _zi]
        if _tail[2] is None:
            _tail.pop()
            if _tail[1] == 0:
                _tail.pop()
                if _tail[0] == "":
                    _tail.pop()
        rec.extend(_tail)
        for form in set(r["q"].split(" ")):
            gpairs.append((form, rec))
    gbytes, gdeep, gfat = write_shards(gz, gpairs, byword=True)
    SHARDS["g"] = {"deep": gdeep, "fat": gfat, "byword": True}
    # /timezones.json: what the [8] slot and the country defaults mean. Small (about 5 KB), published once.
    if _tzlookup is not None:
        _td = _tzlookup[0]
        json.dump({"note": _td["note"], "built": _td["built"], "method": _td["method"],
                   "source": "GeoNames gazetteer coordinates; zone boundaries from timezone-boundary-builder via timezonefinder",
                   "licence": "Places CC BY 4.0 (GeoNames). Zone boundaries ODbL 1.0 (timezone-boundary-builder, (c) OpenStreetMap contributors): attribution required.",
                   "zones": _td["zones"], "country": _td["country"]},
                  open(os.path.join(OUT, "timezones.json"), "w"), ensure_ascii=False, separators=(",", ":"))
        print(f"timezones       {len(_td['zones'])} zones, {_tzdelta:,} places off their country's default")

    # ---- settlements inside a region: findable, never drawn ---------------
    rs = os.path.join(OUT, "rs")
    shutil.rmtree(rs, ignore_errors=True)
    os.makedirs(rs)
    try:
        sett = json.load(open("data/region-settlements.json"))["settlements"]
    except FileNotFoundError:
        sett = []
    rshards, rsbytes = {}, 0
    _rg = json.load(open("data/regions.json"))["regions"]
    _strict = {x["id"]: x.get("countries", []) for x in _rg if x.get("strict")}
    for r in sett:
        rid = r["r"]
        if rid in _strict and r["k"] not in _strict[rid]:
            # The stored file predates the rule in geo.region_for: ask again, and drop what no region holds.
            rid = region_for(_rg, r["y"], r["x"], r["k"])
            if not rid:
                continue
        elif rid == "kvarner":
            # Stored against the older, larger ring, which took in Gorski Kotar and the Sušak side: ask the rings again.
            rid = region_for(_rg, r["y"], r["x"], r["k"]) or rid
        rec = {"n": r["n"], "y": r["y"], "x": r["x"], "k": r["k"], "r": rid}
        for form in set(r["q"].split(" ")):
            k = shard_key(form)
            if k:
                rshards.setdefault(k, []).append(rec)
    for k, rows in rshards.items():
        seen, uniq = set(), []
        for r in rows:
            key = (r["n"], r["y"])
            if key not in seen:
                seen.add(key)
                uniq.append(r)
        blob = json.dumps(uniq, ensure_ascii=False, separators=(",", ":"))
        rsbytes += len(blob.encode())
        open(os.path.join(rs, k + ".json"), "w").write(blob)

    # ---- ONE MARKER PER COUNTRY, so nowhere answers with nothing ----------
    # «At least a marker on a country even if no volume is available» — and the
    # reason it matters is Libya. Libya has a FamilySearch research guide, a
    # GenWeb project and a DNA group, and this map showed empty ground, because
    # a marker here has always meant «a place with volumes» and Libya has none.
    #
    # A country is a place too. It carries the coarsest possible answer — whose
    # national archive, which research guide, what this atlas holds for it —
    # and the coarsest answer is enormously better than a blank.
    #
    # FAMILYSEARCH'S COUNTRY GUIDE IS A TEMPLATE, NOT A HARVEST.
    # familysearch.org/en/wiki/<Country>_Genealogy exists for every country;
    # verified in a browser because the URL soft-404s to a JavaScript shell and
    # its API is behind a bot gate. Libya returns 2,846 characters of guide,
    # «Nonesuchland» returns 568 and «there is currently no text in this page».
    # The template is only used where this map holds a name FamilySearch would
    # recognise — an abbreviation like «Dem. Rep. Congo» gets no link rather
    # than a dead one.
    FS_WIKI = {
        "Dem. Rep. Congo": "Democratic Republic of the Congo",
        "Central African Rep.": "Central African Republic",
        "Eq. Guinea": "Equatorial Guinea", "S. Sudan": "South Sudan",
        "W. Sahara": "Western Sahara", "Bosnia and Herz.": "Bosnia and Herzegovina",
        "Czechia": "Czech Republic", "Dominican Rep.": "Dominican Republic",
        "Solomon Is.": "Solomon Islands", "Falkland Is.": "Falkland Islands",
        "Fr. Polynesia": "French Polynesia", "N. Cyprus": "Cyprus",
        "Macedonia": "North Macedonia", "Côte d'Ivoire": "Ivory Coast",
        "Cabo Verde": "Cape Verde", "eSwatini": "Eswatini",
        "Timor-Leste": "East Timor", "Myanmar": "Myanmar",
        "St. Vin. and Gren.": "Saint Vincent and the Grenadines",
        "Antigua and Barb.": "Antigua and Barbuda",
        "Trinidad and Tobago": "Trinidad and Tobago",
        "São Tomé and Principe": "Sao Tome and Principe",
        "Turks and Caicos Is.": "Turks and Caicos Islands",
        "Br. Indian Ocean Ter.": None, "Fr. S. Antarctic Lands": None,
        "Antarctica": None, "Heard I. and McDonald Is.": None,
        "S. Geo. and the Is.": None, "Indian Ocean Ter.": None,
        "Ashmore and Cartier Is.": None, "Siachen Glacier": None,
        "Bajo Nuevo Bank": None, "Serranilla Bank": None,
        "Scarborough Reef": None, "Spratly Is.": None,
        "Coral Sea Is.": None, "Clipperton I.": None,
        "Cyprus U.N. Buffer Zone": None, "Dhekelia": None, "Baikonur": None,
        "Akrotiri": None, "Brazilian I.": None, "USNB Guantanamo Bay": None,
    }
    cpts, placed, colled = [], collections.Counter(), collections.Counter()
    for _p in places:
        if _p.get("country"):
            placed[_p["country"]] += 1
            colled[_p["country"]] += len(_p.get("collections") or [])
    cols_by_cc = collections.Counter()
    for _c in json.load(open("data/collections.json"))["collections"]:
        for _k in _c.get("countries", []):
            cols_by_cc[_k] += 1
    prov_by_cc = collections.Counter()
    for _pv in providers["providers"]:
        for _k in _pv.get("countries", []):
            if _k != "*":
                prov_by_cc[_k] += 1
    for iso, v in json.load(open("data/countries.json"))["countries"].items():
        rings = v.get("rings") or []
        if not rings:
            continue
        big = max(rings, key=len)
        lat = sum(q[1] for q in big) / len(big)
        lon = sum(q[0] for q in big) / len(big)
        name = v["name"]
        wiki = FS_WIKI.get(name, name)
        rec = {"cc": iso, "n": name, "y": round(lat, 4), "x": round(lon, 4),
               "p": placed.get(iso, 0), "v": colled.get(iso, 0),
               "c": cols_by_cc.get(iso, 0), "s": prov_by_cc.get(iso, 0),
               "w": len(wa_by_cc.get(iso, []))}
        if wiki and "." not in wiki:
            rec["fs"] = wiki.replace(" ", "_")
        cpts.append(rec)
    json.dump({"note": ("One point per country, so that clicking anywhere answers "
                        "with something. p=places drawn v=volumes walked "
                        "c=collections covering it s=curated sources w=national "
                        "archives fs=FamilySearch research-guide slug."),
               "countries": sorted(cpts, key=lambda r: r["n"])},
              open(os.path.join(OUT, "country-points.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))

    # ---- a national source for every country there is one for -------------
    # 38 countries had a named national source and 199 had nothing but the
    # worldwide services, which cover everywhere and therefore say nothing
    # about anywhere. These are Wikidata's national archives and national
    # libraries: 393 institutions across 164 countries, each with a website
    # that answered when it was asked.
    #
    # THEY ARE KEPT SEPARATE FROM THE 195 CURATED PROVIDERS ON PURPOSE. Those
    # have been looked at; these have had their door rattled once. Mixing them
    # would quietly downgrade the ones somebody checked.
    try:
        wa = json.load(open("data/world-archives.json"))
        # ALREADY GROUPED, SIX HUNDRED LINES ABOVE. wa_by_cc is built from this
        # same file where the country points need its counts, and this block
        # then appended every row into it a SECOND time — so the shipped file
        # held 786 rows where the source has 393, and every country panel
        # listed each archive twice. France showed «Archives nationales» three
        # times, two of them the same dead URL, and a reader clicking the first
        # got nothing: the duplicate was not merely untidy, it put a link
        # recorded as `unreachable` above the one that works.
        #
        # 393 duplicate rows across 164 countries; Bulgaria had 23, Hungary 20.
        # Group once, use it twice.
        by_cc = wa_by_cc
        json.dump({"note": wa["note"], "source": wa["source"],
                   "licence": wa["licence"], "harvested": wa["harvested"],
                   "byCountry": by_cc},
                  open(os.path.join(OUT, "world-archives.json"), "w"),
                  ensure_ascii=False, separators=(",", ":"))
        n_wa, n_wacc = len(wa["archives"]), len(by_cc)
    except FileNotFoundError:
        n_wa = n_wacc = 0

    # ---- Estonia's kihelkonnad: findable, and never drawn -----------------
    # 113 parishes and 11 historic counties, from the National Archives' own
    # search vocabulary. They carry NO COORDINATES because the archive
    # publishes none and inventing them would be worse than a flat list, so
    # they are pure name-resolution: type «Apukalna» and be told it is a
    # parish of Valmiera, which is a county of Livonia and is in LATVIA today.
    # That last part is the whole value — the governorate boundary did not
    # follow the modern one, and a researcher who assumes it did looks in the
    # wrong national archive.
    ee = os.path.join(OUT, "ee")
    shutil.rmtree(ee, ignore_errors=True)
    os.makedirs(ee)
    try:
        est = json.load(open("data/estonia-parishes.json"))
    except FileNotFoundError:
        est = {"parishes": [], "counties": []}
    eshards, ebytes = {}, 0
    for n in est["parishes"]:
        rec = {"n": n, "k": "parish"}
        k = shard_key(fold(n))
        if k:
            eshards.setdefault(k, []).append(rec)
    for n in est["counties"]:
        rec = {"n": n, "k": "county"}
        k = shard_key(fold(n))
        if k:
            eshards.setdefault(k, []).append(rec)
    for k, rowlist in eshards.items():
        blob = json.dumps(rowlist, ensure_ascii=False, separators=(",", ":"))
        ebytes += len(blob.encode())
        open(os.path.join(ee, k + ".json"), "w").write(blob)

    # ---- Scotland's civil parishes: findable, and never drawn -------------
    # 871 of them, harvested from data.gov.uk in September and then read by
    # nothing at all — the file sat in data/ while the map could not answer
    # the name of a single Scottish parish.
    #
    # NOT DRAWN, for the reason Italy's comuni are not: the index is at its
    # budget and Scotland already has its dots. But the civil parish is the
    # unit every Scottish record names — the OPRs, the statutory registers
    # and the censuses are all filed by it — so a reader holding one and
    # getting nothing back is the map failing at its own question. These
    # carry coordinates, unlike Estonia's, so a hit can say where it is.
    sc = os.path.join(OUT, "sc")
    shutil.rmtree(sc, ignore_errors=True)
    os.makedirs(sc)
    try:
        scot = json.load(open("data/scotland-parishes.json"))["parishes"]
    except FileNotFoundError:
        scot = []
    sshards, sbytes = {}, 0
    for pr in scot:
        rec = {"n": pr["n"], "y": pr.get("y"), "x": pr.get("x"),
               "c": pr.get("code", "")}
        k = shard_key(fold(pr["n"]))
        if k:
            sshards.setdefault(k, []).append(rec)
    for k, rowlist in sshards.items():
        blob = json.dumps(rowlist, ensure_ascii=False, separators=(",", ":"))
        sbytes += len(blob.encode())
        open(os.path.join(sc, k + ".json"), "w").write(blob)
    print(f"sc/*.json       {sbytes/1024:8.1f} KB  {len(sshards)} shards, "
          f"{len(scot)} Scottish civil parishes — findable, not drawn")

    # ---- Italy's comuni: findable, and never drawn ------------------------
    # 7,894 of them. NOT DRAWN, for two reasons that point the same way. The
    # index is at 741 KB of an 800 KB budget and these would burst it; and the
    # province is already on the map, which is the rung Antenati files by, so
    # a dot per comune would be seven thousand markers restating what the
    # province dot already says.
    #
    # What they are worth is the NAME. Istat records the official other
    # language a comune answers to — Bolzano is Bozen, Sterzing is Vipiteno,
    # and a strip around Trieste and Gorizia is Slovene — which is this atlas's
    # founding problem happening inside a country nobody thinks of as having
    # changed. And the historic province code, because an archive is filed
    # under the province of its day rather than the province of now.
    cd = os.path.join(OUT, "it")
    shutil.rmtree(cd, ignore_errors=True)
    os.makedirs(cd)
    try:
        ital = json.load(open("data/italy-comuni.json"))["comuni"]
    except FileNotFoundError:
        ital = []
    ishards, ibytes = {}, 0
    for c in ital:
        rec = {"n": c["n"], "p": c.get("prov", ""), "r": c.get("reg", "")}
        if c.get("a"):
            rec["a"] = c["a"]
        forms = {fold(c["n"])} | {fold(x) for x in c.get("a", [])}
        for form in forms:
            k = shard_key(form)
            if k:
                ishards.setdefault(k, []).append(rec)
    for k, rowlist in ishards.items():
        blob = json.dumps(rowlist, ensure_ascii=False, separators=(",", ":"))
        ibytes += len(blob.encode())
        open(os.path.join(cd, k + ".json"), "w").write(blob)

    # ---- Ireland's townlands: findable, and never drawn -------------------
    # 60,883 of them, which is why they are not drawn — they would outnumber
    # every other dot on this map by ten to one and turn Ireland into a solid
    # block. But a townland is the unit an Irish family record actually names,
    # so being unable to answer one would be a hole exactly where this atlas
    # claims to be useful.
    #
    # The county and the civil parish ride with every row and they are the
    # point, not decoration: «Glebe» is the name of 213 different townlands and
    # «Newtown» of 157. A townland is not an address until you know which one.
    td = os.path.join(OUT, "t")
    shutil.rmtree(td, ignore_errors=True)
    os.makedirs(td)
    try:
        irl = json.load(open("data/ireland-osm.json"))
    except FileNotFoundError:
        irl = {"townlands": []}
    tshards, tbytes = {}, 0
    for t in irl["townlands"]:
        rec = {"n": t["n"], "y": t["y"], "x": t["x"]}
        for k in ("co", "cp", "bar"):
            if t.get(k):
                rec[k] = t[k]
        forms = {fold(t["n"])} | {fold(x) for x in t.get("a", [])}
        for form in forms:
            k = shard_key(form)
            if k:
                tshards.setdefault(k, []).append(rec)
    for k, rowlist in tshards.items():
        blob = json.dumps(rowlist, ensure_ascii=False, separators=(",", ":"))
        tbytes += len(blob.encode())
        open(os.path.join(td, k + ".json"), "w").write(blob)

    # ---- one outline per country, fetched when a name needs it -------------
    # A SURNAME SEARCH HAD NOTHING TO DRAW. «Lerena» would find the name,
    # report it attested in Argentina, Spain, Uruguay and the United States,
    # and leave the map showing wherever it happened to be — which, because of
    # a second bug, was a village in Nigeria. The one thing a map can do that a
    # list cannot is SHOW you the four countries at once, and it could not,
    # because it had no country geometry on the client at all.
    #
    # data/countries.json is 1.6 MB of Natural Earth rings and must not ride in
    # the index. Split one file per country: a search touches two to six of
    # them and fetches exactly those.
    cdir = os.path.join(OUT, "c")
    shutil.rmtree(cdir, ignore_errors=True)
    os.makedirs(cdir)
    cbytes, cn = 0, 0
    for iso, v in json.load(open("data/countries.json"))["countries"].items():
        rings = v.get("rings") or []
        if not rings:
            continue
        # Coarse enough to read at world zoom and small enough to fetch: every
        # third point for anything with points to spare.
        #
        # THINNING USED TO DELETE TWENTY-THREE COUNTRIES. The rule was «every
        # third point, and a ring that survives to fewer than four is a rock»,
        # and Natural Earth gives a small territory six to nine points to begin
        # with — so at step three they came out as two or three and were
        # dropped whole. Malta, Singapore, Monaco, San Marino, the Vatican,
        # Nauru, Barbados, Grenada, the Seychelles, Jersey, Guernsey and a
        # dozen more had geometry in data/countries.json and no shard on the
        # map. They are not rocks; they are places people come from, and the
        # flags atlas draws flags for several of them.
        #
        # So the step is only taken when there is something to take it from —
        # 24 points or more, which leaves every large country's output exactly
        # as it was — and three points is the floor, because three points is a
        # polygon and four was an arbitrary one.
        #
        # AND PRECISION HAS TO FOLLOW SIZE. Two decimal places is about 1.1 km,
        # which is fine for France and erases the Vatican, whose whole span is
        # 0.011° — roughly one rounding step. Anything under a degree across
        # gets four places, about 11 m, and costs a few hundred bytes.
        span = max(max(p[0] for r in rings for p in r) - min(p[0] for r in rings for p in r),
                   max(p[1] for r in rings for p in r) - min(p[1] for r in rings for p in r))
        prec = 2 if span >= 1.0 else 4
        thin = []
        for ring in rings:
            step = 3 if len(ring) >= 24 else 1
            r = [[round(p[0], prec), round(p[1], prec)] for p in ring[::step]]
            if len(r) >= 3:
                thin.append(r)
        if not thin:
            continue
        lons = [p[0] for r in thin for p in r]
        lats = [p[1] for r in thin for p in r]
        blob = json.dumps({"n": v["name"], "rings": thin,
                           "box": [round(min(lats), 3), round(min(lons), 3),
                                   round(max(lats), 3), round(max(lons), 3)]},
                          ensure_ascii=False, separators=(",", ":"))
        cbytes += len(blob.encode())
        cn += 1
        open(os.path.join(cdir, iso.lower() + ".json"), "w").write(blob)

    # ---- districts nobody drew: findable, never drawn ---------------------
    # 17,320 second-level divisions no collection names. Undrawn for the reason
    # in promote-admin-divisions.py — one collection filed under a state would
    # otherwise stamp an identical dot on every district inside it — but a
    # reader holding «Kreis Bomst» or «partido de Chascomús» still gets told
    # what it is, which country now holds it, and which first-level division it
    # sits in, and that last one is the rung a collection is actually filed at.
    ad = os.path.join(OUT, "a")
    shutil.rmtree(ad, ignore_errors=True)
    os.makedirs(ad)
    try:
        undrawn = json.load(open("data/admin-undrawn.json"))["divisions"]
    except FileNotFoundError:
        undrawn = []
    ashards, abytes = {}, 0
    for d in undrawn:
        rec = {"n": d["name"], "y": d["lat"], "x": d["lon"], "k": d["cc"]}
        if d.get("adm1"):
            rec["p"] = d["adm1"]
        forms = {fold(d["name"])}
        if d.get("adm1"):
            forms.add(fold(d["adm1"]))
        for form in forms:
            for word in form.split():
                k = shard_key(word)
                if k:
                    ashards.setdefault(k, []).append(rec)
    for k, rows in ashards.items():
        seen, uniq = set(), []
        for r in rows:
            key = (r["n"], r["k"])
            if key not in seen:
                seen.add(key)
                uniq.append(r)
        blob = json.dumps(uniq, ensure_ascii=False, separators=(",", ":"))
        abytes += len(blob.encode())
        open(os.path.join(ad, k + ".json"), "w").write(blob)

    # ---- the flag timelines, published so the map can search them ---------
    # data/flag-eras.json is the source of truth, extracted once from the 245
    # pages in site/public/flags/ and committed. It is COPIED here rather than
    # regenerated, because regenerating on every build would put a parser for
    # hand-written prose on the critical path of a forty-minute deploy — and
    # because check-data.py already fails when the pages and the data disagree,
    # which is the guarantee that matters.
    try:
        _fe = json.load(open("data/flag-eras.json"))
        json.dump(_fe, open(os.path.join(OUT, "flag-eras.json"), "w"),
                  ensure_ascii=False, separators=(",", ":"))
        print(f"flag-eras         {_fe['counts']['eras']:,} eras over "
              f"{_fe['counts']['pages']} pages, "
              f"{_fe['counts']['withYears']:,} with a usable year")
    except FileNotFoundError:
        pass

    # The cards under the map — 210 countries, 34 hubs and their flags.
    #
    # AND WHAT THIS ATLAS HOLDS FOR EACH HUB, computed here rather than
    # extracted, because it is a fact about the records and it changes with
    # every harvest. David: «a user is typically going to want to find records
    # from hubs and it's well structured to do this» — which is right, and the
    # hub is a better unit than a country for the question a researcher
    # actually has. Somebody chasing a Habsburg ancestor does not know whether
    # the parish ended up in Austria, Hungary, Croatia or Romania; the hub
    # spans exactly that uncertainty.
    #
    # MATCHED ON THE COUNTRY NAME, WHICH IS NOT FREE. The flags data names
    # countries in its own words and this atlas names them in the ISO table's.
    # Where they disagree the country contributes nothing to its hub's total —
    # silently — so the aliases below exist and the count of what still fails
    # is printed rather than swallowed.
    try:
        _fi = json.load(open("data/flag-index.json"))
        # HAND-WRITTEN, AND IT HAS TO BE. This atlas names countries the way
        # Natural Earth does — «Bosnia and Herz.», «Dominican Rep.», «St. Vin.
        # and Gren.» — and the flags data names them in full. A fuzzy matcher
        # over the gap proposed Scotland→Poland, Wales→Maldives, Roman
        # Empire→Romania and Northern Ireland→North Korea, which is the same
        # answer this project already refused when matching polities to
        # Wikidata. Every line below was read off both lists.
        # AND THE HUBS DISAGREE WITH THEMSELVES ABOUT THEIR OWN NAMES.
        # A hub card is headed «Baltic States» while the countries beneath it are
        # filed under «Baltics»; «Pacific & Oceania» against «Pacific»; «Central
        # Africa & the Indian Ocean» against the same without the «the». Three
        # words of drift, and 24 countries — three Baltic, fourteen Pacific, seven
        # Central African — contributed nothing to their own hub, so those cards
        # carried no record counts at all and no archives. It looked like missing
        # data and was a missing «the».
        #
        # European Union, the Schengen Area and the European Economic Area are NOT
        # here and are not a bug: `hub` is one field per country and those are
        # membership groupings that overlap the geographic hubs. A card with no
        # counts is the honest answer until they are modelled as memberships.
        _HUB_ALIAS = {
            "Baltics": "Baltic States",
            "Pacific": "Pacific & Oceania",
            "Central Africa & Indian Ocean": "Central Africa & the Indian Ocean",
        }

        _ALIAS = {
            "Antigua and Barbuda": "Antigua and Barb.",
            "Bosnia & Herzegovina": "Bosnia and Herz.",
            "Cape Verde": "Cabo Verde",
            "Central African Republic": "Central African Rep.",
            "Democratic Republic of the Congo": "Dem. Rep. Congo",
            "Republic of the Congo": "Congo",
            "Dominican Republic": "Dominican Rep.",
            "Equatorial Guinea": "Eq. Guinea",
            "Eswatini": "eSwatini",
            "Marshall Islands": "Marshall Is.",
            "Saint Kitts and Nevis": "St. Kitts and Nevis",
            "Saint Vincent and the Grenadines": "St. Vin. and Gren.",
            "Solomon Islands": "Solomon Is.",
            "South Sudan": "S. Sudan",
            "São Tomé & Príncipe": "São Tomé and Principe",
            "The Gambia": "Gambia",
            "United States": "United States of America",
            "Vatican City": "Vatican",
            # The home nations have records and no ISO2 of their own here, so
            # they resolve to GB and the hub dedupes rather than counting
            # Britain three times.
            "Scotland": "United Kingdom",
            "Wales": "United Kingdom",
            "Northern Ireland": "United Kingdom",
            "England": "United Kingdom",
        }
        # Polities with no modern country at all. Not a mismatch to be fixed —
        # there is no ISO2 for the Ottoman Empire — so they are named here and
        # excluded from the count of failures, which would otherwise read as
        # thirty-one broken aliases forever.
        _HISTORICAL = {
            "Ancient Egypt", "British Empire", "Dominion of Newfoundland",
            "Kingdom of Hawaii", "Kingdom of Sikkim", "Mongol Empire",
            "Mughal Empire", "Ottoman Empire", "Persian Empire",
            "Roman Empire", "Ryukyu Kingdom", "Spanish Empire", "Tannu Tuva",
        }
        _n2cc = {v: k for k, v in (idx.get("countries") or {}).items()}
        _bycc = {}
        for _p in index:
            if _p.get("cc"):
                _bycc.setdefault(_p["cc"], []).append(_p)
        _hubagg, _unmatched = {}, []
        for _c in _fi["countries"]:
            _h = _c.get("hub")
            if not _h:
                continue
            _h = _HUB_ALIAS.get(_h, _h)
            _nm = _ALIAS.get(_c["name"], _c["name"])
            _cc = _n2cc.get(_nm)
            _a = _hubagg.setdefault(_h, {"countries": 0, "places": 0,
                                         "volumes": 0, "ccs": []})
            _a["countries"] += 1
            if not _cc:
                if _c["name"] not in _HISTORICAL:
                    _unmatched.append(_c["name"])
                continue
            if _cc not in _a["ccs"]:
                _a["ccs"].append(_cc)
            else:
                continue          # already counted for this hub, e.g. the home nations
            _rows = _bycc.get(_cc, [])
            _a["places"] += len(_rows)
            _a["volumes"] += sum((_r.get("v") or 0) for _r in _rows)
        # AND THE ARCHIVES THAT ACTUALLY HOLD THE PAPER FOR THAT HUB.
        # David, twice: «for the hubs can we also include the volume/sources
        # etc links and references. A user is typically going to want to find
        # records from hubs and it's well structured to do this.» Until now a
        # hub card carried three numbers and nowhere to go — which is the
        # question it raises and does not answer.
        #
        # Ordered by what a researcher should try first: a national archive
        # before a regional one before anything else, and within a rank the
        # ones somebody has actually surveyed, because an unsurveyed row
        # cannot say what it costs to look. Named, not counted: «Arhiv
        # Jugoslavije» is a lead and «14 archives» is not.
        _RANKS = ["national-archive", "regional-archive", "state-archive",
                  "church-archive", "library", "university"]
        def _srcrank(_p):
            _k = _p.get("kind") or ""
            return (_RANKS.index(_k) if _k in _RANKS else len(_RANKS),
                    0 if (_p.get("access") or "unsurveyed") != "unsurveyed" else 1,
                    (_p.get("name") or "").lower())
        _bycc_prov = {}
        for _p in providers["providers"]:
            for _pc in (_p.get("countries") or []):
                _bycc_prov.setdefault(_pc, []).append(_p)

        for _h in _fi["hubs"]:
            _a = _hubagg.get(_h["name"])
            if _a:
                _h["holds"] = {"countries": _a["countries"], "places": _a["places"],
                               "volumes": _a["volumes"], "ccs": sorted(_a["ccs"])}
                _seen, _srcs = set(), []
                for _pc in sorted(_a["ccs"]):
                    for _p in sorted(_bycc_prov.get(_pc, []), key=_srcrank):
                        if _p["id"] in _seen:
                            continue
                        _seen.add(_p["id"])
                        _srcs.append({"id": _p["id"], "name": _p["name"],
                                      "cc": _pc, "kind": _p.get("kind") or "",
                                      "access": _p.get("access") or "unsurveyed"})
                        if len([x for x in _srcs if x["cc"] == _pc]) >= 2:
                            break          # two per country, so no one country floods a hub
                # How many there are in total, so the card can say «showing 8
                # of 41» rather than implying eight is all of them.
                _all = set()
                for _pc in _a["ccs"]:
                    for _p in _bycc_prov.get(_pc, []):
                        _all.add(_p["id"])
                if _srcs:
                    _h["holds"]["sources"] = _srcs[:14]
                    _h["holds"]["sourceCount"] = len(_all)
        _withheld = sum(1 for _h in _fi["hubs"] if _h.get("holds"))
        print(f"flag-hubs         {_withheld} of {len(_fi['hubs'])} hubs carry record "
              f"counts; {len(set(_unmatched))} country names did not match the ISO "
              f"table" + (f" ({', '.join(sorted(set(_unmatched))[:4])}…)" if _unmatched else ""))
        json.dump(_fi, open(os.path.join(OUT, "flag-index.json"), "w"),
                  ensure_ascii=False, separators=(",", ":"))
        print(f"flag-index        {_fi['counts']['countries']} countries, "
              f"{_fi['counts']['hubs']} hubs, "
              f"{_fi['counts'].get('withFlag', 0)} drawn flags")
    except FileNotFoundError:
        pass

    # ---- surnames, sharded like the gazetteer -----------------------------
    # Same trick and the same reason: a search corpus is fetched three letters
    # at a time and never rides in the index that draws the map.
    # Read once for the shard merge below. Same file the surname page reads,
    # so the two cannot drift: one source, two consumers.
    try:
        SCTX = json.load(open("data/surname-context.json"))["surnames"]
    except (FileNotFoundError, KeyError):
        SCTX = {}
    # ---- AND WHAT WIKTIONARY SAYS, WHICH IS WIDER -------------------------
    # Wikidata's structured fields reach 10.5% of the corpus and that is its
    # ceiling. Wiktionary is CC BY-SA and covers far more, so the panel gets
    # both: `ctx` for Wikidata, `wk` for Wiktionary, each labelled with who
    # said it. Two sources that disagree are shown disagreeing rather than
    # merged into one confident sentence with nobody's name on it.
    try:
        SWK = json.load(open("data/surname-wiktionary.json"))["surnames"]
    except (FileNotFoundError, KeyError):
        SWK = {}

    # ---- AND WHEN THE NAME WAS WHERE ------------------------------------
    # David: «i thought we had dates the name was at a certain place… we could
    # draw that on a timeline». We do: data/surname-timeline.json.gz, 363,574
    # names, Wikidata humans with a birth date and a birth place resolved to a
    # country. The surname page uses it; the panel could not, for the same
    # reason as the context — it is a 4.3 MB gzip and the panel is client side.
    #
    # THE COUNTS ARE DROPPED ON PURPOSE. The file's own note says to read it
    # as evidence that a name was BORNE in a place at a time and never as how
    # common it was — it over-counts men, the recent, and Europe. A count
    # invites exactly the reading it warns against, so the shard carries the
    # DECADES and nothing else: «Italy, 1550s and 1840s–1970s» is the honest
    # shape of what this data can say.
    try:
        import gzip as _gz
        _tl = json.load(_gz.open("data/surname-timeline.json.gz"))["when"]
        # KEYED LOWER-CASE, AND THIS IS THE TRAP THE SURNAME BRIEF NAMED.
        # Wikidata spells it «De Franceschi»; this atlas's corpus also holds
        # «de Franceschi», and a direct lookup on the display name silently
        # returns nothing for one of them — the panel then shows no timeline
        # for a name that has one, which looks like missing data rather than a
        # missed join. Lower-case only: «Defranceschi» is a DIFFERENT spelling
        # and must not collide with «De Franceschi», which folding away the
        # space would have done.
        STL = {}
        for _n, _ccs in _tl.items():
            _row = {cc: sorted(int(d) for d in decs) for cc, decs in _ccs.items()}
            if _row:
                STL[_n.lower()] = _row
    except (FileNotFoundError, KeyError, OSError):
        STL = {}

    # ---- AND WHEN THE ARCHIVES SAY IT WAS THERE --------------------------
    # The band above is Wikidata's notable people and opens, for Blažević in
    # Croatia, at 1910. The family archives hold Croatian Blaževićs from the
    # 1790s. David: «do 4 - with dates from my archives».
    #
    # KEPT AS A SEPARATE SERIES, NOT POURED INTO THE FIRST. They answer the
    # same question from different evidence and with opposite biases —
    # Wikidata is famous people everywhere, an archive is ordinary people in
    # one family's ground — and a reader can only weigh them if the panel says
    # which is which. Merged, the band would claim a coverage neither source
    # has.
    #
    # Folded on the key, because the corpus canonicalises spellings the
    # archives do not: Žubrinić and Zubrinic are one row here and two there.
    STLA = {}
    try:
        _ad = json.load(open("data/archive-dates.json"))["when"]
        for _n, _ccs in _ad.items():
            _row = {cc: sorted(int(d) for d in decs) for cc, decs in _ccs.items()}
            if not _row:
                continue
            _k = fold(_n)
            _into = STLA.setdefault(_k, {})
            for cc, decs in _row.items():
                _into[cc] = sorted(set(_into.get(cc, [])) | set(decs))
    except (FileNotFoundError, KeyError):
        STLA = {}

    # ---- AND WHERE THE NAME IS FROM, AS FAR AS WE CAN WORK IT OUT --------
    # Wiktionary answered 2.8% of the corpus and was the only origin this map
    # had. scripts/derive-surname-origins.py works one out from what the atlas
    # already holds — the register share, the earliest record, the language
    # Wikidata calls the name, the spelling itself — and reaches 79.7%.
    # Structured, never prose: the panel composes the sentence so the wording
    # can change without rebuilding 940,562 rows.
    # `import gzip as _gzip` happens 200 lines below this, where surnames.json.gz
    # is written — using it here was a NameError that the except clause did not
    # catch, so the build died and the shards kept whatever the previous run
    # had left. Imported where it is used.
    import gzip as _gz_or
    try:
        with _gz_or.open("data/surname-origins.json.gz", "rt", encoding="utf-8") as _fh:
            SORIG = json.load(_fh)["origins"]
        print(f"surname origins  {len(SORIG):,} names")
    except (FileNotFoundError, KeyError, OSError, ValueError):
        SORIG = {}
        print("surname origins  none — /surname/ panels will show no origin")

    sn = os.path.join(OUT, "s")
    shutil.rmtree(sn, ignore_errors=True)
    os.makedirs(sn)
    try:
        surn = json.load(open("data/surnames.json"))
    except FileNotFoundError:
        # A shape the pages can still render. The old fallback had no `counts`,
        # so a missing file did not fail here — it failed four steps later in
        # surnames.astro with «cannot read properties of undefined», on CI
        # only, because locally the file was always sitting there.
        surn = {"surnames": [], "counts": {"surnames": 0, "withVariants": 0,
                                           "withCountries": 0, "curatedLinks": 0,
                                           "withRegisterCount": 0},
                "sources": [], "attestedBy": {}, "licence": "CC0-1.0"}
    # ---- WHICH NAMES HAVE A PAGE, SO THE MAP CAN LINK TO THEM ---------
    # The panel names a surname and had nowhere to send anybody: the
    # surname page exists, with its variants, its timeline and its
    # archives to write to, and the one place a reader meets the name was
    # a dead end.
    #
    # ONLY 23,926 OF 946,575 NAMES HAVE A PAGE, so the link cannot simply
    # be built from the name — it would 404 for all but one in forty. The
    # rule lives in site/src/lib/surname-pages.js, shared by the page and
    # the sitemap because those two had already drifted once and cost
    # 14,384 pages their place in the sitemap.
    #
    # This is a THIRD copy of that rule, in another language, which is
    # exactly the shape of that bug. It is mirrored here rather than
    # fetched because build.py writes these shards long before Astro
    # runs — and check-data.py runs both rules over the corpus and fails
    # the build if they disagree by a single name.
    # The tool's own key (case, spaces, hyphens, apostrophes only; accents stay), which lib/surname-families.js mirrors.
    from surname_variants import form_key as _form_key
    try:
        _cat = json.load(open(_os.path.join(_ROOT, "data", "surname-families.json"), encoding="utf-8"))
        _members = {_form_key(m["form"]) for f in _cat.get("families", []) for m in f.get("members", [])}
    except (OSError, ValueError):
        _members = set()

    def earns_page(r):
        ccs = r.get("countries") or []
        if not ccs:
            return False
        v = r.get("variants") or []
        if any(x.get("how") == "curated" for x in v):
            return True
        if any(c.get("how") == "archive" for c in ccs):
            return True
        if _form_key(str(r.get("n") or "")) in _members:
            return True
        counted = sum(1 for c in ccs if c.get("n") is not None)
        return counted >= 3 and any(x.get("how") == "spelling" for x in v)

    # ONE RECORD PER SURNAME, BUILT ONCE. This used to build the shipped
    # record inside the per-shard loop, so a name reachable under five
    # spellings had its Wikidata context, its timeline and its etymology
    # assembled five times and the five copies written to five files. Now it
    # is assembled once and the same object is referenced from every shard it
    # belongs in, which is also what lets `write_shards` de-duplicate by
    # identity when it splits one.
    spairs = []
    for r in surn["surnames"]:
        # `skel` and `q` are build-time working and the client folds names
        # itself, so shipping them is 440,000 copies of something already
        # known. The full record stays in surnames.json for anyone who
        # wants it; this is a search corpus, not the dataset.
        rec = {kk: vv for kk, vv in r.items() if kk not in ("skel", "q")}
        if earns_page(r):
            rec["pg"] = 1        # the map may link to /surname/<slug>/
        _or = SORIG.get(r["n"])
        if _or:
            rec["or"] = _or
        # ---- WHAT WIKIDATA SAYS THE NAME IS -------------------------
        # David: «why would we not be showing the proper origin of the
        # surname?» We were — on the surname PAGE, which reads
        # data/surname-context.json at build time. The map panel could
        # not: that file is 13 MB and the panel is client-side, so the
        # one place most readers meet a name was the one place that
        # looked like it refused to answer.
        #
        # It rides in the shard the panel already fetches. Only the
        # fields that say something, and only for the 99,560 names that
        # have any — about a tenth of the corpus, so the shards grow by
        # a little and nobody fetches a file they did not want.
        #
        # `q` HERE IS THE WIKIDATA ID, not the folded search key the row
        # was keyed by. Two different `q`s a line apart, which is the
        # kind of thing that reads fine and breaks quietly.
        _c = SCTX.get(r.get("q") or "")
        if _c:
            _keep = {k2: _c[k2] for k2 in ("lang", "kind", "after", "wiki", "q")
                     if _c.get(k2)}
            if _keep:
                rec["ctx"] = _keep
        # Same folded key as SCTX above, and the same reason it rides in
        # the shard rather than being fetched: the file is large and the
        # panel is client-side. Trimmed hard, because this is a search
        # corpus — the language sections, up to three `from=` values per
        # section, and at most two etymons. The surname PAGE reads the
        # whole file and can afford to print all of it.
        _w = SWK.get(r.get("q") or "")
        if _w:
            _wk = {}
            if _w.get("langs"):
                _wk["langs"] = _w["langs"][:6]
            if _w.get("from"):
                _wk["from"] = {k2: v2[:3] for k2, v2 in
                               list(_w["from"].items())[:4]}
            if _w.get("etymon"):
                _wk["etymon"] = _w["etymon"][:2]
            if _wk:
                _wk["cite"] = _w["cite"]
                rec["wk"] = _wk
        # Keyed by the DISPLAY name, not the folded one: the timeline is
        # harvested from Wikidata's own spelling, which is why the surname
        # brief warned that a direct lookup on the folded key silently
        # returns nothing.
        _t = STL.get((r.get("n") or "").lower())
        if _t:
            rec["tl"] = _t
        _ta = STLA.get(r.get("q") or "")
        if _ta:
            rec["tla"] = _ta
        # FOLDED HERE, BECAUSE THE CORPUS'S OWN `q` IS NOT FOLDED THE SAME WAY.
        # build-surnames.py lowercases and strips accents but has no
        # transliteration table, so «Bołman» arrives as `bołman` and «Bøbel»
        # as `bøbel` — 47,105 of 960,005 names differ from what fold() here
        # gives. Sharding those raw put Bołman in `boł` while the client,
        # which folds properly, asked for `bol`; under the old ASCII-only key
        # it was worse, `bom` and `bbe`, and equally unfindable. A sampling
        # test that looked up 952 surnames by their own spelling found 56 of
        # them missing, which is how this surfaced at all.
        #
        # Re-folding costs nothing — fold() of an already-folded ASCII string
        # is itself — and it is the same answer the client computes, which is
        # the only property that matters. The real fix is for the corpus to
        # fold once and correctly; this makes the shards right in the
        # meantime and cannot drift, because both sides now call fold().
        forms = {fold(r["q"]), fold(r["n"])} | {fold(v["n"]) for v in r["variants"]}
        forms.discard("")
        for form in forms:
            spairs.append((form, rec))
    sbytes, sdeep, sfat = write_shards(sn, spairs)
    SHARDS["s"] = {"deep": sdeep, "fat": sfat, "byword": False}

    # ---- WHERE A NAME IS, AT THE GRAIN OF A TOWN --------------------------
    # Every register in data/frequencies/ answers «how many people in this
    # COUNTRY carry this name», so a surname search could only ever shade a
    # country. Belgium answers it per commune, and once the NIS codes are
    # joined to coordinates the map can stop pointing at a country and point
    # at towns: not «the Peeters are Belgian» but 2,060 of them in Antwerpen.
    #
    # ITS OWN SHARDS, NOT FOLDED INTO s/. The search shards are fetched on
    # every keystroke past three characters. Belgian commune rows are wanted
    # only once a name has actually matched and only for Belgian names, and
    # Peeters alone is 411 communes — putting them in s/ would make every
    # search pay for a layer most searches never draw. Same three-character
    # rule, so the client already knows how to find the file.
    bs = os.path.join(OUT, "bs")
    shutil.rmtree(bs, ignore_errors=True)
    os.makedirs(bs)
    try:
        bemu = json.load(open("data/belgium-by-municipality.json"))["municipalities"]
    except (FileNotFoundError, KeyError):
        bemu = []
    # THE SAME THREE-CHARACTER RULE AS EVERY OTHER SHARD HERE.
    # A fourth character was tried, because Belgian surnames pile up behind
    # «Van » — at three, every one of them lands in a single shard. Four
    # splits vand/vanh/vanb and takes the worst file from 481 KB to 185.
    # It also quintuples the file count, from 5,390 to 25,509, on a site
    # already serving 106,000 files and taking forty-five minutes to
    # deploy; and it puts a second sharding rule in the codebase that the
    # client must match exactly, which is a bug this project has already
    # had once between build and client.
    # 481 KB is about 130 KB over the wire, paid once, only by someone who
    # searched a name and only for Belgian names. Interning the commune
    # table below is what makes that affordable. One rule, fewer files.

    place = {m["m"]: [round(m["y"], 4), round(m["x"], 4), m["nl"]]
             for m in bemu if m.get("y") is not None and m.get("x") is not None}
    byname = {}
    for m in bemu:
        if m["m"] not in place:
            continue
        for name, c in m.get("s", []):
            byname.setdefault(fold(name), []).append((m["m"], c))

    bshards, bbytes, bnames = {}, 0, 0
    for form, rowsb in byname.items():
        k = shard_key(form)
        if not k:
            continue
        # Commonest first and capped at sixty: past that a commune holds
        # three people and two pixels. The client is told the true total so
        # the picture never implies the name stops where the drawing does.
        rowsb.sort(key=lambda r: -r[1])
        bshards.setdefault(k, {})[form] = (rowsb[:60], len(rowsb),
                                           sum(r[1] for r in rowsb))
        bnames += 1
    for k, names in bshards.items():
        # THE COMMUNE TABLE IS INTERNED PER SHARD. «Antwerpen» and its two
        # coordinates appear in thousands of rows otherwise; naming each
        # commune once and referring to it by index took bs/ from 17 MB to
        # 13.7 and the worst shard from 461 KB to 185.
        used = sorted({nis for v in names.values() for nis, _ in v[0]})
        at = {nis: i for i, nis in enumerate(used)}
        obj = {"c": [place[nis] for nis in used],
               "n": {f: [[[at[nis], cnt] for nis, cnt in v[0]], v[1], v[2]]
                     for f, v in names.items()}}
        blob = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
        bbytes += len(blob.encode())
        open(os.path.join(bs, k + ".json"), "w").write(blob)
    if bnames:
        print(f"bs/*.json       {bbytes/1024:8.1f} KB  {len(bshards)} shards, "
              f"{bnames:,} Belgian surnames at commune grain")

    # The dataset as a thing you can take away, not only as something the map
    # uses: one JSON and one CSV at a stable address, CC0, so another project
    # can consume it without reading any of this code.
    # GZIPPED FOR DOWNLOAD, BECAUSE 165 MB OF IT IS A SIXTH OF THE SITE.
    # surnames.json is 107 MB and surnames.csv 58, and both exist to be
    # downloaded rather than read by the page. GitHub Pages publishes at most
    # 1 GB and the site is already at 844 MB, so two files nobody loads in a
    # browser were about to cost the deploy. Gzipped they are about a tenth
    # of that, and a .gz is a perfectly ordinary thing to hand somebody who
    # has come for a bulk dataset.
    # THE BUILD NEEDS IT; THE WEB DOES NOT NEED IT UNCOMPRESSED.
    #
    # Three pages import surnames.json at build time, and anything in
    # public/ is copied to dist/ and published — so a 107 MB build input was
    # also a 107 MB download, next to a 58 MB CSV of the same thing. Between
    # them a sixth of a site that has 1 GB to live in and a harvest still
    # running.
    #
    # So the plain file goes to src/data/, which the build reads and the web
    # never sees, and only the gzips are published. A .gz is an ordinary
    # thing to hand somebody who came for a bulk dataset, and it is a tenth
    # of the size.
    import gzip as _gzip, io as _io

    def _gzip_text(path, **kw):
        # mtime=0: gzip writes the current time into its header, so two builds of identical data gave two different files
        return _io.TextIOWrapper(_gzip.GzipFile(path, "wb", mtime=0), encoding="utf-8", **kw)
    with _gzip_text(os.path.join(OUT, "surnames.json.gz")) as _gz:
        json.dump(surn, _gz, ensure_ascii=False)
    json.dump(surn, open(os.path.join(src, "surnames.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))
    import csv
    with _gzip_text(os.path.join(OUT, "surnames.csv.gz"), newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["surname", "variant", "variant_source", "country", "country_source",
                    "attested_by", "phonetic_skeleton"])
        for r in surn["surnames"]:
            ccs = r["countries"] or [{"cc": "", "how": "", "by": []}]
            vars_ = r["variants"] or [{"n": "", "how": ""}]
            for v in vars_:
                for c in ccs:
                    w.writerow([r["n"], v["n"], v["how"], c["cc"], c["how"],
                                "; ".join(c.get("by", [])), r["skel"]])

    sz = lambda f: os.path.getsize(os.path.join(OUT, f))
    # `len(index)` is every place; the FILE now holds only the first paint, so
    # printing the two together under one label read «286 KB, 52964 places»
    # and invited exactly the arithmetic this split exists to avoid.
    print(f"index.json      {sz('index.json')/1024:8.1f} KB  "
          f"{len(idx['places'])} of {len(index)} places — the first paint")
    print(f"p/*.json        {nbytes/1024:8.1f} KB  {len(index)} files, "
          f"{nbytes/max(len(index),1):.0f} B each on average")
    print(f"pv/*.json       {pv_rows:>8,} books  in {pv_files:,} files: the whole list of every place with 61 to {PAGED_MAX:,} books")
    print(f"regions.json    {sz('regions.json')/1024:8.1f} KB")
    print(f"providers.json  {sz('providers.json')/1024:8.1f} KB")
    print(f"places-full     {os.path.getsize(os.path.join(src,'places-full.json'))/1024:8.1f} KB"
          f"  build-time only, never served")
    if FS:
        print(f"collections     {len(FS)} FamilySearch collections attached")
    if wda["archives"]:
        print(f"wikidata-arch   {len(wda['archives'])} archives, unchecked, drawn apart")
    if osm["archives"]:
        print(f"osm-archives    {len(osm['archives'])} archives, ODbL, kept separate")
    for name, v in feats.items():
        print(f"{name:15} {len(v['features'])} in the record regions")
    if surn["surnames"]:
        # THE PUBLISHED FORMS ARE THE GZIPS NOW, and the plain JSON went to
        # src/ where the build reads it and the web never sees it. This line
        # still asked OUT for surnames.json, which is a file that no longer
        # exists there — and it passed locally only because a copy from an
        # earlier build was still sitting in public/. CI, with a clean
        # checkout, failed on the first run. Report what is actually
        # written, and report the build input separately.
        print(f"surnames.json.gz {sz('surnames.json.gz')/1048576:6.1f} MB  "
              f"surnames.csv.gz {sz('surnames.csv.gz')/1048576:.1f} MB — published")
        print(f"surnames.json   {os.path.getsize(os.path.join(src, 'surnames.json'))/1048576:6.1f} MB  "
              f"build input, never served")
    if vol_by_place:
        print(f"fs-volumes        {sum(len(v) for v in vol_by_place.values())} volumes "
              f"across {len(vol_by_place)} places — the book, the years, the link")
    if n_wa:
        print(f"world-archives    {sz('world-archives.json')/1024:8.1f} KB  {n_wa} "
              f"national archives and libraries across {n_wacc} countries — "
              f"unverified, from Wikidata")
    if eshards:
        print(f"ee/*.json       {ebytes/1024:8.1f} KB  {len(eshards)} shards, "
              f"{len(est['parishes'])} Estonian parishes and "
              f"{len(est['counties'])} historic counties — names only")
    if ishards:
        print(f"it/*.json       {ibytes/1024:8.1f} KB  {len(ishards)} shards, "
              f"{len(ital)} Italian comuni, "
              f"{sum(1 for c in ital if c.get('a'))} with an official other name")
    if tshards:
        print(f"t/*.json        {tbytes/1024:8.1f} KB  {len(tshards)} shards, "
              f"{len(irl['townlands'])} Irish townlands — findable, not drawn")
    if cn:
        print(f"c/*.json        {cbytes/1024:8.1f} KB  {cn} country outlines, "
              f"fetched only when a surname names one")
    if ashards:
        print(f"a/*.json        {abytes/1024:8.1f} KB  {len(ashards)} shards, "
              f"{len(undrawn)} districts no collection names — findable, not drawn")
    if rshards:
        print(f"rs/*.json       {rsbytes/1024:8.1f} KB  {len(rshards)} shards, "
              f"{len(sett)} settlements in regions — findable, not drawn")
    if sshards:
        print(f"s/*.json        {sbytes/1024:8.1f} KB  {len(sshards)} shards, "
              f"{len(surn['surnames'])} surnames")
    # THE DECISION, WRITTEN WHERE THE CLIENT READS IT RATHER THAN RE-DERIVED.
    # Small enough to be inlined into the pages that search — a few hundred
    # bytes — so no reader pays a round trip to learn which shards are not
    # three characters long.
    json.dump(SHARDS, open(os.path.join(OUT, "shards.json"), "w"),
              ensure_ascii=False, separators=(",", ":"))

    # MEASURED FROM WHAT WAS WRITTEN, not from the dict it was written out of.
    # The worst shard is the number that matters here — it is what a reader
    # waits for after three characters — and after `write_shards` the
    # directory and the dict are no longer the same shape.
    for d, label in (("g", "g/*.json  "), ("s", "s/*.json  ")):
        dd = os.path.join(OUT, d)
        if not os.path.isdir(dd):
            continue
        sizes = sorted((os.path.getsize(os.path.join(dd, f)), f[:-5])
                       for f in os.listdir(dd) if f.endswith(".json"))
        if not sizes:
            continue
        tot = sum(n for n, _ in sizes)
        big = sizes[-1]
        p95 = sizes[int(len(sizes) * 0.95)][0]
        info = SHARDS.get(d, {})
        print(f"{label}      {tot/1024/1024:8.1f} MB  {len(sizes)} shards; "
              f"biggest '{big[1]}' {big[0]/1024:.0f} KB, 95th pct {p95/1024:.0f} KB, "
              f"median {sizes[len(sizes)//2][0]/1024:.1f} KB")
        print(f"                  {len(info.get('deep', []))} prefixes split "
              f"for length; {len(info.get('fat', []))} files still over 512 KB, "
              f"which the client keys around by word where a query has one")


if __name__ == "__main__":
    main()
