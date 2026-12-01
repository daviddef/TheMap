#!/usr/bin/env python3
"""What the eight family archives have already searched, as marks you can import.

WHY THIS EXISTS.

David: «can you look at all our family research sessions and establish what our
current research has done, what pages, books, volumes, etc, and mark all those
sources?»

Six of the eight archives keep a `searched.json` — 1,349 rows of real work,
«the REGISTER walked page by page — all 174» — and Record Atlas knew none of
it. A reader who had personally walked a register saw the same unmarked row as
somebody who had never opened it.

WHAT IT CANNOT DO, SAID FIRST.

PROGRESS IS NOT IN THIS REPOSITORY AND THIS SCRIPT DOES NOT PUT IT THERE.
Marks live in localStorage, in one browser, by design — there are no accounts
and nothing is ever sent to the server. So the output here is an EXPORT FILE
in exactly the shape /my-research/ already imports, and importing merges
rather than replaces. Nothing is written to anybody's browser by a script.

PAGE RANGES ARE PROSE, NOT A FIELD. «all 174» parses. «walked page by page»
does not, and is not guessed at: that row becomes a mark with no range rather
than a mark claiming a range nobody recorded. A mark that overstates what was
searched is worse than no mark, because the whole point of the record is
knowing what still has to be done.

AND A MATCH IS A WAYPOINT, NOT A RESEMBLANCE. A row is tied to an atlas volume
only when its URL carries a FamilySearch waypoint that atlas volume also
carries. Titles are not matched on similarity — «Births 1858-1900» names a
hundred different books — so a row this cannot place is reported in the reject
list rather than attached to a plausible neighbour.

THE TWO SIDES BARELY SHARE AN IDENTIFIER, AND THAT IS THE HEADLINE.
Measured across all 1,349 rows: the family sessions cite FamilySearch by DGS
FILM NUMBER (`/search/film/005481649?i=363`, 79 rows) and by IMAGE ARK
(`3:1:3QS7-899X-1HVP`, 25 rows). The atlas holds WAYPOINTS and image-group
ids. Exactly one row in 1,349 carried a `wc=` waypoint, and the film numbers
overlap the atlas's `film` values ZERO times — the atlas's are image-group
ids of a different series, not DGS numbers. Defranceski's own
data/fs-catalogue.json turned out to hold the same waypoints and no DGS
numbers either, so there is no bridge on disk.

Resolving a DGS number to a waypoint means asking FamilySearch, behind a
login. This project does not go around that, so those rows stay unresolved and
say so.

SO THE WORK IS MARKED AT THE LEVEL IT CAN HONESTLY BE MARKED AT. A row that
names a source this atlas knows becomes a SOURCE mark — «searched, nothing
found» against Antenati for that place — which is a true statement of work
done and the thing a reader most needs to not repeat. A row that also carries
a waypoint additionally becomes a volume mark with its pages. Claiming the
volume level for a row that only supports the source level would be inventing
precision, and the page ranges are the part somebody will act on.

    python3 scripts/import-research-sessions.py [--out FILE] [--receipts DIR|none] [--selftest]

ROW RECEIPTS (12 Nov 2026). Besides the marks, the importer writes one small file per archive, `site/public/research-receipts/<archive>.json`
(archive ids as in research-sessions.json `archives`: blazevic, booyzen, darcy, defranceschi, falco, lerena, luwinski, mazza). Each archive's
/whats-new/ reads it to say, under every search row, whether the row reached the Atlas and on which Atlas page:

    { "v": 1, "exported": "2026-11-13T04:35:12Z",
      "rows": { "<rowkey>": [["<markKey>", "<Atlas path>"], ...], "<rowkey>": [] } }

  * exported = the UTC moment the importer ran, to the second (before 13 Nov 2026 a bare date such as "2026-11-12"; a reader should accept
    both). It says which version of a row's key the receipt could have seen: a row edited after that moment reads «Not sent yet» until the next
    publish, and without a time that cannot be told from a row the importer skipped. It changes on every run and means nothing for deciding
    whether anything changed; the publisher compares receipts without it.

  * rowkey = sha1 of the row's canonical JSON (the row exactly as it sits in the archive's searched.json, keys sorted at every level, no
    spaces, non-ASCII kept), first 12 hex characters. Python and Node both give the three test vectors in ROWKEY_VECTORS; an edited row gets a
    new key and reads «Not sent yet» until the next publish.
  * a row present with [] was processed and makes no mark (a note with no source and no volume): «Nothing to send». A row absent was not
    processed: «Not sent yet». Every row the marks were built from has an entry.
  * markKey is the key in research-sessions.json `marks` that the row produced or updated; the path is the Atlas page for that mark
    (see «THE ROW RECEIPTS» below the marks: place for volumes and resolved films, provider page for sources).
  * KEYS AND ATLAS PATHS ONLY. No row text, no note, no person's name.

`--selftest` checks the row key against the vectors and the receipt-shape checker against good and bad receipts; the importer also runs that
shape check on every receipt it is about to write (and that each markKey exists in the marks), and writes nothing if one fails, which stops
the publisher too. `--receipts none` skips the files.
"""
import argparse
import csv
import glob
import io
import json
import os
import re
import sys
import time
import unicodedata

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(_ROOT)
PROJ = os.environ.get("ARCHIVES_DIR") or os.path.dirname(_ROOT)   # the folder that holds the family archives; the publisher points it at the real one when it runs from a fresh clone

ARCHIVES = ["Blazevic Family", "Booyzen Family", "D'arcy Family",
            "Defranceski Family", "Falco Family", "Lerena Family",
            "Luwinski Family", "Mazza Family"]

ARCHIVE_ID = {"Blazevic Family": "blazevic", "Booyzen Family": "booyzen", "D'arcy Family": "darcy", "Defranceski Family": "defranceschi",
              "Falco Family": "falco", "Lerena Family": "lerena", "Luwinski Family": "luwinski", "Mazza Family": "mazza"}   # ids in site/src/data/archives-showcase.json

SRC_KEYS = ("src", "source")
WHAT_KEYS = ("what", "scope")
GOT_KEYS = ("got", "result", "outcome")
URL_KEYS = ("url", "href")
# `searchedOn` BEFORE `when`. Falco writes the RECORD's year in `when` («1814» against an Arienzo register) and the day the
# search happened in `searchedOn`; reading only `when` left all 255 of its rows undated on the map (9 Nov 2026). An
# archive that writes the research date in `when` is unaffected, and a bare year there is still refused by when_of().
WHEN_KEYS = ("searchedOn", "when")

# ---------------------------------------------------------------------------
# THE SAME ID THE BROWSER WOULD COMPUTE. A faithful port of canonical() in
# site/src/components/ProgressKit.astro — if these two ever disagree the
# import lands in a tally nothing else reads, which is the exact failure that
# function was written to stop.
# A DGS FILM IS A THING YOU CAN MARK. David: «we can't mark DGS film numbers
# as well?» — and the answer was no only because I had been trying to RESOLVE a
# film to a waypoint so the mark would attach to an atlas volume and colour a
# ring on the map. That is a nice-to-have. The record of work is the point, and
# a mark id is only a string: `film:005497886` keys a tally exactly as well as
# `volume:9RK1-T3F` does, and it is the reader's own research either way.
# 84 rows cite a film this way and every one of them was being discarded.
#
# AND THE URL CARRIES THE IMAGE NUMBER. «/search/film/005481649?i=363» says
# film 005481649, image 363 — 48 of those rows have one, and film 005497894
# alone names 31 separate images. Those become the mark's page ranges, which is
# real page-level progress that was going in the bin.
#
# THE RANGES UNDERSTATE, DELIBERATELY. A cited image is one the researcher
# demonstrably opened; images they read and did not cite leave no trace. So the
# set is what is KNOWN to have been seen, never a claim about what was not —
# and «start again at» pointing into a gap is the safe direction to be wrong in.
# WHICH VOLUME EACH DGS FILM OPENS AT, read off FamilySearch's own film pages
# on 2026-09-29 in David's signed-in browser, one page at a time. The film
# page's title carries the viewer URL and its `wc=` is the waypoint; nothing
# here is derived, guessed, or pattern-matched from a similar film.
#
# READ THE SECOND COLUMN CAREFULLY: this is the volume the film OPENS AT, not
# the whole of what the film holds. DGS 005497886 is 639 images across three
# image groups and its waypoint names only the first — Marriages 1581-1623 —
# while the frames actually read on it were 1777-1784, two centuries later in
# a later segment. That is why a resolved film does NOT become a volume mark:
# it becomes a film mark that KNOWS WHERE IT IS, which is a smaller and true
# claim. Turning it into a volume mark would attribute a reader's pages to a
# book they may never have opened, and nothing downstream would question it.
#
# Four films have no waypoint at all — they sit outside a browsable collection
# — and three resolve to collections this atlas does not hold at volume level
# (Argentine parish books, Illinois naturalisations, US passport applications).
FILM_WAYPOINT = {
    "004571398": "MDBL-JNL", "004640985": "M6TM-QWR", "005481649": "9RK1-HZK",
    "005482657": "9RK1-Y4C", "005494111": "9R2W-PTY", "005494174": "9R24-PYZ",
    "005494763": "9R2Z-FMX", "005497870": "9R2X-HZ8", "005497871": "9R2X-VZ9",
    "005497884": "9R28-2N1", "005497885": "9R2H-RM8", "005497886": "9R28-RMN",
    "005497893": "9R28-3YH", "005497894": "9R2D-927", "005497925": "9R2X-ZNT",
    "005497940": "9R2F-DP6", "005497948": "9R2D-JW1", "005498269": "9R2D-16X",
    "007572652": "3XZQ-RM9",
}

FILM = re.compile(r"/search/film/(\d+)")
DGS = re.compile(r"\d{6,9}")
ANTENATI_ARK = re.compile(r"antenati\.cultura\.gov\.it/ark:/12657/(an_ua\d+)", re.I)


# WHAT BOOK A FILM IS, IN THE ROW'S OWN WORDS, WITH NO PERSON IN IT. A film mark used to be titled «FamilySearch film 007713384» and
# placed only if the film happened to be one of the few the atlas could resolve, so the What's-new page and My research showed a number
# where a reader wants «Montevideo cathedral, Deaths 1729-1833». The row's note has that, but a note is free text and can name a
# person, so it is never published. Two fields are asked for instead, both short and both about the BOOK: `book` (its title: kind of
# register and years, e.g. «Defunciones 1729-1833») and `bookPlace` (where it is kept: «Montevideo cathedral»). They are taken
# only when they cannot be a person: short, no quotation marks or «×», no family surname of any line, no more than four digits in a row
# unless it is a year (an act or certificate number is an identifier).
_BOOK_BAD = re.compile(r"[\"\u201c\u201d\u00ab\u00bb\u00d7]|\b(?:born|b\.|d\.|died|m\.)\s")
def safe_book(v, surnames, limit=90):
    t = re.sub(r"\s+", " ", str(v or "")).strip()
    if not t or len(t) > limit or _BOOK_BAD.search(t):
        return ""
    if re.search(r"\d{5,}", t):          # a film, act or certificate number is not part of the book's name
        return ""
    low = squash(t)
    if any(sn and len(sn) >= 4 and sn in low for sn in surnames):
        return ""
    return t

