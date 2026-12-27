#!/usr/bin/env python3
"""The build gate. A directory that lies is worse than no directory.

Everything here is a rule that, broken, would put a wrong answer in front of
somebody who then drives to an archive. It runs before every deploy and fails
the build rather than warning into a log nobody reads.
"""
import json, os, re, sys, datetime, io
import glob as _g
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import country_of, km_to, region_for

import os as _os
import gazetteer as _gazetteer
import dazd_places
_ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
_os.chdir(_ROOT)

ERR = []
WARN = []


def err(m):
    ERR.append(m)


def warn(m):
    WARN.append(m)


# Coordinates inside the country they claim. A geocoder that silently puts a
# Croatian parish in Chad is the single likeliest way this map ships a lie, and
# it is cheap to catch — against real outlines, not a rectangle.


# ---------------------------------------------------------------------------
# ATTRIBUTION IS A LICENCE CONDITION AND WAS MET BY MEMORY, WHICH FAILED TWICE.
#
# /data/ shipped saying "there are three licences". There were seven. The
# gazetteer, the administrative divisions and the settlements are GeoNames,
# CC BY 4.0, attribution required — and GeoNames is the reason every old place
# name on this site resolves to a point on the ground at all. It was credited
# nowhere. An earlier draft of the same page told readers OpenStreetMap data
# was CC0. Both were caught by a person looking, which is not a system.
#
# Two files also stated their licence in an English sentence inside `source`,
# where no machine could read it, so the page printed "none declared" over
# CC BY data and was not wrong to — it was reading the only field there was.
#
# So, three rules, and they fail the build rather than warn:
#
#   1. A data file that names a `source` must declare a `licence`. Prose is
#      for humans; the field is what any tool can act on.
#   2. Every distinct licence in data/ must appear on /data/, which is the
#      page that tells a reuser what they are taking on.
#   3. Every licence requiring attribution must appear in the site footer,
#      because that is the page a reuser of the SITE sees, and CC BY asks for
#      credit wherever the work is used, not only where it is catalogued.
#
# Rule 3 knows only what it can check: that the name appears. It cannot judge
# whether the credit is adequate, and does not pretend to.
ATTRIBUTION_NAMES = {
    "geonames": "GeoNames",
    "statbel": "Statbel",
    "istat": "Istat",
    "open-by": "the Federal Statistical Office (BFS)",
    "national records of scotland": "the National Records of Scotland",
    "openstreetmap": "OpenStreetMap",
    "townlands.ie": "Townlands.ie",
    # CC BY-SA is the first share-alike licence on a surname file. Named here
    # so the footer credit is enforced rather than remembered: the obligation
    # is the same whether the data is a map layer or a line in a panel.
    "wiktionary": "Wiktionary",
}
# Provider search links (data/providers.json `searchLink`, `searchKind`): the five kinds, the placeholders a template may
# hold, and the rows whose search lives on a host other than their own `url` (provider id -> hosts, with the reason).
SEARCH_KINDS = {"name-index", "catalogue", "images", "newspaper", "guide"}
SEARCH_PLACEHOLDERS = {"surname", "given", "year", "q"}
SEARCH_HOST_ALLOW = {}

# Ours by construction: research and derivations this project made itself.
# era-flags.json is scripts/extract-era-flags.py's output — hand-drawn art
# for this project, not yet read by any page or published under public/, so
# there is no /data/ row for it to be named on.
OUR_OWN = {"regions.json", "providers.json", "collections.json", "directory.json",
           "countries.json", "country-overrides.json", "worklist.json",
           "era-flags.json", "provider-added.json"}


def access_colours_agree():
    """The access palette is written twice; the two copies must say the same.

    free/account/index/mixed/paid/catalogue/onsite/unsurveyed colour every dot
    on the map and a reader learns them, so they are vocabulary. They live in
    styles.css as --acc-*, and RecordMap.astro keeps a hex literal beside each
    lookup as the fallback for the component being used outside Base.astro.

    Two copies of a fact drift. atlas-tokens.css carries the scar: --brass was
    #a9762f in one file and #8D6227 in the other, and the disagreement was
    found by measuring, not by reading. A fallback that silently stops matching
    the stylesheet would show one palette in the map and another everywhere
    else, and nothing would say so.
    """
    try:
        css = io.open("site/public/styles.css", encoding="utf-8").read()
        js = io.open("site/src/components/RecordMap.astro", encoding="utf-8").read()
    except OSError:
        return
    tokens = dict(re.findall(r"--acc-([a-z]+)\s*:\s*(#[0-9A-Fa-f]{6})", css))
    fallbacks = dict(re.findall(r'_acc\("([a-z]+)",\s*"(#[0-9A-Fa-f]{6})"\)', js))
    if not tokens or not fallbacks:
        err("the access palette should be --acc-* in styles.css and _acc() "
            "fallbacks in RecordMap.astro, and one of the two was not found")
        return
    for name in sorted(set(tokens) | set(fallbacks)):
        a, b = tokens.get(name), fallbacks.get(name)
        if a is None:
            err(f"RecordMap.astro falls back to {b} for access class "
                f"'{name}' and styles.css declares no --acc-{name}")
        elif b is None:
            err(f"styles.css declares --acc-{name}: {a} and RecordMap.astro "
                f"has no fallback for it")
        elif a.upper() != b.upper():
            err(f"access class '{name}' is {a} in styles.css and {b} in "
                f"RecordMap.astro's fallback. One palette, two values — fix "
                f"the fallback, which is the copy.")


def licence_gate():
    data_page = ""
    for c in ("site/src/pages/data.astro",):
        if os.path.exists(c):
            data_page = io.open(c, encoding="utf-8").read()
    footer = ""
    if os.path.exists("site/src/layouts/Base.astro"):
        footer = io.open("site/src/layouts/Base.astro", encoding="utf-8").read()

    seen = {}
    # GZIPPED DATA IS STILL DATA. cemeteries-osm.json went from 1.5 MB to 9.4 MB
    # when the unnamed burial grounds came in, and 2.0 MB gzipped — but a
    # `data/*.json` glob does not see a `.json.gz`, so compressing it would have
    # quietly carried it out of this gate. That is exactly the failure this gate
    # exists to prevent: /data/ once named three licences when there were seven.
    # A file does not stop needing a licence because it was compressed.
    for f in sorted(list(_g.glob("data/*.json")) + list(_g.glob("data/*.json.gz"))):
        base = os.path.basename(f)
        if base.startswith(".") or base.startswith("_") or base in OUR_OWN:
            continue
        try:
            if f.endswith(".gz"):
                import gzip as _gz
                with _gz.open(f, "rt", encoding="utf-8") as fh:
                    d = json.load(fh)
            else:
                with io.open(f, encoding="utf-8") as fh:
                    d = json.load(fh)
        except Exception:
            continue                      # shape is other checks' business
        if not isinstance(d, dict):
            continue
        src = d.get("source")
        lic = d.get("licence") or d.get("license")
        if src and not lic:
            err(f"{base} names a source and declares no licence. Put the "
                f"licence in a `licence` field — a licence stated only inside "
                f"the source sentence cannot be read by the page that has to "
                f"tell people what they are taking.")
        if lic:
            seen.setdefault(lic, []).append(base)

    for lic, files in sorted(seen.items()):
        # The bare licence name, without the parenthetical attribution.
        short = re.split(r"\s*[—(]", lic)[0].strip()
        if data_page and short and short not in data_page:
            err(f"licence '{short}' is on {files[0]} and is not named anywhere "
                f"on /data/. That page tells a reuser what they are taking on; "
                f"a licence it does not mention is one nobody is told about.")
        low = lic.lower()
        for key, name in ATTRIBUTION_NAMES.items():
            if key in low and footer and name not in footer:
                err(f"{files[0]} is licensed '{lic}', which asks for "
                    f"attribution, and '{name}' does not appear in the site "
                    f"footer. Credit in a caption is most of the courtesy and "
                    f"none of the condition.")


# ---------------------------------------------------------------------------
# THE FLAG DATA AND THE FLAG PAGES MUST NOT DRIFT APART.
#
# data/flag-eras.json is extracted from site/src/flags-pages/*.html by
# scripts/extract-flag-eras.py. Two copies of one truth is the shape of bug
# this project has paid for repeatedly — the archive list that shipped twice,
# the surname-page rule in three languages, the count that disagreed with the
# file it counted. Keeping them in step by intention does not work; a gate
# does.
#
# It compares the number of era cards in the pages against the number of rows
# in the data. A page edited without re-running the extractor fails the build
# rather than quietly serving a search that has never heard of the change.
def flag_era_drift():
    import glob as _glob
    data_p = "data/flag-eras.json"
    if not os.path.exists(data_p):
        return                      # the extraction is optional until it exists
    try:
        data = json.load(open(data_p, encoding="utf-8"))
    except Exception as e:
        err(f"data/flag-eras.json will not parse: {e}")
        return
    in_pages = 0
    for f in _glob.glob("site/src/flags-pages/*.html"):
        if os.path.basename(f) == "index.html":
            continue
        h = open(f, encoding="utf-8", errors="replace").read()
        in_pages += h.count('<div class="entry"')
    in_data = len(data.get("eras") or [])
    if in_pages != in_data:
        err(f"the flag pages hold {in_pages:,} era cards and data/flag-eras.json "
            f"holds {in_data:,}. A page was edited without re-running "
            f"scripts/extract-flag-eras.py --write, so the map's search and the "
            f"pages now disagree about history.")
    else:
        print(f"flag eras: {in_data:,} in the pages and in the data, agreed")


def flag_evidence():
    """data/flag-evidence.json: every claim of evidence has to be checkable.

    THE AUDIT FOUND 0 OF 1,472 FLAG ERAS WITH A SOURCE, and the Netherlands page,
    read against its sources, held a decree credited with fixing a shade it does
    not name, a Sea Beggars flag Wikipedia calls uncertain and a ban that no source
    could be found for. An evidence file is only worth having if it cannot
    quietly become the same thing: a label with nothing behind it.

    So an era marked `attested` must rest on a primary or reference source, or on
    two compiled sources from different publishers; every era must say what its
    sources establish; every era that is not attested must say what is not
    established; every source must carry a title, publisher, https address, kind
    and the date it was read; an unused source is an error; and an era the page
    does not have is an error. The coverage line is printed so the gap is a number
    on every build rather than a feeling.
    """
    ev_p = "data/flag-evidence.json"
    if not os.path.exists(ev_p):
        return
    try:
        ev = json.load(open(ev_p, encoding="utf-8"))
        eras = json.load(open("data/flag-eras.json", encoding="utf-8")).get("eras") or []
    except Exception as e:
        err(f"cannot read the flag evidence or the eras it describes: {e}")
        return
    classes, kinds, sources = ev.get("classes") or {}, ev.get("kinds") or {}, ev.get("sources") or {}
    on_page = {}
    for r in eras:
        on_page.setdefault(r.get("slug"), set()).add(r.get("id"))
    import re as _re
    used, tally, bad = set(), {}, 0
    for sid, s in sources.items():
        for k in ("title", "publisher", "url", "kind", "checked"):
            if not s.get(k):
                err(f"flag evidence source {sid!r} has no {k}"); bad += 1
        if s.get("url") and not str(s["url"]).startswith("https://"):
            err(f"flag evidence source {sid!r}: the address must be https"); bad += 1
        if s.get("kind") and s["kind"] not in kinds:
            err(f"flag evidence source {sid!r}: unknown kind {s['kind']!r}"); bad += 1
        if s.get("checked") and not _re.fullmatch(r"\d{4}-\d\d-\d\d", str(s["checked"])):
            err(f"flag evidence source {sid!r}: `checked` must be a date"); bad += 1
    for slug, page in (ev.get("pages") or {}).items():
        for eid, e in page.items():
            where = f"flag evidence {slug} {eid}"
            if eid not in on_page.get(slug, set()):
                err(f"{where}: the page has no such era"); bad += 1
                continue
            cls = e.get("class")
            if cls not in classes:
                err(f"{where}: unknown class {cls!r}"); bad += 1
                continue
            tally[cls] = tally.get(cls, 0) + 1
            ids = e.get("sources") or []
            for sid in ids:
                used.add(sid)
                if sid not in sources:
                    err(f"{where}: names source {sid!r}, which is not declared"); bad += 1
            have = [sources[i] for i in ids if i in sources]
            if cls != "unreviewed" or ids:
                if not e.get("says"):
                    err(f"{where}: says nothing about what its sources establish"); bad += 1
            if cls == "unreviewed" and not e.get("open"):
                err(f"{where}: unreviewed, and does not say why"); bad += 1
            if cls == "unconfirmed" and not e.get("open"):
                err(f"{where}: unconfirmed, and does not say what the sources fail to establish"); bad += 1
            if cls in ("attested", "symbolic", "reconstructed") and not have:
                err(f"{where}: {cls} with no source behind it"); bad += 1
            if cls == "attested" and have:
                strong = any(s.get("kind") in ("primary", "reference") for s in have)
                pubs = {s.get("publisher") for s in have if s.get("kind") == "compiled"}
                if not strong and len(pubs) < 2:
                    err(f"{where}: attested on compiled sources from {len(pubs)} publisher(s); "
                        f"it needs a primary or reference source, or two publishers"); bad += 1
    for sid in sources:
        if sid not in used:
            err(f"flag evidence source {sid!r} is declared and never used"); bad += 1
    n = sum(tally.values())
    if not bad:
        parts = ", ".join(f"{v} {k}" for k, v in sorted(tally.items()))
        print(f"flag evidence: {n} of {len(eras):,} eras carry a label ({parts}); "
              f"{len(sources)} sources, all read and dated. Only {tally.get('attested', 0)} are confirmed by a source.")


