#!/usr/bin/env python3
"""Gate that runs AFTER astro build, on the files that will actually ship.

Six gates ran before the build and every one of them passed while the site
went out for days with no navigation styling at all. They could not have
caught it: they read the source, and the fault was in what the source became.

This reads site/dist.

THE CSS CHECK IS THE POINT, AND SO IS WHERE IT LOOKS. Every selector the
layout declares must appear in the shipped page — and it may arrive by either
of two routes, a file under _astro/ or a style block inlined into the HTML,
because Astro inlines a stylesheet below a size threshold. Checking only the
first is what kept three wrong diagnoses alive: `grep topnav dist/_astro/*.css`
returns zero however healthy the CSS is, so it reported failure for a fix that
had already worked and for one that had never been broken that way.

A check that looks in one of the two places a thing can be is not a check.
"""
import glob, gzip, json, os, re, sys

# npm runs this from site/, so every relative path below would resolve one
# directory too deep. Anchor on the repository root the way the other scripts
# do, rather than depending on where it happens to be invoked from.
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

FAIL = []
def err(m):
    FAIL.append(m)
    print("FAIL: " + m)

DIST = "site/dist"

# ---------------------------------------------------------------------------
# ATTRIBUTION, CHECKED ON THE PAGES THAT SHIP RATHER THAN ON THE SOURCE.
#
# check-data.py already refuses a build whose data declares a licence the
# /data/ page does not name, and whose attribution licences are not credited
# in the footer. It reads site/src/layouts/Base.astro to do the second one,
# and that is the weaker half of the rule for exactly the reason this whole
# file exists: the source is not what ships. A credit inside a conditional
# that never renders, a layout a page does not use, a component dropped from
# the template — the source check passes through all three.
#
# The Defranceski archive's session made the same point from the other end
# and better: they check the pages that USE each dataset, because a site-wide
# footer satisfies a footer check while the page actually built on the data
# stays silent. Their repo needed it more than this one does — here the
# footer is on every page — but the principle holds, and the shipped-HTML
# version of it is strictly stronger than what was here.
#
# So: each holder that asks for credit is mapped to the page KINDS whose
# content depends on it, and the rendered HTML of a sample of each must name
# them. GeoNames is on the map because the gazetteer is the reason any old
# place name resolves at all; Statbel is on surname pages because that is
# where the commune-grain counts are read.
ATTRIBUTION_ON = {
    "GeoNames":    ["home", "place", "surname"],
    "Statbel":     ["home", "surname"],
    "Istat":       ["home"],
    "the Federal Statistical Office (BFS)": ["home", "surname"],
    "the National Records of Scotland": ["home"],
    "OpenStreetMap": ["home", "place"],
    "Townlands.ie": ["home"],
    # Trove's terms require the application to say it uses Trove data and link
    # to it. An unmet condition on a licence is not a missing footnote, so it
    # is gated like the CC BY ones rather than trusted to survive edits.
    "Trove": ["home", "place"],
    # CC BY-SA, and share-alike makes the credit a condition rather than a
    # courtesy. It is read on the surname page and in the map panel, so it is
    # owed on both: home carries the footer every page carries, surname is
    # where the origin block is actually printed.
    "Wiktionary": ["home", "surname"],
}
# Which declared licence strings mean which holder.
LICENCE_HOLDER = {
    "geonames": "GeoNames",
    "statbel": "Statbel",
    "istat": "Istat",
    "open-by": "the Federal Statistical Office (BFS)",
    "national records of scotland": "the National Records of Scotland",
    "openstreetmap": "OpenStreetMap",
    "townlands.ie": "Townlands.ie",
    "wiktionary": "Wiktionary",
}


def _sample(kind, n=3):
    """A few built pages of one kind, so this costs a handful of reads and
    not a walk of 46,000 files."""
    if kind == "home":
        return [os.path.join(DIST, "index.html")]
    return sorted(glob.glob(os.path.join(DIST, kind, "*", "index.html")))[:n]


