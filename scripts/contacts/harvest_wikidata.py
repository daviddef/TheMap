#!/usr/bin/env python3
"""Contacts from Wikidata for EVERY institution it holds, not only the ones the Atlas lists as providers: archives, libraries, museums,
burial grounds, places of worship and parishes, town halls and register offices, universities, dioceses. Into data/contacts/wikidata/<CC>.json.gz,
one file per country.

LICENCE. CC0 1.0 (https://www.wikidata.org/wiki/Wikidata:Licensing): no attribution is required, the Atlas gives it anyway. Rows here are in
the `open` group. Wikidata is edited by anybody, so every address passes scripts/provider_contact_rules.py (role mailboxes only) inside
core.make_row(), and nothing is joined to anything else on a name: the join key is the Q-id (`wd:Q...`), which OpenStreetMap rows and the
Atlas's providers carry as well.

HOW IT ASKS. The Wikidata Query Service (https://query.wikidata.org/sparql) times a query out at 60 seconds, and «every church in Germany» is
more than that. A query that starts from a country does not finish; one that starts from a PROPERTY does. So:

  Stage A. For each institution class and each of e-mail P968, telephone P1329, website P856, street address P6375 and operator P137:
           every item of that class (its subclasses too, P279*) that has the property AND a coordinate P625 (a row without a position
           cannot be put on a map or into a square, so it is not stored), with its country (P17, ISO code from P297).
           One query at a time, 5 s apart, POSTed. If a query times out it is split by country, and the halves again.
  Keep.    What is kept is set out under VOLUME below.
  Stage B. For the items kept: the labels in English and the language of the country, and the operator's label, 400 items to a query;
           for an item with no P17, the country of its P131 place, 150 to a query.
  Then     make_row() for each item, grouped by country, written only if every query succeeded (a partial harvest writes nothing).

An item holding none of the five properties is never asked for. Absence is not evidence: an item missing here is «no contact held», not
«none exists». Opening hours (P8626) have no place in a contact row and are not taken.

    python3 scripts/contacts/harvest_wikidata.py --work DIR             # the whole harvest; DIR keeps every answer, so a stopped run resumes
    python3 scripts/contacts/harvest_wikidata.py --work DIR --only museum,library   # stage A for some kinds (and so only those kinds' rows)
    python3 scripts/contacts/harvest_wikidata.py --from-work DIR        # build from the saved answers; no network
"""
import argparse
import gzip
import hashlib
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402
import provider_contact_rules as rules  # noqa: E402

ENDPOINT = "https://query.wikidata.org/sparql"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
PAUSE = 5            # seconds between queries
CHUNK = 400          # items to a stage B query
CHUNK_COUNTRY = 150  # items to a country-of-place query

# kind -> the classes whose items, and whose subclasses' items, are of that kind. Checked against Wikidata on 11 December 2026:
# Q1370598 «structure of worship» holds church building, cathedral, chapel, convent, synagogue, mosque ... (1,297 classes);
# Q25550691 «city hall» holds municipal office, Rathaus, mairie, ratusz ... (43); Q3146899 holds Catholic archdioceses and eparchies (42).
CLASSES = {
    "archive": ["Q166118"],                                     # archives
    "library": ["Q7075"],                                       # library
    "museum": ["Q33506"],                                       # museum
    "cemetery": ["Q39614"],                                     # cemetery (Jewish, military and parish burial grounds are subclasses)
    "church": ["Q1370598", "Q102496"],                          # structure of worship; parish
    "town-hall": ["Q25550691", "Q745221", "Q1500368", "Q15284"],   # city hall; register office; municipal office; municipality (see ONLY_REACH)
    "university": ["Q3918"],                                    # university
    "diocese": ["Q3146899", "Q2072238", "Q285181", "Q60176300", "Q105389481"],   # diocese of the Catholic Church; archdiocese; eparchy; Orthodox eparchy; Greek-Catholic diocese
}
# When an item is of several kinds, the first listed here is the one it is stored as.
PRIORITY = ["archive", "library", "cemetery", "diocese", "university", "church", "town-hall", "museum"]
PROPS = {"email": "P968", "tel": "P1329", "web": "P856", "post": "P6375", "operator": "P137"}
# Q15284 «municipality» is the body that keeps the register, not a building: its e-mail, telephone or address is the town hall's, but its
# website is the whole municipality's and its operator is nobody's, so only those three are taken. (47,251 of them hold an e-mail.)
ONLY_REACH = {"Q15284": ("email", "tel", "post")}

