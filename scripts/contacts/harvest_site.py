#!/usr/bin/env python3
"""Contacts read from an institution's OWN website: the role mailbox, the main telephone, the postal address and the opening hours that
an archive, a diocese or a library publishes about itself. Source id `site`, into data/contacts/site/<CC>.json.gz. Decision 1 of
docs/contacts-plan.md (David, 26 November 2026): robots.txt obeyed, our crawler identified, role mailboxes only, nothing reached round a
block, and every value labelled «read by script from its own site».

WHO IS READ. A provider in data/providers.json that is an archive, a diocese or a library, whose country is the one asked for, that has a
url, and for which the contacts layer holds nothing to write to or ring (no row with an e-mail, telephone, postal address or form that
shares its provider id or Wikidata id). Portals, aggregators, newspapers and other bodies' sites are never read as if they were the
institution's own: they are listed in NOT_ITS_OWN_SITE with the reason.

HOW. For each host, in this order: robots.txt (in code, before any other request; a robots file that disallows the path, or shuts out the
AI crawlers by name, ends that provider as «declined»); then the page the Atlas already cites and the home page, then at most two
contact pages that the home page itself links (kontakt, contatti, impressum ...). One request at a time, three seconds apart, whichever
host. A 401, 403 or 429, a bot-check page, or a robots disallow stops that provider and is recorded; nothing is retried by another route.
A page whose <meta name="robots"> or X-Robots-Tag says noindex or noarchive is not read at all.

WHAT IS KEPT. Only what the page says: a mailbox that reads as an office (info@, arhiv@, tajnistvo@, matriche@ ...), never one that reads
as a person; the first telephone the page labels as the institution's; the postal address; the opening hours as worded. A mailbox the page
hides from machines (Cloudflare's e-mail protection) is not decoded: the institution has said no. A page that fails, blocks or says
nothing is «not established» and makes no row. Where a value is read on a different page from another, each page gives its own row, so
that `url` is always the page the values on that row were read from.

POSITION is the provider row's own `at`; a provider with none cannot be stored (every contact row has a position) and is written to
data/contacts/site/_unplaced.json instead, for whoever adds the position.

    python3 scripts/contacts/harvest_site.py HR SI IT            # read the sites, write the rows
    python3 scripts/contacts/harvest_site.py HR --dry-run        # list who would be read; no network
"""
import argparse
import gzip
import html as htmllib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

rules = core.rules
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
ROBOTS_TOKEN = "recordatlas"
SOURCE = "site"
DELAY = 3.0                 # seconds between any two requests: one request at a time, and no host is asked faster than this
MAX_BYTES = 1_500_000
KINDS = {"national-archive": "archive", "regional-archive": "archive", "diocesan": "diocese", "library": "library", "national-library": "library"}
AI_CRAWLERS = ("claudebot", "claude-web", "anthropic-ai", "gptbot", "ccbot", "google-extended", "perplexitybot")
WAF = ("attention required", "just a moment", "challenge-platform", "cf-browser-verification", "verifying your browser", "radware",
       "incapsula", "_incapsula_", "pristup zablokovan", "přístup zablokován", "request blocked", "are you a robot", "checking your browser")

# Providers whose url is NOT the institution's own site. Reading the home page of a portal and calling it the archive's contact would be wrong.
NOT_ITS_OWN_SITE = {
    "anno": "ANNO is the Austrian National Library's newspaper portal, not this country's institution",
    "ars-si": "a gov.si department page; the archive's own address and staff are on a site we hold no url for",
    "dlib-si": "a national digital-library portal", "hrcak": "a journals portal (SRCE)", "hungaricana": "a Hungarian aggregator",
    "matricula": "a portal of many dioceses' registers; the host is not any one of them",
    "mnl": "Hungarian national archive; outside HR, SI and IT", "openstarts": "a university repository",
    "sira": "a portal (SIRA)", "icrc-tracing-archives": "a blog post of the Red Cross, not the archives",
    "centropa": "an association's project site", "tiroler-landesarchiv": "a page of the Tyrol state government site, Austria",
    "alphabetica-iccu-italian-libraries-portal": "a catalogue portal", "sudtirol-kirchenbuecher-landesarchiv": "a page of the provincial government site",
    "friuli-nel-mondo-ente": "an emigrants' association's periodical", "bollettino-emigrazione-cresci": "a periodical's page",
    "istarske-novine-online": "a newspaper", "it-archivio-storico-diplomatico-africa-italiana": "a page of the Ministry of Foreign Affairs site",
    "hr-maticni-ured-crikvenica": "a county administration page listing many registry offices",
    "hr-maticni-ured-imotski": "a county administration page listing many registry offices",
    "it-comune-di-scilla": "a municipal page about its demographic services",
    "at-uibk-tirol-periodicals": "a university library page in Austria", "hr-zadarska-nadbiskupija-vodic": "a guide hosted by another body (the state archive)",
    "hr-nadbiskupijski-arhiv-zagreb": "the EHRI portal's description, not the archive's own site",
    "hr-hrvatski-iseljenicki-tisak": "a repository of periodicals", "it-il-piccolo-historical-archive-trieste-daily": "a newspaper's archive",
    "rs-arhiv-vojvodine-maticne-knjige": "a Serbian register portal",
}
NOT_ITS_OWN_HOSTS = {"antenati.cultura.gov.it": "the Antenati portal, which carries the Archivi di Stato's records, not their own addresses"}
# The url names a page of a larger body's site (a diocese's address book, a diocese's archive page): the larger body's home page and contact
# page are NOT this institution's, so only the page the Atlas cites is read.
PAGE_ONLY = {
    "hr-zupni-ured-otocac", "hr-zupni-ured-karlobag", "hr-zupni-ured-senj", "hr-franjevacka-kustodija-sv-jeronima", "hr-franjevacki-samostan-trsat",
    "it-archivio-storico-diocesano-di-brescia", "it-concordia-pordenone-archivio-storico-diocesano", "diocesi-trieste-archivio",
    "si-skofijski-arhiv-koper", "si-nadskofijski-arhiv-ljubljana", "si-nadskofijski-arhiv-maribor",
}