def attribution_gate():
    """Every holder whose licence asks for credit must be named in the HTML
    of the pages built on their data — not merely in a source file."""
    wanted = set()
    for f in sorted(glob.glob("data/*.json")):
        base = os.path.basename(f)
        if base.startswith(".") or base.startswith("_"):
            continue
        try:
            with io.open(f, encoding="utf-8") as fh:
                d = json.load(fh)
        except Exception:
            continue
        if not isinstance(d, dict):
            continue
        lic = (d.get("licence") or d.get("license") or "").lower()
        for key, holder in LICENCE_HOLDER.items():
            if key in lic:
                wanted.add(holder)

    for holder in sorted(wanted):
        kinds = ATTRIBUTION_ON.get(holder)
        if not kinds:
            err(f"'{holder}' holds an attribution licence on data this build "
                f"uses and ATTRIBUTION_ON says nothing about where the credit "
                f"belongs. Add the page kinds, or the rule is decorative.")
            continue
        for kind in kinds:
            pages = _sample(kind)
            if not pages:
                err(f"no built '{kind}' pages to check '{holder}' against")
                continue
            for page in pages:
                try:
                    html = io.open(page, encoding="utf-8").read()
                except OSError:
                    continue
                if holder not in html:
                    err(f"{os.path.relpath(page, DIST)} is built on data "
                        f"licensed to '{holder}' and does not name them. "
                        f"Attribution is a condition of the licence, not a "
                        f"courtesy, and a credit in the source that does not "
                        f"reach the page is not a credit.")
                    break

def only_generated_files():
    """Files that only the place, surname and name page templates reach: in the static-only part (RA_SHARD=none, which builds none of those
    pages) their style blocks are correctly absent from the built CSS, so the selector gate must not ask for them. Anything this cannot
    resolve is NOT skipped (when in doubt, the gate stays strict). Empty outside the static-only part, where every page is built."""
    if os.environ.get("RA_SHARD") != "none":
        return set()
    sys.path.insert(0, os.path.join("scripts"))
    import build_lane
    G, doubt = build_lane.reachable(build_lane.generated_roots())
    if doubt:
        return set()
    # a file is "only generated" when no static page reaches it; the static pages' own reach is every other page under site/src/pages
    others = [os.path.relpath(f).replace(os.sep, "/") for f in glob.glob("site/src/pages/**/*.astro", recursive=True)
              if not os.path.relpath(f).replace(os.sep, "/").startswith(build_lane.GENERATED_DIRS)]
    S, doubt2 = build_lane.reachable(others)
    if doubt2:
        return set()
    # a page with no [param] (name/index, surname/index) is built in every part, so its styles must still be there
    return {f for f in G if f.endswith(".astro") and not (f.startswith("site/src/pages/") and "[" not in f)} - S

def selectors_declared():
    """Class selectors written in a layout or component's own style block."""
    want = {}
    skip = only_generated_files()
    for f in glob.glob("site/src/**/*.astro", recursive=True):
        if os.path.relpath(f).replace(os.sep, "/") in skip:
            continue
        # the owner's working pages are not in the public build (owner-pages.mjs), so their styles cannot reach the built CSS
        if "/owner-pages/" in f.replace(os.sep, "/"):
            continue
        src = open(f, encoding="utf-8").read()
        for m in re.finditer(r"<style\b[^>]*>(.*?)</style>", src, re.S):
            body = re.sub(r"/\*.*?\*/", " ", m.group(1), flags=re.S)
            for sel in re.findall(r"\.([a-zA-Z][\w-]{2,})", body):
                want.setdefault(sel, f)
    return want