# VOLUME. Everything Wikidata holds with a coordinate and one of the five properties is 412,550 items, about 40 MB gzipped (the stored
# limit is about 20). What is kept:
#   every item with an e-mail or a telephone, whatever it is and wherever it is;
#   every archive, library, university, diocese and town hall with any of the five (their website and address are the way to reach them);
#   every burial ground whose operator Wikidata names (the cemetery manager, the answer to «who looks after this ground»);
# and, of places of worship, burial grounds and museums that have NO e-mail or number, only those with a website AND in the countries
# the Atlas's family stories are in. A place of worship or ground with only a street address is left out everywhere: the address says where
# the building stands (73,684 churches, mostly German Denkmal lists), not where a letter reaches somebody. All of it is counted.
CONDITIONAL = ("church", "museum", "cemetery")
STORY_COUNTRIES = frozenset("HR IT SI AT HU CZ SK PL DE GB IE US AU ZA UY AR BR".split())

QUERY_A = """SELECT ?item ?v ?c ?cc WHERE {
  ?item wdt:P625 ?c .
  ?item wdt:%(prop)s ?v .
  ?item wdt:P31/wdt:P279* wd:%(cls)s .
  OPTIONAL { ?item wdt:P17 ?k . ?k wdt:P297 ?cc }
}"""
QUERY_A_COUNTRIES = """SELECT ?item ?v ?c ?cc WHERE {
  VALUES ?k { %(countries)s }
  ?item wdt:P17 ?k .
  ?k wdt:P297 ?cc .
  ?item wdt:%(prop)s ?v .
  ?item wdt:P625 ?c .
  ?item wdt:P31/wdt:P279* wd:%(cls)s .
}"""
QUERY_COUNTRIES = """SELECT ?k ?cc WHERE { ?k wdt:P297 ?cc }"""
# For an item with no P17 of its own (stage A asked for it): the country of the place it is in, then of that place's region.
QUERY_COUNTRY = """SELECT ?item ?p ?v ?l WHERE {
  VALUES ?item { %(items)s }
  {
    BIND("country-of-place" AS ?p) ?item wdt:P131/wdt:P17 ?k . ?k wdt:P297 ?v .
  } UNION {
    BIND("country-of-region" AS ?p) ?item wdt:P131/wdt:P131/wdt:P17 ?k . ?k wdt:P297 ?v .
  }
}"""
# Stage B: the labels, told apart from the operator's by ?p. Only the languages below; an operator only if it is not a person.
QUERY_B = """SELECT ?item ?p ?v ?l WHERE {
  VALUES ?item { %(items)s }
  {
    BIND("label" AS ?p) ?item rdfs:label ?v . BIND(LANG(?v) AS ?l) FILTER(?l IN (%(langs)s))
  } UNION {
    BIND("operator-label" AS ?p) ?item wdt:P137 ?o . FILTER NOT EXISTS { ?o wdt:P31 wd:Q5 }
    ?o rdfs:label ?v . BIND(LANG(?v) AS ?l) FILTER(?l IN (%(langs)s))
  }
}"""

# The language an institution is named in locally, by country; English is always tried after. Not every country is here: where one is
# missing the English label (or any listed language) is used. Order is preference.
LOCAL = {
    "AL": ["sq"], "AR": ["es"], "AT": ["de"], "AU": ["en"], "BA": ["bs", "hr", "sr"], "BE": ["nl", "fr", "de"], "BG": ["bg"], "BR": ["pt"],
    "BY": ["be", "ru"], "CA": ["fr"], "CH": ["de", "fr", "it"], "CL": ["es"], "CO": ["es"], "CY": ["el", "tr"], "CZ": ["cs"], "DE": ["de"],
    "DK": ["da"], "EE": ["et"], "ES": ["es", "ca", "gl", "eu"], "FI": ["fi", "sv"], "FR": ["fr"], "GB": ["en", "cy", "gd"], "GR": ["el"],
    "HR": ["hr"], "HU": ["hu"], "IE": ["en", "ga"], "IL": ["he"], "IS": ["is"], "IT": ["it"], "LI": ["de"], "LT": ["lt"], "LU": ["fr", "de", "lb"],
    "LV": ["lv"], "MD": ["ro"], "ME": ["sr", "hr"], "MK": ["mk"], "MT": ["mt"], "MX": ["es"], "NL": ["nl"], "NO": ["nb", "nn", "no"],
    "NZ": ["en"], "PE": ["es"], "PL": ["pl"], "PT": ["pt"], "RO": ["ro"], "RS": ["sr", "hr"], "RU": ["ru"], "SE": ["sv"], "SI": ["sl"], "SK": ["sk"],
    "SM": ["it"], "TR": ["tr"], "UA": ["uk"], "US": ["en"], "UY": ["es"], "VA": ["it", "la"], "VE": ["es"], "XK": ["sq", "sr"], "ZA": ["af", "en"],
}
LANGS = sorted({"en", "mul"} | {lang for v in LOCAL.values() for lang in v})
OWN_ID = re.compile(r"Q[0-9]+")