def flag_art_drift():
    """data/era-flags.json must be what the flag pages would extract to today.

    THE GATE ABOVE COUNTS ERA CARDS AND NOTHING ELSE, so it passed on the day the
    Dutch Republic was split into Prinsenvlag and Statenvlag: the cards were
    re-counted and re-extracted into flag-eras.json, and the ART, which lives in
    a second file, was not. The orange era kept the old red flag and the new
    era had no image at all, and the build was green throughout.

    It had also become impossible to regenerate without noticing:
    extract-era-flags.py still looked in site/public/flags, where the pages
    stopped living when they were folded into Astro, found nothing and exited. A
    file nothing can rebuild drifts by default.

    So the expected art is rebuilt here from the pages with the extractor's own
    parsing, not a copy of it, and compared to what is committed. Either the
    image or the id being different is a failure.
    """
    import glob as _glob
    from importlib.machinery import SourceFileLoader
    art_p = "data/era-flags.json"
    if not os.path.exists(art_p):
        return
    try:
        have = json.load(open(art_p, encoding="utf-8")).get("art") or {}
        ext = SourceFileLoader(
            "_extract_era_flags",
            os.path.join(os.path.dirname(os.path.abspath(__file__)),
                         "extract-era-flags.py")).load_module()
    except Exception as e:
        err(f"cannot check the flag art against the pages: {e}")
        return
    stale, missing, extra = [], [], []
    expect = {}
    for f in sorted(_glob.glob("site/src/flags-pages/*-flags.html")):
        slug = os.path.splitext(os.path.basename(f))[0]
        html = open(f, encoding="utf-8", errors="replace").read()
        for eid, body in ext.ENTRY.findall(html):
            hit = ext.FLAGBOX.search(body)
            if hit:
                expect.setdefault(slug, {})[eid] = ext.clean(hit.group(1))
    for slug, eras in expect.items():
        for eid, svg in eras.items():
            if eid not in (have.get(slug) or {}):
                missing.append(f"{slug}/{eid}")
            elif have[slug][eid] != svg:
                stale.append(f"{slug}/{eid}")
    for slug, eras in have.items():
        for eid in eras:
            if eid not in (expect.get(slug) or {}):
                extra.append(f"{slug}/{eid}")
    bad = stale + missing + extra
    if bad:
        err(f"data/era-flags.json is not what the flag pages extract to: "
            f"{len(stale)} image(s) changed, {len(missing)} missing, "
            f"{len(extra)} no longer on a page ({', '.join(bad[:4])}"
            f"{'…' if len(bad) > 4 else ''}). Run "
            f"python3 scripts/extract-era-flags.py — the map's flag layer and "
            f"the «who governed» swatches read this file, not the pages.")
    else:
        print(f"flag art: {sum(len(v) for v in expect.values()):,} images, "
              f"the file and the pages agree")


def harvest_artefact_is_this_run():
    """The fetched artefact and the committed data must be one matcher run.

    data/fs-volumes-world.json.gz is gitignored — 740 MB of waypoints are not
    in a checkout, so no runner can rebuild it — and the deploy downloads it
    from the harvest-data release. Its two siblings out of the same run,
    fs-volumes-promote.json and fs-volumes-unplaced.json, ARE committed.

    So re-running the matcher locally and pushing ships new committed data
    against whatever artefact the release still holds, and until now nothing
    said so. On 7 October that produced a green deploy carrying
    «52,964 places · 2,780,922 record volumes»: every newly placed village on
    the map and none of its books, because the artefact was nine days older
    than the promote file beside it — and LOWER than the 2,893,805 it
    replaced. Every gate passed, because every gate checked one side.

    A run stamp costs nothing and makes it visible. Files written before the
    stamp existed carry none; that is not an error, only an older pair.
    """
    import gzip as _gz
    try:
        prom = json.load(open("data/fs-volumes-promote.json", encoding="utf-8"))
    except Exception:
        return
    try:
        with _gz.open("data/fs-volumes-world.json.gz", "rt", encoding="utf-8") as fh:
            head = fh.read(4096)
    except FileNotFoundError:
        return                      # build.py reports this one properly
    except Exception:
        return
    m = re.search(r'"run"\s*:\s*"([^"]+)"', head)
    world_run, prom_run = (m.group(1) if m else None), prom.get("run")
    if not world_run or not prom_run:
        return                      # one of them predates the stamp
    if world_run != prom_run:
        err("data/fs-volumes-world.json.gz is from a different matcher run "
            f"({world_run}) than the committed data beside it ({prom_run}). "
            "The artefact is a release asset the deploy downloads, so a local "
            "re-run does not reach it and the site would ship new places with "
            "stale volumes. Fix with:\n"
            "    gh release upload harvest-data data/fs-volumes-world.json.gz --clobber")


def place_evidence(places, OVR, PIN):
    """A place's country and coordinates must agree with evidence from outside the row.

    THE EXISTING COUNTRY GATE ASKS THE OUTLINE, and the outline is the same thing that
    chose the country in the first place, within 25 km. So a Croatian village on the
    Sava that the rounded border puts in Bosnia passed it twice: once when it was
    filed, once when it was checked. Thirty-four places sat like that for weeks —
    Jasenovac, Metković and Davor among them, listed as Bosnia and Herzegovina — while
    every one of their registers was in a collection titled «Croatia, Church Books».

    So two independent witnesses are asked. First, the COLLECTIONS: the countries of the
    FamilySearch collections that hold the place's books. Second, the GAZETTEER: a
    same-name GeoNames row within 25 km, and the country it is in. A place passes if
    either one agrees with its declared country. It fails if neither does, unless a
    person has said why: `filedUnder`, a note beginning «Audited», or an entry in
    data/country-overrides.json.

    The second test is also run on the NAME: a settlement whose own name has same-country
    gazetteer rows, none of them within 25 km, is a coordinate nobody has confirmed — the
    Stari Grad of Hvar that was drawn in the north of the country, 330 km from itself.
    Pinned places (data/place-overrides.json) and audited ones are exempt. A place with
    no same-name row in its country is untestable, not wrong, and is counted as such.
    """
    import collections, math, re as _re, unicodedata
    try:
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__))))
        import gazetteer as _gz
        rows = _gz.places()
        cols = {str(c["cc"]): c for c in json.load(open("data/collections.json"))["collections"]}
    except Exception as e:
        err(f"cannot read the gazetteer or the collections to check places against: {e}")
        return
    if not rows:
        print("place evidence: no gazetteer on this checkout, skipped")
        return

    def fold(s):
        s = unicodedata.normalize("NFKD", s or "")
        s = "".join(c for c in s if not unicodedata.combining(c))
        return _re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()

    def hav(a, b, c, d):
        p = math.pi / 180
        x = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
        return 12742 * math.asin(math.sqrt(x))

    idx = collections.defaultdict(list)
    for r in rows:
        for f in {r.get("n", "")} | set(r.get("a") or []):
            k = fold(f)
            if len(k) > 2:
                idx[k].append(r)

    def cc_of(url):
        m = _re.search(r"[?&]cc=(\d+)", url or "") or _re.search(r"/collection/(\d+)", url or "")
        return m.group(1) if m else None

    tested = ok_c = ok_g = said = bad = 0
    name_tested = name_untestable = name_bad = 0
    for p in places:
        if not p.get("collections"):
            continue
        pid = p["id"]
        said_so = (bool(p.get("filedUnder")) or pid in OVR
                   or (p.get("note") or "").lstrip().startswith("Audited"))
        names = {fold(p["name"]), fold(p["name"].split(",")[0]), fold(_re.sub(r"\(.*?\)", "", p["name"]))}
        for n in p.get("names") or []:
            names |= {fold(n.get("n", "")), fold((n.get("n") or "").split(",")[0])}
        names = {n for n in names if len(n) > 2}
        mine = [(hav(p["lat"], p["lon"], r["y"], r["x"]), r) for n in names for r in idx.get(n, [])
                if r.get("k") == p["country"]]
        near = [d for d, _ in mine if d <= 25]

        union = set()
        for c in (cols.get(cc_of(v.get("url"))) for v in p["collections"]):
            union |= set((c or {}).get("countries") or [])
        if union:
            tested += 1
            if p["country"] in union:
                ok_c += 1
            elif near:
                ok_g += 1
            elif said_so:
                said += 1
            else:
                bad += 1
                err(f"place {pid}: filed as {p['country']}, but its books are in collections filed under "
                    f"{', '.join(sorted(union))} and no same-name gazetteer row within 25 km is in "
                    f"{p['country']}. Fix the country, or say why in a note beginning «Audited» or in "
                    f"data/country-overrides.json")

        if not p.get("level"):
            if near:
                name_tested += 1
            elif not mine:
                name_untestable += 1
            elif pid in PIN or said_so:
                name_tested += 1
            else:
                name_bad += 1
                err(f"place {pid}: «{p['name']}» has {len(mine)} same-name gazetteer row(s) in {p['country']} "
                    f"and the nearest is {min(d for d, _ in mine):.0f} km from its point. Pin it in "
                    f"data/place-overrides.json, or say what was checked in a note beginning «Audited»")
    if not (bad or name_bad):
        print(f"place evidence: {tested:,} places with books tested for country "
              f"({ok_c:,} by collection, {ok_g:,} by gazetteer, {said} said so by a person); "
              f"{name_tested:,} settlements confirmed by name, {name_untestable} untestable")


def district_gate(places):
    """«X (Y)» is drawn in Y's district, and lists only that parish's books.

    Sixteen Croatian parishes stood on a namesake up to 380 km from the town in
    their own name, and four rows listed a second parish's books. Every one
    passed the gates above: right country, and a same-name gazetteer row right
    under the point. See scripts/district_names.py.
    """
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__))))
    import district_names as dn
    seen = json.load(open("data/geocode-checked.json", encoding="utf-8"))
    checked, two = seen["checked"], seen.get("twoParishes", {})
    districts = dn.Districts(places)
    far = dn.too_far(places, districts, checked)
    for p, d in far:
        err(f"place {p['id']}: «{p['name']}» is drawn {d:.0f} km from the district in its name. It is probably a "
            f"namesake: move it on positive evidence, or record the point in data/geocode-checked.json "
            f"(verdict «correct», lat, lon, why)")

    # The shelf and the walked volumes are matched to a row by two different
    # routes. When «X (Y)» shares no book between them, one of the two is
    # another parish's.
    walked = json.load(open("data/fs-volumes.json", encoding="utf-8"))["byPlace"]
    mixed = set()
    for p in places:
        if not dn.split(p["name"]):
            continue
        a = dn.shelf_waypoints(p)
        b = {v.get("waypoint", "").split(":")[0] for v in walked.get(p["id"], [])}
        if a and b and not a & b:
            mixed.add(p["id"])
            if p["id"] not in two:
                err(f"place {p['id']}: the shelf of «{p['name']}» and its walked volumes share no book — two parishes "
                    f"are on one row. Separate them (data/parish-places.json), or record why under «twoParishes» in "
                    f"data/geocode-checked.json")
    for pid in sorted(set(two) - mixed):
        err(f"geocode-checked twoParishes {pid}: no longer mixed (or gone); take the entry out")

    # A parish that has been given its own row stays on it.
    homes = json.load(open("data/parish-places.json", encoding="utf-8"))["parishes"]
    ids = {p["id"] for p in places}
    for number, v in homes.items():
        if v["place"] not in ids:
            err(f"parish-places {number}: {v['place']!r} is not a place id in data/places.json")
    for p in places:
        for number in sorted(dn.shelf_parishes(p) & set(homes)):
            if homes[number]["place"] != p["id"]:
                err(f"place {p['id']}: lists books of FamilySearch parish «{homes[number]['parish']}», which belongs "
                    f"on {homes[number]['place']} (data/parish-places.json)")
    if not far:
        n = sum(1 for p in places if districts.distance(p["name"], p.get("country"), p["lat"], p["lon"]) is not None)
        total = sum(1 for p in places if dn.split(p["name"]) and not p.get("level"))
        print(f"district names: {n} of {total} places named «X (Y)» measured from Y, none unexplained beyond {dn.LIMIT_KM} km; "
              f"{len(two)} rows still known to hold two parishes")


def place_ids_valid(places):
    """data/place-ids.json: an id attached to a place has to be the right shape and the right place.

    The ids exist so a claim here can be checked against records that are not ours, which
    only works if they are not guesses. So each one must name a place we hold, look like a
    Wikidata item and a GeoNames number, and have been matched within the 5 km it claims.
    Two of our places on one item are allowed and counted: two filings of one ground.
    """
    p = "data/place-ids.json"
    if not os.path.exists(p):
        return
    try:
        doc = json.load(open(p, encoding="utf-8"))
    except Exception as e:
        err(f"data/place-ids.json will not parse: {e}")
        return
    have = {x["id"] for x in places}
    ids = doc.get("ids") or {}
    q = {}
    for pid, v in ids.items():
        if pid not in have:
            err(f"place-ids.json names {pid}, which is not a place"); continue
        if not re.fullmatch(r"Q\d+", str(v.get("wikidata", ""))):
            err(f"place-ids.json {pid}: {v.get('wikidata')!r} is not a Wikidata item")
        if not re.fullmatch(r"\d+", str(v.get("geonames", ""))):
            err(f"place-ids.json {pid}: {v.get('geonames')!r} is not a GeoNames id")
        if not isinstance(v.get("km"), (int, float)) or v["km"] > doc.get("maxKm", 5):
            err(f"place-ids.json {pid}: matched {v.get('km')} km away, beyond the {doc.get('maxKm', 5)} km it claims")
        q.setdefault(v.get("wikidata"), []).append(pid)
    twice = sum(1 for v in q.values() if len(v) > 1)
    print(f"place ids: {len(ids)} places carry a Wikidata item and a GeoNames id ({twice} items shared by two filings)")


def walked_alias_gate(places):
    """A walked book is not on a place that holds its shelf place's name only as another name.

    The walk's importer once gave a parish to whichever row came first, own name
    or other name: «Drniš» went to Baljke (Drniš), which lists «Drnis», while the
    shelf and the harvest put the same books on Drniš. 39 books showed on both.
    """
    import district_names as dn
    walked = json.load(open("data/fs-volumes.json", encoding="utf-8"))["byPlace"]
    byid = {p["id"]: p for p in places}
    shelf = {}
    for p in places:
        for wp in dn.shelf_waypoints(p):
            shelf.setdefault(wp, set()).add(p["id"])
    for pid, rows in walked.items():
        p = byid.get(pid)
        if not p:
            continue
        other = {dn.fold(n.get("n", "")) for n in p.get("names", [])} - {dn.fold(p["name"])}
        for r in rows:
            wp = (r.get("waypoint") or "").split(":")[0]
            on = shelf.get(wp, set())
            if pid in on:
                continue
            for q in sorted(on):
                if dn.fold(byid[q]["name"]) in other:
                    err(f"fs-volumes.json: book {wp} is walked on {pid}, which only lists «{byid[q]['name']}» as another "
                        f"name; the shelf has it on {q}. Move it (scripts/import-fs-catalogue.py)")