CONTACT_WORDS = re.compile(r"kontakt|contatt|contact|impres+um|impressum|dove[- ]?siamo|uradne[- ]?ure|radno[- ]?vrijeme|orari|kako[- ]?do[- ]?nas|informacije|informazioni", re.I)
FILE_EXT = re.compile(r"\.(pdf|docx?|xlsx?|jpe?g|png|gif|zip|mp[34]|svg|xml)(\?|$)", re.I)
IMAGE_TLD = {"png", "jpg", "jpeg", "gif", "svg", "webp", "css", "js", "ico"}
HOURS_LABEL = re.compile(r"radno\s+vrijeme|radno\s+vreme|uredovno\s+vrijeme|uradne\s+ure|delovni\s+čas|delovni\s+cas|orari[o]?\b|opening\s+hours|"
                         r"office\s+hours|reading\s+room|čitaonica|citaonica|studijska\s+čitalnica|sala\s+studio|apertura", re.I)
TEL_LABEL = re.compile(r"(?:tel(?:efon|efono|\.)?|phone|centralino|t)\s*[:.]?\s*((?:\+|\(|0)[0-9][0-9 ()./\-–]{5,22}[0-9])", re.I)
PERSON_LINE = re.compile(r"ravnatelj|direktor|director|direttore|dir\.|arhivist|archivist|\bdr\.|\bprof\.|\bmag\.|mons\.|\bdon\b|\bfra\b|župnik|zupnik|"
                         r"parroco|ravnateljica|direktorica|vodja|referent|savjetnik|tajnik\b|knjižničar|bibliotecari", re.I)
STREET_NUMBER = r"(?:\d+\s?[a-zA-Z]?(?:\s?[/-]\s?\d+[a-zA-Z]?)?|bb|b\.b\.|snc|s\.n\.c\.)"
POSTAL = {
    "HR": re.compile(r"([A-ZČĆŽŠĐÀ-Ý][\w'’.\-À-ž ]{2,60}?\s" + STREET_NUMBER + r")\s*,?\s*(?:HR[- ])?(\d{5})\s+([A-ZČĆŽŠĐ][\w'’.\-À-ž ]{1,35})"),
    "IT": re.compile(r"((?:Via|Viale|Piazza|Piazzale|Corso|Largo|Vicolo|Calle|Campo|Salita|Strada|Contrada|Borgo|Località|Piazzetta|Riva|Rio|Fondamenta)\s[\w'’.\-À-ž ]{2,60}?,?\s" + STREET_NUMBER + r"?)\s*[,-]?\s*(?:IT[- ])?(\d{5})\s+([A-ZÀ-Ý][\w'’.\-À-ž ]{1,35})"),
    "SI": re.compile(r"([A-ZČŠŽĆĐ][\w'’.\-À-ž ]{2,60}?\s" + STREET_NUMBER + r")\s*,?\s*(?:SI[- ])?(\d{4})\s+([A-ZČŠŽĆĐ][\w'’.\-À-ž ]{1,35})"),
}


class Declined(Exception):
    """The site, or the robots file, says no (or a gate stands in the way). Recorded; never worked round."""


class NotEstablished(Exception):
    """The page failed or said nothing. Not a finding."""


class OptedOut(Exception):
    """The page asks not to be indexed or archived."""