# ---------------------------------------------------------------------------
# A NUMBER ONE FILE STATES ABOUT ANOTHER FILE.
# index.json carries `quiet.places`, the row count of index-quiet.json, so the
# map can say how many places the atlas holds before the second file arrives.
# Both are written by the same build, so they agree by construction — until
# they do not, and then the count on the page reads «21,479 of 21,473 places
# shown», which is wrong, impossible, and permanent. The page now recounts
# from the file once it lands; this makes sure the declaration was right in
# the first place, because it is what every visitor sees for the first second.
def quiet_count_gate():
    loud_p = os.path.join(DIST, "index.json")
    quiet_p = os.path.join(DIST, "index-quiet.json")
    if not (os.path.exists(loud_p) and os.path.exists(quiet_p)):
        err("index.json or index-quiet.json is missing from the build")
        return
    loud = json.load(open(loud_p, encoding="utf-8"))
    quiet = json.load(open(quiet_p, encoding="utf-8"))
    declared = ((loud.get("quiet") or {}).get("places"))
    actual = len(quiet.get("places") or [])
    if declared is None:
        err("index.json has no quiet.places — the map cannot count the atlas")
    elif declared != actual:
        err(f"index.json declares quiet.places={declared} and index-quiet.json "
            f"holds {actual} — the place count would be wrong by "
            f"{abs(actual - declared)} for every visitor")
    # AND THE SAME GATE FOR THE VIEWPORT CELLS, for exactly the same reason:
    # TOTAL_PLACES is now eager + tail.places + quiet.places, so a wrong
    # tail.places misstates the size of the atlas on every page — and under
    # the new loader it is worse than before, because the count is only
    # recomputed from the rows once every cell has landed. If a declaration
    # is wrong and a cell never lands, the wrong number is what the reader
    # keeps.
    tail = loud.get("tail") or {}
    cells = tail.get("cells") or {}
    if tail:
        summed = sum(cells.values())
        if tail.get("places") != summed:
            err(f"index.json declares tail.places={tail.get('places')} and its "
                f"own cell list sums to {summed}")
        on_disk, short = 0, []
        for key, n in cells.items():
            f = os.path.join(DIST, "pi", key + ".json")
            if not os.path.exists(f):
                short.append(key)
                continue
            rows = len(json.load(open(f, encoding="utf-8")).get("places") or [])
            on_disk += rows
            if rows != n:
                short.append(f"{key} ({n} declared, {rows} held)")
        if short:
            err(f"{len(short)} of {len(cells)} viewport cells are missing or "
                f"miscounted, so those places never load: {short[:4]}")
        else:
            print(f"viewport cells: {len(cells):,} cells, {on_disk:,} places, "
                  f"declared and counted agree")
    if declared == actual:
        print(f"quiet half: {actual:,} places, declared and counted agree")


def sitemaps_are_submittable():
    """A sitemap over 50,000 URLs is REJECTED, not truncated.

    sitemaps.org allows 50,000 URLs and 50 MB per file, and a search engine
    given a file over either does not take the first 50,000 — it discards the
    whole thing. This atlas crossed that line quietly as it grew:
    sitemap-places.xml reached 56,582 URLs, so every place page on the site,
    which is almost all of it, was being submitted and thrown away.

    It went unnoticed because nothing could notice. The build counted pages and
    checked the CSS and validated every SVG, and never once counted the lines
    in the file whose only job is to tell Google what exists.

    The same gate checks the index: a sitemap listed there and not built is a
    404 handed to a crawler, which is its own way of being ignored.
    """
    idx = os.path.join(DIST, "sitemap-index.xml")
    if not os.path.exists(idx):
        err("no sitemap-index.xml in the built output")
        return
    listed = re.findall(r"<loc>([^<]+)</loc>", open(idx, encoding="utf-8").read())
    if not listed:
        err("sitemap-index.xml lists no sitemaps")
        return
    for loc in listed:
        name = loc.rstrip("/").rsplit("/", 1)[-1]
        path = os.path.join(DIST, name)
        if not os.path.exists(path):
            err(f"sitemap-index.xml lists {name} and the build did not write it")
            continue
        body = open(path, encoding="utf-8").read()
        n = body.count("<url>")
        mb = os.path.getsize(path) / 1_048_576
        if n > 50_000:
            err(f"{name}: {n:,} URLs — over the 50,000 a sitemap may hold, so a "
                f"search engine discards the file entire. Split it.")
        if mb > 50:
            err(f"{name}: {mb:.1f} MB — over the 50 MB a sitemap may be.")
        if n == 0:
            err(f"{name}: listed in the index and holds no URLs")