def book_pins_valid(places):
    """data/fs-book-places.json: a book its pages have placed must be on that place and no other.

    Both importers place a FamilySearch book by the catalogue's parish name, and places.json carries its own copy of the
    collection link, so a split made in one file can be undone, or half undone, without anything noticing.
    """
    import fs_book_places
    try:
        books = fs_book_places.load()
        walked = json.load(open("data/fs-volumes.json", encoding="utf-8"))["byPlace"]
    except Exception as e:
        err(f"cannot read the book pins or the volumes to check them: {e}")
        return
    have = {p["id"] for p in places}
    for wp, b in books.items():
        if b.get("place") not in have:
            err(f"fs-book-places.json {wp}: «{b.get('place')}» is not a place"); continue
        if not (b.get("filed") or "").strip() or not (b.get("seen") or {}).get("images"):
            err(f"fs-book-places.json {wp}: say why in `filed` and which images were looked at in `seen`")
        for pid, rows in walked.items():
            if pid != b["place"] and any(fs_book_places.base(r.get("waypoint")) == wp for r in rows):
                err(f"fs-volumes.json: book {wp} is on {pid}, but its pages put it on {b['place']}")
        for p in places:
            if p["id"] != b["place"] and any(re.search(rf"[?&]wc={re.escape(wp)}(?![A-Z0-9-])", c.get("url") or "")
                                             for c in p.get("collections", [])):
                err(f"places.json: book {wp} is on {p['id']}, but its pages put it on {b['place']}")
    print(f"book pins: {len(books)} FamilySearch books placed by their own pages")


def book_parish_pins_valid(places):
    """data/fs-book-parishes.json: a county's book given to the parish its title names. Every row is checked again here, so a hand edit or a
    renamed place cannot leave a book on a parish its title no longer equals: the place exists, and the title still folds to its name."""
    import fs_book_places, parish_books, place_layers
    if not os.path.exists(fs_book_places.PARISHES):
        return
    rows = json.load(open(fs_book_places.PARISHES, encoding="utf-8")).get("books", {})
    # THE PARISHES ARE DRAWN BY THE BUILD, from data/place-layers, and are not in data/places.json: the gate that ran only on places.json failed all 117 in CI
    # (4 Dec 2026) while passing on a machine that held a built places file. Add what the layers will draw, by the same merge the build runs.
    drawn = list(places)
    for _n, _doc in place_layers.layers():
        _new, _dup = place_layers.merge(drawn, _doc["places"])
        drawn += _new
    by = {p["id"]: p for p in drawn}
    hand = fs_book_places.load()
    for wp, b in rows.items():
        p = by.get(b.get("place"))
        if not p:
            err(f"fs-book-parishes.json {wp}: «{b.get('place')}» is not a place"); continue
        if parish_books.fold(b.get("title")) != parish_books.fold(p["name"]):
            err(f"fs-book-parishes.json {wp}: the title «{b.get('title')}» is not the name of {p['name']}")
        if wp in hand and hand[wp].get("place") != b["place"]:
            print(f"book parishes: {wp} is pinned by its pages to {hand[wp].get('place')}; that pin wins over the title match")
    print(f"book parishes: {len(rows)} county books given to the parish their title names")


def flag_seams():
    """data/flag-seams.json: every seam between eras has been listed, and none is new.

    See scripts/flag_seams.py for what a seam is and why one year does not count.
    """
    p = "data/flag-seams.json"
    if not os.path.exists(p):
        return
    try:
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__))))
        import flag_seams as fs
        doc = json.load(open(p, encoding="utf-8"))
        eras = json.load(open("data/flag-eras.json", encoding="utf-8"))["eras"]
        art = json.load(open("data/era-flags.json", encoding="utf-8")).get("art") or {}
    except Exception as e:
        err(f"cannot check the flag seams: {e}")
        return
    have = doc.get("seams") or {}
    now = {fs.key(s): s for s in fs.seams(eras)}
    for k, s in now.items():
        if k not in have:
            err(f"flag seam {k}: a {s[1]} of {s[4]} years between two eras that nobody has "
                f"looked at. Run scripts/extract-flag-seams.py and give it a verdict.")
    for k, v in have.items():
        if k not in now:
            err(f"flag seam {k} is listed and no longer exists. Run scripts/extract-flag-seams.py.")
        elif v.get("verdict") not in fs.VERDICTS:
            err(f"flag seam {k}: unknown verdict {v.get('verdict')!r}")
        elif v["verdict"] in ("concurrent", "unrecorded", "dating") and not v.get("why"):
            err(f"flag seam {k}: a verdict of {v['verdict']} must say why")
    noid, noimg = fs.structure(eras, art)
    for what, now_l, have_l in (("an id", noid, doc.get("noId") or []), ("an image", noimg, doc.get("noImage") or [])):
        new = [x for x in now_l if list(x) not in have_l]
        for x in new:
            err(f"flag era {x[0]} {x[1]} has no {what}, and was not there when this was last counted")
    n = {}
    for v in have.values():
        n[v.get("verdict")] = n.get(v.get("verdict"), 0) + 1
    if not any(k not in have for k in now):
        print(f"flag seams: {len(have)} listed ({', '.join(f'{v} {k}' for k, v in sorted(n.items()))}); "
              f"{len(noid)} eras without an id, {len(noimg)} without an image, none new")


def context_contract():
    """site/public/context.json is what the generator would write today, and what /data/ says it is.

    The file is a CONTRACT other sites snapshot, so three things must hold: its ids are
    unique (a note can cite one era permanently), it is current (a stale copy would publish
    yesterday's gaps as today's), and the version /data/ documents is the version the file
    carries. A consumer reads the page and the file; if they disagree, one of them is lying.
    """
    p = "site/public/context.json"
    if not os.path.exists(p):
        return
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            "build_context", os.path.join(os.path.dirname(os.path.abspath(__file__)), "build-context.py"))
        bc = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bc)
        have = json.load(open(p, encoding="utf-8"))
        now = bc.build()
    except Exception as e:
        err(f"cannot check context.json: {e}")
        return
    have.pop("generated", None)
    now.pop("generated", None)
    if have != now:
        err("site/public/context.json is not what scripts/build-context.py writes today. "
            "Run python3 scripts/build-context.py.")
    ids = [e["id"] for r in now["regions"] for e in r["eras"]] + \
          [e["id"] for c in now["countries"] for e in c["eras"]]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        err(f"context.json era ids are not unique: {sorted(dup)[:5]}")
    ver = now["contract"]["version"]
    try:
        page = open("site/src/pages/data.astro", encoding="utf-8").read()
    except OSError:
        page = ""
    if f"Version <b>{ver}</b>" not in page:
        err(f"context.json is version {ver} and /data/ does not say so. Update the contract "
            f"section of site/src/pages/data.astro when the version moves.")
    for r in now["regions"]:
        for e in r["eras"]:
            if e["basis"] not in ("not-recorded", "unknown", "seeded:defranceschi-sovereignty") \
                    and not re.fullmatch(r"researched:\d{4}-\d{2}-\d{2}", e["basis"]):
                err(f"context.json {e['id']}: unknown basis {e['basis']!r}")
            want = {True: ("bounds", "regime", "part"), False: ("none",), None: (None,)}[e["contested"]]
            if e.get("contestedScope") not in want:
                err(f"context.json {e['id']}: contested is {e['contested']} and its scope is {e.get('contestedScope')!r}")
            for k in ("fromMargin", "toMargin"):
                m = e.get(k)
                if m is not None and (not isinstance(m, int) or m < 0):
                    err(f"context.json {e['id']}: {k} must be a whole number of years or null")
    if not dup:
        c = now["counts"]
        print(f"context.json: v{ver}, {c['regions']} regions / {c['regionEras']} eras, "
              f"{c['countries']} countries / {c['countryEras']} eras, ids unique, current")


def history_json():
    """site/public/history.json is what scripts/build-history.py writes today, and its inputs are sound.

    The history page draws this file and nothing else, so a stale copy would show last week's
    arrows. The checks that matter: every chapter is a real span with real layers (a chapter
    that plays nothing looks broken), every actor pattern compiles and names a point on Earth
    or a country the map draws, and the movements still resolve as well as they did.
    """
    p = "site/public/history.json"
    if not os.path.exists(p):
        return
    try:
        import importlib.util, re as _re
        spec = importlib.util.spec_from_file_location(
            "build_history", os.path.join(os.path.dirname(os.path.abspath(__file__)), "build-history.py"))
        bh = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bh)
        have = json.load(open(p, encoding="utf-8"))
        now = bh.build()
        actors = json.load(open("data/history-actors.json", encoding="utf-8"))["actors"]
        anchors = json.load(open("site/public/era-moves.json", encoding="utf-8"))["at"]
    except Exception as e:
        err(f"cannot check history.json: {e}")
        return
    have.pop("generated", None)
    now.pop("generated", None)
    if have != now:
        err("site/public/history.json is not what scripts/build-history.py writes today. "
            "Run python3 scripts/build-history.py.")
    seen = set()
    for c in now["chapters"]:
        if c["id"] in seen:
            err(f"history chapter {c['id']}: duplicate id")
        seen.add(c["id"])
        if not (bh.MIN_YEAR <= c["from"] < c["to"] <= 2026):
            err(f"history chapter {c['id']}: years {c['from']}-{c['to']} are not a span inside {bh.MIN_YEAR}-2026")
        if not c.get("layers") or any(l not in ("conquest", "occupation", "migration", "mortality") for l in c["layers"]):
            err(f"history chapter {c['id']}: layers must be conquest, occupation, migration or mortality")
        v = c.get("view") or []
        if len(v) != 3 or not (-90 <= v[0] <= 90 and -180 <= v[1] <= 180 and 1 <= v[2] <= 8):
            err(f"history chapter {c['id']}: view must be [lat, lon, zoom]")
        if c["layers"] == ["mortality"]:
            evs = json.load(open("data/mass-death-events.json", encoding="utf-8"))["events"]
            n = sum(1 for e in evs if e["from"] <= c["to"] and c["from"] <= e["to"])
        else:
            n = sum(1 for m in now["moves"] if c["from"] <= m["f"] <= c["to"] and m["v"] in c["layers"])
        if n < 3:
            err(f"history chapter {c['id']}: only {n} movements begin in it; it would play an empty map")
    for a in actors:
        try:
            _re.compile(a["re"])
        except _re.error as e:
            err(f"history actor {a['re']!r}: {e}")
            continue
        if "seat" in a and not (-90 <= a["lat"] <= 90 and -180 <= a["lon"] <= 180):
            err(f"history actor {a['seat']!r}: coordinates are not on Earth")
        if "cc" in a and a["cc"] not in anchors:
            err(f"history actor {a['re']!r}: {a['cc']} has no anchor on the map")
    c = now["counts"]
    if c["moves"] < 800 or c["stub"] > 0.5 * c["moves"]:
        err(f"history.json resolves too little: {c}")
    if True:
        print(f"history.json: {c['moves']} movements ({c['country']} country-to-country, {c['seat']} to a seat, "
              f"{c['origin']} from a people's country, {c['stub']} stubs), {len(now['chapters'])} chapters, current")


def history_ground():
    """site/public/history-ground.json was cut from the OHM boundaries now in data/ohm.

    Rebuilding it takes half a minute, so the gate compares the SHA-1 of the source it records
    with the source on disk rather than rebuilding: a changed boundary file with a stale cut
    would draw last month's borders on the history map.
    """
    p = "data/history-ground.json"
    if not os.path.exists(p):
        err("data/history-ground.json is missing: it is the committed cut the build copies to the site. "
            "Run python3 scripts/build-history-ground.py where data/ohm exists, and commit it.")
        return
    have = json.load(open(p, encoding="utf-8"))
    if not os.path.exists("data/ohm/boundaries.json"):
        sha = have.get("sourceSha1")          # no cache here (CI): nothing to compare against
    else:
        import hashlib
        sha = hashlib.sha1(open("data/ohm/boundaries.json", "rb").read()).hexdigest()
    if have.get("sourceSha1") != sha:
        err("site/public/history-ground.json was cut from a different data/ohm/boundaries.json. "
            "Run python3 scripts/build-history-ground.py.")
    elif have["counts"]["shapes"] < 2500:
        err(f"history-ground.json holds only {have['counts']['shapes']} shapes")
    else:
        print(f"history-ground.json: {have['counts']['shapes']} shapes from the current OHM cache")


def voyages_gate():
    """data/voyages.json: every voyage meets scripts/voyages_check.py, and ids are unique."""
    p = "data/voyages.json"
    if not os.path.exists(p):
        return
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import voyages_check as vc
        vs = json.load(open(p, encoding="utf-8"))["voyages"]
        slugs = {f[:-5] for f in os.listdir("site/src/flags-pages") if f.endswith(".html")}
    except Exception as e:
        err(f"cannot check voyages: {e}")
        return
    ids = [v.get("id") for v in vs]
    for i in {x for x in ids if ids.count(x) > 1}:
        err(f"voyage id {i} is not unique")
    n = 0
    for v in vs:
        for m in vc.problems(v, slugs):
            err(f"voyage {m}"); n += 1
    if not n:
        att = sum(1 for v in vs if v["evidence"] == "attested")
        print(f"voyages: {len(vs)} expeditions, {att} attested, every route dated and every voyage sourced")


def leaders_gate():
    """site/public/leaders.json is what scripts/build-leaders.py writes from data/leaders.json, and each holder is checkable."""
    p = "site/public/leaders.json"
    if not os.path.exists(p) or not os.path.exists("data/leaders.json"):
        return
    try:
        import importlib.util, re as _re
        spec = importlib.util.spec_from_file_location(
            "build_leaders", os.path.join(os.path.dirname(os.path.abspath(__file__)), "build-leaders.py"))
        bl = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bl)
        have = json.load(open(p, encoding="utf-8"))
        now = bl.build()
    except Exception as e:
        err(f"cannot check leaders.json: {e}")
        return
    have.pop("generated", None); now.pop("generated", None)
    if have != now:
        err("site/public/leaders.json is not what scripts/build-leaders.py writes today. Run python3 scripts/build-leaders.py.")
    bad = 0
    for cc, rows in now["countries"].items():
        for r in rows:
            if not _re.fullmatch(r"Q\d+", r[1] or ""):
                err(f"leaders {cc} {r[0]}: Wikidata id {r[1]!r} is not Q<digits>"); bad += 1
            if r[3] is not None and r[3] < r[2]:
                err(f"leaders {cc} {r[0]}: ends before it starts"); bad += 1
    if not bad:
        c = now["counts"]
        print(f"leaders: {c['holders']} heads of state across {c['countries']} countries, every holder carries a Wikidata id")