def film_of(row, url):
    """The DGS film number a row is about: the link's, else the row's own `film` field.

    THE `film` FIELD WAS WRITTEN BY SIX ARCHIVES AND READ BY NONE. 352 Defranceski rows, 72 Falco, 37 Lerena carry it, and a
    film mark needed «/search/film/<digits>» in the URL, which an image-ark link never has. So a film read through the viewer
    (the normal way) produced no film mark at all, and the Lerena Uruguay film (DGS 007713373, no waypoint exists for it) had
    nowhere to land. The field is taken only when it is a bare film number; prose in it is left alone.
    """
    m = FILM.search(url or "")
    if m:
        return m.group(1).zfill(9)
    f = str(row.get("film") or "").strip()
    # A DGS number is nine digits with leading zeros; «5481649» and «005481649» are one film and one mark.
    return f.zfill(9) if DGS.fullmatch(f) else ""


COLLECTION_IN_FILM = re.compile(r"^collection\s+(\d{5,8})\b", re.I)


def collection_in_film_field(row):
    """Falco writes «collection 1974184 — Arienzo» in `film` when it worked a collection's index, not a film: that is a collection."""
    m = COLLECTION_IN_FILM.match(str(row.get("film") or "").strip())
    return "https://www.familysearch.org/search/collection/" + m.group(1) if m else ""
IMG = re.compile(r"[?&]i=(\d+)")

WC = re.compile(r"[?&]o?wc=([^&]+)")
ARK = re.compile(r"/ark:/61903/3:1:([0-9A-Z-]+)", re.I)


def canonical(raw):
    raw = str(raw or "")
    kind, _, rest = raw.partition(":")
    if kind != "volume":
        return raw
    m = WC.search(rest)
    if m:
        import urllib.parse
        wp = urllib.parse.unquote(m.group(1))
    elif not re.match(r"^https?:", rest):
        wp = rest
    else:
        return raw
    wp = wp.split(":")[0].strip()
    return "volume:" + wp if wp else raw


def waypoints_in(url):
    """Every waypoint a URL could be naming, best first."""
    out = []
    m = WC.search(url or "")
    if m:
        import urllib.parse
        out.append(urllib.parse.unquote(m.group(1)).split(":")[0].strip())
    for m in ARK.finditer(url or ""):
        out.append(m.group(1).split(":")[0].strip())
    return [w for w in out if w]


# ---------------------------------------------------------------------------
# RANGES, ONLY WHERE THE PROSE STATES ONE.
RANGE_PATS = [
    # «images 1-47», «pages 1 to 47»
    re.compile(r"\b(?:image|page|img|p)s?\.?\s*(\d{1,4})\s*(?:[-–—]|to)\s*(\d{1,4})\b", re.I),
    # «all 174», «all 110 images» — a whole volume walked
    re.compile(r"\ball\s+(?:the\s+)?(\d{1,4})\b(?!,\d)(?:\s*(?:images|pages))?", re.I),
    # «174 images», «110 images walked»
    re.compile(r"(?<![\d,])\b(\d{1,4})\s+(?:images|pages)\b", re.I),
]
WALKED = re.compile(r"\bwalk(?:ed)?\b|\bpage by page\b|\bswept\b|\bin full\b|\bcover to cover\b", re.I)

# FOR A FILM, ONLY AN EXPLICIT IMAGE RANGE COUNTS, and this is not fussiness.
# Using the general reader on a film row produced [[1, 698], [702, 720]] for
# DGS 005497940 — a claim that the whole film had been read — out of prose that
# says «Seventeen openings read» and happens to mention images 698, 715 and
# 716. The whole-book inference is right for a volume row whose sentence says
# the register was walked; on a film row it turns any large number in an
# analytical paragraph into 700 images of false progress, and false progress is
# the one thing this record must never contain: it tells the next person a book
# is finished.
# So: the word «image» must be there, and both ends must look like image
# numbers rather than years. The archives' prose is thick with «1880–1886» and
# «Rođeni 1846-1858», and a year range is not a page range.
IMG_RANGE = re.compile(r"\bimages?\.?\s*(\d{1,4})\s*(?:[-\u2013\u2014]|to)\s*(\d{1,4})\b", re.I)
IMG_ONE = re.compile(r"\bimages?\.?\s*(\d{1,4})\b", re.I)
# A YEAR IS NEVER A PAGE. 1400-2100 covers every year these registers can be
# dated to; a number inside it is refused as a page number wherever it turns up.
# The price is a real image 1406 or 2091 in a very large collection being
# dropped rather than kept — the safe direction, since an omitted range only
# understates the work and a year taken for a page claims 1,000 pages read.
YEARISH = range(1400, 2101)

# PHRASES THAT MEAN «I DID NOT READ THIS», in a field whose job is to say what
# was read. «year headers checked on 70, 76-82, 88, 94» is a researcher looking
# at the date at the top of each page to find the right year, not reading 20
# pages; «sampled», «glanced at» and «looked at» are the same. Any segment
# that says so contributes no range at all — the numbers beside the phrase are
# the pages it was done to.
NOT_READ = re.compile(
    r"\bheaders?\b[^;.]{0,25}\bchecked\b|\bchecked\b[^;.]{0,25}\bheaders?\b"
    r"|\bsampl(?:e|es|ed|ing)\b|\bglanc(?:e|es|ed|ing)\b|\blooked\s+at\b"
    r"|\bskimm(?:ed|ing)\b|\bunread\b|\b(?:not|never)\s+(?:yet\s+)?(?:read|opened)\b",
    re.I)