# ----------------------------------------------------------------------------------------------------------------------------- robots.txt
class Robots:
    """A small robots.txt reader: our own token (`recordatlas`), else `*`; longest matching rule wins, Allow wins a tie; `*` and `$` in a
    path are honoured; Crawl-delay is read."""

    def __init__(self, text):
        self.groups = []     # (agents, rules[(allow, pattern)], delay)
        agents, rl, delay, seen_rule = [], [], None, False
        for raw in text.splitlines():
            line = raw.split("#", 1)[0].strip()
            if ":" not in line:
                continue
            key, value = (s.strip() for s in line.split(":", 1))
            key = key.lower()
            if key == "user-agent":
                if seen_rule:
                    self.groups.append((agents, rl, delay))
                    agents, rl, delay, seen_rule = [], [], None, False
                agents.append(value.lower())
            elif key in ("allow", "disallow"):
                seen_rule = True
                if value or key == "allow":
                    rl.append((key == "allow", value))
            elif key == "crawl-delay":
                seen_rule = True
                try:
                    delay = float(value)
                except ValueError:
                    pass
        if agents:
            self.groups.append((agents, rl, delay))

    def _group(self, token):
        for agents, rl, delay in self.groups:
            if any(a != "*" and a in token for a in agents):
                return rl, delay
        for agents, rl, delay in self.groups:
            if "*" in agents:
                return rl, delay
        return [], None

    @staticmethod
    def _matches(pattern, path):
        if not pattern:
            return False
        rx = re.escape(pattern).replace(r"\*", ".*")
        if rx.endswith(r"\$"):
            rx = rx[:-2] + "$"
        return re.match(rx, path) is not None

    def allows(self, path, token=ROBOTS_TOKEN):
        rl, _ = self._group(token)
        best = (-1, True)
        for allow, pattern in rl:
            if self._matches(pattern, path) and (len(pattern), allow) > best:
                best = (len(pattern), allow)
        return best[1]

    def delay(self, token=ROBOTS_TOKEN):
        return self._group(token)[1]

    def shuts_out_ai(self):
        return [t for t in AI_CRAWLERS if not self.allows("/", t)]


# ------------------------------------------------------------------------------------------------------------ Wikidata: the official website (P856)
WIKIDATA_ORIGIN = "https://www.wikidata.org"
WIKIDATA_API = WIKIDATA_ORIGIN + "/w/api.php"


def wikidata_official_sites(fetcher, qids, robots=None, batch=50, maxlag=5):
    """{Q-id: [https official-website URLs]} for the entities asked for: Wikidata property P856, through the API's wbgetentities (never the
    SPARQL service). The robots.txt of www.wikidata.org is read in code FIRST and the API path tested against it; where it disallows the
    path (on 12 December 2026 it did: `Disallow: /w/` for every agent without a token of its own) this raises Declined and not one API
    request is made. Batches of `batch` ids, `maxlag` sent, one request at a time; a maxlag answer is waited out, never worked round."""
    reader = robots or Reader(fetcher)
    rb = reader._robots(WIKIDATA_ORIGIN)
    if isinstance(rb, Exception):
        raise rb
    probe = "/w/api.php?action=wbgetentities&format=json"
    if not rb.allows(probe):
        raise Declined(f"robots.txt of {WIKIDATA_ORIGIN} disallows /w/api.php for our reader")
    out, ids = {}, sorted(set(qids))
    for i in range(0, len(ids), batch):
        query = urllib.parse.urlencode({"action": "wbgetentities", "ids": "|".join(ids[i:i + batch]), "props": "claims", "format": "json",
                                        "maxlag": maxlag, "formatversion": 2})
        for attempt in range(4):
            status, headers, body = fetcher.get(f"{WIKIDATA_API}?{query}", rb.delay())
            doc = json.loads(body.decode("utf-8", "replace")) if status == 200 else {}
            if (doc.get("error") or {}).get("code") == "maxlag":
                fetcher.sleep(max(5, int(headers.get("retry-after", 5) or 5)))
                continue
            break
        if status in (401, 403, 429):
            raise Declined(f"HTTP {status} from the Wikidata API to an identified reader")
        if status != 200 or "entities" not in doc:
            raise NotEstablished(f"Wikidata API answered HTTP {status} for a batch")
        for qid, ent in doc["entities"].items():
            urls = []
            for claim in (ent.get("claims") or {}).get("P856", []):
                if claim.get("rank") == "deprecated":
                    continue
                v = ((claim.get("mainsnak") or {}).get("datavalue") or {}).get("value")
                if isinstance(v, str) and v.startswith("https://") and v not in urls:
                    urls.append(v)
            if urls:
                out[qid] = urls
    return out


# ---------------------------------------------------------------------------------------------------------------------------------- fetch
class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