def region_detail_gate():
    """data/region-detail.json: every ruler and language row names an https source, reigns are ordered, rows say what they establish."""
    p = "data/region-detail.json"
    if not os.path.exists(p):
        return
    try:
        doc = json.load(open(p, encoding="utf-8"))["regions"]
        rids = {r["id"] for r in json.load(open("data/regions.json", encoding="utf-8"))["regions"]}
    except Exception as e:
        err(f"cannot read region-detail.json: {e}")
        return
    n = 0
    for rid, d in doc.items():
        if rid not in rids:
            err(f"region-detail: {rid} is not a region"); continue
        for x in d["rulers"]:
            n += 1
            if not str(x.get("source", "")).startswith("https://"):
                err(f"region-detail {rid} {x['name']}: no https source")
            a, b = str(x["from"])[:4], str(x["to"] or "9999")[:4]
            if not a.lstrip("-").isdigit() or a > b:
                err(f"region-detail {rid} {x['name']}: reign {x['from']} to {x['to']} is not ordered")
            if x.get("q") and not x["q"].startswith("Q"):
                err(f"region-detail {rid} {x['name']}: bad Wikidata id")
        for l in d["language"]:
            if not str(l.get("source", "")).startswith("https://") or not l.get("says") or not l.get("notCovered"):
                err(f"region-detail {rid} language {l.get('kind')}: needs a source, what it says and what it does not cover")
    if n:
        print(f"region-detail: {n} reigns and their language rows, every row sourced")


def flag_art_audit():
    """data/flag-art.json: every audited drawing exists, has a valid class, and names a reference when it claims to match one."""
    p = "data/flag-art.json"
    if not os.path.exists(p):
        return
    try:
        doc = json.load(open(p, encoding="utf-8"))
        art = json.load(open("data/era-flags.json", encoding="utf-8"))["art"]
    except Exception as e:
        err(f"cannot read flag-art.json: {e}")
        return
    n, tally = 0, {}
    for slug, pg in doc["pages"].items():
        for eid, r in pg.items():
            n += 1
            tally[r["art"]] = tally.get(r["art"], 0) + 1
            if eid not in art.get(slug, {}):
                err(f"flag art {slug} {eid}: there is no such drawing")
            if r["art"] not in doc["classes"]:
                err(f"flag art {slug} {eid}: unknown class {r['art']!r}")
            if r["art"] in ("faithful", "simplified", "wrong", "redrawn") and not str(r.get("reference") or "").startswith("https://"):
                err(f"flag art {slug} {eid}: {r['art']} without an https reference")
            if not r.get("note"):
                err(f"flag art {slug} {eid}: no note")
            if r["art"] == "commons":
                # the drawing IS another person's file: only public-domain ones may be embedded, and the
                # author stays named. Anything under CC BY / BY-SA would need an attribution notice on every page.
                if r.get("license") not in ("Public domain", "CC0"):
                    err(f"flag art {slug} {eid}: commons drawing with licence {r.get('license')!r}; only Public domain or CC0 may be embedded")
                if not r.get("artist"):
                    err(f"flag art {slug} {eid}: commons drawing without an author")
                if "commons.wikimedia.org/wiki/File:" not in str(r.get("reference") or ""):
                    err(f"flag art {slug} {eid}: commons drawing without its Commons file page")
                svg = art.get(slug, {}).get(eid, "")
                if svg.count("<svg") != 1 or re.search(r"<(script|style|image|text|foreignObject)\b|href=\"(?!#)", svg):
                    err(f"flag art {slug} {eid}: commons drawing is not a clean single SVG")
    # THE BUILD WRITES EACH DRAWING OUT AS ITS OWN .svg FILE, with only the default namespace declared.
    # A drawing that uses xlink:href parses fine inline in the page and is not well-formed on its own, which
    # failed a 64-minute build on 8 files. Prove it here, in seconds, the way the build will meet it.
    import xml.etree.ElementTree as _ET
    for slug, pg in art.items():
        for eid, svg in pg.items():
            try:
                _ET.fromstring(svg if "xmlns=" in svg else svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1))
            except Exception as e:
                err(f"flag art {slug} {eid}: not well-formed as a standalone .svg ({e}); use href, not xlink:href")
    total = sum(len(v) for v in art.values())
    parts = ", ".join(f"{v} {k}" for k, v in sorted(tally.items()))
    print(f"flag art: {n} of {total} drawings compared with a reference ({parts})")


def provider_contacts_gate():
    """data/provider-contacts.json (what Wikidata states): every address is one scripts/provider_contact_rules.py allows, so none that is
    malformed, refused by hand, or on free mail without naming an institution is published, and the counts are the file's own."""
    import provider_contact_rules as rules
    p = "data/provider-contacts.json"
    if not os.path.exists(p):
        return
    d = json.load(open(p, encoding="utf-8"))
    rows = d.get("contacts", {})
    for q, r in rows.items():
        why = rules.why_not(r["email"], None) if "email" in r else None
        if why:
            err(f"provider-contacts {q} {r['email']}: {why}")
    counts = d.get("counts", {})
    for key, n in (("withAnyContact", len(rows)), ("withEmail", sum("email" in r for r in rows.values()))):
        if counts.get(key) != n:
            err(f"provider-contacts: counts.{key} says {counts.get(key)}, the file holds {n}")
    print(f"provider contacts (Wikidata): {len(rows)} institutions")


def contact_store_gate():
    """data/contacts/: every source declares a licence, share-alike stays apart, and no stored row holds anything scripts/contacts/core.py
    would not write (a malformed or personal address among them). data/contact-areas/: closed outlines, each suggesting such rows."""
    from contacts import areas, core
    problems = core.check() + areas.check()
    for line in problems[:40]:
        err(line)
    if len(problems) > 40:
        err(f"contacts: and {len(problems) - 40} more")
    files = list(core.stored_files())
    print(f"contact store: {len(files)} harvested files, {sum(len(core.read_file(p)['rows']) for _, p in files):,} rows")


def provider_emails_gate():
    """data/provider-emails.json: where to write to an archive. Every address is well formed and appears once, names a state the file
    defines, links only to providers that exist (or names the institution it belongs to), and is a role mailbox: an address that names
    a member of staff (given.surname@ at an institution, or a free-mail address that does not name the institution) is a person, and
    no person goes in the catalogue."""
    import re
    p = "data/provider-emails.json"
    if not os.path.exists(p):
        return
    d = json.load(open(p, encoding="utf-8"))
    known = {x["id"] for x in json.load(open("data/providers.json", encoding="utf-8"))["providers"]}
    states, seen = d.get("states", {}), set()
    import provider_contact_rules as rules
    for e in d.get("emails", []):
        w = f"provider-emails {e.get('email')}"
        em = (e.get("email") or "").strip()
        if not re.fullmatch(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+", em):
            err(f"{w}: not an address")
            continue
        if em.lower() in seen:
            err(f"{w}: listed twice")
        seen.add(em.lower())
        local, host = em.lower().split("@")
        if rules.FREE_MAIL.fullmatch(host) and not rules.names_institution(local, None):
            err(f"{w}: a free-mail address that does not name an institution is a person's")
        roles = {"archives", "archive", "archivo", "archiv", "special", "collections", "library", "enquiries", "enquiry", "info", "clientservices",
                 "client", "services", "reading", "room", "records", "research", "reference", "heritage", "contact", "office", "registry", "service"}
        if re.fullmatch(r"[a-z]{2,}\.[a-z]{3,}", local) and not (set(local.split(".")) & roles):
            err(f"{w}: reads as given.surname, which names a person; keep role mailboxes only")
        if e.get("state") not in states:
            err(f"{w}: state {e.get('state')!r} is not one of {sorted(states)}")
        if not e.get("via") or not e.get("note"):
            err(f"{w}: says neither where it was met nor what was done with it")
        for pid in e.get("providers", []):
            if pid not in known:
                err(f"{w}: provider {pid!r} does not exist")
        if not e.get("providers") and not e.get("institution"):
            err(f"{w}: belongs to no provider and names no institution")
    homes = set()
    for o in d.get("offices", []):
        ids = o.get("providers") or []
        w = f"provider office {', '.join(ids) or '(no provider)'}"
        if not ids:
            err(f"{w}: belongs to no provider")
        for pid in ids:
            if pid not in known:
                err(f"{w}: provider {pid!r} does not exist")
            if pid in homes:
                err(f"{w}: {pid!r} has two office records")
            homes.add(pid)
        if not str(o.get("via") or "").startswith("web:") or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(o.get("read") or "")) or not o.get("note"):
            err(f"{w}: needs via (web:host), the date read and a note")
        if o.get("form") and not str(o["form"]).startswith("https://"):
            err(f"{w}: the contact form must be an https address")
        for t in [o.get("tel")] + [b.get("tel") for b in o.get("branches", [])]:
            if t is not None and not re.fullmatch(r"\+\d[\d ]{6,18}", t):
                err(f"{w}: telephone {t!r} is not +country number")
        if any(not b.get("name") or not b.get("tel") for b in o.get("branches", [])):
            err(f"{w}: a branch needs a name and a telephone")
        if not (o.get("post") or o.get("tel") or o.get("form")):
            err(f"{w}: holds no post, telephone or form")
    print(f"provider e-mails: {len(seen)} addresses, {len(homes)} offices")


def mortality_gate():
    """data/mass-death-events.json: every event is a real, sourced, bounded claim, and site/public/mortality.json is what
    scripts/build-mortality.py writes from it. A toll is a range or says there is none; a label that is contested says so;
    each event cites Wikipedia or Wikidata AND at least one further source, so no entry stands on a summary alone."""
    p = "data/mass-death-events.json"
    if not os.path.exists(p):
        return
    try:
        d = json.load(open(p, encoding="utf-8"))
        ctry = json.load(open("data/countries.json", encoding="utf-8"))["countries"]
    except Exception as e:
        err(f"cannot read {p}: {e}")
        return
    known_p = {x["id"] for x in json.load(open("data/providers.json", encoding="utf-8"))["providers"]}
    seen, n = set(), 0
    for e in d["events"]:
        n += 1
        w = f"mass-death event {e.get('id')}"
        if e["id"] in seen:
            err(f"{w}: duplicate id")
        seen.add(e["id"])
        if e.get("type") not in d["types"]:
            err(f"{w}: unknown type {e.get('type')!r}")
        if not (isinstance(e.get("from"), int) and isinstance(e.get("to"), int) and e["from"] <= e["to"]):
            err(f"{w}: from/to must be years with from <= to")
        for pid in e.get("records", []):  # the sources for THIS event's dead, named by provider id
            if pid not in known_p:
                err(f"{w}: records names {pid!r}, which is not a provider")
        geo = e.get("geo") or {}
        if not any(k in geo for k in ("countries", "circles", "bbox", "shapes", "lines", "global")):
            err(f"{w}: no area (countries, circles, bbox, shapes, lines or global)")
        for ring in geo.get("shapes", []):
            if len(ring) < 3 or not all(-90 <= a <= 90 and -180 <= b <= 180 for a, b in ring):
                err(f"{w}: a shape needs three or more [lat, lon] points inside the globe")
        for ln in geo.get("lines", []):
            if len(ln.get("pts", [])) < 2 or not ln.get("km", 0) > 0:
                err(f"{w}: a line needs two or more [lat, lon] points and a width in km")
        for cc in geo.get("countries", []):
            if cc not in ctry:
                err(f"{w}: no outline for country {cc}")
        if not e.get("says"):
            err(f"{w}: no description")
        t = e.get("toll")
        if not t or not t.get("text"):
            err(f"{w}: no toll entry (a range, or an explanation of why there is no figure)")
        elif t.get("low") is not None:
            # a range, or a floor («at least 15 million») marked as one: never a bare number that reads as exact
            if t.get("high") is None:
                if not t.get("floor"):
                    err(f"{w}: toll has a low and no high; mark it floor: true if the sources say 'at least'")
            elif t["low"] > t["high"] or t["low"] < 0:
                err(f"{w}: toll low/high must be a range, low <= high")
        pubs = {x.get("publisher") for x in (e.get("sources") or [])}
        if len(pubs - {"Wikipedia", "Wikidata"}) < 1:
            err(f"{w}: needs at least one source beyond Wikipedia and Wikidata")
        for x in e.get("sources") or []:
            if not str(x.get("url", "")).startswith("https://") or not x.get("title") or not x.get("publisher"):
                err(f"{w}: a source lacks an https url, title or publisher")
        if not str(e.get("qid", "")).startswith("Q"):
            err(f"{w}: no Wikidata id")
    mp = "site/public/mortality.json"
    if os.path.exists(mp):
        try:
            import importlib.util
            spec = importlib.util.spec_from_file_location("build_mortality", os.path.join(os.path.dirname(os.path.abspath(__file__)), "build-mortality.py"))
            bm = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(bm)
            have = json.load(open(mp, encoding="utf-8")); now = bm.build()
            have.pop("generated", None); now.pop("generated", None)
            if have != now:
                err("site/public/mortality.json is not what scripts/build-mortality.py writes today. Run python3 scripts/build-mortality.py.")
        except SystemExit as e:
            err(f"mortality build: {e}")
        except Exception as e:
            err(f"cannot check mortality.json: {e}")
    print(f"mass mortality: {n} events, each sourced beyond Wikipedia, every toll a range")


def history_audit():
    """Every movement tag on a flag page reaches the History map or is excluded for a stated reason (scripts/audit-history.py).
    The Venetian conquest of Dalmatia was drawn as a stub at the wrong end of Croatia; the audit exists so no movement
    falls quietly through a door like that, and it fails the build when one is MISSING."""
    if not os.path.exists("site/public/history.json") or not os.path.exists("site/public/era-moves.json"):
        return
    try:
        import importlib.util
        spec = importlib.util.spec_from_file_location("audit_history", os.path.join(os.path.dirname(os.path.abspath(__file__)), "audit-history.py"))
        ah = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(ah)
        out = ah.classify()
    except Exception as e:
        err(f"cannot run the history audit: {e}")
        return
    miss = {k: v for k, v in out.items() if k.startswith("MISSING")}
    for k, v in miss.items():
        for w in v[:3]:
            err(f"history audit: {k}: {w}")
    drawn = sum(len(v) for k, v in out.items() if k.startswith("drawn"))
    stub = sum(len(v) for k, v in out.items() if "country label point only" in k)
    print(f"history audit: {sum(len(v) for v in out.values())} movement tags; {drawn} drawn ({stub} as a bare stub), "
          f"{sum(len(v) for k, v in out.items() if k.startswith('excluded'))} excluded for a stated reason, "
          f"{sum(len(v) for v in miss.values())} missing")


def surname_families_gate():
    """data/surname-families.json is the one catalogue of which spellings are one name.

    Every form carries evidence of the kind its status needs, a form belongs to one family,
    typography is never listed as a spelling, and a headline is one of its own members. The
    rules live in scripts/surname_variants.py, so the tool a session writes with and the gate
    that stops the build cannot disagree.
    """
    try:
        import surname_variants as sv
        cat = sv.load()
        countries = set(json.load(open("data/countries.json", encoding="utf-8"))["countries"])
    except Exception as e:
        err(f"cannot check surname-families.json: {e}")
        return
    for m in sv.validate(cat, countries):
        err(m)