PAGE_LABEL = r"(?:images?|img|pages?|pp?)\.?"
MONTH = (r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b")
# «images 10-489», «pp. 1 to 174» — a range with its label
LABELLED_RANGE = re.compile(
    PAGE_LABEL + r"\s*(\d{1,4})\s*(?:[-\u2013\u2014]|to)\s*(\d{1,4})\b(?!\s*(?:of\s+)?" + MONTH + ")", re.I)
# «10-194» with nothing in front of it — and not «5-6 October»
BARE_RANGE = re.compile(
    r"(\d{1,4})\s*[-\u2013\u2014]\s*(\d{1,4})\b(?!\s*(?:of\s+)?" + MONTH + ")", re.I)
SINGLE_PAGE = re.compile(r"(?:" + PAGE_LABEL + r"\s*)?(\d{1,4})", re.I)
# A FRAME ID: Defranceski's Slovenian/Croatian scans are cited «M01069090, 091,
# 093, 095» — one full id and then bare suffixes of it. 091 there is frame
# M01069091, not page 91, and the 19 rows written this way were each recorded
# as scattered pages read of whatever volume the row sat on.
FRAME_ID = re.compile(r"\bM\d{5,}\b")
# a year range lying around in the prose, reported when it is refused
YEAR_RANGE = re.compile(r"\b(1[4-9]\d\d|20\d\d|2100)\s*[-\u2013\u2014]\s*(\d{2,4})\b")


def image_ranges(text):
    """Nothing. Kept as a function so the reasoning stays next to the decision.

    PROSE CANNOT BE MINED FOR THIS AND THE ATTEMPT WAS ACTIVELY WRONG.
    Two narrowing passes were not enough. The row for DGS 005497940 contains,
    in one paragraph and in identical grammar:

        "That is images 1–698 of this film and was not opened"
        "Images 699, 700 and 701 were read"
        "Images 702–720 — June to December 1891 — are ..."

    The first is a statement that a range was NOT searched, and the parser
    recorded all 698 as done — the exact inverse of what the researcher wrote,
    and the worst error this file can make, because a mark saying a book is
    finished stops anybody opening it again. Restricting to the word "image"
    did not help: every one of those says "image".

    A sentence naming an image range can mean I read it, I did not read it, it
    does not exist, or it is where the answer would be. Distinguishing those is
    reading comprehension, not parsing, and a wrong guess here is unrecoverable
    because nothing downstream questions a range.

    So the only page evidence taken from a film row is the image number in its
    URL, which is unambiguous: the reader opened that image. The prose goes
    into the note, intact, for a person to read.
    """
    return []


def split_top(text, seps):
    """Split on `seps` outside brackets, and not inside «2,246».

    The first parser split blindly on commas and semicolons, so the aside in
    «126 (both pages, 1809-1810)» became a free-standing «1809-1810)» and
    «2,246 images» became page 246. What is in brackets belongs to the item it
    follows, and a comma between digits with no space is a thousands mark.
    """
    parts, depth, cur = [], 0, []
    for i, ch in enumerate(text):
        if ch in "(\u00ab[":
            depth += 1
        elif ch in ")\u00bb]" and depth:
            depth -= 1
        elif ch in seps and depth == 0:
            thousands = (ch == "," and i and text[i - 1].isdigit()
                         and text[i + 1:i + 4].isdigit()
                         and not text[i + 4:i + 5].isdigit())
            if not thousands:
                parts.append("".join(cur))
                cur = []
                continue
        cur.append(ch)
    parts.append("".join(cur))
    return parts


def _yearish(*ns):
    return any(n in YEARISH for n in ns)


def parse_pages(text):
    """(ranges, refused) for a `pages` field. ranges is [[a,b], ...] or None.

    «1-47, 60-72» -> [[1,47],[60,72]]. The same grammar ProgressKit.astro's own
    box accepts, because this is the field the skill tells a session to fill
    and a reader typing into the site should be writing the same thing.

    Deliberately strict, because a mark that overstates what was searched is
    worse than a mark with no range. A range is taken only when
      * it LEADS an item — a bare «10-194», or one with its label,
        «images 10-489» / «pages 1 to 174» — and the words after it are the
        reader's own note, so «1-400 (item 2, finished)» is 1-400;
      * neither end is a year (1400-2100) and it is not a date («5-6 October»);
      * the segment (what lies between semicolons) does not say the pages were
        only sampled, glanced at, looked at or had their headers checked;
      * it is not a frame id or the bare tail of one: after «M01069090» in a
        list, «091, 093» are frames M01069091 and M01069093, and a number
        written with a leading zero («092») is never a page.
    A lone page counts only as a bare number («186, 221»): «125 (left, page 12)»
    is one half of an image and is left out rather than rounded up to all of it.
    Numbers inside brackets are the item's description, never separate items.

    `refused` lists (segment, why) for everything this declined that the old
    parser would have taken as pages, so a person can see what was dropped.
    """
    out, refused = [], []
    for seg in split_top(text or "", ";"):
        seg = seg.strip()
        if not seg:
            continue
        found, years, frames = [], [], []
        in_frames = False
        for part in split_top(seg, ","):
            part = part.strip()
            if not part:
                continue
            # Brackets hold the item's description; a frame id there does not
            # make the next item a frame.
            if FRAME_ID.search(re.sub(r"\([^)]*\)", "", part)):
                in_frames = True
            lead = LABELLED_RANGE.match(part) or BARE_RANGE.match(part)
            if lead:
                a, b = int(lead.group(1)), int(lead.group(2))
                if in_frames or (len(lead.group(1)) > 1 and lead.group(1)[0] == "0"):
                    frames.append(part.split()[0])
                elif _yearish(a, b):
                    years.append(lead.group(0))
                elif 0 < a <= b <= 9999:
                    found.append([a, b])
                continue
            one = SINGLE_PAGE.fullmatch(part)
            if one:
                n = int(one.group(1))
                if in_frames or (len(one.group(1)) > 1 and one.group(1)[0] == "0"):
                    frames.append(part.split()[0])
                elif _yearish(n):
                    years.append(part)
                elif 0 < n <= 9999:
                    found.append([n, n])
        # A year range tucked into the prose is not taken either way; say so.
        for ym in YEAR_RANGE.finditer(seg):
            if ym.group(0) not in years:
                years.append(ym.group(0))
        if frames:
            refused.append((seg[:140], "frame ids, not page numbers: " + ", ".join(frames[:6])))
        said = NOT_READ.search(seg)
        if said:
            if found:
                refused.append((seg[:140], "not counted as read: \u00ab%s\u00bb" % said.group(0)))
            if years:
                refused.append((seg[:140], "year-like, not a page: " + ", ".join(years)))
            continue
        if years:
            refused.append((seg[:140], "year-like, not a page: " + ", ".join(years)))
        out += found
    return (out or None), refused


def parse_ranges(text):
    """[[a,b], ...] or None. See parse_pages for the rules and the refusals."""
    return parse_pages(text)[0]


def _clause(t, i, j):
    """The sentence or semicolon-clause of `t` holding t[i:j]."""
    start, end = 0, len(t)
    for b in re.finditer(r"[.;]\s|\n", t):
        if b.end() <= i:
            start = b.end()
        elif b.start() >= j:
            end = b.start()
            break
    return t[start:end]


def ranges_from(text):
    """[[a,b], ...] or None. `whole` says the range covers the book.

    The same refusals as parse_pages apply: a year is not a page, and a clause
    that says the pages were sampled or glanced at is not a record of reading
    them. Only the clause holding the match is judged, so one honest sentence
    is not lost to a neighbour's «sampled».
    """
    t = text or ""
    for m in RANGE_PATS[0].finditer(t):
        a, b = int(m.group(1)), int(m.group(2))
        if (0 < a <= b <= 9999 and not _yearish(a, b)
                and not NOT_READ.search(_clause(t, m.start(), m.end()))):
            return [[a, b]], False
    # A COUNT IS ONLY A RANGE WHEN THE ROW ALSO SAYS IT WAS WALKED. «110
    # images» on its own is the size of the book, not the part that was read;
    # «walked page by page — all 174» is both. Requiring the second phrase is
    # what keeps this from turning every volume's page count into a claim of
    # having read it.
    if WALKED.search(t):
        for pat in RANGE_PATS[1:]:
            for m in pat.finditer(t):
                n = int(m.group(1))
                if (0 < n <= 9999 and not _yearish(n)
                        and not NOT_READ.search(_clause(t, m.start(), m.end()))):
                    return [[1, n]], True
    return None, False


# ---------------------------------------------------------------------------
# ROW RECEIPTS: which of an archive's search rows reached the Atlas, and on which Atlas page.
# Each archive's /whats-new/ shows, under every search row, «In the Atlas» / «Sent, going live» / «Not sent yet» / «Nothing to send».
# To say so it needs a name for the row that every side computes the same way, and a file that maps that name to the marks the row
# made. The file carries KEYS AND ATLAS PATHS ONLY: no row text, no note, no person (the living-people rule).
#
#   rowkey(row) = sha1(canonical JSON of the row exactly as it sits in the archive's searched.json, UTF-8).hexdigest()[:12]
#   canonical JSON = keys sorted at every level, no spaces, non-ASCII left as it is. Editing a row changes its key, so an edited row
#   reads «Not sent yet» until the next publish; that is intended.
#
# THE ONE DEFINITION, with three implementations (this one, the archive kit's, the archives' pages). `--selftest` proves this copy
# against the three shared vectors below; the kit's own test proves its copy against the same three.
ROWKEY_VECTORS = [
    ({"when": "12 Nov 2026", "src": "FamilySearch", "what": "Gologorica baptisms 1872\u20131880", "outcome": "hit"}, "e7c29e4b77d3"),
    ({"outcome": "nil", "what": "\u0160estan \u00abŽubrini\u0107\u00bb \u2014 nothing", "when": "2026-11-11", "src": "DAPA ZM34K-214", "pages": "p. 12",
      "ev": [["/imotski/", "Imotski"]]}, "afb2db3a6e3a"),
    ({"key": "x-1", "when": "10 Nov 2026", "walked": True, "n": 3, "nested": {"b": [1, 2], "a": "\u00e9"}}, "7e662c5e1f2f"),
]


def rowkey(row):
    import hashlib
    j = json.dumps(row, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha1(j.encode("utf-8")).hexdigest()[:12]


def receipt_problems(receipt, marks=None):
    """Everything wrong with one archive's receipt file, as a list of strings (empty = sound). `marks` is the marks dict of the
    research-sessions file the receipt was built beside; when given, every markKey a receipt names must exist in it."""
    bad = []
    if not isinstance(receipt, dict) or receipt.get("v") != 1:
        return ["v is not 1"]
    ex = receipt.get("exported")
    if ex is not None and not (isinstance(ex, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?", ex)):
        bad.append(f"exported {ex!r} is neither a date nor a UTC time like 2026-11-13T04:35:12Z")
    if set(receipt) - {"v", "exported", "rows"}:
        bad.append("unexpected keys: " + ", ".join(sorted(set(receipt) - {"v", "exported", "rows"})))
    rows = receipt.get("rows")
    if not isinstance(rows, dict):
        return bad + ["rows is not an object"]
    for k, ents in rows.items():
        if not re.fullmatch(r"[0-9a-f]{12}", str(k)):
            bad.append(f"row key {k!r} is not 12 hex characters")
        if not isinstance(ents, list):
            bad.append(f"{k}: not a list"); continue
        for e in ents:
            if not (isinstance(e, list) and len(e) == 2 and all(isinstance(x, str) and x for x in e)):
                bad.append(f"{k}: entry is not [markKey, href]: {e!r}"); continue
            if not e[1].startswith("/") or e[1].startswith("//"):
                bad.append(f"{k}: href {e[1]!r} is not an Atlas path")
            if marks is not None and e[0] not in marks:
                bad.append(f"{k}: mark {e[0]!r} is not in research-sessions.json")
    return bad


def selftest():
    bad = [f"vector {i + 1}: got {rowkey(r)}, want {want}" for i, (r, want) in enumerate(ROWKEY_VECTORS) if rowkey(r) != want]
    good = {"v": 1, "exported": "2026-11-12", "rows": {"e7c29e4b77d3": [["volume:9R28-C6V", "/place/x/"]], "afb2db3a6e3a": []}}
    bad += ["a sound receipt was refused: " + "; ".join(receipt_problems(good, {"volume:9R28-C6V": {}}))] if receipt_problems(good, {"volume:9R28-C6V": {}}) else []
    for stamp in ("2026-11-13T04:35:12Z", "2026-11-12"):
        if receipt_problems(dict(good, exported=stamp), {"volume:9R28-C6V": {}}):
            bad.append(f"exported {stamp} was refused")
    for stamp in ("yesterday", "2026-11-13T04:35:12+10:00", 20261113):
        if not receipt_problems(dict(good, exported=stamp), {"volume:9R28-C6V": {}}):
            bad.append(f"exported {stamp!r} was accepted")
    for name, rec in (("bad key", {"v": 1, "rows": {"nope": []}}), ("bad entry", {"v": 1, "rows": {"e7c29e4b77d3": [["a"]]}}),
                      ("external href", {"v": 1, "rows": {"e7c29e4b77d3": [["a", "https://x.org/"]]}}), ("wrong v", {"v": 2, "rows": {}}),
                      ("unknown mark", {"v": 1, "rows": {"e7c29e4b77d3": [["gone", "/p/"]]}})):
        if not receipt_problems(rec, {} if name == "unknown mark" else None):
            bad.append(f"a {name} receipt was accepted")
    rem = [{"key": "a", "v": 2}, {"key": "b"}, {"v": "no key"}]
    kept, shadow = split_shadowed([{"key": "a", "v": 1}, {"key": "new"}, {"v": "no key either"}, {"key": ""}], rem)
    if [r.get("key") for r in shadow] != ["a"] or len(kept) != 3:
        bad.append(f"a local copy of a row origin holds by key was not shadowed, or a new/keyless row was ({len(kept)} kept, {len(shadow)} shadowed)")
    for b in bad:
        print("SELFTEST FAILED:", b)
    print("selftest: row key matches the 3 vectors; receipt shape, export-time and shadowed-row checks behave" if not bad else f"selftest: {len(bad)} failure(s)")
    return not bad


def rows_from(d):
    if isinstance(d, list):
        return [r for r in d if isinstance(r, dict)]
    if isinstance(d, dict):
        for key in ("searched", "rows", "entries"):
            if isinstance(d.get(key), list):
                return [r for r in d[key] if isinstance(r, dict)]
    return []


def rows_of(path):
    try:
        return rows_from(json.load(io.open(path, encoding="utf-8")))
    except Exception:
        return []


# THE PUSHED COPY IS WHAT AN ARCHIVE HAS PUBLISHED, NOT THE CHECKOUT ON THIS MACHINE.
# The importer used to read each archive's searched.json from the sibling folder, wherever that checkout happened to be. On 8 Nov 2026
# the Defranceski checkout was 55 commits behind its own origin, so twelve rows dated that day never reached the tracker, and every
# "nothing to publish" said so with a straight face. Now each archive is read from its origin's main (after a fetch), and the run says so
# for every archive whose checkout is behind it or holds rows that were never pushed (those are kept, so nothing already published
# disappears). ARCHIVE_SOURCE=local reads the checkouts as before.
SEARCHED = "site/src/data/searched.json"


def _git(repo, *args, timeout=90):
    import subprocess
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True, timeout=timeout)


# AN ANTENATI REGISTER FILED UNDER THE COMUNE ITS OWN ROW NAMES. The register's id says nothing about where it is, and matching on
# resemblance is refused (see above). But the row that opened it often says so in its own structured title («Portale Antenati — Mione,
# «Matrimoni, allegati» 1808», «Arienzo BIRTH register, 1814», dest «Ovaro, Matrimoni allegati 1807»). That text is the archive's own
# statement, so it is used, under three conditions that make a wrong place unlikely: the text must be one of those leading patterns
# (never a word found in a sentence), it must equal, accents and case aside, the name of exactly ONE Italian place in data/places.json,
# and no row that opened the same register may name a different one. The mark then sits under that place on /my-research/ and says
# it was filed by the comune named in its title; it claims no volume, no page and no year.
_ANT_KIND = r"(?:BIRTH|DEATH|MARRIAGE|Birth|Death|Marriage|Nati|Morti|Matrimoni|Battesimi|Defunti)"
_ANT_PATTERNS = [
    re.compile(r"^(?:Portale\s+)?Antenati\s*[\u2014\u2013-]\s*(?:Portale Antenati,\s*)?([^,\u00ab(\u2014\u2013:]+?)\s*(?:,|\u00ab|\(|\u2014|\u2013|:|$)"),
    re.compile(r"^([A-Z\u00c0-\u00dc][^\s,\u2014\u2013\u00ab(]*(?:\s+[A-Z\u00c0-\u00dc][^\s,\u2014\u2013\u00ab(]*){0,2})\s+" + _ANT_KIND + r"\b"),
]
_ANT_DEST = re.compile(r"^(?:Antenati\s*[\u2014\u2013-]\s*)?([^,]+),\s*" + _ANT_KIND)
_IT_PLACES = None


def _fold_place(t):
    t = unicodedata.normalize("NFKD", str(t or "").lower())
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in t if not unicodedata.combining(c))).strip()


def italian_places():
    """{folded name: {place id: name}} over the Italian places of data/places.json, by their own name."""
    global _IT_PLACES
    if _IT_PLACES is None:
        _IT_PLACES = {}
        for pl in json.load(io.open("data/places.json", encoding="utf-8"))["places"]:
            if pl.get("country") == "IT":
                _IT_PLACES.setdefault(_fold_place(pl["name"]), {})[pl["id"]] = pl["name"]
    return _IT_PLACES


def antenati_comune_places(row):
    """{place id: name} for the Italian place(s) the row's own leading title names; empty when it names none."""
    texts = []
    for k in ("src", "source"):
        sv = str(row.get(k) or "")
        for pat in _ANT_PATTERNS:
            mm = pat.match(sv)
            if mm:
                texts.append(mm.group(1).strip())
    mm = _ANT_DEST.match(str(row.get("dest") or ""))
    if mm:
        texts.append(mm.group(1).strip())
    out = {}
    for t in texts:
        out.update(italian_places().get(_fold_place(t), {}))
    return out


def split_shadowed(local_only, remote):
    """(still unpushed, shadowed): a local-only row whose own `key` origin already holds is an older or edited copy of that row and is
    shadowed by origin's version. A row with no `key`, or a key origin lacks, stays unpushed."""
    ids = {r["key"] for r in remote if isinstance(r, dict) and isinstance(r.get("key"), str) and r["key"]}
    sh = lambda r: isinstance(r, dict) and isinstance(r.get("key"), str) and r["key"] in ids
    return [r for r in local_only if not sh(r)], [r for r in local_only if sh(r)]


def archive_rows(fam):
    """(rows, note). note is "" when the checkout and its origin agree."""
    repo = os.path.join(PROJ, fam)
    local = rows_of(os.path.join(repo, SEARCHED))
    if os.environ.get("ARCHIVE_SOURCE") == "local" or not os.path.isdir(os.path.join(repo, ".git")):
        return local, ""
    try:
        f = _git(repo, "fetch", "--quiet", "origin")
        ref = next((r for r in ("origin/main", "origin/master")
                    if _git(repo, "rev-parse", "--verify", "--quiet", r).returncode == 0), None)
        if ref is None:
            return local, "no origin branch found: read the local checkout"
        shown = _git(repo, "show", f"{ref}:{SEARCHED}")
        if shown.returncode != 0:
            return local, "searched.json is not on origin: read the local checkout"
        remote = rows_from(json.loads(shown.stdout))
        behind = _git(repo, "rev-list", "--count", f"HEAD..{ref}").stdout.strip() or "?"
        note = ""
        if f.returncode != 0:
            note = "could not fetch, so origin as last fetched. "
        if behind not in ("0", "?"):
            note += f"checkout is {behind} commit(s) behind origin; read origin's {len(remote)} rows (the local copy has {len(local)}). "
        key = lambda r: json.dumps(r, sort_keys=True)
        remote_keys = {key(r) for r in remote}
        # Rows added or changed HERE since the checkout and origin last agreed (a base the checkout shares with origin). A row that merely
        # changed upstream equals the base, so a stale checkout's old copy of it is not counted. Local work that was never pushed is kept
        # in the tracker, as it always was, but flagged: the archive's own site does not show it either until it is pushed.
        base = _git(repo, "merge-base", "HEAD", ref).stdout.strip()
        base_keys = set()
        if base:
            b = _git(repo, "show", f"{base}:{SEARCHED}")
            if b.returncode == 0:
                base_keys = {key(r) for r in rows_from(json.loads(b.stdout))}
        local_only = [r for r in local if key(r) not in remote_keys and key(r) not in base_keys]
        # A LOCAL ROW IS UNPUSHED WORK ONLY IF ITS OWN `key` IS NEW TO ORIGIN (14 Nov 2026). A stale checkout's older copy of a row that origin
        # still holds differs byte for byte, so the test above calls it «not pushed» and the receipt then carries both the old and the current
        # row key (Defranceski: 33 «unpushed» rows, all 33 with their `key` already on origin; across the estate there were no genuinely
        # unpushed rows at all). The archive's own site shows origin's version, so origin's version is the one published. A row with no
        # `key`, or a key origin lacks, is kept exactly as before.
        local_only, shadowed = split_shadowed(local_only, remote)
        if shadowed:
            note += (f"{len(shadowed)} local row(s) differ from a row with the same key on origin (an older or edited copy): origin's version "
                     f"is used and the local copy is not published. ")
        if local_only:
            note += f"{len(local_only)} local row(s) not pushed to origin are kept, but are not on the archive's own site until pushed. "
        return remote + local_only, note.strip()
    except Exception as e:  # network down, git missing: say so and fall back
        return local, f"could not read origin ({type(e).__name__}): read the local checkout"


# `when` IS FREE TEXT AND SOME OF IT IS NOT A DATE. The archives write «15
# September 2026», «Sept 2026», and also «not yet» and «—». The last two are
# the row saying the work has NOT happened; carried into `since` they would
# date a mark to a string, and «not yet» would sort as though it were a month.
# Only something with a year in it is taken.
YEAR = re.compile(r"\b(19|20)\d{2}\b")

# AND IT IS NORMALISED, BECAUSE max() ON TWO DATE STRINGS IS NOT A DATE
# COMPARISON. The archives write both «9 Sept 2026» and «2026-09-28», and in
# ASCII every human-format date beginning 3-9 sorts above every ISO date
# forever — so `max(a, b)` picked «9 Sept 2026» over «2026-09-28» and a mark
# touched three weeks later kept the older date. source:findmypast shipped
# saying it was last touched on 9 September when Luwinski had worked it on the
# 27th and 28th.
# It is structural rather than a collision: across the archives 1,072 rows are
# human-format and 156 are ISO, and the ISO ones are the two most recently
# onboarded archives — the newer the archive, the more reliably it loses.
# Everything is parsed to ISO here, once, so every later comparison is between
# two dates of the same shape. A string that will not parse yields "" and
# never wins, rather than winning by accident.
MONTHS = {}
for _i, _m in enumerate(["jan", "feb", "mar", "apr", "may", "jun",
                         "jul", "aug", "sep", "oct", "nov", "dec"], 1):
    MONTHS[_m] = _i
MONTHS["sept"] = 9
DMY = re.compile(r"\b(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+((?:19|20)\d{2})\b")
MY = re.compile(r"\b([A-Za-z]{3,9})\.?\s+((?:19|20)\d{2})\b")
ISO = re.compile(r"\b((?:19|20)\d{2})-(\d{2})-(\d{2})\b")


def to_iso(v):
    """«9 Sept 2026» and «2026-09-28» both become «2026-09-28»-shaped, or ""."""
    v = (v or "").strip()
    m = ISO.search(v)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    m = DMY.search(v)
    if m:
        mo = MONTHS.get(m.group(2)[:4].lower()) or MONTHS.get(m.group(2)[:3].lower())
        if mo:
            return f"{m.group(3)}-{mo:02d}-{int(m.group(1)):02d}"
    m = MY.search(v)
    if m:
        mo = MONTHS.get(m.group(1)[:4].lower()) or MONTHS.get(m.group(1)[:3].lower())
        if mo:
            # A month with no day sorts at its first, which is the earliest it
            # could have been — an unstated day is not licence to claim the
            # 31st and outrank a dated row.
            return f"{m.group(2)}-{mo:02d}-01"
    m = YEAR.search(v)
    return f"{m.group(0)}-01-01" if m else ""


# AND `when` DOES NOT MEAN THE SAME THING IN EVERY ARCHIVE. Falco writes the
# RECORD's year there — «1846» against the Arienzo birth register — not the
# date the search happened. Taken at face value that produced marks claiming
# they were last touched in 1913 and 1924, which is not a stale date, it is a
# nonsense one: `since` exists to say how long ago somebody looked.
# A research date in this project is 2024 or later, and a bare year earlier
# than that is the record talking rather than the researcher. Those are
# dropped rather than guessed at — a mark with no date reads as «no date»,
# which is true, where 1913 reads as a fact and is not.
WORK_FLOOR = "2024-01-01"


def when_of(row):
    """A date somebody actually wrote, or nothing.

    A BARE YEAR IS NOT A WORK DATE. Nobody records an afternoon's searching as
    «2026»; they write «15 Sep 2026» or «2026-09-28». to_iso() falls back to
    the 1st of January so that a year is at least orderable, and for `since`
    that fallback invents a date — «2026-01-01» against a row worked in
    September is the same defect as the 1913 pair, just inside the floor and
    therefore harder to see. Seven rows carry one. They lose their date rather
    than gaining a wrong one.
    """
    # EACH KEY IS TRIED, NOT JUST THE FIRST FILLED ONE: an unparseable `searchedOn` must not hide a good `when`.
    for key in WHEN_KEYS:
        raw = first(row, (key,))
        iso = to_iso(raw)
        if not iso or iso < WORK_FLOOR:
            continue
        # A month has to be named or numbered somewhere in the original.
        if not (re.search(r"\d{4}-\d{2}", raw) or
                re.search(r"[A-Za-z]{3}", raw)):
            continue
        return iso
    return ""


# ONE LINE PER ARCHIVE, BECAUSE THAT IS WHAT AN ARCHIVE IS.
# Progress is now kept per family line — searching Senj for Blažević is not
# progress on Kosina — and the eight archives are already exactly that split.
# So the Blažević archive's work lands in a «Blažević» line rather than being
# merged into one undifferentiated pile, which would reintroduce the
# over-claim the lines were added to remove.
# This also fixes a straight mismatch: the exporter wrote v1-shaped marks
# (flat `done`/`state`) while the store and the skill had moved to v2, so an
# import was being quarantined into a single «Imported <date>» line and every
# archive's work was attributed to the same fictional family.
# The archive's OWN family, used when a row does not say which one it is for.
LINE_NAME = {
    "Blazevic Family": "Blažević",
    "Booyzen Family": "Booyzen",
    "D'arcy Family": "D'Arcy",
    "Defranceski Family": "Defranceschi",
    "Falco Family": "Falco",
    "Lerena Family": "Lerena",
    "Luwinski Family": "Luwinski",
    "Mazza Family": "Mazza",
}


# THE KIND OF RECORD IS NOT A FAMILY. David: «theres a family called death?» The Falco archive tags its death registers `Death`, and its list of
# surnames carries DEATH (a surname in the tree, or a stray field), so the rule that a tag counts as a family when the archive's surname list says
# so filed the five death-register walks under a family called Death. A word that names a kind of register is never a family tag, whatever the
# surname list holds; the row falls back to the archive's own family, which is who did the walk.
RECORD_WORDS = {"death", "deaths", "birth", "births", "marriage", "marriages", "baptism", "baptisms", "christening", "christenings",
                "burial", "burials", "census", "probate", "banns", "confirmation", "confirmations"}


# A GIVEN NAME IS NOT A FAMILY. The surname list harvested from an archive's person records holds a few words that are a woman's first name
# (a record whose surname field carries her given name), and a row tagged with one was filed under a family of that name: David, with the
# Defranceschi archive's work sitting under «Maria» and «Francisca». Listed by name and by archive, with the reason each time, rather than by a
# rule over the given-name catalogue: that catalogue also holds real surnames (Barry, Olivier), and a rule would have unfiled those.
# Key: the archive as build_family_index() keys it; value: the words that are given names in THAT archive's own tree.
GIVEN_NAMES_NOT_FAMILIES = {"defranceschi": {"maria", "francisca"}}


def build_family_index():
    """Which tag words genuinely name a family, per archive.

    AN ARCHIVE IS NOT A FAMILY, AND I HAD BEEN TREATING IT AS ONE. Every row in
    the Blažević archive was landing in a «Blažević» line — including the 22
    tagged `kosina` and the 14 tagged `zubrinic`, which are different families
    researched from the same folder. That is exactly the conflation lines were
    added to prevent, reintroduced one level up. David asked the question that
    found it: «what family is each session sending to in the skill?»

    A tag counts as a family only when the ARCHIVE'S OWN SURNAME LIST says so —
    data/archive-surnames.json is harvested from the archives' person records,
    so «kosina» being in the Blažević set is that archive stating it holds
    Kosina people. Tags that are places this atlas knows, or provider ids, are
    excluded: the tag vocabulary is a mix of families, parishes, methods and
    sources, and «Senj» or «Antenati» matching some surname somewhere would
    file a family's work under a town.
    """
    try:
        doc = json.load(io.open("data/archive-surnames.json", encoding="utf-8"))
    except Exception:
        return {}
    out = {}
    for arch, v in (doc.get("archives") or {}).items():
        names = v.get("surnames") or [] if isinstance(v, dict) else (v or [])
        skip = GIVEN_NAMES_NOT_FAMILIES.get(squash(arch), set())
        out[squash(arch)] = {squash(n): n.title() for n in names if n and squash(n) not in skip}
    return out


def refiled_lines():
    """{old family slug: the archive's own family slug} for the given names that used to be filed as families, so a browser that already holds
    one of those families folds it into the archive's own, through the alias the reader's browser already follows (progress-kit.js, fromJSON)."""
    out = {}
    for fam in ARCHIVES:
        for w in GIVEN_NAMES_NOT_FAMILIES.get(squash(LINE_NAME.get(fam, fam)), ()):
            out[slug_of(w)] = slug_of(fam)
    return out


def slug_of(fam):
    name = LINE_NAME.get(fam, fam)
    out = []
    for ch in unicodedata.normalize("NFKD", name.lower()):
        if unicodedata.combining(ch):
            continue
        out.append(ch if ch.isalnum() else "-")
    return re.sub(r"-+", "-", "".join(out)).strip("-") or "line"


def first(row, keys):
    for k in keys:
        v = row.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip()
    return ""


# WHAT THE ARCHIVE SAID HAPPENED, IN THE VOCABULARY THE MARK UI ALREADY USES.
# The seven states in VolumeMarks.astro were not invented for this import and
# are not extended by it; a word that does not map leaves the row with no
# state rather than being forced into the nearest one.
OUTCOME = {
    "yield": "found", "hit": "found", "found": "found", "correction": "found",
    "done": "searched", "nothing": "searched", "null": "searched",
    "empty": "searched", "nil": "searched", "miss": "searched",
    "not there": "searched",
    "partial": "found", "part": "found", "mixed": "found",
    "blocked": "blocked",
    "pending": "written", "outstanding": "written",
    "planned": "planned", "not-yet": "planned",
}


def state_of(row):
    v = str(row.get("outcome") or row.get("status") or "").strip().lower()
    if v in OUTCOME:
        return OUTCOME[v]
    # «no Falco», «no Blažević» — a surname-shaped miss, which is a search
    # that happened and found nothing.
    if v.startswith("no "):
        return "searched"
    return ""


FS_HOST = re.compile(r"familysearch\.org$", re.I)


def host_of(url):
    m = re.match(r"https?://(?:www\.)?([^/]+)", url or "")
    return m.group(1).lower() if m else ""


def build_provider_index():
    """host -> provider row. The atlas's own spine, not a guess at one.

    ONE URL IS NOT ONE HOST, and a provider reached through any other one was
    invisible here. Findmypast is listed at www.findmypast.co.uk, and an
    Australian researcher works findmypast.com.au and search.findmypast.com.au
    all day; those rows matched no provider, so source:findmypast carried no
    mark for that archive although it is the most-used English instrument in
    it. Twelve rows in one archive alone.

    Two mechanisms, because the two cases are not alike.

    A `hosts` LIST ON THE PROVIDER ROW, for a different domain entirely.
    findmypast.com.au cannot be derived from findmypast.co.uk by any rule that
    is also safe: matching on the registrable brand paired findmypast.com.au
    with search.cemsearch.com.au, and archiveshub.jisc.ac.uk with
    anno.onb.ac.at. A regional site is a fact somebody has to state.

    AND THE PARENT DOMAIN, for a subdomain, which IS derivable. This is the
    rule build.py already uses for collection access and the note there is the
    reason: Rigsarkivet is listed at www.rigsarkivet.dk and browses at
    arkivalieronline.rigsarkivet.dk. It walks up one label at a time, and
    «co.uk» is safe because a two-label domain only ever matches a provider
    that actually declares it. That alone answers
    content.landesarchiv-berlin.de, arhinet.arhiv.hr, newspapers.library.wales
    and search.findmypast.co.uk without anyone listing them.
    """
    doc = json.load(io.open("data/providers.json", encoding="utf-8"))
    provs = doc["providers"] if isinstance(doc, dict) else doc
    idx = {}
    for p in provs:
        for h in [host_of(p.get("url"))] + [
                (x or "").lower().lstrip(".") for x in (p.get("hosts") or [])]:
            if h:
                idx.setdefault(h, p)
    return idx


def provider_for(url, idx):
    """The provider that claims this url's host, or its parent domain."""
    h = host_of(url)
    while h and h.count(".") >= 1:
        if h in idx:
            return idx[h]
        h = h.split(".", 1)[1]
    return None


def squash(s):
    s = unicodedata.normalize("NFKD", (s or "").lower())
    return re.sub(r"[^a-z0-9]", "",
                  "".join(c for c in s if not unicodedata.combining(c)))


def build_name_index():
    """A provider by the name an archive writes in prose, EXACTLY.

    TWO ARCHIVES CARRY NO SOURCE URL AT ALL and were producing nothing.
    D'Arcy's `href` is a link into its own site — «/sneyds», «/chatham» — not
    to the record, and Mazza has no link field whatsoever. Both name the
    source in prose instead, in the same shape: «FindMyPast — National Burial
    Index», «Antenati — Scilla, Matrimoni 1899». 906 rows across the archives
    have a named source and no URL.

    So the text before the first dash or comma is matched against provider
    names, and the match must be EXACT once punctuation and accents are
    stripped — never a substring, never a prefix. «Antenati» resolves;
    «Antenati name index» does not, and «Arienzo BIRTH register» names a book
    rather than a provider and resolves to nothing, which is correct. A fuzzy
    rule here would attach one archive's work to whichever provider happened
    to share a word with it, and a wrong attribution is worse than a gap
    because nobody goes looking for it.
    """
    doc = json.load(io.open("data/providers.json", encoding="utf-8"))
    provs = doc["providers"] if isinstance(doc, dict) else doc
    idx = {}
    for p in provs:
        # `aliases` ARE NAMES AN ARCHIVE WRITES FOR A PROVIDER THAT ARE NOT ITS NAME: «TNA Discovery», «DAPA ZM34K-214» (the
        # Pazin state archive and a shelfmark), «Queensland BDM». Each is a fact somebody states on the provider's row, matched
        # exactly like the name; none is derived. Without them 270 Defranceski rows and 178 D'Arcy rows reached no source mark.
        for k in [p["name"], p["id"],
                  re.split(r"\s+[\u2014\u2013-]\s+", p["name"])[0]] + list(p.get("aliases") or []):
            key = squash(k)
            if key:
                idx.setdefault(key, p)
    return idx


SRC_HEAD = re.compile(r"^(.*?)(?:\s+[\u2014\u2013]\s+|\s+-\s+|,|$)")


def named_provider(text, idx):
    """The provider an archive named in prose, or None."""
    m = SRC_HEAD.match((text or "").strip())
    return idx.get(squash(m.group(1))) if m else None


def idx_places_names():
    """Folded names of every place the atlas holds, so a parish tag is not
    mistaken for a surname."""
    out = set()
    for f in ("site/public/index.json", "site/public/index-quiet.json"):
        try:
            for p in json.load(io.open(f, encoding="utf-8")).get("places", []):
                if p.get("n"):
                    out.add(squash(p["n"]))
        except Exception:
            pass
    return out


def build_collection_index():
    """url -> title, for the few rows that cite a collection outright."""
    doc = json.load(io.open("data/collections.json", encoding="utf-8"))
    rows = doc["collections"] if isinstance(doc, dict) else doc
    return {r["url"].rstrip("/"): r.get("title") or r["url"]
            for r in rows if r.get("url")}


def build_volume_index():
    """waypoint -> {t, place}. Only volumes this atlas actually holds."""
    # THE PLACE'S NAME, NOT ITS ID. The mark's `where` is printed as the
    # heading of a place's block on /my-research/, and keyed by the byPlace
    # slug it read «otocac» — an id is a good key and a poor label, and this
    # one drops the diacritics that make it Otočac.
    label = {}
    for f in ("site/public/index.json", "site/public/index-quiet.json"):
        try:
            for p in json.load(io.open(f, encoding="utf-8")).get("places", []):
                if p.get("i") and p.get("n"):
                    label.setdefault(p["i"], p["n"])
        except Exception:
            pass
    idx = {}
    # GZIP FIRST — THE WORLD FILE HAS BEEN COMPRESSED FOR A WHILE AND THIS
    # NEVER NOTICED. data/fs-volumes-world.json.gz is 45 MB and the plain path
    # named here does not exist, so os.path.exists said no, the loop skipped it
    # in silence, and this indexed only the small local fs-volumes.json:
    # 31,028 volumes out of 2,933,990 waypoints. Every session row citing a
    # waypoint outside that 1% was reported as «no volume could be placed»,
    # which reads like the session's fault and was ours. The Blažević session's
    # 9R26-82S is in the world file and could never be tied.
    #
    # Same failure as the cemeteries and the gazetteer this week: the data
    # moved to .gz and a reader kept asking for the plain name. Nothing throws
    # when that happens, which is exactly why it lasted.
    def _open_vols(stem):
        if os.path.exists(stem + ".gz"):
            import gzip as _gz
            return _gz.open(stem + ".gz", "rt", encoding="utf-8")
        if os.path.exists(stem):
            return io.open(stem, encoding="utf-8")
        return None
    for f, key in (("data/fs-volumes.json", "byPlace"),
                   ("data/fs-volumes-world.json", "byPlace")):
        fh = _open_vols(f)
        if fh is None:
            continue
        with fh:
            d = json.load(fh)
        for place, vols in (d.get(key) or {}).items():
            for v in vols:
                wp = (v.get("waypoint") or v.get("wp") or "").split(":")[0].strip()
                if wp:
                    idx.setdefault(wp, {"t": v.get("t") or "", "place": place,
                                        "label": label.get(place, place)})
    return idx


def prior_made(out):
    """The date each research line FIRST appeared, read back from the last run.

    `made` IS WHEN THE LINE BEGAN, NOT WHEN THIS SCRIPT LAST RAN. Both line
    constructors below used to stamp time.strftime on every run, so a rebuild
    rewrote every line's creation date to today. On 2026-10-11 the committed
    file still said 2026-10-09 for blazevic, kosina and zubrinic; one
    regeneration moved all three to 2026-10-11, and the real dates — 2026-09-29
    for twenty-one of the thirty-four lines — were gone from the file entirely.
    They were recovered from git history, by taking the earliest `made` each
    slug was ever committed with, and seeded back into the file; from here the
    carry-forward below is what keeps them.
    A field that always says today records nothing: /my-research/ showed every
    family as started this morning, and a reader cannot tell a line opened in
    September from one opened an hour ago.
    THE "LAST RUN" DATE IS ALREADY EXPORTED, at the top level as `exported`.
    That is the field the re-stamping was duplicating, which is why `made` is
    free to mean what its name says and must be carried forward instead.
    Read from both copies — the importer's own output and the one the build
    publishes — and keep the EARLIER of the two, because either may be the
    staler file and the earliest date on record is the honest one.
    """
    seen = {}
    for f in (out, "site/public/research-sessions.json"):
        try:
            d = json.load(io.open(f, encoding="utf-8"))
        except Exception:
            # No previous run, or an unreadable one. A missing file is not an
            # error here: the first ever import legitimately has no history,
            # and every line in it is genuinely new today.
            continue
        for slug, rec in (d.get("lines") or {}).items():
            m = (rec or {}).get("made")
            if isinstance(m, str) and m:
                if slug not in seen or m < seen[slug]:
                    seen[slug] = m
    return seen


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="record-atlas-research-import.json")
    ap.add_argument("--rejects", default="")
    ap.add_argument("--receipts", default=os.path.join("site", "public", "research-receipts"),
                    help="folder for the per-archive row receipts (one <archive>.json each); 'none' to skip")
    ap.add_argument("--selftest", action="store_true", help="check the row key against the shared vectors and the receipt shape, then stop")
    args = ap.parse_args()
    if args.selftest:
        sys.exit(0 if selftest() else 1)

    today = time.strftime("%Y-%m-%d")
    exported_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())   # the receipts carry the moment, not just the day (see ROW RECEIPTS)
    # Read BEFORE anything is written, so the dates survive this run's output
    # replacing the file they came from.
    made_before = prior_made(args.out)

    vols = build_volume_index()
    ant_places = {}   # antenati:<id> -> one {place id: name} per row that opened it
    provs = build_provider_index()
    names = build_name_index()
    cols = build_collection_index()
    fam_names = build_family_index()
    # Words that are not families even when they collide with a surname.
    not_family = set(RECORD_WORDS)
    for p in (json.load(io.open("data/providers.json", encoding="utf-8"))
              ["providers"]):
        not_family.add(squash(p["id"]))
        not_family.add(squash(p["name"]))
    for p in idx_places_names():
        not_family.add(p)
    print(f"{len(vols):,} atlas volumes indexed by waypoint, "
          f"{len(provs):,} provider hosts")

    marks, rejects, lines = {}, [], {}
    receipts = {}           # archive id -> {rowkey: [mark keys the row produced or updated]}; hrefs are settled once the marks are final
    line_archives = {}      # line slug -> the archives (showcase ids) whose rows made it, so the picker can link a family to its archive's site
    page_refusals = []
    seen = matched = ranged = srcmarked = filmed = 0
    per = {}

    for fam in ARCHIVES:
        rows, source_note = archive_rows(fam)
        if source_note:
            print(f"archive copy: {fam}: {source_note}")
        home = slug_of(fam)
        arch_id = ARCHIVE_ID.get(fam)
        def _owned(sl):
            if arch_id: line_archives.setdefault(sl, set()).add(arch_id)
            return sl
        archive_names = fam_names.get(squash(LINE_NAME.get(fam, fam)), {})
        family_squashed = {squash(x) for x in list(archive_names.values()) + [LINE_NAME.get(fam, fam), fam] if x} | {squash(v["name"]) for v in lines.values()}
        if rows:
            lines[home] = {"name": LINE_NAME.get(fam, fam), "where": "",
                           "made": made_before.get(home, today)}

        def line_for(row):
            """The family this ROW is about, falling back to the archive."""
            for t in (row.get("tags") or []):
                k = squash(t)
                if not k or k in not_family:
                    continue
                proper = archive_names.get(k)
                if not proper:
                    continue
                sl = slug_of(proper)
                if sl not in lines:
                    lines[sl] = {"name": proper, "where": "",
                                 "made": made_before.get(sl, today)}
                return _owned(sl)
            return _owned(home)

        hit = 0
        # COUNTED PER ARCHIVE BECAUSE THE TOTAL-ONLY LINE MISLED TWO SESSIONS.
        # This summary used to report volume matches alone, so an archive whose
        # work is all Antenati, Findmypast or a state archive read «0 matched
        # to an atlas volume» and concluded it had produced nothing — while its
        # source marks were sitting in the output, correctly attributed. A
        # number that is true and reads as the opposite of the truth is worse
        # than no number.
        src_hit = 0
        rcp = receipts.setdefault(arch_id or home, {}) if rows else {}
        for r in rows:
            seen += 1
            row_marks = []          # the mark keys THIS row produced or updated, in the order it made them
            if rows:
                rcp[rowkey(r)] = row_marks
            src = first(r, SRC_KEYS)
            url = first(r, URL_KEYS)
            blob = " ".join(filter(None, [src, first(r, WHAT_KEYS), first(r, GOT_KEYS)]))
            when = when_of(r)
            st = state_of(r)
            line = line_for(r)
            # THE ROW'S OWN `waypoint` FIELD COUNTS. record-atlas-feedback tells
            # every session to write the waypoint as its own field "even though
            # it is in the URL", and the importer ignored it: a row citing an
            # image ark (…/ark:/61903/3:1:ID, no wc=) carried the right
            # waypoint in that field and still fell back to a source mark.
            # Still only a waypoint the atlas itself holds (`in vols`); a
            # field naming a volume the atlas does not know is not matched.
            _own = str(r.get("waypoint") or "").split(":")[0].strip()
            wps = [w for w in ([_own] if _own else []) + waypoints_in(url) if w in vols]
            wps = list(dict.fromkeys(wps))

            # THE `pages` FIELD IS PARSED FOR EVERY ROW, tied to a volume or
            # not, so the report of what was refused is complete. Only a row
            # that reaches a volume below turns the result into a mark.
            pg_rng, pg_refused = None, []
            if isinstance(r.get("pages"), str) and r["pages"].strip():
                pg_rng, pg_refused = parse_pages(r["pages"])
                for seg, why in pg_refused:
                    page_refusals.append({"archive": fam, "src": src[:100],
                                          "segment": seg, "why": why,
                                          "tiedToVolume": bool(wps)})

            # THE SOURCE MARK FIRST, BECAUSE IT IS THE ONE MOST ROWS SUPPORT.
            # A row naming a source this atlas knows is a true statement that
            # the source was worked, whether or not the volume can be pinned.
            # The URL is the stronger claim, so it is tried first; the
            # prose name only answers for a row that has no usable link.
            p = provider_for(url, provs)
            # A RELATIVE HREF IS NOT A SOURCE URL. D'Arcy's 422 rows carry an
            # href like «/sneyds» — a link into its own site, not to the
            # record — so testing «has no url» left every one of them out of
            # the prose fallback and the archive produced nothing at all. What
            # matters is whether there is a HOST to match, not whether the
            # field is filled.
            if not p and not host_of(url):
                p = named_provider(src, names)
            if p and st:
                sid = "source:" + p["id"]
                row_marks.append(sid)
                m = marks.setdefault(sid, {"by": {}})
                m["t"] = m.get("t") or p.get("name") or p["id"]
                m["href"] = m.get("href") or p.get("url")
                b = m["by"].setdefault(line, {})
                b["state"] = b.get("state") or st
                if when:
                    b["since"] = max(b.get("since", ""), when)
                if src and not b.get("note"):
                    # NOT MID-WORD. A flat src[:150] ended notes like «…found
                    # to have cut the bottom off ev», which reads as a bug in
                    # the page rather than a sentence that was too long. Cut
                    # back to the last space and say so with an ellipsis.
                    _n = src[:150]
                    if len(src) > 150:
                        _cut = _n.rsplit(" ", 1)[0] if " " in _n[120:] else _n
                        _n = _cut.rstrip(" ,;:\u2014-") + "\u2026"
                    b["note"] = _n
                srcmarked += 1
                src_hit += 1

            # A ROW THAT NAMES A WHOLE COLLECTION NAMES A REAL THING. Five
            # of 406 research URLs are a FamilySearch collection page rather
            # than an image; that is a coarser mark than a volume and a
            # truer one than a provider, so it is kept at its own level.
            # THE ROW'S OWN `collection` FIELD COUNTS, as `waypoint` and `film` do: Lerena names the collection a film belongs to
            # there (7 rows) and the link is an image, so testing only `url` found no collection mark for any of them.
            cu = (url or "").rstrip("/")
            _new_route = False
            if cu not in cols:
                cu = str(r.get("collection") or "").strip().rstrip("/") or collection_in_film_field(r)
                _new_route = True
            if cu in cols:
                cid = "collection:" + cu
                row_marks.append(cid)
                m = marks.setdefault(cid, {"by": {}})
                m["t"] = m.get("t") or cols[cu]
                m["href"] = m.get("href") or cu
                b = m["by"].setdefault(line, {})
                if st and not b.get("state"):
                    b["state"] = st
                if when:
                    b["since"] = max(b.get("since", ""), when)
                # NO NOTE ON A MARK MADE BY THE FIELD ROUTES. The row's sentence is the archive's own and may name a person
                # («"Ramon Fernandez" "Maria Lerena"»), an act or a certificate number; the record-atlas-feedback rule is surnames
                # and counts only. Marks made through the older routes still carry their note (see the review on PR 14).
                if src and not b.get("note") and not _new_route:
                    # NOT MID-WORD. A flat src[:150] ended notes like «…found
                    # to have cut the bottom off ev», which reads as a bug in
                    # the page rather than a sentence that was too long. Cut
                    # back to the last space and say so with an ellipsis.
                    _n = src[:150]
                    if len(src) > 150:
                        _cut = _n.rsplit(" ", 1)[0] if " " in _n[120:] else _n
                        _n = _cut.rstrip(" ,;:\u2014-") + "\u2026"
                    b["note"] = _n

            # THE ANTENATI REGISTER MARK, the same idea as the film mark. The Atlas holds Antenati registers by archive, fondo,
            # comune, kind and years (antenati-registers.json) and NOT by the register's own id, so a row that opened
            # «ark:/12657/an_ua14411» cannot be tied to one of them without matching on resemblance, which this importer refuses.
            # It can still say which register was opened: Falco cites 161 such links, and all of them folded into one
            # source:antenati mark. The id keys a mark exactly as a film number does.
            am = ANTENATI_ARK.search(url or "")
            if am and st:
                aid = "antenati:" + am.group(1)
                row_marks.append(aid)
                m = marks.setdefault(aid, {"by": {}})
                m["t"] = m.get("t") or ("Antenati register " + am.group(1))
                m["href"] = m.get("href") or ("https://antenati.cultura.gov.it/ark:/12657/" + am.group(1) + "/")
                b = m["by"].setdefault(line, {})
                b["state"] = b.get("state") or st
                if when:
                    b["since"] = max(b.get("since", ""), when)
                # No note: the row's sentence can name a person or an act number (see the collection block).
                # The comune the row names, kept to be settled once every row that opened this register has been read.
                ant_places.setdefault(aid, []).append(antenati_comune_places(r))

            # THE FILM MARK, which needs no waypoint and no resolution.
            film_no = film_of(r, url)
            if film_no:
                fid = "film:" + film_no
                row_marks.append(fid)
                m = marks.setdefault(fid, {"by": {}})
                m["t"] = m.get("t") or ("FamilySearch film " + film_no)
                _bk = safe_book(r.get("book"), family_squashed)
                if _bk and not m.get("book"):
                    m["book"] = _bk
                    m["t"] = _bk + " (film " + film_no + ")"
                _bp = safe_book(r.get("bookPlace"), family_squashed, 60)
                if _bp and not m.get("whereText"):
                    m["whereText"] = _bp
                m["href"] = m.get("href") or (
                    "https://www.familysearch.org/search/film/" + film_no)
                # WHAT A FILM IS, WHEN IT HAS NO WAYPOINT TO BE ANYTHING ELSE. A row may say which image group the viewer showed
                # (`groupId`), what each item of the film holds (`items`: [{"n": 7, "images": "1203-1334", "what": "..."}]) and that
                # the machine transcript cannot be trusted over it (`transcript`). The Atlas has no volume for such a film, so this
                # is the only place an item map or a «a transcript scan proves nothing» warning can live; it travels with the mark.
                gid = str(r.get("groupId") or "").strip()
                if gid and gid not in m.setdefault("groups", []):
                    m["groups"].append(gid)
                its = r.get("items")
                if isinstance(its, list):
                    have = {i.get("n"): i for i in m.setdefault("items", [])}
                    for it in its:
                        if isinstance(it, dict) and it.get("n") is not None and it.get("what"):
                            have[it["n"]] = {k: it[k] for k in ("n", "images", "what") if it.get(k) is not None}
                    m["items"] = [have[k] for k in sorted(have, key=lambda x: (str(type(x)), x))]
                tr = str(r.get("transcript") or "").strip()
                if tr and not m.get("transcript"):
                    m["transcript"] = tr[:300]
                for _k in ("groups", "items"):
                    if not m.get(_k):
                        m.pop(_k, None)
                # A RESOLVED FILM KNOWS ITS GROUND. The waypoint gives the
                # volume the film opens at, and through it the place — so the
                # mark can sit under that place on /my-research/ and link to
                # its page, instead of floating in «films not yet tied to a
                # place». The volume it names is recorded as the film's FIRST
                # segment, never as what the reader necessarily read.
                wpf = FILM_WAYPOINT.get(film_no)
                if wpf and wpf in vols:
                    m["waypoint"] = wpf
                    m["where"] = m.get("where") or vols[wpf].get("label") or vols[wpf]["place"]
                    m["place"] = vols[wpf]["place"]
                    m["opensAt"] = vols[wpf].get("t") or ""
                elif wpf:
                    m["waypoint"] = wpf
                b = m["by"].setdefault(line, {})
                if when:
                    b["since"] = max(b.get("since", ""), when)
                if st and not b.get("state"):
                    b["state"] = st
                # A film found only through the row's `film` field (no film link) is a new route: no note (see the collection block).
                if src and not b.get("note") and FILM.search(url or ""):
                    # NOT MID-WORD. A flat src[:150] ended notes like «…found
                    # to have cut the bottom off ev», which reads as a bug in
                    # the page rather than a sentence that was too long. Cut
                    # back to the last space and say so with an ellipsis.
                    _n = src[:150]
                    if len(src) > 150:
                        _cut = _n.rsplit(" ", 1)[0] if " " in _n[120:] else _n
                        _n = _cut.rstrip(" ,;:\u2014-") + "\u2026"
                    b["note"] = _n
                # THE URL AND THE PROSE EACH KNOW HALF OF IT. The link for
                # this row carries «?i=172» and the sentence beside it says
                # «DGS 005497894, images 172–174» — the URL names where the
                # reader happened to be standing, the prose names what they
                # read. Taking only the first understates by two images every
                # time somebody wrote the range down properly.
                got = []
                im = IMG.search(url or "")
                if im:
                    n = int(im.group(1))
                    got.append([n, n])
                got += image_ranges(blob)
                # AND THE `pages` FIELD, which the skill defines as the images actually read. A film with no waypoint (the Lerena
                # Uruguay film) has no volume mark to carry the range, so without this its «images 1206-1209» was recorded nowhere.
                # Only the ranges parse_pages() accepts (never a year, a frame id or a «sampled» note), and only as `done`, never
                # `walked`: a film mark says which images were seen and claims nothing about the rest.
                # NOT WHEN THE PAGES ARE COUNTED WITHIN AN ITEM. A row with a `groupId` or «item 7, images 1-238» numbers its images
                # inside that item or group, not along the film, so «done [[1,238]]» on the film would be false progress.
                if pg_rng and not r.get("groupId") and not re.search(r"\bitems?\s+\d", blob, re.I):
                    got += pg_rng
                if got:
                    b["done"] = (b.get("done") or []) + got
                filmed += 1

            if not wps:
                # THE REASON HAS TO BE THE REASON. This branch is «no
                # waypoint was found», and it blamed DGS film numbers for all
                # of them. Of 31 rejected rows in one archive, NOT ONE was a
                # FamilySearch URL — they were Findmypast, the Landesarchiv
                # Berlin, Trove, Geneteka, Yad Vashem — and every one was told
                # to go and look for a film number that was never there. A
                # wrong reason is worse than no reason: it sends the reader
                # after something that does not exist.
                _h = host_of(url)
                if not url:
                    _why = "row carries no URL"
                elif not p:
                    _why = (f"no provider in this atlas claims «{_h}» — add it "
                            f"to data/providers.json, or to `hosts` on the "
                            f"provider that owns it if it is a regional site")
                elif FS_HOST.search(_h or ""):
                    _why = ("cites a DGS film number or image ark; the atlas "
                            "indexes waypoints and the two do not overlap")
                else:
                    _why = (f"«{_h}» is {p.get('name') or p['id']}, which this "
                            f"atlas holds, but the link names no waypoint it "
                            f"can pin a volume to")
                rejects.append({"archive": fam, "src": src[:140], "url": url,
                                "sourceMarked": bool(p and st),
                                "host": _h, "provider": (p or {}).get("id"),
                                "why": _why})
                continue
            wp = wps[0]
            mid = canonical("volume:" + wp)
            row_marks.append(mid)
            # THE FIELD THE SKILL ASKS FOR, BEFORE THE PROSE. .claude/skills/
            # record-atlas-feedback/SKILL.md tells every session to write
            # `"pages": "1-47, 60-72"` and `"walked": true`, with careful rules
            # about both — omit `pages` rather than guess it, and set `walked`
            # only if every entry was read. Neither field was ever read here.
            # Sessions followed the instruction and the atlas discarded it:
            # of 75 marks in the last import, 8 carried a range and NONE was
            # marked walked, because the only path in was a regex over the
            # `src` sentence.
            #
            # The prose path stays and stays second — it is what rescued those
            # 8 from sessions written before the skill existed. But a session
            # that states its range in the field provided should not have to
            # also phrase it correctly in a sentence.
            rng = whole = None
            if pg_rng:
                rng = pg_rng
                whole = r.get("walked") is True
            # A `pages` FIELD THAT WAS REFUSED IS NOT AN INVITATION TO GUESS.
            # The row said what it read, in the place it was told to say it;
            # this declined some of it as years or as not-read. Falling back to
            # a regex over the sentences then turned «found out of sequence on
            # images 304–322» into 19 images read — the same overstatement by
            # another road. The prose path is for rows with no `pages` at all.
            if not rng and not pg_refused:
                rng, whole = ranges_from(blob)
                # `walked: true` alongside prose that gave a range but did not
                # say «walked» is still the session's own claim, and it is the
                # claim the skill is strictest about. Honour it.
                if rng and r.get("walked") is True:
                    whole = True
            m = marks.setdefault(mid, {"by": {}})
            m["t"] = m.get("t") or vols[wp]["t"] or src[:90]
            m["where"] = m.get("where") or vols[wp].get("label") or vols[wp]["place"]
            m["href"] = m.get("href") or ("/place/" + vols[wp]["place"] + "/")
            b = m["by"].setdefault(line, {})
            if when:
                b["since"] = max(b.get("since", ""), when)
            if st and not b.get("state"):
                b["state"] = st
            # THE NOTE IS THE ARCHIVE'S OWN SENTENCE, not a summary of it. A
            # reader opening this mark in six months needs to know which of
            # their own sessions produced it.
            if src and not b.get("note"):
                b["note"] = src[:150]
            if rng:
                if whole:
                    # READ ENTRY BY ENTRY, so it belongs to every family and
                    # sits above the lines. This is the one place the importer
                    # widens a claim past the archive that made it, and
                    # ranges_from() returns `whole` only when the row itself
                    # says the register was walked.
                    m["walked"] = sorted((m.get("walked") or []) + rng)
                    # AND NO `total`. The last image of a read range is the end
                    # of what was READ, never the size of the book. On
                    # 2026-10-09 the Falco archive walked images 802-838 of
                    # FamilySearch waypoint MC5R-Q23 — one year's marriages out
                    # of a volume of 3,013 images — and this line wrote
                    # `total: 838`, so /my-research/ showed the volume as
                    # walked end to end. A mark that overstates what was
                    # searched is worse than no mark, because the whole point
                    # of the record is knowing what still has to be done.
                    # Nothing in the atlas carries a volume's image count, so
                    # the honest value is no value: a mark with `walked` and no
                    # `total` says which images were read and claims nothing
                    # about the rest.
                else:
                    b["done"] = sorted((b.get("done") or []) + rng)
                ranged += 1
            matched += 1
            hit += 1
        per[fam] = (len(rows), hit, src_hit)
        print(f"  {fam:<20} {len(rows):>4} rows \u2192 "
              f"{hit:>4} volume, {src_hit:>4} source")

    # Merge overlapping ranges the way ProgressKit does, so an import is not
    # the one place a reader's ranges come back unmerged.
    def merged(rs):
        out = []
        for a, b in sorted(rs or []):
            if out and a <= out[-1][1] + 1:
                out[-1][1] = max(out[-1][1], b)
            else:
                out.append([a, b])
        return out

    for m in marks.values():
        if m.get("walked"):
            m["walked"] = merged(m["walked"])
        for b in m.get("by", {}).values():
            if b.get("done"):
                b["done"] = merged(b["done"])
            else:
                b.pop("done", None)
            # A mark with no real work date has no date. It used to be stamped with the day this ran, which moved on every rebuild
            # and showed finished-looking work as new today; the page already shows nothing when `since` is absent.
            if not b.get("since"):
                b.pop("since", None)

    # A LINE WITH NOTHING UNDER IT IS NOISE IN A DROPDOWN. Tag matching finds
    # families the archives genuinely name — Gerkacs, Pekass, Defrančeski —
    # whose rows carried no state this could map, so the line was created and
    # left empty. Exporting it puts a family in the switcher that answers
    # nothing when chosen, and «Defrančeski, 0 marks» sitting next to
    # «Defranceschi, 47» reads as a duplicate rather than as an absence. A
    # family with no recorded work has nothing to import.
    used = set()
    for m in marks.values():
        used.update(m.get("by", {}).keys())
    dropped = [k for k in lines if k not in used]
    for k in dropped:
        del lines[k]
    if dropped:
        print(f"    empty lines dropped       {len(dropped):,}  ({', '.join(sorted(dropped))})")

    # WHICH ARCHIVE A FAMILY CAME FROM, AND WHERE THAT ARCHIVE LIVES. The Atlas knows each archive's own site (archives-showcase.json) and,
    # here, which archive's rows made each line; it does not know a page per family, so the link is to the archive. The picker reads it.
    try:
        showcase = {a["id"]: a for a in json.load(io.open(os.path.join(_ROOT, "site", "src", "data", "archives-showcase.json"), encoding="utf-8"))["archives"]}
    except (OSError, ValueError, KeyError):
        showcase = {}
    used_arch = set()
    for sl, ids in line_archives.items():
        ids = sorted(i for i in ids if i in showcase)
        if sl in lines and ids:
            lines[sl]["archive"] = ids; used_arch.update(ids)
    # SETTLE THE ANTENATI PLACES: a register is filed under a place only when every row that opened it names the same one.
    for aid, found in ant_places.items():
        ids = {pid for f in found for pid in f}
        if len(ids) == 1 and aid in marks:
            pid = next(iter(ids))
            marks[aid]["place"] = pid
            marks[aid]["where"] = next(f[pid] for f in found if pid in f)
            marks[aid]["placedBy"] = "comune"
    nant_placed = sum(1 for k, v in marks.items() if k.startswith("antenati:") and v.get("place"))
    # ---- THE ROW RECEIPTS, now that every mark is final. Which Atlas page a mark links to is chosen HERE, one rule per kind of mark:
    #   volume:<waypoint>      the place page of the volume's place                       /place/<place>/
    #   film:<no>              the place page when the film's first segment is a volume the Atlas holds; else FamilySearch's own page
    #   antenati:<id>          the place page of the comune the register's rows name, when one place settles; else the Antenati page
    #   source:<provider>      the provider's page                                        /archive/<provider>/
    #   collection:<url>       the page of the provider the collection's host belongs to, else /my-research/ (where every mark shows)
    # An href is always an Atlas path, never an outside URL: the point of the receipt is to link back to this site.
    prov_ids = {pp["id"] for pp in json.load(io.open("data/providers.json", encoding="utf-8"))["providers"]}
    def atlas_href(key):
        m, kind = marks[key], key.split(":", 1)[0]
        if kind == "volume" and str(m.get("href") or "").startswith("/place/"):
            return m["href"]
        if kind in ("film", "antenati") and m.get("place"):
            return "/place/" + m["place"] + "/"
        if kind == "film" and "familysearch" in prov_ids:
            return "/archive/familysearch/"
        if kind == "antenati" and "antenati" in prov_ids:
            return "/archive/antenati/"
        if kind == "source" and key.split(":", 1)[1] in prov_ids:
            return "/archive/" + key.split(":", 1)[1] + "/"
        if kind == "collection":
            pc = provider_for(key.split(":", 1)[1], provs)
            if pc and pc["id"] in prov_ids:
                return "/archive/" + pc["id"] + "/"
        return "/my-research/"
    receipt_files = {}
    for aid_, rws in receipts.items():
        receipt_files[aid_] = {"v": 1, "exported": exported_at,
                               "rows": {rk: [[k, atlas_href(k)] for k in dict.fromkeys(ks) if k in marks] for rk, ks in sorted(rws.items())}}
    for aid_, rec in receipt_files.items():
        bad = receipt_problems(rec, marks)
        if bad:
            sys.exit(f"receipt for {aid_} is not sound, nothing written:\n  " + "\n  ".join(bad[:10]))
    if args.receipts != "none":
        os.makedirs(args.receipts, exist_ok=True)
        for aid_, rec in receipt_files.items():
            with io.open(os.path.join(args.receipts, aid_ + ".json"), "w", encoding="utf-8") as fh:
                json.dump(rec, fh, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    doc = {"v": 2, "exported": today, "lines": lines,
           "active": (sorted(lines)[0] if lines else None), "marks": marks}
    alias = {k: v for k, v in refiled_lines().items() if k not in lines and v in lines}
    if alias:
        doc["alias"] = alias
    if used_arch:
        doc["archives"] = {i: {"name": showcase[i]["name"], "url": showcase[i]["url"]} for i in sorted(used_arch)}
    json.dump(doc, io.open(args.out, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)

    print(f"\n{args.out}")
    print(f"    rows read                  {seen:,}")
    print(f"    tied to an atlas volume    {matched:,}")
    print(f"    distinct volumes marked    {len(marks):,}")
    # COUNTED WHERE THE RANGES ACTUALLY LIVE. This asked for `m["done"]`, which
    # stopped existing when marks became per-family: a range is written to
    # m["by"][line]["done"], or to m["walked"] when the register was read entry
    # by entry. So the line reported 0 while the file plainly carried ranges —
    # a summary that undercounts its own success, which is how a broken import
    # goes unnoticed for weeks.
    def _has_range(m):
        if m.get("walked"):
            return True
        return any((b or {}).get("done") for b in (m.get("by") or {}).values())
    print(f"    carrying a page range      {sum(1 for m in marks.values() if _has_range(m)):,}")
    nfilm = sum(1 for k in marks if k.startswith("film:"))
    print(f"    film marks                {nfilm:,}  (from {filmed:,} rows)")
    ncol = sum(1 for k in marks if k.startswith("collection:"))
    print(f"    research lines            {len(lines):,}")
    print(f"    collection marks          {ncol:,}")
    nvol = sum(1 for k in marks if k.startswith("volume:"))
    nsrc = sum(1 for k in marks if k.startswith("source:"))
    print(f"    source marks              {nsrc:,}  (from {srcmarked:,} rows)")
    nant = sum(1 for k in marks if k.startswith("antenati:"))
    print(f"    antenati register marks   {nant:,}  ({nant_placed:,} filed under the comune their own title names)")
    print(f"    volume marks              {nvol:,}")
    print(f"    no volume could be placed {len(rejects):,}")
    for aid_, rec in sorted(receipt_files.items()):
        n_ = len(rec["rows"]); e_ = sum(1 for v in rec["rows"].values() if not v)
        print(f"    receipt {aid_:<13} {n_:>5} rows, {e_:>4} make no mark")
    # WHAT THE PAGE PARSER REFUSED, shown rather than silently dropped. A year
    # range or a «sampled» list that used to be recorded as pages read is now
    # left out, and the person who wrote it should be able to see that it was.
    nrows = len({(x["archive"], x["src"], x["segment"]) for x in page_refusals})
    why_counts = {}
    for x in page_refusals:
        k = x["why"].split(":")[0]
        why_counts[k] = why_counts.get(k, 0) + 1
    print(f"    pages text refused        {nrows:,} segments  "
          f"({', '.join(f'{v} {k}' for k, v in sorted(why_counts.items()))})")
    for x in page_refusals[:40]:
        print(f"      {x['archive'].split()[0]:<10} {x['why'][:60]}\n"
              f"        pages: {x['segment'][:110]}")
    if len(page_refusals) > 40:
        print(f"      ... and {len(page_refusals) - 40} more (see --rejects)")

    if args.rejects:
        json.dump({"noVolume": rejects, "pagesRefused": page_refusals},
                  io.open(args.rejects, "w", encoding="utf-8"),
                  ensure_ascii=False, indent=1)
        print(f"    rejects written to         {args.rejects}")


if __name__ == "__main__":
    main()