# ---------------------------------------------------------------------------------------------------------------- asking

class Declined(Exception):
    """Wikidata said no in a way that is not a time-out (rate limit that persisted, a block): stop, do not work round it."""


class TooLong(Exception):
    """The query ran out of its 60 seconds."""


def ask(query, timeout=100):
    """One query, one answer: the `bindings`. Retries a 429 or a 5xx that is not a time-out, backing off, and honours Retry-After."""
    body = urllib.parse.urlencode({"query": query, "format": "json"}).encode()     # POST: a list of 800 items is longer than a URL may be
    for attempt in range(5):
        req = urllib.request.Request(ENDPOINT, data=body, headers={"User-Agent": UA, "Accept": "application/sparql-results+json",
                                                                   "Accept-Encoding": "gzip"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as fh:
                answer = fh.read()
                if fh.headers.get("Content-Encoding") == "gzip":
                    answer = gzip.decompress(answer)
            return json.loads(answer)["results"]["bindings"]
        except urllib.error.HTTPError as e:
            text = e.read(4000).decode("utf-8", "replace")
            if e.code in (500, 504) and ("TimeoutException" in text or "timeout" in text.lower()) or e.code == 504:
                raise TooLong(text[:120])
            if e.code in (429, 503) or e.code >= 500:
                wait = int(e.headers.get("Retry-After") or 0) or 30 * (attempt + 1)
                print(f"  HTTP {e.code}; waiting {wait} s", flush=True)
                time.sleep(wait)
                continue
            raise Declined(f"HTTP {e.code}: {text[:200]}")
        except (urllib.error.URLError, TimeoutError, ConnectionError, http.client.HTTPException) as e:
            print(f"  {e}; waiting", flush=True)
            time.sleep(30 * (attempt + 1))
    raise Declined("Wikidata did not answer after five tries")


class Asker:
    """Asks, spaces the queries, and keeps each answer in `work` so that a stopped harvest does not start again."""

    def __init__(self, work):
        self.work, self.last = work, 0
        if work:
            os.makedirs(work, exist_ok=True)

    def __call__(self, query):
        path = os.path.join(self.work, hashlib.sha1(query.encode()).hexdigest()[:20] + ".json.gz") if self.work else None
        if path and os.path.exists(path):
            with gzip.open(path, "rt", encoding="utf-8") as fh:
                return json.load(fh)
        wait = PAUSE - (time.time() - self.last)
        if wait > 0:
            time.sleep(wait)
        try:
            got = ask(query)
        finally:
            self.last = time.time()
        if path:
            with gzip.open(path + ".part", "wt", encoding="utf-8") as fh:
                json.dump(got, fh)
            os.replace(path + ".part", path)
        return got


def ask_property(asker, prop, cls, countries, log=print):
    """Stage A for one class and one property. A query that times out is asked again for half the countries, down to one."""
    try:
        return asker(QUERY_A % {"prop": prop, "cls": cls})
    except TooLong:
        log(f"    {cls} {prop}: too long as one query; by country")
    out, batches = [], [countries]
    while batches:
        batch = batches.pop(0)
        try:
            out += asker(QUERY_A_COUNTRIES % {"prop": prop, "cls": cls, "countries": " ".join("wd:" + k for k in batch)})
        except TooLong:
            if len(batch) == 1:
                raise Declined(f"{cls} {prop} in {batch[0]} is too long even alone; it needs splitting by region (P131)")
            half = len(batch) // 2
            batches = [batch[:half], batch[half:]] + batches
    return out


# ------------------------------------------------------------------------------------------------------------ the answers

def qid(uri):
    return uri.rsplit("/", 1)[-1]


def parse_coord(wkt):
    """«Point(17.2 45.1)» -> (lat, lon)."""
    m = re.match(r"Point\(\s*(-?[0-9.]+(?:e-?[0-9]+)?)\s+(-?[0-9.]+(?:e-?[0-9]+)?)\s*\)", wkt or "")
    if not m:
        return None
    lon, lat = float(m.group(1)), float(m.group(2))
    return (lat, lon) if -90 <= lat <= 90 and -180 <= lon <= 180 else None


def collect_a(answers):
    """answers: [(kind, prop_name, bindings)] -> {Q: {kinds: set, at: (lat, lon), cc: set, email: set, tel: set, web: set, post: {lang: set}, operator: set(Q)}}.
    A binding whose coordinate cannot be read (another body than Earth, say) is skipped."""
    items = {}
    for kind, prop, bindings in answers:
        for b in bindings:
            q, at, v = qid(b["item"]["value"]), parse_coord(b.get("c", {}).get("value")), b["v"]["value"]
            if not at or not OWN_ID.fullmatch(q):
                continue
            it = items.setdefault(q, {"kinds": set(), "at": at, "cc": set(), "email": set(), "tel": set(), "web": set(), "post": {}, "operator": set()})
            if b.get("cc"):
                it["cc"].add(b["cc"]["value"])
            it["kinds"].add(kind)
            it["at"] = min(it["at"], at)      # a second coordinate: the same one on every run
            if prop == "post":
                it["post"].setdefault(b["v"].get("xml:lang", ""), set()).add(v)
            elif prop == "operator":
                if OWN_ID.fullmatch(qid(v)):
                    it["operator"].add(qid(v))
            else:
                it[prop].add(v)
    return items


def collect_b(bindings_list):
    """Stage B's lines -> {Q: {place: {code}, region: {code}, label: {lang: {text}}, operator-label: {lang: {text}}}}} (`country` is stage A's)."""
    info = {}
    for bindings in bindings_list:
        for b in bindings:
            q = qid(b["item"]["value"])
            g = info.setdefault(q, {"place": set(), "region": set(), "label": {}, "operator-label": {}})
            p, v = b["p"]["value"], b["v"]["value"]
            if p == "country-of-place":
                g["place"].add(v)
            elif p == "country-of-region":
                g["region"].add(v)
            elif p in ("label", "operator-label"):
                g[p].setdefault(b["l"]["value"], set()).add(v)
    return info


def country_of(g):
    """The country code. P17 where the item has one; otherwise that of its place, then of that place's region. Two countries (a disputed
    border) are not guessed between: the first in alphabetical order, so that two runs agree."""
    for key in ("country", "place", "region"):
        if g[key]:
            return sorted(g[key])[0]
    return None


def pick_label(labels, cc):
    for lang in LOCAL.get(cc, []) + ["en", "mul"] + sorted(labels):
        if labels.get(lang):
            return sorted(labels[lang])[0]
    return ""


def tidy(v):
    return " ".join(v.replace("\n", ", ").replace(" | ", ", ").split())


def pick_post(posts, cc):
    """Local language first (an envelope is read where it is going), then English, then whatever there is; the fullest of that language's."""
    cands = {lang: {t for t in map(tidy, vs) if len(t) >= 8} for lang, vs in posts.items()}
    for lang in LOCAL.get(cc, []) + ["en", ""] + sorted(cands):
        if cands.get(lang):
            return min(cands[lang], key=lambda v: (-sum(c.isalnum() for c in v), -v.count(" "), v))
    return ""


# Internet providers whose customers include small municipalities, parishes and ordinary people. provider_contact_rules.FREE_MAIL does not
# know them; here an address at one is kept only where the mailbox names the institution (rules.names_institution), as with Gmail.
ISP_MAIL = frozenset("""tin.it alice.it tiscalinet.it fastwebnet.it email.it katamail.com inwind.it iol.it supereva.it sfr.fr neuf.fr nordnet.fr
bbox.fr numericable.fr volny.cz tiscali.cz iol.cz worldonline.cz quick.cz cmail.cz email.cz c-box.cz cbox.cz post.cz atlas.cz stonline.sk zoznam.sk
post.sk pobox.sk bol.com.br uol.com.br terra.com.br ig.com.br ozone.net bluewin.ch sunrise.ch hispavista.com terra.es telefonica.net ya.com ono.com
sapo.pt clix.pt netcabo.pt btinternet.com sky.com talktalk.net ntlworld.com blueyonder.co.uk virginmedia.com comcast.net att.net verizon.net
sbcglobal.net bellsouth.net cox.net aon.at chello.at utanet.at arcor.de freenet.de online.de planet.nl ziggo.nl kpnmail.nl xs4all.nl telenet.be
skynet.be scarlet.be tele2.se telia.com""".split())
COMMON_AT = 3        # a one-word mailbox that is nobody's office is kept only if that word is the mailbox of this many different hosts


def addresses(values):
    """Every address in Wikidata's values (one value may hold two, and may start «mailto:»), once each, in a fixed order."""
    return sorted({a for v in values for a in rules.ADDRESS.findall(v.replace("mailto:", ""))})


def words_of(text):
    return {w for w in re.split(r"[^a-z]+", rules._fold(text)) if len(w) >= 3}


def one_word(local):
    """The mailbox name folded to letters, where it is a single word («starosta», «mmunoz»); else None."""
    t = rules._fold(local)
    return t if re.fullmatch(r"[a-z]+", t) else None


def common_words(items):
    """Single-word mailboxes (those that are not plainly an office, a role or a word of the institution) that more than COMMON_AT-1 different
    hosts use: «starosta», «accueil», «podatelna» recur across a country; «lougonzalez» or «djsmith» belong to one person at one host."""
    seen = {}
    for it in items.values():
        for a in addresses(it["email"]):
            local, host = a.lower().rsplit("@", 1)
            t = one_word(local)
            if t:
                seen.setdefault(t, set()).add(host)
    return {t for t, hosts in seen.items() if len(hosts) >= COMMON_AT}


def reads_as_person(address, words, common):
    """Rule 2 of the corpus brief: nothing about a person. The shared rules (scripts/provider_contact_rules.py) refuse «first.last@» and a free-mail
    box that does not name the institution; this adds Internet-provider hosts, and the one-word mailbox that is neither an office nor a word
    of the institution's name or host nor one that many hosts use (an initial and a surname: «mmunoz@», «djsmith@»)."""
    local, host = address.lower().rsplit("@", 1)
    if any(host == d or host.endswith("." + d) for d in ISP_MAIL) and not rules.names_institution(local, words):
        return True
    t = one_word(local)
    if t and len(t) > 3:
        named = words_of(words) | words_of(host)
        known = (t.startswith(rules.ROLE_STEMS) or any(w in t for w in rules.OFFICE_WORDS if len(w) >= 4)
                 or any(w in t for w in named if len(w) >= 4) or any(host_part and host_part in t for host_part in re.split(r"[^a-z]+", rules._fold(host)) if len(host_part) >= 4)
                 or t in common)
        return not known
    return False


def rows_from(items, info):
    """The rows, by country code, from stage A (`items`) and stage B (`info`), and a count of what could not be stored. An item with no
    country is not stored (it cannot be filed); one whose every value was refused by core.make_row() leaves nothing. The operator is named
    only for an item with exactly one: with two, which runs the place is not for this script to choose."""
    rows, dropped = {}, {"no-country": 0, "no-row": 0}
    common = common_words(items)
    for q in sorted(items):
        it = items[q]
        g = info.get(q) or {"place": set(), "region": set(), "label": {}, "operator-label": {}}
        cc = country_of({"country": it["cc"], "place": g["place"], "region": g["region"]})
        if not cc:
            dropped["no-country"] += 1
            continue
        kind = kind_of_item(it)
        operator = pick_label(g["operator-label"], cc)[:160].strip() if len(it["operator"]) == 1 else ""   # cut as make_row() cuts, so a second pass changes nothing
        name = pick_label(g["label"], cc)[:160].strip()
        emails = [e for e in addresses(it["email"]) if not reads_as_person(e, f"{name} {operator}", common)]
        row = core.make_row({
            "id": f"wd:{q}", "kind": kind, "name": name, "y": it["at"][0], "x": it["at"][1], "cc": cc, "ids": [f"wd:{q}"],
            "email": emails, "tel": sorted(it["tel"]), "web": sorted(it["web"]), "post": pick_post(it["post"], cc),
            "operator": operator, "url": f"https://www.wikidata.org/wiki/{q}"})
        if row:
            rows.setdefault(cc, []).append(row)
        else:
            dropped["no-row"] += 1
    return rows, dropped


def kind_of_item(it):
    return next(k for k in PRIORITY if k in it["kinds"])


def conditional(it):
    """True where the item is kept only if it is in a country the Atlas has family stories in (see VOLUME above)."""
    kind = kind_of_item(it)
    return kind in CONDITIONAL and not (it["email"] or it["tel"]) and not (kind == "cemetery" and it["operator"])


def keep(items):
    """(the items to keep, how many conditional ones were left out). A conditional item is kept only if it has a website and Wikidata says
    (P17) that it is in a story country; one with no P17 is not guessed at."""
    kept = {q: it for q, it in items.items() if not conditional(it) or (it["web"] and it["cc"] & STORY_COUNTRIES)}
    return kept, len(items) - len(kept)


# --------------------------------------------------------------------------------------------------------------- the run

def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest contacts from Wikidata, every institution class, a country per file.")
    ap.add_argument("--work", help="folder that keeps each answer, so a stopped harvest resumes")
    ap.add_argument("--from-work", help="build from the answers in this folder; asks nothing")
    ap.add_argument("--only", help="comma-separated kinds (default: all)")
    ap.add_argument("--dry", action="store_true", help="do everything but write the files")
    args = ap.parse_args(argv)
    kinds = [k for k in PRIORITY if not args.only or k in args.only.split(",")]
    asker = Asker(args.from_work or args.work)
    if args.from_work:
        def asker_offline(query):
            path = os.path.join(args.from_work, hashlib.sha1(query.encode()).hexdigest()[:20] + ".json.gz")
            if not os.path.exists(path):
                raise SystemExit("missing saved answer for: " + query[:100].replace("\n", " "))
            with gzip.open(path, "rt", encoding="utf-8") as fh:
                return json.load(fh)
        asker = asker_offline
    try:
        countries = sorted(qid(b["k"]["value"]) for b in asker(QUERY_COUNTRIES))
        answers = []
        for kind in kinds:
            for cls in CLASSES[kind]:
                for prop, pid in PROPS.items():
                    if prop not in ONLY_REACH.get(cls, PROPS):
                        continue
                    got = ask_property(asker, pid, cls, countries)
                    print(f"  {kind:10} {cls:11} {prop:9} {len(got):>7,}", flush=True)
                    answers.append((kind, prop, got))
        items = collect_a(answers)
        print(f"stage A: {len(items):,} items with a coordinate and something to say", flush=True)
        items, left_out = keep(items)
        print(f"kept {len(items):,}; left out {left_out:,} places of worship, burial grounds and museums with no way to write or ring, "
              f"unless they have a website and are in a story country", flush=True)
        order = sorted(items)
        lost = [q for q in order if not items[q]["cc"]]      # no P17: the country of the place it is in, if Wikidata says
        parts = [asker(QUERY_COUNTRY % {"items": " ".join("wd:" + q for q in lost[i:i + CHUNK_COUNTRY])}) for i in range(0, len(lost), CHUNK_COUNTRY)]
        print(f"  {len(lost):,} items have no country of their own; asked by place", flush=True)
        langs = ", ".join(f'"{x}"' for x in LANGS)
        for i in range(0, len(order), CHUNK):
            parts.append(asker(QUERY_B % {"items": " ".join("wd:" + q for q in order[i:i + CHUNK]), "langs": langs}))
            if (i // CHUNK) % 25 == 0:
                print(f"  stage B: {min(i + CHUNK, len(order)):,} of {len(order):,}", flush=True)
    except (Declined, TooLong) as e:
        sys.exit(f"not harvested, nothing written: {e}")
    info = collect_b(parts)
    rows, dropped = rows_from(items, info)
    total = sum(len(v) for v in rows.values())
    if not total:
        sys.exit("the answers held no rows, so nothing is written")
    print(f"{total:,} rows in {len(rows)} countries; not stored: {dropped}")
    if args.dry:
        return
    today = time.strftime("%Y-%m-%d")
    folder = os.path.join(core.STORE, "wikidata")
    for cc, rs in sorted(rows.items()):
        core.write_source("wikidata", cc, rs, today)
    if not args.only:
        for f in os.listdir(folder):
            if f.endswith(".json.gz") and f[:-8] not in rows:
                os.remove(os.path.join(folder, f))    # a country that no longer has a row


if __name__ == "__main__":
    main()