def given_name_families_gate():
    """data/given-name-families.json: the same catalogue rules as surnames, pointed at given names.

    The tool reads which catalogue it serves from the environment when it is imported, so the given-name copy is loaded
    under its own module name with NAME_CATALOGUE=given and the surname copy the other gate imported is left alone. A
    given-name catalogue holds a form, its language and the kind of record it was met on; it never holds a person, and
    this refuses an evidence line that looks like one (a «born» followed by a year, or a surname of the archive's family).
    """
    import importlib.util
    prev = os.environ.get("NAME_CATALOGUE")
    os.environ["NAME_CATALOGUE"] = "given"
    try:
        spec = importlib.util.spec_from_file_location("given_name_variants_impl", "scripts/surname_variants.py")
        sv = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(sv)
        cat = sv.load()
        countries = set(json.load(open("data/countries.json", encoding="utf-8"))["countries"])
    except Exception as e:
        err(f"cannot check given-name-families.json: {e}")
        return
    finally:
        if prev is None:
            os.environ.pop("NAME_CATALOGUE", None)
        else:
            os.environ["NAME_CATALOGUE"] = prev
    for m in sv.validate(cat, countries):
        err(m)


def flag_paths_gate():
    """Every <path d="..."> in a flag page parses to the end. A minifier once fused 12 and .49 into -12.49 and dropped
    values that rounded to zero, which left 33 paths browsers reject (Wales: 87 console errors on one person page)."""
    import glob, re
    import svg_path_check as spc
    bad = []
    for f in sorted(glob.glob(os.path.join(_ROOT, "site", "src", "flags-pages", "*.html"))):
        s = open(f, encoding="utf-8").read()
        for m in re.finditer(r'\sd="([^"]+)"', s):
            d = m.group(1)
            if re.match(r"^[Mm]", d) and not spc.scan(d)[0]:
                bad.append(os.path.basename(f))
    if bad:
        err(f"flag drawings with a malformed path (a browser stops drawing and logs an error): {', '.join(sorted(set(bad)))}")
    else:
        print("flag drawings: every path parses to the end")

def name_bearers_gate():
    """data/name-bearers.json: public figures only, and only the dead. A person has a death year, or was born in 1880 or
    earlier (nobody born then is alive). Facts only: the keys below, no free text about anyone."""
    import re as _re
    if not os.path.exists("data/name-bearers.json"):
        return
    try:
        d = json.load(open("data/name-bearers.json", encoding="utf-8"))
        fams = {f["id"] for f in json.load(open("data/given-name-families.json", encoding="utf-8"))["families"]}
    except Exception as e:
        err(f"cannot check name-bearers.json: {e}")
        return
    q = _re.compile(r"^Q[0-9]+$")
    allowed = {"qid", "name", "born", "died", "why", "occupation", "state"}
    if d.get("source") != "Wikidata" or d.get("licence") != "CC0 1.0":
        err("name-bearers: source must be Wikidata and licence CC0 1.0")
    for fid, n in (d.get("names") or {}).items():
        w = f"name-bearers {fid}"
        if fid not in fams:
            err(f"{w}: no such family in given-name-families.json")
        if not n.get("items") or not all(q.match(i) for i in n["items"]):
            err(f"{w}: items must be Wikidata ids")
        if not isinstance(n.get("total"), int) or n["total"] < 1:
            err(f"{w}: total must be a count")
        if len(n.get("examples") or []) > 6:
            err(f"{w}: at most six examples")
        for e in n.get("examples") or []:
            extra = set(e) - allowed
            if extra:
                err(f"{w}: an example carries fields that are not allowed: {sorted(extra)}")
            if not q.match(e.get("qid", "")) or not e.get("name") or not isinstance(e.get("born"), int):
                err(f"{w}: an example needs a Wikidata id, a name and a birth year")
            elif e.get("died") is None and e["born"] > 1880:
                err(f"{w}: {e['qid']} has no death year and was born after 1880: nobody who may be alive goes in")
            for k in ("occupation", "state"):
                if not all(isinstance(x, str) for x in e.get(k, [])):
                    err(f"{w}: {k} must be a list of words")


def name_stories_gate():
    """data/name-stories.json: every paragraph cites claims that exist, every claim cites https pages with a quote,
    no barred site, nothing that reads like a person."""
    import re as _re
    try:
        d = json.load(open("data/name-stories.json", encoding="utf-8"))
    except Exception as e:
        err(f"cannot check name-stories.json: {e}")
        return
    bad = _re.compile(r"behindthename|nameberry|namepedia|babycenter|momjunction|houseofnames|surnamedb|igenea|ancestry\.|"
                      r"nameplay|namedary|genderapi|forebears|geneanet|myheritage|findmypast|familytreedna|swyrich", _re.I)
    person = _re.compile(r"\b(born|died)\b|\bhis\b|\bher\b|grandfather|grandmother", _re.I)
    for sid, s in (d.get("stories") or {}).items():
        w = f"name-stories {sid}"
        claims = s.get("claims") or {}
        for k, c in claims.items():
            if not c.get("sources"):
                err(f"{w}: claim {k} has no source")
            for src in c.get("sources", []):
                if not src.get("url", "").startswith("https://") or bad.search(src["url"]) or not src.get("quote"):
                    err(f"{w}: claim {k} cites a bad source {src.get('url')!r}")
                elif len(src["quote"].split()) > 14:
                    err(f"{w}: claim {k}: a quote is longer than 14 words")
        used = set()
        for sec in s.get("sections") or []:
            for p in sec.get("p") or []:
                t = p.get("t", "")
                if not p.get("c"):
                    err(f"{w}: a paragraph under {sec.get('h')!r} cites no claim")
                for k in p.get("c", []):
                    used.add(k)
                    if k not in claims:
                        err(f"{w}: cites {k}, which is not a claim")
                if person.search(t):
                    err(f"{w}: reads like it is about a person: {t[:60]!r}")
        for k in claims:
            if k not in used:
                err(f"{w}: claim {k} is never used")


def record_terms_gate():
    """data/record-terms.json: terms for reading old registers. Every term cites a listed source that has an https address,
    carries forms and a meaning, has a unique id, and is in our own words: no long text, nothing that reads like a person."""
    import re as _re
    try:
        d = json.load(open("data/record-terms.json", encoding="utf-8"))
    except Exception as e:
        err(f"cannot check record-terms.json: {e}")
        return
    srcs = d.get("sources") or {}
    for k, v in srcs.items():
        if not str(v.get("url", "")).startswith("https://") or not v.get("title"):
            err(f"record-terms source {k}: needs a title and an https address")
    person = _re.compile(r"\b(born|died)\b\s+(on|in)\s+\d|\bhis\b|\bher\b|grandfather|grandmother", _re.I)
    seen = set()
    for t in d.get("terms") or []:
        w = f"record-terms {t.get('id')}"
        if t.get("id") in seen:
            err(f"{w}: duplicate id")
        seen.add(t.get("id"))
        if not t.get("forms") or not t.get("means"):
            err(f"{w}: needs forms and a meaning")
        if t.get("events") not in ("baptism", "marriage", "burial", "all"):
            err(f"{w}: events must be baptism, marriage, burial or all")
        if not t.get("src") or any(s not in srcs for s in t["src"]):
            err(f"{w}: cites a source that is not listed")
        for k in ("means", "note"):
            if len((t.get(k) or "").split()) > 70:
                err(f"{w}: {k} is too long: keep it short and in our own words")
            if person.search(t.get(k) or ""):
                err(f"{w}: {k} reads like it is about a person")
        for tw in t.get("titleWords") or []:
            if tw != tw.lower() or " " in tw:
                err(f"{w}: titleWords are single lower-case words")
        if t.get("concept") not in (None, "baptism", "marriage", "banns", "death", "confirmation", "index", "soul-count"):
            err(f"{w}: unknown concept {t.get('concept')}")
    try:
        seen_f = json.load(open("data/record-terms-seen.json", encoding="utf-8"))
        ids = {t["id"] for t in d.get("terms") or []}
        for i in seen_f.get("terms", {}):
            if i not in ids:
                err(f"record-terms-seen.json counts {i}, which is not a term: run scripts/record_terms_seen.py")
        for t in d.get("terms") or []:
            if t.get("titleWords") and t["id"] not in seen_f.get("terms", {}):
                err(f"record-terms {t['id']}: has titleWords but no count: run scripts/record_terms_seen.py")
    except FileNotFoundError:
        err("data/record-terms-seen.json is missing: run scripts/record_terms_seen.py")


def name_meanings_gate():
    """data/name-meanings.json: what a given name is said to come from. Every claim is our own wording, carries 1-3 pages and
    a short quote from each, says whether a source gives it, the sources disagree, or it is a popular explanation; and none
    reads like a person or leans on a site the catalogue does not use (baby-name sites, crest sellers, Ancestry)."""
    import re as _re, urllib.parse as _up
    try:
        d = json.load(open("data/name-meanings.json", encoding="utf-8"))
        fams = {f["id"] for f in json.load(open("data/given-name-families.json", encoding="utf-8"))["families"]}
    except Exception as e:
        err(f"cannot check name-meanings.json: {e}")
        return
    bad = _re.compile(r"behindthename|nameberry|namepedia|babycenter|momjunction|houseofnames|surnamedb|igenea|ancestry\.|"
                      r"nameplay|namedary|genderapi|forebears|geneanet|myheritage|findmypast|familytreedna|swyrich", _re.I)
    person = _re.compile(r"\b(born|died)\b|\bhis\b|\bher\b|grandfather|grandmother", _re.I)
    for fid, n in (d.get("names") or {}).items():
        w = f"name-meanings {fid}"
        if fid not in fams:
            err(f"{w}: no such family in given-name-families.json")
        ms = n.get("meanings") or []
        if not 1 <= len(ms) <= 4:
            err(f"{w}: 1 to 4 explanations, not {len(ms)}")
        for i, m in enumerate(ms):
            c = (m.get("claim") or "").strip()
            if not 15 <= len(c) <= 600:
                err(f"{w}[{i}]: the claim must be 15-600 characters, it is {len(c)}")
            if m.get("kind") not in ("etymology", "disputed", "folk"):
                err(f"{w}[{i}]: kind {m.get('kind')!r} is not etymology / disputed / folk")
            if person.search(c):
                err(f"{w}[{i}]: the claim reads like it is about a person: {c[:60]!r}")
            srcs = m.get("sources") or []
            if not 1 <= len(srcs) <= 3:
                err(f"{w}[{i}]: 1 to 3 sources, not {len(srcs)}")
            for sr in srcs:
                url = sr.get("url", "")
                if not url.startswith("http"):
                    err(f"{w}[{i}]: source without an http url")
                elif bad.search(_up.urlparse(url).netloc):
                    err(f"{w}[{i}]: {url} is a site this catalogue does not cite")
                if not 1 <= len((sr.get("quote") or "").split()) <= 20:
                    err(f"{w}[{i}]: a source needs a quote of 1-20 words")


def place_timezones_gate():
    """data/place-timezones.json.gz: the IANA zone of every gazetteer place. It is a sidecar to the gazetteer, so the one
    way it goes wrong is the gazetteer moving under it; build.py would then drop every zone, and this makes that loud.
    Also every zone it names must exist in this machine's tz database, and every country default must be a real index."""
    try:
        import place_tz
        rows = _gazetteer.places()
    except Exception as e:
        err(f"cannot check place-timezones: {e}")
        return
    if not rows:
        return
    doc = place_tz.load_sidecar()
    if doc is None:
        err("data/place-timezones.json.gz is missing: run python3 scripts/place_tz.py")
        return
    if place_tz.lookup_for(doc, rows) is None:
        err("data/place-timezones.json.gz does not match data/gazetteer.json.gz (rows or guard): run python3 scripts/place_tz.py")
        return
    try:
        from zoneinfo import ZoneInfo
        for z in doc["zones"]:
            ZoneInfo(z)
    except Exception as e:
        err(f"place-timezones names a zone this tz database does not know: {e}")
    n = len(doc["zones"])
    if any(not (0 <= i < n) for i in doc["country"].values()) or any(not (-1 <= z < n) for _, z in doc["delta"]):
        err("place-timezones has a zone index outside its zone list")
    print(f"place time zones: {len(rows):,} places, {n} zones, {len(doc['delta']):,} off their country's default")


def place_layers_gate():
    """data/place-layers/*.json: places drawn from an official list. Rules in scripts/place_layers.py."""
    try:
        import place_layers as pl
        docs = pl.layers()
    except FileNotFoundError:
        return
    except Exception as e:
        err(f"cannot read data/place-layers: {e}")
        return
    boxes = {"NO": [57.0, 4.0, 81.5, 35.0]}
    for name, doc in docs:
        for m in pl.problems(name, doc, boxes):
            err(m)


def source_coverage_gate():
    """data/source-coverage.json: sources that cover one place or district. The rules live in scripts/source_coverage.py so the tool a
    session writes with and this gate cannot disagree: every row names an https page that shows what is held and the day it was read,
    says where (places, near or bbox), names real kinds of record, and points at a provider that exists."""
    try:
        import source_coverage as sc
        rows = sc.load()
        pids = {p["id"] for p in json.load(open("data/providers.json"))["providers"]}
    except FileNotFoundError:
        return
    except Exception as e:
        err(f"cannot check source-coverage.json: {e}")
        return
    for m in sc.problems(rows, provider_ids=pids):
        err(m)
    if any(r.get("promote") for r in rows):
        try:
            import gazetteer as gz
            sc.promotions(rows, gz.places())
        except ValueError as e:
            err(f"source-coverage.json: {e}")


def held_by_gate():
    """data/jurisdictions: the lines `held_by` puts on place pages. Every line names its office, its https source and the day it was read, never
    says «nearest», and every explicit link to a providers.json row points at a row that exists (rules in scripts/held_by.py)."""
    try:
        import held_by as hb
        places = json.load(open("data/places.json"))["places"]
        by_id = {p["id"]: p for p in places}
        provs = {p["id"] for p in json.load(open("data/providers.json"))["providers"]}
        links = hb.load_links()
        got = hb.build(hb.load_docs(), set(by_id), links)
    except FileNotFoundError:
        return
    except (Exception, SystemExit) as e:
        err(f"cannot check data/jurisdictions: {e}")
        return
    for m in hb.problems(None, got, by_id, provs, links):
        err(m)