class Fetcher:
    """One request at a time, `delay` seconds apart. Redirects are NOT followed here: the caller reads robots.txt for the new host first."""

    def __init__(self, delay=DELAY, sleep=time.sleep, timeout=25):
        self.delay, self.sleep, self.timeout, self.last = delay, sleep, timeout, 0.0
        self.opener = urllib.request.build_opener(_NoRedirect)
        self.requests = 0

    def get(self, url, wait=None):
        gap = self.last + max(self.delay, wait or 0) - time.monotonic()
        if gap > 0:
            self.sleep(gap)
        self.last = time.monotonic()
        self.requests += 1
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,text/plain;q=0.9,*/*;q=0.5", "Accept-Language": "hr,sl,it,en;q=0.7"})
        try:
            with self.opener.open(req, timeout=self.timeout) as fh:
                return fh.status, {k.lower(): v for k, v in fh.headers.items()}, fh.read(MAX_BYTES)
        except urllib.error.HTTPError as e:
            return e.code, {k.lower(): v for k, v in e.headers.items()}, (e.read(20000) if e.fp else b"")
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
            return 0, {}, str(e).encode()


def origin_of(url):
    p = urllib.parse.urlsplit(url)
    return f"{p.scheme}://{p.netloc.lower()}"


def decode(body, headers):
    m = re.search(r"charset=([\w-]+)", headers.get("content-type", ""), re.I) or re.search(rb"<meta[^>]+charset=[\"']?([\w-]+)", body[:4096], re.I)
    enc = (m.group(1).decode() if m and isinstance(m.group(1), bytes) else m.group(1)) if m else "utf-8"
    try:
        return body.decode(enc, "replace")
    except LookupError:
        return body.decode("utf-8", "replace")


def looks_gated(text):
    low = text[:60000].lower()
    return any(w in low for w in WAF)


class Page:
    def __init__(self, url, html):
        self.url, self.html = url, html


class Reader:
    """Reads robots.txt, in code, before the first request to any host, and reads pages only where it allows."""

    def __init__(self, fetcher):
        self.fetcher = fetcher
        self.robots = {}     # origin -> Robots | Declined | NotEstablished (the exception instance)

    def _robots(self, origin):
        if origin in self.robots:
            return self.robots[origin]
        url = origin + "/robots.txt"
        result = None
        for _ in range(4):   # redirects of robots.txt itself (http -> https, www)
            status, headers, body = self.fetcher.get(url)
            if status in (301, 302, 303, 307, 308) and headers.get("location"):
                url = urllib.parse.urljoin(url, headers["location"])
                continue
            break
        if status == 200:
            text = decode(body, headers)
            if looks_gated(text):
                result = Declined("the robots.txt answer is a bot-check page")
            elif re.match(r"\s*<(!doctype|html)", text, re.I):
                result = Robots("")      # a soft «not found» page: no robots file
            else:
                result = Robots(text)
        elif status in (404, 410):
            result = Robots("")
        elif status in (401, 403, 429):
            result = Declined(f"robots.txt answered HTTP {status}")
        else:
            result = NotEstablished(f"robots.txt could not be read (HTTP {status})")
        self.robots[origin] = result
        return result

    def get(self, url):
        """The page at `url` (following redirects only where the target allows it), or Declined / NotEstablished / OptedOut."""
        for hop in range(5):
            origin = origin_of(url)
            rb = self._robots(origin)
            if isinstance(rb, Exception):
                raise rb
            ai = rb.shuts_out_ai()
            if ai:
                raise Declined(f"robots.txt shuts out AI crawlers by name ({', '.join(ai[:2])})")
            path = urllib.parse.urlsplit(url)
            target = (path.path or "/") + (("?" + path.query) if path.query else "")
            if not rb.allows(target):
                raise Declined(f"robots.txt disallows {target}")
            status, headers, body = self.fetcher.get(url, rb.delay())
            if status == 0 or status >= 500:
                if status >= 500:
                    self.fetcher.sleep(10)
                    status, headers, body = self.fetcher.get(url, rb.delay())
                if status == 0 or status >= 500:
                    raise NotEstablished(f"{url}: HTTP {status}" if status else f"{url}: no answer")
            if status in (301, 302, 303, 307, 308) and headers.get("location"):
                url = urllib.parse.urljoin(url, headers["location"])
                continue
            if status in (401, 403, 429):
                raise Declined(f"HTTP {status} to an identified reader")
            if status != 200:
                raise NotEstablished(f"{url}: HTTP {status}")
            if "html" not in headers.get("content-type", "html").lower():
                raise NotEstablished(f"{url}: not a web page")
            xr = headers.get("x-robots-tag", "").lower()
            if "noindex" in xr or "noarchive" in xr or "none" in xr.split(","):
                raise OptedOut(f"{url}: X-Robots-Tag {xr}")
            text = decode(body, headers)
            if looks_gated(text) and len(text) < 40000:     # a real page that merely mentions one of these words is longer
                raise Declined("a bot-check page stands in front of the site")
            page = parse(url, text)
            if page.optout:
                raise OptedOut(f"{url}: meta robots {page.optout}")
            return page
        raise NotEstablished(f"{url}: too many redirects")


# ------------------------------------------------------------------------------------------------------------------------------- parsing
BLOCK = {"p", "div", "br", "li", "ul", "ol", "tr", "td", "th", "table", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "header", "footer",
         "address", "dt", "dd", "form", "main", "aside", "nav", "blockquote", "span"}
BREAKING = BLOCK - {"span"}


class Parsed(HTMLParser):
    def __init__(self, url):
        super().__init__(convert_charrefs=True)
        self.url, self.lines, self.cur = url, [], []
        self.mailto, self.tel, self.links, self.jsonld = [], [], [], []
        self.optout, self.skip, self.in_ld, self.ld, self.a_href, self.a_text = "", 0, False, [], None, []
        self.address = 0
        self.address_lines = []

    def _flush(self):
        text = " ".join("".join(self.cur).split())
        if text:
            self.lines.append(text)
            if self.address:
                self.address_lines.append(text)
        self.cur = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and (a.get("name") or "").lower() in ("robots", "recordatlas", "recordatlasbot", "googlebot"):
            c = (a.get("content") or "").lower()
            if re.search(r"noindex|noarchive|\bnone\b", c):
                self.optout = c
        if tag == "script":
            if (a.get("type") or "").lower() == "application/ld+json":
                self.in_ld, self.ld = True, []
            self.skip += 1
        elif tag in ("style", "noscript", "template", "svg"):
            self.skip += 1
        if tag in BREAKING:
            self._flush()
        if tag == "address":
            self.address += 1
        if tag == "a" and a.get("href"):
            href = a["href"].strip()
            self.a_href, self.a_text = href, []
            low = href.lower()
            if low.startswith("mailto:"):
                self.mailto.append(urllib.parse.unquote(href[7:].split("?")[0]))
            elif low.startswith("tel:"):
                self.tel.append(urllib.parse.unquote(href[4:]))
        if tag == "br":
            self._flush()

    def handle_endtag(self, tag):
        if tag == "script":
            if self.in_ld:
                self.jsonld.append("".join(self.ld))
                self.in_ld = False
            self.skip = max(0, self.skip - 1)
        elif tag in ("style", "noscript", "template", "svg"):
            self.skip = max(0, self.skip - 1)
        if tag == "a" and self.a_href is not None:
            text = " ".join("".join(self.a_text).split())
            href = self.a_href
            if not href.lower().startswith(("mailto:", "tel:", "javascript:", "#")):
                self.links.append((urllib.parse.urljoin(self.url, href), text))
            self.a_href = None
        if tag in BREAKING:
            self._flush()
        if tag == "address":
            self._flush()
            self.address = max(0, self.address - 1)

    def handle_data(self, data):
        if self.in_ld:
            self.ld.append(data)
        elif not self.skip:
            self.cur.append(data)
            if self.a_href is not None:
                self.a_text.append(data)


def parse(url, text):
    p = Parsed(url)
    p.feed(text)
    p.close()
    p._flush()
    page = Page(url, text)
    page.lines, page.mailto, page.tel, page.links = p.lines, p.mailto, p.tel, p.links
    page.jsonld, page.optout, page.address_lines = p.jsonld, p.optout, p.address_lines
    return page


def registrable(host):
    labels = host.lower().split(":")[0].split(".")
    return ".".join(labels[-3:] if len(labels) >= 3 and labels[-2] in ("co", "com", "org", "gov", "ac") else labels[-2:])


def same_site(a, b):
    return registrable(urllib.parse.urlsplit(a).netloc) == registrable(urllib.parse.urlsplit(b).netloc)


def contact_links(page, limit=2):
    """At most `limit` pages of the same site that the page itself links as its contact / impressum page."""
    scored = {}
    here = urllib.parse.urldefrag(page.url)[0]
    for href, text in page.links:
        href = urllib.parse.urldefrag(href)[0]
        if not href.startswith(("http://", "https://")) or href == here or FILE_EXT.search(href) or not same_site(href, page.url):
            continue
        path = urllib.parse.urlsplit(href).path.lower()
        score = (3 if CONTACT_WORDS.search(path) else 0) + (2 if CONTACT_WORDS.search(text) else 0)
        if score and len(text) < 60 and "?" not in href:
            scored[href] = max(score, scored.get(href, 0))
    return [h for h, _ in sorted(scored.items(), key=lambda kv: (-kv[1], len(kv[0]), kv[0]))[:limit]]


# --------------------------------------------------------------------------------------------------------------------------- extraction
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")


def words_of(*texts):
    return " ".join(t for t in texts if t)


def office_mailbox(address, words, site_url, dead):
    """True where the address is the institution's own role mailbox. Stricter than provider_contact_rules.why_not: a mailbox must ALSO read
    as an office (a role word, an office word, or the institution's own name), not merely fail to read as a person."""
    a = address.strip().strip(".,;:()<>[]\"'").lower()
    if a in dead or not EMAIL.fullmatch(a) or a.rsplit(".", 1)[-1] in IMAGE_TLD:
        return None
    if rules.why_not(a, words):
        return None
    local, host = a.split("@")
    free = bool(rules.FREE_MAIL.fullmatch(host))
    if not free and registrable(host) != registrable(urllib.parse.urlsplit(site_url).netloc):
        return None      # an agency's, a parent body's or a sponsor's mailbox on this page is not this institution's
    folded = rules._fold(local)
    parts = [p for p in re.split(r"[^a-z]+", folded) if p]
    own = {w for w in re.split(r"[^a-z]+", rules._fold(words + " " + urllib.parse.urlsplit(site_url).netloc.replace("www.", ""))) if len(w) >= 3}
    own |= {w for lab in re.split(r"[.]", urllib.parse.urlsplit(site_url).netloc.lower().replace("www.", "")) for w in re.split(r"[^a-z]+", lab) if len(w) >= 2}
    role = any(p.startswith(rules.ROLE_STEMS) for p in parts) or rules.names_institution(local, None)
    named = parts and all(p in own or p in rules.OFFICE_WORDS or p in rules.FILLER or any(p.startswith(s) for s in rules.ROLE_STEMS) for p in parts)
    return a if role or named else None


def jsonld_facts(page):
    """Organisation-like blocks in the page's JSON-LD: telephone, email, postal address, opening hours."""
    out = {"email": [], "tel": [], "post": "", "hours": ""}

    def walk(node):
        if isinstance(node, list):
            for n in node:
                walk(n)
        elif isinstance(node, dict):
            if "@graph" in node:
                walk(node["@graph"])
            t = node.get("@type")
            t = " ".join(t) if isinstance(t, list) else str(t or "")
            if re.search(r"Organization|LocalBusiness|Library|ArchiveOrganization|Museum|GovernmentOffice|Church|CivicStructure|Place", t):
                if node.get("email"):
                    out["email"].append(str(node["email"]).replace("mailto:", ""))
                if node.get("telephone"):
                    out["tel"].append(str(node["telephone"]))
                addr = node.get("address")
                if isinstance(addr, dict) and not out["post"] and addr.get("streetAddress"):
                    town = " ".join(x for x in (str(addr.get("postalCode") or ""), str(addr.get("addressLocality") or "")) if x)
                    out["post"] = f"{addr['streetAddress']}, {town}" if town else ""
                oh = node.get("openingHours")
                if isinstance(oh, list):
                    oh = "; ".join(map(str, oh))
                if oh and not out["hours"]:
                    out["hours"] = str(oh)

    for blob in page.jsonld:
        try:
            walk(json.loads(blob))
        except ValueError:
            continue
    return out


def phone_ok(t):
    t = " ".join(t.replace("\xa0", " ").split())
    digits = sum(c.isdigit() for c in t)
    return t if core.TEL.fullmatch(t) and 8 <= digits <= 15 and t[0] in "+(0" and not re.search(r"\d{4}\s?[-–]\s?\d{4}", t) else None


def is_directory(page):
    """A page that lists several institutions' mailboxes (a union list of archives, a diocese's address book) is not any one of them."""
    own = registrable(urllib.parse.urlsplit(page.url).netloc)
    others = {registrable(a.split("@")[1]) for line in page.lines for a in EMAIL.findall(line)} - {own} - {"hr", "si", "it"}
    return len(others) >= 3


def own_mark(line, page):
    """True where the line itself carries this site's own e-mail or web address: the number or address beside it is the institution's."""
    dom = registrable(urllib.parse.urlsplit(page.url).netloc)
    return bool(re.search(r"@[\w.-]*" + re.escape(dom) + r"|(?<![\w@.-])(?:www\.)?[\w.-]*" + re.escape(dom), line, re.I))


def town_matches(town, place):
    """The town of an address is a word of the institution's name or place (folded, first five letters, so Varaždin = Varaždinu)."""
    stems = {w[:5] for w in re.split(r"[^a-z]+", rules._fold(place)) if len(w) >= 5}
    return any(w[:5] in stems for w in re.split(r"[^a-z]+", rules._fold(town)) if len(w) >= 5)


def find_tel(page):
    directory = is_directory(page)
    cands = []
    for line in page.lines:       # the number as the page words it first; a tel: link (machine form) only if no text gives one
        low = line.lower()
        for m in TEL_LABEL.finditer(line):
            if re.search(r"fax\s*[:.]?\s*$", low[:m.start()]):
                continue
            cands.append(("text", m.group(1), line))
    if not directory:
        for t in page.tel:
            cands.append(("href", t, ""))
    for kind, raw, line in cands:
        if PERSON_LINE.search(line) and not re.search(r"župni ured|zupni ured|uffici|office|ured|urad|segreteria|portineria", line, re.I):
            continue
        if directory and not own_mark(line, page):
            continue
        t = phone_ok(raw.strip(" .,;"))
        if t:
            return t
    return None


def find_post(page, cc, place="", strict=False):
    """The postal address the page gives for THIS institution. A page often carries several (a branch, a parent body, a partner): the first one
    whose line carries the site's own e-mail or web address, or whose town is a word of the institution's name or place, is taken. Failing
    that, a lone address on a page that is not a directory is taken, unless `strict` (a page of a larger body's site): two different ones,
    and none that fits, give nothing."""
    rx = POSTAL.get(cc)
    if not rx:
        return None
    directory = is_directory(page)
    lines = page.address_lines + page.lines
    joined = lines + [f"{a}, {b}" for a, b in zip(page.lines, page.lines[1:]) if len(a) < 70 and len(b) < 70]
    seen = []
    for line in joined:
        if "@" in line and not own_mark(line, page) or "http" in line:
            continue
        m = rx.search(line)
        if not m:
            continue
        street = " ".join(m.group(1).split()).strip(" ,-–")
        town = re.split(r"\s{2,}|\s[|•·]\s|\s[-–]\s|,|\(", m.group(3))[0]
        town = re.sub(r"\s+(Tel|Telefon|Phone|Fax|E-?mail|Mob|OIB|IBAN|T|F)\b.*$", "", town, flags=re.I).strip(" .,;")
        post = f"{street}, {m.group(2)} {town}"
        if not (8 <= len(post) <= 200 and len(street) <= 60):
            continue
        if own_mark(line, page) or town_matches(town, place):
            return post
        if post not in seen:
            seen.append(post)
    return seen[0] if len(seen) == 1 and not directory and not strict else None


STANDING = re.compile(r"\b20[2-3]\d\b|obavje|obavij|obvestil|avviso|comunicazion|blagdan|praznic|prazničn|božić|bozic|badnjak|natale|festiv|dopust|ferie|poletn|tijekom\s", re.I)


DAYS = re.compile(r"ponedjeljak|ponedeljek|utorak|torek|srijeda|sreda|četvrtak|četrtek|petak|petek|subota|sobota|nedjelja|nedelja|zatvoren|zaprto|"
                  r"lunedì|lunedi|martedì|martedi|mercoledì|mercoledi|giovedì|giovedi|venerdì|venerdi|sabato|domenica|chiuso|monday|tuesday|wednesday|thursday|friday|saturday|sunday|closed", re.I)
TIMEY = re.compile(r"\d{1,2}\s?[:.h,]\s?\d{2}|\d{1,2}\s?[-–]\s?\d{1,2}")


def find_hours(page):
    lines = page.lines
    for i, line in enumerate(lines):
        if HOURS_LABEL.search(line) and len(line) < 220 and not STANDING.search(line):
            chunk = [line]
            if not re.search(r"\d{1,2}[:.h]\d{0,2}", line) or line.rstrip().endswith(":"):
                for nxt in lines[i + 1:i + 6]:
                    if len(" ".join(chunk)) + len(nxt) > 280 or len(nxt) > 110 or not (TIMEY.search(nxt) or DAYS.search(nxt)) or HOURS_LABEL.search(nxt) and chunk[-1] != line:
                        break
                    chunk.append(nxt)
            text = " ".join(chunk)
            if STANDING.search(text):
                continue
            if re.search(r"\d{1,2}\s?[:.h]\s?\d{0,2}|\d\s?[-–]\s?\d", text) and len(text) >= 8 and "@" not in text:
                return text[:300].rstrip(" :;,")
    return None


def extract(page, cc, institution_words, dead=frozenset(), place="", strict=False):
    """What one page says about its own institution: {email, tel, post, hours} (only keys it establishes)."""
    ld = jsonld_facts(page)
    emails = []
    for raw in list(page.mailto) + ld["email"]:
        for a in re.split(r"[,;\s]+", raw):
            ok = office_mailbox(a, institution_words, page.url, dead) if a else None
            if ok and ok not in emails:
                emails.append(ok)
    for line in page.lines:
        for a in EMAIL.findall(line):
            ok = office_mailbox(a, institution_words, page.url, dead)
            if ok and ok not in emails:
                emails.append(ok)
    out = {}
    if emails:
        out["email"] = sorted(emails, key=lambda a: (len(a), a))[:2]
    tel = find_tel(page) or next((t for t in map(phone_ok, ld["tel"]) if t), None)
    if tel:
        out["tel"] = [tel]
    post = find_post(page, cc, place, strict) or (core.clean_post(ld["post"]) or None)
    if post:
        out["post"] = post
    hours = find_hours(page) or (ld["hours"] if len(ld["hours"]) >= 4 else None)
    if hours:
        out["hours"] = hours
    return out


# --------------------------------------------------------------------------------------------------------------------------- the harvest
def load(rel, default=None):
    path = os.path.join(core.ROOT, rel)
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def held_ids(extra_stored=None):
    """Provider and Wikidata ids for which the contacts layer holds something to write to or ring (not counting this source)."""
    sys.path.insert(0, os.path.join(core.ROOT, "scripts"))
    from contacts import build
    _, rows = build.all_rows()
    held = set()
    for source, row in rows:
        if source != SOURCE and any(k in row for k in core.REACH):
            held.update(row.get("ids", []))
    return held


def candidates(providers, ccs, held):
    """[(provider, cc)] to read, and [(provider, why)] that are skipped."""
    todo, skipped = [], []
    for p in providers:
        if p.get("kind") not in KINDS or not p.get("url"):
            continue
        cc = next((c for c in ccs if c in (p.get("countries") or [])), None)
        if not cc:
            continue
        ids = {f"provider:{p['id']}"} | ({f"wd:{p['wikidata']}"} if p.get("wikidata") else set())
        if ids & held:
            continue
        host = urllib.parse.urlsplit(p["url"]).netloc.lower()
        why = NOT_ITS_OWN_SITE.get(p["id"]) or NOT_ITS_OWN_HOSTS.get(host)
        if why:
            skipped.append((p, why))
        else:
            todo.append((p, cc))
    return todo, skipped


def read_provider(reader, p, cc, dead):
    """-> (status, detail, pages) where pages is [(url, facts)] for each page that said something."""
    words = words_of(p["name"], urllib.parse.urlsplit(p["url"]).netloc.replace("www.", ""))
    own_url = p["url"]
    home = origin_of(own_url) + "/"
    queue = [own_url] if p["id"] in PAGE_ONLY else [home] + ([own_url] if urllib.parse.urldefrag(own_url)[0] not in (home, home.rstrip("/")) else [])
    seen, read, notes, facts_by_page = set(), [], [], []
    contact_pages = []
    declined = None
    while queue:
        url = queue.pop(0)
        key = urllib.parse.urldefrag(url)[0].rstrip("/")
        if key in seen:
            continue
        seen.add(key)
        try:
            page = reader.get(url)
        except Declined as e:
            declined = str(e)
            notes.append(f"declined: {e}")
            break
        except OptedOut as e:
            notes.append(f"opted out: {e}")
            continue
        except NotEstablished as e:
            notes.append(f"not established: {e}")
            continue
        read.append(page.url)
        facts = extract(page, cc, words, dead, words_of(p["name"], (p.get("at") or {}).get("place")), strict=p["id"] in PAGE_ONLY)
        if facts:
            facts_by_page.append((page.url, facts))
        if p["id"] not in PAGE_ONLY and len(read) == 1:
            contact_pages = [c for c in contact_links(page, 2) if urllib.parse.urldefrag(c)[0].rstrip("/") not in seen]
            queue.extend(contact_pages)
    status = "read" if facts_by_page else ("declined" if declined else "not established")
    return status, "; ".join(notes) or ("read " + ", ".join(read) if read else ""), facts_by_page, read


def rows_for(p, cc, facts_by_page, harvested):
    """One row per page that gave something; the first row carries the provider's id, later ones a suffix. Position is the provider's own."""
    at = p.get("at") or {}
    ids = [f"provider:{p['id']}"] + ([f"wd:{p['wikidata']}"] if p.get("wikidata") else [])
    reach_have = set()
    out = []
    for url, facts in facts_by_page:
        # a value another page already gave is not repeated; the first page that gave it keeps it
        new = {k: v for k, v in facts.items() if not (k in reach_have and k != "hours") and not (k == "hours" and "hours" in reach_have)}
        if not new:
            continue
        reach_have |= set(new)
        raw = {"id": f"site:{p['id']}" + (f"#{len(out) + 1}" if out else ""), "kind": KINDS[p["kind"]], "name": p["name"], "cc": cc, "ids": ids,
               "email": new.get("email", []), "tel": new.get("tel", []), "post": new.get("post"), "hours": new.get("hours"),
               "web": [origin_of(url) + "/"], "url": url}
        if at.get("lat") is not None:
            raw["y"], raw["x"] = at["lat"], at["lon"]
        out.append(raw)
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="Read institutions' own contact pages (robots.txt obeyed).")
    ap.add_argument("countries", nargs="+")
    ap.add_argument("--dry-run", action="store_true", help="list who would be read; no network")
    ap.add_argument("--limit", type=int, help="read at most this many providers (for a trial)")
    ap.add_argument("--only", help="comma-separated provider ids")
    args = ap.parse_args(argv)
    ccs = [c.upper() for c in args.countries]
    providers = load("data/providers.json")["providers"]
    todo, skipped = candidates(providers, ccs, held_ids())
    if args.only:
        keep = set(args.only.split(","))
        todo = [t for t in todo if t[0]["id"] in keep]
    if args.limit:
        todo = todo[:args.limit]
    print(f"{len(todo)} to read; {len(skipped)} skipped as not the institution's own site")
    if args.dry_run:
        for p, cc in todo:
            print(cc, p["id"], p["url"], "(page only)" if p["id"] in PAGE_ONLY else "")
        return
    emails = load("data/provider-emails.json").get("emails", [])
    dead = frozenset(e["email"].lower() for e in emails if e.get("state") == "dead")
    reader = Reader(Fetcher())
    harvested = time.strftime("%Y-%m-%d")
    log, by_cc, unplaced = [], {}, []
    for p, cc in todo:
        status, detail, facts_by_page, read = read_provider(reader, p, cc, dead)
        entry = {"id": p["id"], "cc": cc, "status": status, "detail": detail, "pages": read}
        stored = []
        for raw in rows_for(p, cc, facts_by_page, harvested):
            row = core.make_row(raw)
            if not row:
                continue
            if "y" not in row:
                unplaced.append({"provider": p["id"], "cc": cc, "row": {k: v for k, v in row.items() if k not in ("y", "x")}})
                entry["status"] = "read, no position held"
            else:
                by_cc.setdefault(cc, []).append(row)
                stored.append(row["id"])
        entry["rows"] = stored
        log.append(entry)
        print(f"  {cc} {p['id']}: {entry['status']}" + (f" ({detail[:100]})" if status != "read" else ""))
    for cc in ccs:
        if by_cc.get(cc):
            path = core.write_source(SOURCE, cc, by_cc[cc], harvested)
            print(cc, core.read_file(path)["counts"])
    folder = os.path.join(core.STORE, SOURCE)
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "_run.json"), "w", encoding="utf-8") as fh:
        json.dump({"harvested": harvested, "userAgent": UA, "requests": reader.fetcher.requests, "skippedNotOwnSite": {p["id"]: w for p, w in skipped},
                   "providers": log, "unplaced": unplaced}, fh, ensure_ascii=False, indent=1, sort_keys=True)
        fh.write("\n")


if __name__ == "__main__":
    main()