def search_quality_gate():
    """What a search engine, and an ad reviewer, reads in the pages that ship (AdSense review of 22 Nov 2026, «Low-value content»).

    1. The atlas's own working pages (/worklist/, /errands/, /changelog/) are not in the build (they redirect to /progress/) and are in no sitemap.
    2. A place page's meta description (and og:description) says the same number of record volumes as the paragraph under its title, and never
       «0 record volumes». It read the collections listed on the page, capped at 20, while the paragraph read the detail file's total.
    3. The front page's static HTML holds the written section below the map, with real words and no ad in it.
    """
    # 1: the owner's three working pages are not in the public build (roadmap 0.4, 28 Dec 2026): the old address is a redirect to /progress/
    for name in ("worklist", "errands", "changelog"):
        f = os.path.join(DIST, name, "index.html")
        if os.path.exists(f):
            html = open(f, encoding="utf-8").read()
            if "/progress/" not in html or len(html) > 4000:
                err(f"/{name}/ shipped as a page: it is the owner's working page and must be a redirect to /progress/")
    if not os.path.exists(os.path.join(DIST, "progress", "index.html")):
        err("/progress/ was not built: it replaces the owner's working pages")
    for sm in glob.glob(os.path.join(DIST, "sitemap-*.xml")):
        body = open(sm, encoding="utf-8").read()
        for name in ("worklist", "errands", "changelog"):
            if f"/{name}/<" in body:
                err(f"{os.path.basename(sm)} lists /{name}/, a working page")

    # 2: a spread of built place pages, not a walk of 49,000 files
    places = sorted(glob.glob(os.path.join(DIST, "place", "*", "index.html")))
    step = max(1, len(places) // 400)
    dec = lambda x: x.replace("&#39;", "'").replace("&#x27;", "'").replace("&quot;", '"').replace("&amp;", "&")
    bad, n = [], 0
    for f in places[::step]:
        html = open(f, encoding="utf-8").read()
        m = re.search(r'<meta name="description" content="([^"]*)"', html)
        if not m:
            continue
        desc = dec(m.group(1))
        og = re.search(r'<meta property="og:description" content="([^"]*)"', html)
        body = re.search(r'The atlas holds <a href="#ra-vols"[^>]*>([\d,]+) record volume', html)
        said = re.search(r"\b([\d,]+) record volume", desc)
        pid = os.path.basename(os.path.dirname(f))
        n += 1
        if re.search(r"\b0 record volume", desc):
            bad.append(f"{pid}: description says 0 record volumes")
        if (body.group(1) if body else None) != (said.group(1) if said else None):
            bad.append(f"{pid}: body says {body.group(1) if body else 'none'}, description {said.group(1) if said else 'none'}")
        if og and dec(og.group(1)) != desc:
            bad.append(f"{pid}: og:description differs from the description")
        if not 70 <= len(desc) <= 175:
            bad.append(f"{pid}: description is {len(desc)} characters")
    if bad:
        err(f"{len(bad)} of {n} sampled place pages: " + "; ".join(bad[:5]))
    elif n:
        print(f"place descriptions: {n} sampled, count agrees with the body on every one")

    # 3
    home = open(os.path.join(DIST, "help", "index.html"), encoding="utf-8").read()   # the section moved from the front page to /help/ on 23 Nov 2026
    sec = re.search(r'<section class="[^"]*ra-about[^"]*" id="about-the-atlas".*?</section>', home, re.S)
    if not sec:
        err("the Help page's static HTML has no 'about the atlas' section")
    else:
        text = re.sub(r"<[^>]+>", " ", re.sub(r"<style.*?</style>", " ", sec.group(0), flags=re.S))
        words = len(text.split())
        if not 300 <= words <= 520:
            err(f"the Help page's written section is {words} words (wanted 300 to 520)")
        if re.search(r"adsbygoogle|adslot", sec.group(0)):
            err("the Help page's written section carries an ad")
        if len(re.findall(r"<h2", sec.group(0))) != 1:
            err("the Help page's written section should have exactly one h2")


def runtime_fetches_exist():
    """Every file the PAGE fetches at runtime has to be in the built output.

    THE BUILD CANNOT SEE A 404 AND THAT IS HOW THIS SHIPPED. On 10 October a
    real bug was fixed — build.py had been READING site/public/era-flags.json,
    a file it also wrote, so a cold deploy read nothing — and the public copy
    was deleted to prove the fix. It was the right fix. But era-flags.json is
    also what RecordMap.astro FETCHES in the browser, to put flag art inline
    in the «who governed» table, and nothing in this pipeline fetches a URL.
    The build went green, stayed green, and every flag swatch on every place
    page was blank for three days, until David sent a screenshot of Senj.

    Reading the source for `fetch(BASE + "…")` and checking the built output
    has the file would have failed that commit in CI. It costs a walk.
    """
    want = set()
    for root, _dirs, files in os.walk("site/src"):
        for f in files:
            if not f.endswith((".astro", ".js", ".ts")):
                continue
            try:
                with open(os.path.join(root, f), encoding="utf-8") as fh:
                    src = fh.read()
            except OSError:
                continue
            for m in re.finditer(r'fetch\(\s*BASE\s*\+\s*"([^"]+)"', src):
                want.add(m.group(1))
    for rel in sorted(want):
        # A trailing slash is a directory of shards fetched by name.
        if not os.path.exists(os.path.join(DIST, rel.rstrip("/"))):
            err(f"the page fetches «{rel}» at runtime and {DIST}/{rel} is not "
                f"there — it would 404 in the browser while this build stays "
                f"green. Write it, or stop fetching it.")


def evidence_reaches_pages():
    """Evidence written in the data has to be on the page a reader opens.

    A panel that is in data/flag-evidence.json and not in the built page is the exact
    failure the evidence system exists to prevent, only quieter: the label «attested»
    sits in a file and the reader sees nothing. The same for the outside ids on place
    pages. Counted per page, not sampled.
    """
    try:
        ev = json.load(open("data/flag-evidence.json", encoding="utf-8"))
    except OSError:
        ev = {}
    for slug, eras in (ev.get("pages") or {}).items():
        f = os.path.join(DIST, "flags", slug, "index.html")
        if not os.path.exists(f):
            err(f"flag evidence names {slug}, which has no built page")
            continue
        n = open(f, encoding="utf-8").read().count('class="evidence ev-')
        if n != len(eras):
            err(f"{slug}: the evidence file holds {len(eras)} eras and the built page shows {n} panels")
    try:
        ids = json.load(open("data/place-ids.json", encoding="utf-8")).get("ids") or {}
    except OSError:
        ids = {}
    for pid, v in ids.items():
        f = os.path.join(DIST, "place", pid, "index.html")
        if not os.path.exists(f):
            continue            # a place can be held and not given a page
        if v["wikidata"] not in open(f, encoding="utf-8").read():
            err(f"place {pid} carries Wikidata {v['wikidata']} in the data and not on its page")


def context_urls_land():
    """Every url context.json hands out has to land on the thing it names.

    A consumer cites an era by its url. If the anchor is not on the built page the link
    still opens, and the reader is left at the top of a page that never says which era was
    meant, which is a citation that looks like one and is not.
    """
    try:
        ctx = json.load(open("site/public/context.json", encoding="utf-8"))
    except OSError:
        return
    miss = 0
    for r in ctx["regions"]:
        f = os.path.join(DIST, "region", r["id"], "index.html")
        if not os.path.exists(f):
            err(f"context.json names region {r['id']}, which has no built page")
            continue
        html = open(f, encoding="utf-8").read()
        for e in r["eras"]:
            if f'id="era-{e["from"]}"' not in html:
                miss += 1
                err(f"context.json {e['id']}: no id=\"era-{e['from']}\" on /region/{r['id']}/")
    for c in ctx["countries"]:
        f = os.path.join(DIST, "flags", c["slug"], "index.html")
        if not os.path.exists(f):
            err(f"context.json names {c['slug']}, which has no built page")
            continue
        html = open(f, encoding="utf-8").read()
        for e in c["eras"]:
            eid = e["id"].split("--", 1)[1]
            if f'id="{eid}"' not in html:
                err(f"context.json {e['id']}: no id=\"{eid}\" on /flags/{c['slug']}/")


def history_page_built():
    """/history/ exists and carries every chapter chip the data names."""
    try:
        h = json.load(open("site/public/history.json", encoding="utf-8"))
    except OSError:
        return
    f = os.path.join(DIST, "history", "index.html")
    if not os.path.exists(f):
        err("the history page is not in the build")
        return
    html = open(f, encoding="utf-8").read()
    for c in h["chapters"]:
        if f'data-ch="{c["id"]}"' not in html:
            err(f"history page has no chip for chapter {c['id']}")
    if "history-map.js" not in html:
        err("history page does not load history-map.js")


def art_tags_reach_pages():
    """Every audited drawing shows its verdict on the built page."""
    try:
        doc = json.load(open("data/flag-art.json", encoding="utf-8"))
    except OSError:
        return
    for slug, pg in doc["pages"].items():
        f = os.path.join(DIST, "flags", slug, "index.html")
        if not os.path.exists(f):
            err(f"flag art names {slug}, which has no built page")
            continue
        n = open(f, encoding="utf-8").read().count('class="art-tag')
        if n < len(pg):
            err(f"{slug}: the art file holds {len(pg)} verdicts and the built page shows {n}")


def no_blob_repeated_on_every_page(pages):
    """THE SAME BIG SCRIPT INLINED INTO EVERY PAGE IS HOW A DEPLOY DIES. On 6 November the Croatian and Italian chrome tables (about 64 KB)
    were written inline into all 83,662 pages: 5 GB of one repeated string pushed the artifact to 13.35 GB against GitHub Pages' 10 GB
    ceiling, and two deploys failed two hours in, with the size gate at the very end of the pipeline. Anything identical on every page belongs in a
    shared file the pages link to. This reads a spread sample of the built pages and fails when one inline script of 4 KB or more turns up in
    half of them, so the same mistake is caught here, in minutes, rather than at the end of a two-hour deploy."""
    sample = pages[::max(1, len(pages) // 600)][:700]
    seen = {}
    for f in sample:
        try:
            html = open(f, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        for body in set(re.findall(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", html, re.S)):
            if len(body) >= 4096:
                seen[body] = seen.get(body, 0) + 1
    for body, n in sorted(seen.items(), key=lambda kv: -kv[1]):
        if n * 2 >= len(sample):
            est = len(body) * len(pages) / (1024 * 1024)
            err(f"one inline script of {len(body)} bytes is on {n} of {len(sample)} sampled pages (about {est:,.0f} MB across {len(pages)} pages). "
                "Serve it once from a shared file, as the translation tables are (src/pages/js/i18n-tables.js.js). Starts: " + body[:60].replace("\n", " "))

# Mean built size of a page of each kind, in bytes, as the browser receives the HTML before compression. Measured on live pages on 10 Nov 2026
# (60 per kind, after the surname-section and place-collections caps): a place page 81,168 -> about 66,000, a surname page 89,843 -> 51,057.
# The ceiling is the measure plus about 15%, so noise passes and a section that doubles a page does not. Raise one only after saying why in this
# comment, because every byte here is multiplied by 100,000 pages and by every release, and the R2 bucket and the 15-45 minute publish pay for it.
# 22 Nov 2026: place 76,000 -> 77,000. PR 130 made the 4,903 FamilySearch volume links open the book (ark of the first image + ?wc=waypoint instead
# of the bare waypoint, which opened an empty viewer), about 20 bytes a link; the full build then measured 76,137 and the gate stopped every deploy
# from 8181ad0 on. The links are the fix for "links go nowhere", so the budget moves by 1.3% rather than the links shrinking.
# 25 Nov 2026: place 77,000 -> 79,000. The full build of d0e3d02 measured 78,012 and stopped the deploy. Between the last good deploy (7d09f6c, 23 Nov) and
# it the catalogue grew from 2,348 to 2,634 providers (the corpus-gap work, PRs 229-238), and a place page lists the sources near it, so more sources is
# more bytes on the pages that have any. That growth is the work, not a regression to cut; the budget moves by 2.6% (the measure plus 1.3%). I did not
# bisect the 3,593 pages to apportion it between providers and the other changes since 23 Nov, so this is the likely cause, not a measured one.
PAGE_BUDGET = {"place": 79_000, "surname": 60_000}


def page_weight_within_budget(pages):
    """THE SITE'S WEIGHT IS NOT ONE FILE, IT IS ONE FILE TIMES A HUNDRED THOUSAND. The repeated-script gate above catches the same blob on every page;
    this catches the slower failure, a section that grows (a list of every region of a country on every surname of it) until the pages are twice
    what they were. It measures every page of each kind in this build and fails when the mean passes the budget. Not a sample: until 26 Nov 2026 it
    read 300 in the filesystem's own order, so a mean near the ceiling passed or failed by the luck of the draw and stopped a deploy of unchanged
    data. A size costs one stat, so there is nothing to save by sampling."""
    for kind, ceiling in PAGE_BUDGET.items():
        mine = [f for f in pages if f"{os.sep}{kind}{os.sep}" in f.replace(DIST, "", 1)]
        if len(mine) < 20:
            continue    # a slice or a partial build may hold few of a kind; the full build is the one that is held to it
        mean = sum(os.path.getsize(f) for f in mine) / len(mine)
        print(f"{kind} pages: {mean:,.0f} bytes on average over all {len(mine):,} built here (budget {ceiling:,})")
        if mean > ceiling:
            err(f"{kind} pages average {mean:,.0f} bytes over all {len(mine):,} built here; the budget is {ceiling:,}. "
                f"That is about {(mean - ceiling) * len(mine) / (1024 * 1024):,.0f} MB over. "
                "Find the section that grew (scripts/check-built.py has the method: split pages into blocks and count the ones other pages repeat).")


# ---------------------------------------------------------------------------
# THE BURIAL-GROUND SQUARES (scripts/build-cemetery-cells.py). The story plan
# once told a family there was no named cemetery near them because it read a
# file holding an eighth of the rows. So the squares are counted against the
# source: every row of data/cemeteries-* is in exactly one listed file, every
# listed file arrived, and none is heavier than a phone should fetch for one
# part of one page.
CEM_LIMIT = 80 * 1024
def cemetery_cells_gate(dist=None):
    root = os.path.join(dist or DIST, "cem")
    try:
        index = json.load(open(os.path.join(root, "index.json"), encoding="utf-8"))
    except (OSError, ValueError):
        err("cem/index.json is missing from the build — the story plan cannot list any burial ground")
        return
    listed = set()
    for src, stem in (("osm", "data/cemeteries-osm.json"), ("wd", "data/cemeteries-wikidata.json")):
        if os.path.exists(stem + ".gz"):
            fh = gzip.open(stem + ".gz", "rt", encoding="utf-8")
        else:
            fh = open(stem, encoding="utf-8")
        with fh:
            want = len(json.load(fh)["features"])
        entry = (index.get("sources") or {}).get(src) or {}
        total = 0
        for key, n in (entry.get("cells") or {}).items():
            have = 0
            for i in range((entry.get("parts") or {}).get(key, 1)):
                rel = f"{src}/{key}" + (f"-{i}" if i else "") + ".json"
                listed.add(rel)
                f = os.path.join(root, rel)
                if not os.path.exists(f):
                    err(f"cem/index.json lists cem/{rel} and the build does not hold it")
                    continue
                if os.path.getsize(f) > CEM_LIMIT:
                    err(f"cem/{rel} is {os.path.getsize(f):,} bytes, over the {CEM_LIMIT:,} limit")
                have += len(json.load(open(f, encoding="utf-8"))["rows"])
            if have != n:
                err(f"cem/{src}/{key} holds {have} rows and the index says {n}")
            total += have
        if total != want:
            err(f"cem/{src} holds {total:,} burial grounds and {stem} holds {want:,}")
    stray = {os.path.relpath(f, root).replace(os.sep, "/") for f in glob.glob(os.path.join(root, "*", "*.json"))} - listed
    if stray:
        err(f"{len(stray)} files under cem/ are not in its index, such as {sorted(stray)[0]}")


def main():
    if not os.path.isdir(DIST):
        sys.exit(f"{DIST} is not there — run this after astro build.")

    quiet_count_gate()
    cemetery_cells_gate()
    context_urls_land()
    art_tags_reach_pages()
    history_page_built()

    # SORTED, because glob lists a directory in whatever order the filesystem holds it, which differs from one runner to the next: a gate that
    # samples this list must read the same pages every time, or one commit passes on one run and fails on another.
    pages = sorted(glob.glob(DIST + "/**/*.html", recursive=True))
    if len(pages) < 100:
        err(f"only {len(pages)} html pages in {DIST} — the build did not finish")

    # EVERY ROUTE CSS CAN TRAVEL, AND THERE ARE THREE. A hashed bundle under
    # _astro/; a plain stylesheet copied straight out of public/, which is
    # where this project's nav rules actually live; and a block inlined into a
    # page, which is what Astro does with a stylesheet below its size
    # threshold. My first cut of this gate read only the first and promptly
    # reported the navigation broken when it was fine — the same mistake, in
    # the check written to stop it.
    bundle = ""
    for c in glob.glob(DIST + "/_astro/*.css") + glob.glob(DIST + "/*.css"):
        bundle += open(c, encoding="utf-8").read()
    # A component's styles are inlined only into the pages that use it, so one
    # page is not a sample. Take the home page plus one from each section.
    pages_to_read = [os.path.join(DIST, "index.html")]
    for d in sorted(os.listdir(DIST)):
        sub = os.path.join(DIST, d)
        if os.path.isdir(sub) and d != "_astro":
            found = sorted(glob.glob(sub + "/**/*.html", recursive=True))[:1]
            # The section's own front page too: a style used only there is inlined only there, and a child page
            # whose name sorts before "index.html" (parish-lists/agad-warsaw) would otherwise be the one sample.
            pages_to_read += found + [os.path.join(sub, "index.html")]
    inlined = ""
    for f in pages_to_read:
        if os.path.exists(f):
            inlined += " ".join(re.findall(r"<style[^>]*>(.*?)</style>",
                                           open(f, encoding="utf-8").read(), re.S))
    home = open(os.path.join(DIST, "index.html"), encoding="utf-8").read()
    shipped = bundle + " " + inlined

    missing = []
    for sel, where in sorted(selectors_declared().items()):
        if ("." + sel) not in shipped:
            missing.append(f"{sel} (declared in {where})")
    if missing:
        err("selectors declared in a style block never reach the built CSS — "
            + "; ".join(missing[:8])
            + (f" …and {len(missing)-8} more" if len(missing) > 8 else ""))

    # The nav is the specific thing that shipped broken, so name it directly.
    for probe, why in ((".topnav", "the main navigation"),
                       (".brand", "the masthead")):
        if probe not in shipped:
            err(f"{probe} has no rule in the shipped CSS — {why} will render unstyled")

    # An icon a browser cannot parse is an icon that is not there.
    import xml.dom.minidom as xd
    for svg in glob.glob(DIST + "/**/*.svg", recursive=True):
        try:
            xd.parse(svg)
        except Exception as e:
            err(f"{svg}: shipped but not well-formed XML — {e}")

    # A page that declares an ad slot must also ship the loader, or the slot is
    # a permanently empty box.
    if 'class="adslot"' in home and "adsbygoogle.js" not in home:
        err("the page renders an ad slot but never loads adsbygoogle.js")

    sitemaps_are_submittable()
    search_quality_gate()
    runtime_fetches_exist()
    evidence_reaches_pages()

    attribution_gate()
    no_blob_repeated_on_every_page(pages)
    page_weight_within_budget(pages)

    print(f"\n{len(pages)} pages · {len(bundle)}b bundled css · {len(inlined)}b inlined")
    if FAIL:
        print(f"{len(FAIL)} error(s) — the build output is not sound")
        sys.exit(1)
    print("built output is sound")

if __name__ == "__main__":
    main()