def place_names_gate():
    """data/place-names.json: what a place was called, by date. The rules live in scripts/place_names.py, so the tool a
    session writes with and the gate that stops the build cannot disagree: every name has a dated or lead status, an https
    source with a title, a period that runs forward, a place id the Atlas holds, and is not the place's current name."""
    try:
        import place_names as pn
        cat = pn.load()
        places = pn.atlas_places()
    except FileNotFoundError:
        return
    except Exception as e:
        err(f"cannot check place-names.json: {e}")
        return
    for m in pn.validate(cat, places):
        err(m)
    print(f"place names: {len(cat['places'])} places, {sum(len(p['names']) for p in cat['places'])} dated names, every one sourced")


def _spot_in_source(spot):
    """The id appears as id="spot", id = "spot", data-spot="spot", or (menus) is built from a label: menu-<label>."""
    if spot.startswith("menu-"):
        return True
    pat = re.compile(r'(id|data-spot)\s*=\s*[{]?["\']' + re.escape(spot) + r'["\']')
    for f in _g.glob("site/src/**/*.astro", recursive=True) + _g.glob("site/src/**/*.js", recursive=True):
        try:
            if pat.search(open(f, encoding="utf-8").read()):
                return True
        except OSError:
            pass
    return False


def whats_new_gate():
    """site/src/data/whats-new.json is what the home page's «What's new» card shows.

    Hand-written, so it can rot in three ways this refuses: a date that is not a date (it
    sorts wrong and prints «Invalid Date» on the card), a headline so long it wraps a phone
    screen into a wall, and a link that points outside the atlas or at a page that does not
    exist, which is a card that sends a reader nowhere on the first screen.
    """
    p = "site/src/data/whats-new.json"
    # A KEY WRITTEN TWICE IN ONE ENTRY IS REFUSED, because json.load quietly keeps the last one. Twice (#132, #134, fixed in #133 and
    # #141) two pull requests that each added an entry at the top of this file merged into ONE object with a second `kind` and
    # `headline`: the file still parsed, every check below passed, and one of the two entries simply vanished from /whats-new/.
    def _no_dup_keys(pairs):
        seen = set()
        for k, _ in pairs:
            if k in seen:
                raise ValueError(f"a key written twice in one object: {k!r} (two entries merged into one: split them, each needs its own braces)")
            seen.add(k)
        return dict(pairs)
    try:
        entries = json.load(open(p, encoding="utf-8"), object_pairs_hook=_no_dup_keys)["entries"]
    except Exception as e:
        err(f"cannot read {p}: {e}")
        return
    if not entries:
        err("whats-new.json has no entries: the home page card would be empty")
    pages = set()
    # a folder with a dynamic page ([id].astro: /place/senj/, /country/hr/) is a page too
    for f in _g.glob("site/src/pages/*.astro") + _g.glob("site/src/pages/*/index.astro") + _g.glob("site/src/pages/*/[[]*[]].astro"):
        pages.add(os.path.basename(os.path.dirname(f)) if "/" in f[len("site/src/pages/"):] else os.path.basename(f)[:-6])
    for i, e in enumerate(entries):
        where = f"whats-new.json entry {i + 1}"
        try:
            datetime.date.fromisoformat(e.get("date", ""))
        except ValueError:
            err(f"{where}: date {e.get('date')!r} is not YYYY-MM-DD")
        if e.get("kind") not in ("new", "better", "fixed", "research", "request"):
            err(f"{where}: kind {e.get('kind')!r} must be new, better, fixed, research or request (it is the badge on /whats-new/; research is data gained; request is something a visitor asked for, or the invitation to ask)")
        h = (e.get("headline") or "").strip()
        if not h:
            err(f"{where}: no headline")
        elif len(h) > 120:
            err(f"{where}: headline is {len(h)} characters; a card line is at most 120")
        href = e.get("href")
        if href:
            first = href.strip("/").split("/")[0]
            if not href.startswith("/"):
                err(f"{where}: href {href!r} must be a path inside the atlas, starting with /")
            elif first and first not in pages:
                err(f"{where}: href {href!r} points at a page that does not exist")
        for l in e.get("links") or []:
            lh = (l.get("href") or "")
            if not (l.get("t") or "").strip():
                err(f"{where}: a link with no words")
            if not lh.startswith("/"):
                err(f"{where}: link {lh!r} must be a path inside the atlas, starting with /")
            elif lh.strip("/").split("/")[0].split("#")[0].split("?")[0] not in pages and lh.strip("/").split("/")[0]:
                err(f"{where}: link {lh!r} points at a page that does not exist")
        spot = e.get("spot")
        if spot:
            # "show me where": /?spot=<id>&tip=<text>. The id must be a plain token that the site's own source mentions, and a spot
            # without a link or without words for its bubble is a ring round something with nothing to say.
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,60}", spot):
                err(f"{where}: spot {spot!r} must be a plain id (letters, digits, - and _)")
            if not href:
                err(f"{where}: a spot needs an href (the page it is on)")
            tip = (e.get("tip") or "").strip()
            if not tip:
                err(f"{where}: a spot needs a tip, the words in its speech bubble")
            elif len(tip) > 120:
                err(f"{where}: tip is {len(tip)} characters; a bubble is at most 120")
            if not _spot_in_source(spot):
                err(f"{where}: spot {spot!r} is not an id or data-spot anywhere in site/src, so the link would ring nothing")


def parish_lists_gate():
    """data/parish-lists/*.json are holders' own lists of parish books, one row a parish (scripts/import-parish-lists.py), shown on /parish-lists/.
    Each must name a source in providers.json and say what its licence is, and a row may state only a name, years, a count, record kinds and addresses."""
    files = sorted(_g.glob("data/parish-lists/*.json"))
    pids = {p["id"] for p in json.load(open("data/providers.json", encoding="utf-8"))["providers"]}
    rows = 0
    for f in files:
        base = os.path.basename(f)
        d = json.load(open(f, encoding="utf-8"))
        for k in ("id", "title", "holder", "source", "endpoint", "harvested", "licence", "terms", "what", "unit"):
            if not str(d.get(k) or "").strip():
                err(f"{base}: no {k}")
        if d.get("id") + ".json" != base:
            err(f"{base}: id {d.get('id')!r} does not match the file name")
        if d.get("provider") not in pids:
            err(f"{base}: provider {d.get('provider')!r} is not in providers.json")
        if d.get("licence") != "No licence stated" and not d.get("credit"):
            err(f"{base}: a stated licence needs its credit line")
        if not d.get("countries") or any(not re.fullmatch(r"[A-Z]{2}", c) for c in d["countries"]):
            err(f"{base}: countries must be two-letter codes")
        ps = d.get("parishes") or []
        if (d.get("counts") or {}).get("parishes") != len(ps) or not ps:
            err(f"{base}: counts.parishes does not match the rows")
        rows += len(ps)
        for r in ps:
            extra = set(r) - {"n", "q", "from", "to", "count", "kinds", "url", "more"}
            years = [r[k] for k in ("from", "to") if k in r]
            if (extra or not r.get("n") or not r.get("kinds") or not isinstance(r.get("count"), int) or r["count"] < 1
                    or any(not 1000 <= y <= 2030 for y in years) or (len(years) == 2 and years[0] > years[1])
                    or any(not u.startswith(("https://", "http://")) for u in [r.get("url", "")] + r.get("more", []))):
                err(f"{base}: bad parish row {r.get('n')!r}")
    print(f"parish lists: {len(files)} lists, {rows} parish rows")


def archive_errands_gate():
    """site/public/archive-errands.json carries the family archives' open errands onto a public page. It may hold only who (a name in data/providers.json),
    what for (fixed record kinds), a fixed status and a send month: the rules live in scripts/publish-archive-errands.py, so the tool that writes the file
    and the gate that stops the build cannot disagree. A duplicated key is refused too, since json.load would hide whatever the first one held."""
    import importlib.util
    p = "site/public/archive-errands.json"
    def _no_dup_keys(pairs):
        if len({k for k, _ in pairs}) != len(pairs):
            raise ValueError("a key written twice in one object")
        return dict(pairs)
    try:
        spec = importlib.util.spec_from_file_location("publish_archive_errands", "scripts/publish-archive-errands.py")
        pub = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(pub)
        doc = json.load(open(p, encoding="utf-8"), object_pairs_hook=_no_dup_keys)
        bad = pub.problems(doc, pub.load_providers("."))
    except Exception as e:
        err(f"cannot check {p}: {e}")
        return
    for m in bad:
        err(f"{p}: {m}")
    print(f"archive errands: {sum(len(a.get('errands') or []) for a in doc.get('archives') or [])} open errands, institutions, kinds, statuses and months only")


def dazd_places_gate():
    """data/dazd-378-places.json says which place pages the Zadar archive's books go on. Every heading of the inventory is in it, matched or
    unmatched with a reason, and every matched place is a Croatian one the atlas draws: a re-import must not move or drop books silently."""
    try:
        registers, join = dazd_places.load()
        countries = {p["id"]: p.get("country") for p in json.load(open("data/places.json", encoding="utf-8"))["places"]}
        for f, k in (("data/fs-volumes-promote.json", "places"), ("data/antenati-volumes.json", "promote")):
            if os.path.exists(f):
                for p in json.load(open(f, encoding="utf-8"))[k]:
                    countries.setdefault(p["id"], p.get("country"))
    except (OSError, ValueError, KeyError) as e:
        err(f"dazd-378 places: cannot read ({e.__class__.__name__}: {e})")
        return
    for m in dazd_places.problems(registers, join, countries):
        err("dazd-378-places: " + m)


def support_link_gate():
    """The Support page's donation link must be a LIVE Stripe Payment Link. The sandbox link (buy.stripe.com/test_...) opens
    a page that cannot take money, so a build that carries it is refused rather than shipped."""
    try:
        sup = json.load(open("site/src/data/site.json", encoding="utf-8")).get("support") or {}
    except Exception as e:
        err(f"cannot read site/src/data/site.json: {e}")
        return
    url = sup.get("url", "")
    if not re.match(r"^https://buy\.stripe\.com/[A-Za-z0-9_]+$", url):
        err(f"site.json support.url is not a https://buy.stripe.com/ Payment Link: {url!r}")
    elif url.split("/")[-1].startswith("test_"):
        err("site.json support.url is the Stripe SANDBOX link (test_...): swap in the live Payment Link before this ships")
    # the page is drafted with [David: ...] slots for what only he can write; a build that still has one is refused
    try:
        page = open("site/src/pages/support.astro", encoding="utf-8").read()
    except OSError:
        return
    n = len(re.findall(r"\[David[:,]", page))
    if n:
        err(f"site/src/pages/support.astro still has {n} [David: ...] placeholder(s): write them in his words before this ships")


def main():
    support_link_gate()
    mortality_gate()
    provider_emails_gate()
    provider_contacts_gate()
    contact_store_gate()
    history_audit()
    flag_era_drift()
    flag_art_drift()
    flag_evidence()
    flag_art_audit()
    flag_seams()
    context_contract()
    surname_families_gate()
    given_name_families_gate()
    name_meanings_gate()
    name_stories_gate()
    record_terms_gate()
    name_bearers_gate()
    place_names_gate()
    source_coverage_gate()
    held_by_gate()
    place_layers_gate()
    place_timezones_gate()
    flag_paths_gate()
    whats_new_gate()
    archive_errands_gate()
    history_json()
    history_ground()
    voyages_gate()
    leaders_gate()
    region_detail_gate()
    harvest_artefact_is_this_run()
    places = json.load(open("data/places.json"))["places"]
    regions = json.load(open("data/regions.json"))
    provs = json.load(open("data/providers.json"))
    OVR = json.load(open("data/country-overrides.json"))["overrides"]
    for k, v in OVR.items():
        if not v.get("why"):
            err(f"country-override {k}: no reason given")
    # -2 · THE BUILD AND THE CLIENT MUST SHARD BY THE SAME RULE.
    # They did not, and it cost 10,962 surnames. The build took the first three
    # CHARACTERS and then dropped the non-alphanumerics — «d'arcy» became «da»,
    # too short for a shard, so nothing was written. The client scans the whole
    # string for its first three alphanumerics, gets «dar», and fetches a file
    # that was never made. Every name with a separator near the front was
    # affected: O'Brien, D'Angelo, Ah-Sing, Le Roy, de Witt.
    #
    # Both now compute the same thing, and this proves it on the real data
    # rather than trusting that they still agree.
    # IT NOW RUNS THE CLIENT INSTEAD OF IMITATING IT. This used to re-type the
    # client's loop in Python and compare build.py against the copy — which
    # proves the two Pythons agree and nothing about the JavaScript that is
    # actually shipped. The copy had in fact already drifted: it used
    # `isalnum()`, true of Cyrillic, while the client's regex was /[a-z0-9]/,
    # and neither this check nor anything else noticed.
    #
    # public/js/shard-key.js is the one client rule now, so node runs it and
    # the answers are compared on names chosen for the ways this has broken
    # before: separators near the front, the folding table, and Cyrillic.
    import subprocess, tempfile
    NAMES = ["d'arcy", "o'brien", "ah-sing", "le roy", "de witt", "st john",
             "d'angelo", "van der berg", "mcdonald", "sant'angelo",
             "\u0442\u0432\u0435\u0440\u044c", "\u043d\u043e\u0432\u043e\u0441\u0438\u0431\u0438\u0440\u0441\u043a",
             "chapman", "mer", "san giovanni"]
    try:
        sys.path.insert(0, "scripts")
        from build import run_key as _bk
    except ImportError:
        err("cannot import run_key from build.py to check it against the client")
        _bk = None
    if _bk:
        js = ("global.window={};require(%s);"
              "console.log(JSON.stringify(%s.map(function(n){"
              "return window.raShardKey(n,{});})));"
              % (json.dumps(os.path.abspath("site/public/js/shard-key.js")),
                 json.dumps(NAMES)))
        try:
            got = json.loads(subprocess.run(["node", "-e", js], check=True,
                                            capture_output=True, text=True).stdout)
        except Exception as _e:                      # noqa: BLE001
            err(f"cannot run site/public/js/shard-key.js to check it against "
                f"build.py: {_e}")
            got = None
        if got is not None:
            _dis = [(n, _bk(n, 3), g) for n, g in zip(NAMES, got) if _bk(n, 3) != g]
            if _dis:
                err("build.py and the client disagree on the shard key for "
                    + "; ".join(f"{n!r} build={b!r} client={c!r}"
                                for n, b, c in _dis)
                    + " — names sharded one way and looked up another are "
                      "unfindable by their own spelling")

    # -1.5 · NO FIELD IN THE INDEX THAT NOTHING READS.
    # index.json is fetched by every visitor before the map draws, so a field
    # nobody uses is not a small cost but a pure one. This has happened three
    # times: `r` and `k` sat in 7,391 rows costing 22 KB to answer nobody, and
    # `vol` was added and never rendered on the same afternoon the lesson was
    # written down. The client is read and every key must appear in it.
    try:
        _idx = json.load(open(os.path.join("site", "public", "index.json")))
        _client = open(os.path.join("site", "src", "components",
                                    "RecordMap.astro"), encoding="utf-8").read()
        # Both halves of the split index: a field that only the quiet rows
        # carry is still a field every one of them ships.
        _rows = list(_idx.get("places", []))
        try:
            _rows += json.load(open(os.path.join(
                "site", "public", "index-quiet.json"))).get("places", [])
        except OSError:
            pass
        _keys = set()
        for _r in _rows:
            _keys |= set(_r)
        for _k in sorted(_keys):
            # A BARE `[f` IS A VARIABLE, NOT A FIELD READ. The old pattern
            # accepted anything after a dot OR a bracket, so `[f.y, f.x]`
            # and `PROV[f]` — where f is a local — satisfied it, and the
            # index shipped a field `f` on 10,046 rows that nothing reads.
            # A gate that passes wrongly is worse than no gate: it is the
            # reason nobody looked.
            #
            # A real read is a property access: `.f`, or a quoted subscript
            # `["f"]`. Anything else is a coincidence of naming, which is
            # near certain for the single-letter keys this index uses.
            if not re.search(r"\.\s*" + re.escape(_k) + r"\b"
                             r"|\[\s*[\"']" + re.escape(_k) + r"[\"']\s*\]",
                             _client):
                err(f"index.json ships a field '{_k}' that RecordMap.astro never "
                    f"reads — every visitor downloads it to answer nobody")
    except OSError:
        pass

    # -1.4 · THE PAGE RULE IS IN TWO LANGUAGES AND MUST AGREE.
    # site/src/lib/surname-pages.js decides which surnames get a page,
    # and scripts/build.py mirrors it in Python to flag `pg` in the
    # search shards so the map can link without 404ing. Two copies of a
    # derived set is precisely how the sitemap came to list 3,577 pages
    # while 17,961 were live, and how the shard keys once disagreed
    # between build and client. So they are both run over the real
    # corpus and compared by name, not by count — a count can match
    # while the sets differ.
    try:
        import subprocess as _sp
        _js = _sp.run(
            ["node", "--input-type=module", "--max-old-space-size=8192", "-e",
             "import {earnsPage} from './site/src/lib/surname-pages.js';"
             "import fs from 'node:fs';"
             "const d=JSON.parse(fs.readFileSync('data/surnames.json','utf8'));"
             "const s=d.surnames.filter(earnsPage).map(r=>r.n);"
             "process.stdout.write(JSON.stringify(s));"],
            capture_output=True, text=True, timeout=600)
        if _js.returncode != 0:
            warn("surname page rule: could not run the JavaScript copy "
                 f"({_js.stderr.strip()[:90]})")
        else:
            _jsset = set(json.loads(_js.stdout))
            _d = json.load(open("data/surnames.json"))

            from surname_variants import form_key as _fk
            _cat = json.load(open("data/surname-families.json", encoding="utf-8"))
            _mem = {_fk(m["form"]) for f in _cat.get("families", []) for m in f.get("members", [])}

            def _earns(r):
                ccs = r.get("countries") or []
                if not ccs:
                    return False
                v = r.get("variants") or []
                if any(x.get("how") == "curated" for x in v):
                    return True
                if any(c.get("how") == "archive" for c in ccs):
                    return True
                if _fk(str(r.get("n") or "")) in _mem:
                    return True
                n = sum(1 for c in ccs if c.get("n") is not None)
                return n >= 3 and any(x.get("how") == "spelling" for x in v)

            _pyset = {r["n"] for r in _d["surnames"] if _earns(r)}
            _only_js = _jsset - _pyset
            _only_py = _pyset - _jsset
            if _only_js or _only_py:
                err(f"the surname page rule disagrees between "
                    f"surname-pages.js and build.py: {len(_only_js)} names "
                    f"only JavaScript grants a page (e.g. "
                    f"{sorted(_only_js)[:3]}), {len(_only_py)} only Python "
                    f"(e.g. {sorted(_only_py)[:3]}) — the map would link to "
                    f"pages that do not exist, or miss pages that do")
            else:
                print(f"surname pages: {len(_pyset):,} names earn one, and "
                      f"surname-pages.js and build.py agree on every one")
    except (OSError, ValueError, json.JSONDecodeError) as _e:
        warn(f"surname page rule not cross-checked: {_e}")

    # -1 · THE INLINE SCRIPTS MUST PARSE.
    # RecordMap.astro carries 1,600 lines of JavaScript inside `<script
    # is:inline>`, which Astro copies into the page verbatim and never looks
    # at. A stray brace in there builds perfectly, deploys perfectly, and
    # produces a page with no map on it — the one failure mode that passes
    # every check this project has and is invisible until somebody loads it.
    import subprocess as _sp, tempfile as _tf
    if _sp.run(["node", "--version"], capture_output=True).returncode == 0:
        for _c in _g.glob("site/src/**/*.astro", recursive=True):
            _src = open(_c, encoding="utf-8").read()
            # SELF-CLOSING TAGS HAVE NO BODY. Written without the `[^/]`,
            # this pattern walked straight past `<script is:inline ... />` and
            # ran on to the NEXT script's closing tag, so it handed node the
            # intervening markup as if it were JavaScript and reported a
            # syntax error in a script that was perfectly fine. A gate that
            # cries wolf gets switched off, so it has to be right.
            # AND `[^>]*` IS NOT HOW YOU FIND THE END OF A TAG EITHER.
            # An Astro attribute can hold an expression, and an expression can
            # hold an arrow function: `define:vars={{ x: a.map((c) => c.n) }}`
            # contains a «>» that is not the end of the tag. This pattern
            # stopped there and handed node the tail of an attribute, which
            # reports a syntax error in a script that parses perfectly — the
            # same class of false alarm as the self-closing bug above, from
            # the same character class, caught the same way: by a script that
            # was fine being called broken.
            #
            # So the tag end is found by scanning, tracking brace depth, and a
            # «>» inside {...} does not count.
            def _inline_scripts(src):
                out = []
                for _s in re.finditer(r"<script\b", src):
                    j, depth = _s.end(), 0
                    while j < len(src):
                        ch = src[j]
                        if ch == "{":
                            depth += 1
                        elif ch == "}":
                            depth -= 1
                        elif ch == ">" and depth == 0:
                            break
                        j += 1
                    tag = src[_s.start():j]
                    if "is:inline" not in tag or tag.rstrip().endswith("/"):
                        continue
                    end = src.find("</script>", j)
                    if end > 0:
                        out.append(src[j + 1:end])
                return out

            for _i, _body in enumerate(_inline_scripts(_src)):
                with _tf.NamedTemporaryFile("w", suffix=".js", delete=False,
                                            encoding="utf-8") as _fh:
                    _fh.write(_body)
                    _tmp = _fh.name
                _r = _sp.run(["node", "--check", _tmp], capture_output=True, text=True)
                os.unlink(_tmp)
                if _r.returncode != 0:
                    err(f"{_c}: inline script #{_i + 1} does not parse — "
                        f"{_r.stderr.strip().splitlines()[-1] if _r.stderr else '?'}")

    # -1b · EVERY SVG SHIPPED MUST BE VALID XML.
    # favicon.svg carried «--accent #1F5C6B» inside an XML comment. A double
    # hyphen is illegal there, so the file was not well-formed XML and a strict
    # parser threw the whole thing away — which is why the tab showed a grey
    # placeholder and David said there was no icon. It served HTTP 200 with the
    # right content type the entire time, so every check that asked the network
    # said it was fine. Only a parser can tell you an image is broken.
    import xml.dom.minidom as _xd
    for _svg in _g.glob("site/public/**/*.svg", recursive=True):
        try:
            _xd.parse(_svg)
        except Exception as _e:
            err(f"{_svg}: not well-formed XML — {_e}. A browser will refuse to "
                f"render it however cleanly it downloads.")

    # -1c · IF THE STYLESHEET HIDES THE NAV, THE LAYOUT MUST OFFER THE FALLBACK.
    # styles.css came across whole from the family archive and brought a
    # complete navigation design with it: dropdown groups, a menu button and a
    # drawer, with `nav.topnav{display:none!important}` below 1180px. This
    # layout rendered eleven bare links and no button — so on any window under
    # 1180px there was NO navigation at all, and above it the sheet's higher
    # specificity closed the links up to a 1px gap. Inheriting a stylesheet
    # means inheriting the markup it was written for.
    _css = open("site/public/styles.css", encoding="utf-8").read() \
        if os.path.exists("site/public/styles.css") else ""
    if re.search(r"nav\.topnav\s*{[^}]*display:\s*none", _css):
        _base = open("site/src/layouts/Base.astro", encoding="utf-8").read()
        for _need, _why in (('class="burger"', "the button that replaces the hidden bar"),
                            ('id="drawer"', "the panel that button opens")):
            if _need not in _base:
                err(f"styles.css hides nav.topnav under a media query but "
                    f"Base.astro has no {_need} — {_why}. Every narrow window "
                    f"would get no navigation at all.")
        if "details class=\"menu\"" not in _base and ".topnav details.menu" in _css:
            err("styles.css styles .topnav details.menu and nothing else inside "
                "the bar, but Base.astro renders bare links — they will take "
                "the sheet's 1px gap and run together as one word.")

    # 0 · EVERY IMPORT IN A PAGE MUST RESOLVE.
    # The surname page imported ../../../data/frequencies/fr.json, which is one
    # «..» short — [name].astro sits a directory deeper than the pages that use
    # that pattern, so it pointed at site/data rather than the repository root.
    # The data stage built perfectly, this gate said «data is sound», and then
    # Astro failed on the import, so the deploy died AFTER every check passed
    # and the site kept serving the previous build. David saw Lerena still
    # missing Argentina and asked whether it had pushed. It had; it had not
    # landed, and nothing between the two said so.
    for _pg in _g.glob("site/src/**/*.astro", recursive=True) + \
               _g.glob("site/src/**/*.js", recursive=True):
        # BOTH KINDS OF IMPORT. The first cut matched only `from "..."` and
        # missed `await import("...")`, which is how the surname and place
        # pages load their data — so this gate, built to stop exactly this
        # failure, watched it happen a second time and said «data is sound».
        _re_imp = r'(?:from|import)\s*\(?\s*["\'](\.[^"\']+\.(?:json|js))["\']'
        for _m in re.finditer(_re_imp, open(_pg).read()):
            _t = os.path.normpath(os.path.join(os.path.dirname(_pg), _m.group(1)))
            # public/ artefacts are written by build.py earlier in this run.
            if not os.path.exists(_t):
                err(f"{_pg}: imports {_m.group(1)} which resolves to {_t} — "
                    f"that file is not there, and Astro will fail on it AFTER "
                    f"this gate has passed")

    # 2 · NOTHING MAY GET SMALLER WITHOUT SOMEBODY SAYING SO.
    # Presence was never the failure mode. Every bug this project has shipped
    # to the public site was a silent shrinkage: a file that was still there,
    # still valid, still built, and holding a fraction of what it held the day
    # before. data/_floors.json records the size each measure has reached, and
    # a build that goes backwards stops here.
    def floors():
        try:
            F = json.load(open("data/_floors.json"))["floors"]
        except OSError:
            err("data/_floors.json is missing — nothing is guarding against "
                "the dataset quietly halving")
            return
        got = {}

        def count(name, n):
            got[name] = n
            f = F.get(name)
            if f is not None and n < f:
                err(f"{name}: {n:,} is below the floor of {f:,} — something has "
                    f"SHRUNK. Fix it, or raise the floor deliberately in "
                    f"data/_floors.json and say why.")

        pl = json.load(open("data/places.json"))["places"]
        count("places", len(pl))
        count("placesWalked", sum(1 for p in pl if p.get("via") != "geonames-admin"
                                  and p.get("via") != "townlands-ie"
                                  and (p.get("collections") or [])))
        count("countriesWithGround", len({p.get("country") for p in pl if p.get("country")}))
        count("collections", len(json.load(open("data/collections.json"))["collections"]))
        count("providers", len(json.load(open("data/providers.json"))["providers"]))
        rg = json.load(open("data/regions.json"))["regions"]
        count("regions", len(rg))
        count("regionEras", sum(len(r["eras"]) for r in rg))
        try:
            sn = json.load(open("data/surnames.json"))
            count("surnames", sn["counts"]["surnames"])
            count("surnamesWithCountries", sn["counts"]["withCountries"])
            count("surnamesWithVariants", sn["counts"]["withVariants"])
            count("alsoAPlace", sn["counts"].get("alsoAPlace", 0))
        except OSError:
            pass
        asn = json.load(open("data/archive-surnames.json"))["archives"]
        count("archives", len(asn))
        count("archiveSurnames", len({n for a in asn.values() for n in a["surnames"]}))
        # A LOOKUP IS NOT A REGISTER, AND THIS COUNTER SAYS SO.
        # Counting every file in frequencies/ as a register would have made
        # Croatia the ninth country with a published surname table, which is
        # the one thing Croatia does not have: its file is the answers to
        # 466 questions put to a form, not a list anybody published.
        _fq = [f for f in _g.glob("data/frequencies/*.json")
               if not os.path.basename(f).startswith("_")]
        _enum = [f for f in _fq
                 if json.load(open(f)).get("enumerable") is not False]
        count("registers", len(_enum))
        if len(_fq) > len(_enum):
            count("lookups", len(_fq) - len(_enum))
        count("gazetteer", len(_gazetteer.places()))
        try:
            ie = json.load(open("data/ireland-osm.json"))
            count("irishCivilParishes", len(ie["civilParishes"]))
            count("irishTownlands", len(ie["townlands"]))
        except OSError:
            pass
        count("adminDivisions", len(json.load(open("data/admin-divisions.json"))["divisions"]))
        try:
            count("scottishParishes", len(json.load(
                open("data/scotland-parishes.json"))["parishes"]))
        except OSError:
            pass
        try:
            _fv = json.load(open("data/fs-volumes.json"))
            # A WAYPOINT IS NOT AN IMAGE. /ark:/61903/3:1:9RK1-T3F (four characters, a dash, three) is a catalogue waypoint, and
            # FamilySearch opens an empty viewer for it. 4,903 links were written that way and every one went nowhere. A volume link
            # must be an image ark (3:1:XXXX-XXXX-XXXX) with the waypoint after wc=.
            _wpa = re.compile(r"/ark:/61903/3:1:[0-9A-Z]{4}-[0-9A-Z]{3}(?:[?#]|$)")
            _badl = [(k, v.get("url")) for k, vs in _fv["byPlace"].items() for v in vs if _wpa.search(v.get("url") or "")]
            if _badl:
                err(f"data/fs-volumes.json: {len(_badl)} volume links point at a waypoint written as an ark (e.g. {_badl[0][1]}), "
                    "which opens an empty FamilySearch viewer. Use the volume's image ark + ?wc=<waypoint>.")
            count("fsVolumes", sum(len(v) for v in _fv["byPlace"].values()))
            count("fsVolumePlaces", len(_fv["byPlace"]))
        except OSError:
            pass
        try:
            _wa = json.load(open("data/world-archives.json"))
            count("worldArchives", len(_wa["archives"]))
            count("worldArchiveCountries", len({r["cc"] for r in _wa["archives"]}))
        except OSError:
            pass
        try:
            count("estonianParishes", len(json.load(
                open("data/estonia-parishes.json"))["parishes"]))
        except OSError:
            pass
        try:
            count("italianComuni", len(json.load(
                open("data/italy-comuni.json"))["comuni"]))
        except OSError:
            pass
        # The negatives are a deliverable too. A search that ran and found
        # nothing is worth more written down than repeated, and a file of them
        # that quietly empties is a file nobody is keeping.
        try:
            _dec = json.load(open("data/_declined.json"))
            _k = "declined" if "declined" in _dec else list(_dec)[-1]
            count("declinedDocumented", len(_dec[_k]))
        except OSError:
            pass
        for name, f in (("churches", "churches-wikidata"), ("cemeteries", "cemeteries-wikidata"),
                        ("libraries", "libraries-wikidata")):
            try:
                count(name, len(json.load(open(f"data/{f}.json"))["features"]))
            except OSError:
                pass
        try:
            count("settlements", len(json.load(
                open("data/region-settlements.json"))["settlements"]))
        except OSError:
            pass
        # WHICH OFFICE HOLDS THE RECORDS (data/jurisdictions, scripts/held_by.py): places that gain a `held_by` line, by country. A join that
        # quietly stops joining would leave the files intact and the place pages bare.
        try:
            import held_by as _hb
            _by = {p["id"]: p for p in pl}
            _hn = _hb.place_counts(_hb.build(_hb.load_docs(), set(_by), _hb.load_links()), _by)
            count("heldByPlacesHR", _hn.get("HR", {}).get("places", 0))
            count("heldByPlacesSI", _hn.get("SI", {}).get("places", 0))
            count("heldByArchivePlacesSI", _hn.get("SI", {}).get("archive", 0))
            count("heldByCoverRowsHR", sum(1 for s_ in _hb.load_docs()["HR"]["sets"] for o_ in s_["offices"]
                                          for c_ in o_["covers"] if c_.get("places")))
        except (OSError, KeyError, SystemExit) as e:
            err(f"cannot count the held_by joins: {e}")
        # A floor nobody measures is a floor nobody is standing on.
        for k in F:
            if k not in got:
                err(f"_floors.json has a floor for '{k}' and nothing counts it")

    floors()

    # 2b · NO GAP MAY QUIETLY REOPEN. The mirror of the floors: data/_floors.json "ceilings" caps each gap (unsurveyed sources, countries with no source,
    # volumes with no place, ...). scripts/corpus_state.py measures them; a ceiling comes down with --lower after a verified gain.
    def ceilings():
        import importlib.util
        spec = importlib.util.spec_from_file_location("corpus_state", os.path.join(os.path.dirname(os.path.abspath(__file__)), "corpus_state.py"))
        cs = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cs)
        ce = json.load(open("data/_floors.json")).get("ceilings") or {}
        mm = cs.measure()
        for k, c in sorted(ce.items()):
            if k not in mm:
                err(f"_floors.json has a ceiling for '{k}' and nothing measures it")
            elif mm[k] > c:
                err(f"{cs.LABEL.get(k, k)}: {mm[k]:,} is over its ceiling of {c:,} — a gap that was closed has been reopened. Fix it, or raise the ceiling in "
                    f"data/_floors.json and say why.")

    ceilings()

    # 1 · NO BUILD-TIME SCRIPT MAY READ OUTSIDE THIS REPOSITORY.
    # build-surnames.py read the sibling archives through an absolute path. It
    # worked on the laptop and returned nothing in CI, and nothing is a valid
    # answer to a glob, so the build stayed green while the deployed dataset
    # lost every archive attestation for days. The rule is now enforced rather
    # than remembered: the three scripts `npm run build` invokes are read and
    # refused if they contain an absolute path. Hand-run snapshot importers may
    # have them — they are not in this list.
    import re as _re
    for _s in ("build-surnames.py", "build.py", "check-data.py"):
        try:
            _src = open(os.path.join("scripts", _s)).read()
        except OSError:
            continue
        for _m in _re.finditer(r'["\'](/Users/|/home/|[A-Z]:\\\\)[^"\']*["\']', _src):
            err(f"{_s}: absolute path {_m.group(0)[:60]} in a BUILD-TIME script — "
                f"it will not exist in CI and will fail silently")

    # THE ARCHIVES MUST ACTUALLY BE IN THERE. build-surnames.py read the sibling
    # repositories through an absolute path that exists on one laptop, so every
    # CI build shipped a dataset with none of their attestations and said
    # nothing about it. Lerena lost Argentina and Uruguay, Defranceski lost
    # Croatia, and the build was green every time. A silent zero is the one
    # failure a build gate exists to catch.
    try:
        snap = json.load(open("data/archive-surnames.json"))
        for label, a in snap["archives"].items():
            if not a.get("surnames"):
                err(f"archive-surnames: {label} contributes no surnames")
            if not a.get("countries"):
                err(f"archive-surnames: {label} attests no country")
        if len(snap["archives"]) < 8:
            err(f"archive-surnames: only {len(snap['archives'])} archives, expected 8 — "
                f"re-run scripts/harvest-archive-surnames.py")
    except FileNotFoundError:
        err("data/archive-surnames.json is missing — every family archive's "
            "attestations would be silently absent from the dataset")

    try:
        PIN = json.load(open("data/place-overrides.json"))["overrides"]
    except FileNotFoundError:
        PIN = {}
    for k, v in PIN.items():
        if not v.get("why"):
            err(f"place-override {k}: no reason given")
        if v.get("lat") is None or v.get("lon") is None:
            err(f"place-override {k}: no coordinates")

    legend = set(provs["access"])
    pids = set()
    for p in provs["providers"]:
        if p["id"] in pids:
            err(f"provider {p['id']}: duplicate id")
        pids.add(p["id"])
        if p["access"] not in legend:
            err(f"provider {p['id']}: access '{p['access']}' is not in the legend")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", p.get("checked", "")):
            err(f"provider {p['id']}: no usable `checked` date")
        else:
            age = (datetime.date.today()
                   - datetime.date.fromisoformat(p["checked"])).days
            if age > 365:
                warn(f"provider {p['id']}: not re-checked in {age} days")
        if not p.get("url", "").startswith("https://"):
            err(f"provider {p['id']}: url is not https")
        # searchLink / searchKind (optional): a direct link into the source's own search, filled in by the story roadmap.
        # Only {surname} {given} {year} {q} may be placeholders; https only; the host must be the provider's own host
        # (or a subdomain of it, www. ignored) or one listed in SEARCH_HOST_ALLOW below, with the reason beside it.
        if "searchLink" in p or "searchKind" in p:
            from urllib.parse import urlsplit as _us
            sl, sk = p.get("searchLink"), p.get("searchKind")
            if sk not in SEARCH_KINDS:
                err(f"provider {p['id']}: searchKind {sk!r} is not one of {sorted(SEARCH_KINDS)}")
            if sl is not None:
                if not isinstance(sl, str) or not sl.startswith("https://"):
                    err(f"provider {p['id']}: searchLink is not https")
                elif set(re.findall(r"\{([^{}]*)\}", sl)) - SEARCH_PLACEHOLDERS or sl.count("{") != sl.count("}"):
                    err(f"provider {p['id']}: searchLink has placeholders other than {sorted(SEARCH_PLACEHOLDERS)}")
                else:
                    h = (_us(sl.replace("{", "").replace("}", "")).hostname or "")
                    ph = (_us(p.get("url", "")).hostname or "")
                    ph = ph[4:] if ph.startswith("www.") else ph
                    ok = h == ph or h.endswith("." + ph) or h in SEARCH_HOST_ALLOW.get(p["id"], ())
                    if not ok:
                        err(f"provider {p['id']}: searchLink host {h!r} is not the provider's own host {ph!r}")
            else:
                err(f"provider {p['id']}: searchKind without a searchLink")

    rids = set()
    _unmapped_eras = 0
    for r in regions["regions"]:
        if r["id"] in rids:
            err(f"region {r['id']}: duplicate id")
        rids.add(r["id"])
        if len(r.get("ring", [])) < 3:
            err(f"region {r['id']}: a ring needs at least three points")
        last = None
        for e in r["eras"]:
            if e["regime"] not in regions["regimes"]:
                err(f"region {r['id']} {e['from']}: unknown regime '{e['regime']}'")
            if e["from"] > e["to"]:
                err(f"region {r['id']} {e['from']}: era ends before it begins")
            if last is not None and e["from"] < last:
                err(f"region {r['id']} {e['from']}: eras are out of order or overlap")
            last = e["to"]
            for f in e["filedUnder"]:
                if f not in pids:
                    err(f"region {r['id']} {e['from']}: filedUnder '{f}' is not a provider")
            # THREE STATES (28 Dec 2026): an era with no filing body is either «no registers exist» (`noRegisters`, which needs a note
            # saying why) or «not yet mapped» (nothing claimed). The pages used to print «no registers survive» for both, which told a
            # reader that nothing exists where nobody had looked: the one confusion the Atlas exists to prevent.
            if e.get("noRegisters"):
                if e["filedUnder"]:
                    err(f"region {r['id']} {e['from']}: noRegisters is set but the era names an archive it is filed under")
                if not (e.get("note") or "").strip():
                    err(f"region {r['id']} {e['from']}: noRegisters needs a note saying why no registers exist")
            elif not e["filedUnder"]:
                _unmapped_eras += 1

    if _unmapped_eras:
        warn(f"{_unmapped_eras} region eras name no archive and claim no absence: the pages print them as «not yet mapped», never as «no registers exist»")
    # Witnesses for the rule that a rough ring may not claim a neighbour's ground: two Croatian towns and one Bosnian.
    for town, lat, lon, cc, in_bosnia in (("Nova Gradiska", 45.25876, 17.37984, "HR", False),
                                          ("Korcula", 42.9622, 17.1350, "HR", False),
                                          ("Banja Luka", 44.7722, 17.1910, "BA", True)):
        got = region_for(regions["regions"], lat, lon, cc)
        if (got == "bosnia") != in_bosnia:
            err(f"region rule: {town} ({cc}) is filed under '{got}'")

    seen = set()
    for p in places:
        pid = p.get("id")
        if not pid or pid in seen:
            err(f"place {pid!r}: missing or duplicate id")
        seen.add(pid)
        if not p.get("name"):
            err(f"place {pid}: no name")
        if p.get("lat") is None or p.get("lon") is None:
            err(f"place {pid}: no coordinates")
            continue
        if not p.get("country"):
            err(f"place {pid}: no country")
        elif pid not in OVR and pid not in PIN and not p.get("filedUnder"):
            # A place carrying `filedUnder` has already had this argument
            # settled and recorded: it says where the ground is AND which
            # country a source files it under. Flagging it again would be the
            # gate objecting to the answer it asked for.
            actual = country_of(p["lat"], p["lon"])
            if actual and actual != p["country"]:
                # The same 25 km tolerance the importer uses, because a gate
                # holding a stricter standard than the thing it gates just
                # fails honest data. El Paso is half a kilometre from Mexico
                # and a 110 m-rounded outline cannot see the river.
                edge = km_to(p["lat"], p["lon"], p["country"])
                if edge is None or edge >= 25:
                    err(f"place {pid}: filed as {p['country']} but {p['lat']},{p['lon']} "
                        f"is in {actual} — fix the coordinates, or add a reasoned "
                        f"entry to data/country-overrides.json")
        if p.get("region") and p["region"] not in rids:
            err(f"place {pid}: unknown region '{p['region']}'")

        for c in p.get("collections", []):
            if c.get("provider") not in pids:
                err(f"place {pid}: collection provider '{c.get('provider')}' is unknown")
            if c.get("access") not in legend:
                err(f"place {pid}: collection access '{c.get('access')}' is not in the legend")
            if c.get("from") and c.get("to") and c["from"] > c["to"]:
                err(f"place {pid}: volume '{c.get('title')}' ends before it begins")
            if c.get("url") and not c["url"].startswith("https://"):
                err(f"place {pid}: collection url is not https")
            # An access class that promises images must have something to open.
            if c.get("access") in ("free", "account", "paid") and not c.get("url"):
                err(f"place {pid}: '{c.get('title')}' claims {c['access']} but carries no link")

    # Runs here, BEFORE the reporting loops. It was first placed after them,
    # so its twelve findings were counted into the exit code and never
    # printed — a gate that stops a build without saying why is worse than no
    # gate, because the next person assumes the build is broken.
    licence_gate()
    parish_lists_gate()
    access_colours_agree()
    place_evidence(places, OVR, PIN)
    district_gate(places)
    walked_alias_gate(places)
    place_ids_valid(places)
    book_pins_valid(places)
    book_parish_pins_valid(places)
    dazd_places_gate()

    for w in WARN[:12]:
        print("warn:", w)
    if len(WARN) > 12:
        print(f"warn: … and {len(WARN)-12} more")
    # THE UNPLACED NAMES A RESEARCHER DECIDED (data/unplaced-placed-3.json and the evidence-carrying rows of data/fs-volumes-areas.json) must
    # still pass the tests they passed when merged: a Wikidata item, https evidence, and a point inside the country they say they are in.
    import subprocess as _sp
    _r = _sp.run([sys.executable, "scripts/merge-unplaced-decisions.py", "--check"], capture_output=True, text=True)
    if _r.returncode != 0:
        for _l in _r.stdout.splitlines()[:-1]:
            err("unplaced decision: " + _l.strip())

    for e in ERR[:40]:
        print("FAIL:", e)
    if len(ERR) > 40:
        print(f"FAIL: … and {len(ERR)-40} more")

    print(f"\n{len(places)} places, "
          f"{sum(len(p.get('collections',[])) for p in places)} collections, "
          f"{len(provs['providers'])} providers, {len(regions['regions'])} regions")
    if ERR:
        print(f"{len(ERR)} error(s) — build stopped")
        sys.exit(1)
    print("data is sound" + (f" ({len(WARN)} warning(s))" if WARN else ""))


if __name__ == "__main__":
    main()
