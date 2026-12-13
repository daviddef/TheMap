#!/usr/bin/env python3
"""Dated place names from Wikidata (CC0), for the places the Atlas already holds, written through scripts/place_names.py.

WHY. A register is indexed under the name of the place in the year of the record (Salisbury before 1982, Fiume before
1945). Wikidata records many such names as «official name» (P1448), «name» (P2561) or «native label» (P1705) statements
carrying a start time (P580) and/or an end time (P582). Those are dated claims with a page that dates them: the Wikidata
item itself. Licence: Wikidata's structured data is CC0 (https://www.wikidata.org/wiki/Wikidata:Licensing), read 2026-12-11.

HOW (three steps, each cached on disk so a re-run asks Wikidata nothing it already asked).
  1. LABEL JOIN. For every place in data/places.json, ask Wikidata (one query at a time, 5 s apart) which items carry its
     name as a label or alias in English, «mul» or the country's own language(s). A candidate is kept only when ALL of:
       - Wikidata's country (P17, as an ISO code) is the place's country,
       - Wikidata's coordinate is within 5 km of ours and its «instance of» (P31) is a human settlement (Q486972) or an
         administrative territorial entity (Q56061); a LEVEL place (region, county, parish...), whose point is only the
         centre of its towns, must instead be an instance of the class of its own level (first-level division, county,
         province, civil parish...) within 40 km. All classes are subclass-closed.
     Two or more candidates that pass = ambiguous and left alone. A name is never enough on its own: this is the same
     three-witness rule as scripts/harvest-place-ids.py, and a join by stored id is used first when data/place-ids.json
     already carries one for the place (the id must still pass the country and type tests).
  2. STATEMENTS. For the joined items, the dated name statements. A deprecated-rank statement is dropped. A date with a
     precision coarser than a year (a decade, a century) is not a year and is dropped; the other bound, if exact, stays.
  3. WRITE. Each remaining name goes through the catalogue's own validation and its own writer
     (place_names._add), one call per name, so anything the tool refuses is refused here and counted, never forced.
     A name already held with an overlapping period is not added twice. Short names (P1813) are not place names and are
     not read. Names with neither a start nor an end are not dated and are not written (they belong in a place's `names`).

    python3 scripts/harvest-place-names-wikidata.py harvest [--countries HR SI ...] [--cache DIR]
    python3 scripts/harvest-place-names-wikidata.py apply   [--countries ...] [--cache DIR] [--dry-run]
    python3 scripts/harvest-place-names-wikidata.py report  [--cache DIR]

`harvest` talks to Wikidata and writes only the cache. `apply` reads only the cache and writes data/place-names.json
(local; `publish` is the coordinator's). Standard library only.
"""
import argparse, collections, datetime, hashlib, importlib.util, json, math, os, re, sys, time, unicodedata
import urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
WDQS = "https://query.wikidata.org/sparql"
SLEEP = 5.0                 # seconds between live requests (the brief says at least 2; the task says at least 5)
BATCH_LABELS = 150          # label literals per query
BATCH_ITEMS = 250           # items per statement query
SETTLEMENT_KM, LEVEL_KM = 5.0, 40.0
PROPS = {"P1448": "official name", "P2561": "name", "P1705": "native label"}   # P1813 short name: not a place name

# The languages a clerk of that country wrote in, for the label join and for telling a native form from an exonym.
LANGS = {
    "HR": ["hr"], "SI": ["sl"], "AT": ["de"], "HU": ["hu"], "CZ": ["cs"], "SK": ["sk"], "PL": ["pl"], "RS": ["sr", "sr-latn"],
    "BA": ["bs", "hr", "sr"], "ME": ["sr", "sr-latn", "cnr"], "MK": ["mk"], "RO": ["ro"], "UA": ["uk"], "IT": ["it"],
    "DE": ["de"], "CH": ["de", "fr", "it", "rm"], "GB": ["en", "cy", "gd", "kw"], "IE": ["en", "ga"], "FR": ["fr", "br", "oc"], "LT": ["lt"],
    "LV": ["lv"], "EE": ["et"], "ZA": ["en", "af", "zu", "xh"], "ZW": ["en", "sn", "nd"], "UY": ["es"], "AR": ["es"], "BR": ["pt"],
    "TR": ["tr"], "GR": ["el"], "BG": ["bg"], "ES": ["es", "ca", "gl", "eu"], "PT": ["pt"], "NL": ["nl", "fy"], "BE": ["nl", "fr", "de"],
    "DK": ["da"], "NO": ["no", "nb", "nn"], "SE": ["sv"], "FI": ["fi", "sv"], "RU": ["ru"], "BY": ["be", "ru"], "MD": ["ro"],
    "AL": ["sq"], "XK": ["sq", "sr"], "MT": ["mt"], "LU": ["lb", "fr", "de"], "CY": ["el", "tr"], "IL": ["he"], "EG": ["ar"],
    "MX": ["es"], "CL": ["es"], "PE": ["es"], "CO": ["es"], "CU": ["es"], "VE": ["es"], "PH": ["tl"],
}
PRIORITY = "HR SI AT HU CZ SK PL RS BA ME MK RO UA IT DE CH GB IE FR LT LV EE ZA ZW UY AR BR TR GR BG".split()
LANG_OK = re.compile(r"[a-z]{2,3}(-[A-Za-z]+)?")


# ---------------------------------------------------------------------------------------------------- small helpers
def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s.lower().replace("đ", "d").replace("ł", "l").replace("ø", "o")).strip()


def km(a, b, c, d):
    p = math.pi / 180
    x = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(x))


def qid(uri):
    return uri.rsplit("/", 1)[-1]


def point(wkt):
    m = re.match(r"Point\(([-\d.eE+]+) ([-\d.eE+]+)\)", wkt or "")
    return (float(m.group(2)), float(m.group(1))) if m else None   # lat, lon


def year_of(iso, precision):
    """The year of a Wikidata time when it is stated to the year or finer; None when it is a decade, a century..."""
    try:
        if precision is None or int(precision) < 9:
            return None
    except ValueError:
        return None
    m = re.match(r"^(-?)(\d{1,6})-", iso or "")
    if not m or m.group(1):          # a year before 1 CE is not a catalogue year
        return None
    y = int(m.group(2))
    return y if 1 <= y <= 2100 else None


def literal(s, lang):
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"@' + lang


# ---------------------------------------------------------------------------------------------------- WDQS + cache
class BotGate(Exception):
    """403 or a bot check: stop on this source, never work around it."""


class Client:
    def __init__(self, cache, offline=False):
        self.cache, self.offline, self.last, self.live = cache, offline, 0.0, 0
        self.skip_single, self.skipped = True, []
        os.makedirs(cache, exist_ok=True)

    def query(self, q, split=None):
        """Run a SELECT; cached by the text of the query. `split` is a callable that, on a server-side failure, returns
        smaller queries to run instead (a timeout on a big batch is retried as two halves)."""
        key = hashlib.sha1(q.encode()).hexdigest()[:20]
        f = os.path.join(self.cache, "q-" + key + ".json")
        if os.path.exists(f):
            with open(f, encoding="utf-8") as fh:
                return json.load(fh)
        if self.offline:
            raise RuntimeError("offline and not cached: " + q[:80])
        last = None
        for attempt in range(4):
            wait = SLEEP - (time.time() - self.last)
            if wait > 0:
                time.sleep(wait)
            self.last = time.time()
            req = urllib.request.Request(WDQS, data=urllib.parse.urlencode({"query": q, "format": "json"}).encode(),
                                         headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    rows = json.loads(r.read().decode())["results"]["bindings"]
                self.live += 1
                print(f"    live query {self.live}: {len(rows)} rows in {time.time() - self.last:.0f}s", flush=True)
                tmp = f + ".tmp"
                with open(tmp, "w", encoding="utf-8") as fh:
                    json.dump(rows, fh, ensure_ascii=False)
                os.replace(tmp, f)
                return rows
            except urllib.error.HTTPError as e:
                last = e
                if e.code in (401, 403):
                    raise BotGate(f"HTTP {e.code} from Wikidata: stopping, not working around it")
                if e.code == 429:
                    time.sleep(int(e.headers.get("Retry-After", "30")) + 5)
                    continue
                elif e.code >= 500 and split:
                    break
                else:
                    time.sleep(20 * (attempt + 1))
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
                last = e
                if split:
                    break
                time.sleep(20 * (attempt + 1))
        if split:
            parts = split()
            if parts and len(parts) > 1:
                print(f"    server refused a batch ({last}); asking in two halves", flush=True)
                out = []
                for p in parts:
                    out += self.query(p[0], p[1])
                with open(f, "w", encoding="utf-8") as fh:      # the whole batch is now answered: cache it as one
                    json.dump(out, fh, ensure_ascii=False)
                return out
            if self.skip_single:     # one literal the server will not answer: recorded, never a finding
                print(f"    SKIPPED one unanswerable item: {q[:200]!r}", flush=True)
                self.skipped.append(q)
                return []
        raise RuntimeError(f"Wikidata query failed: {last}")


# ---------------------------------------------------------------------------------------------------- step 0: classes
def closure(client, root):
    q = f"SELECT ?c WHERE {{ ?c wdt:P279* wd:{root} }}"
    return {qid(r["c"]["value"]) for r in client.query(q)}


# ---------------------------------------------------------------------------------------------------- step 1: join
def candidate_names(p):
    """The raw spellings of a place to look for, never folded (a label must match as written)."""
    raw = [p["name"]]
    for n in p.get("names") or []:
        if isinstance(n, dict) and n.get("n"):
            raw.append(n["n"])
    out = []
    for s in raw:
        for t in (s, re.sub(r"\s*\(.*?\)", "", s), s.split(",")[0]):
            t = t.strip()
            if len(fold(t)) > 2 and t not in out:
                out.append(t)
    return out


def label_queries(places, countries, fast=True):
    """[(literals, country-set)] batches of `"Name"@lang` for the label join."""
    pairs = []
    for p in places:
        if p["country"] not in countries:
            continue
        langs = ["en", "mul"] + ([] if fast else [l for l in LANGS.get(p["country"], []) if "-" not in l])
        for n in candidate_names(p):
            for l in langs:
                pairs.append(literal(n, l))
    pairs = sorted(set(pairs))
    return [pairs[i:i + BATCH_LABELS] for i in range(0, len(pairs), BATCH_LABELS)]


def label_query_text(lits):
    return ("SELECT ?lab ?item ?coord ?cc ?t WHERE {\n  VALUES ?lab { " + " ".join(lits) + " }\n"
            "  ?item rdfs:label ?lab . hint:Prior hint:runFirst true .\n   # the hint makes the label lookup run first: without it Wikidata plans a scan and times out at 60 s\n  ?item wdt:P625 ?coord ; wdt:P17 ?c . ?c wdt:P297 ?cc .\n"
            "  OPTIONAL { ?item wdt:P31 ?t }\n}")


def run_batch(client, xs, text):
    """Run `text(xs)`; when Wikidata fails on it server-side, run the two halves instead (recursively)."""
    def split():
        if len(xs) < 2:
            return None
        h = len(xs) // 2
        return [(text(xs[:h]), lambda: halves(xs[:h])), (text(xs[h:]), lambda: halves(xs[h:]))]

    def halves(part):
        if len(part) < 2:
            return None
        h = len(part) // 2
        return [(text(part[:h]), lambda: halves(part[:h])), (text(part[h:]), lambda: halves(part[h:]))]
    return client.query(text(xs), split)


def run_label_batch(client, lits):
    return run_batch(client, lits, label_query_text)


def items_from_rows(rows):
    """{item: {"labels": {folded label}, "cc": {codes}, "pts": [(lat, lon)], "types": {Q...}}}"""
    items = {}
    for r in rows:
        q = qid(r["item"]["value"])
        it = items.setdefault(q, {"labels": set(), "cc": set(), "pts": set(), "types": set()})
        it["labels"].add(fold(r["lab"]["value"]))
        it["cc"].add(r["cc"]["value"])
        pt = point(r["coord"]["value"])
        if pt:
            it["pts"].add(pt)
        if "t" in r:
            it["types"].add(qid(r["t"]["value"]))
    return items


LEVEL_ROOTS = {"first": ["Q10864048"], "second": ["Q13220204"], "civil parish": ["Q1115575"], "county": ["Q28575", "Q179872"],
               "province": ["Q34876"], "department": ["Q6465"], "district": ["Q149621"]}


def level_kind(p):
    """Which Wikidata class a LEVEL place must be an instance of (a key of LEVEL_ROOTS), or None when we cannot say."""
    if p.get("via") == "geonames-admin":
        note = p.get("note") or ""
        return "first" if note.startswith("A first-level") else "second" if note.startswith("A second-level") else None
    return p.get("level") if p.get("level") in LEVEL_ROOTS else None


def join_place(p, items, classes, stored_id=None):
    """The one Wikidata item this place IS, or (None, candidates-or-None, reason). Country, distance and type must all
    agree; names alone are never enough. `classes` = {"settlement": {...}, "admin": {...}, "level": {key: {...}}}.

    An ordinary place: a human settlement or administrative item within 5 km. A LEVEL place (a region, county, parish...,
    whose point is only the centre of its towns) must be an instance of the class of its own level within 40 km, and
    nothing else: a prefecture is not the village that shares its name. `stored_id` (data/place-ids.json) is tried first
    but still has to pass the same tests. Two or more survivors: ambiguous, unless the type separates them (an ordinary
    place is the settlement among a settlement and an administrative item of one name)."""
    names = {fold(n) for n in candidate_names(p)}
    level = bool(p.get("level"))
    lk = level_kind(p) if level else None
    if level and not lk:
        return None, None, "no candidate"
    settlement, admin = classes["settlement"], classes["admin"]
    ok = {}
    for q, it in items.items():
        if p["country"] not in it["cc"]:
            continue
        if not (it["labels"] & names) and q != stored_id:
            continue
        d = min((km(p["lat"], p["lon"], la, lo) for la, lo in it["pts"]), default=None)
        if d is None:
            continue
        if level:
            if not (it["types"] & classes["level"][lk]) or d > LEVEL_KM:
                continue
        elif not (it["types"] & (settlement | admin)) or d > SETTLEMENT_KM:
            continue
        ok[q] = d
    if len(ok) > 1 and not level:
        narrowed = {q: d for q, d in ok.items() if items[q]["types"] & settlement}
        if len(narrowed) == 1:
            ok = narrowed
    if len(ok) == 1:
        return next(iter(ok)), round(next(iter(ok.values())), 2), None
    if len(ok) > 1:
        return None, sorted(ok), "ambiguous"
    return None, None, "no candidate"


# ---------------------------------------------------------------------------------------------------- step 2: statements
def statement_query_text(qs):
    blocks = []
    for pr in PROPS:
        blocks.append(f"{{ ?item p:{pr} ?s . ?s ps:{pr} ?name . BIND(\"{pr}\" AS ?prop) }}")
    return ("SELECT ?item ?itemLabel ?prop ?name ?start ?startP ?end ?endP ?hasRef WHERE {\n  VALUES ?item { "
            + " ".join("wd:" + q for q in qs) + " }\n  " + "\n  UNION ".join(blocks) + "\n"
            "  FILTER NOT EXISTS { ?s wikibase:rank wikibase:DeprecatedRank }\n"
            "  OPTIONAL { ?s pqv:P580 ?sv . ?sv wikibase:timeValue ?start ; wikibase:timePrecision ?startP }\n"
            "  OPTIONAL { ?s pqv:P582 ?ev . ?ev wikibase:timeValue ?end ; wikibase:timePrecision ?endP }\n"
            "  FILTER(BOUND(?start) || BOUND(?end))\n"
            "  BIND(EXISTS { ?s prov:wasDerivedFrom ?ref } AS ?hasRef)\n"
            "  OPTIONAL { ?item rdfs:label ?itemLabel . FILTER(LANG(?itemLabel) = \"en\") }\n}")


def run_statement_batch(client, qs):
    return run_batch(client, qs, statement_query_text)


def info_query_text(qs):
    return ("SELECT ?lab ?item ?coord ?cc ?t WHERE {\n  VALUES ?item { " + " ".join("wd:" + q for q in qs) + " }\n"
            "  ?item wdt:P625 ?coord ; wdt:P17 ?c ; rdfs:label ?lab . FILTER(LANG(?lab) = \"en\") ?c wdt:P297 ?cc .\n"
            "  OPTIONAL { ?item wdt:P31 ?t }\n}")


def statements_from_rows(rows):
    """[{item, label, prop, name, lang, from, to, ref}] with exact years only; a statement with no usable year is dropped."""
    out, seen = [], set()
    for r in rows:
        nm = r["name"]
        lang = (nm.get("xml:lang") or "").strip()
        a = year_of(r["start"]["value"], r.get("startP", {}).get("value")) if "start" in r else None
        b = year_of(r["end"]["value"], r.get("endP", {}).get("value")) if "end" in r else None
        if a is None and b is None:
            continue
        if isinstance(a, int) and isinstance(b, int) and a > b:
            continue
        if lang in ("mul", "und", "zxx", "mis", ""):
            lang = None
        elif not LANG_OK.fullmatch(lang):
            continue
        row = {"item": qid(r["item"]["value"]), "label": (r.get("itemLabel") or {}).get("value", ""), "prop": r["prop"]["value"],
               "name": nm["value"].strip(), "lang": lang, "from": a, "to": b, "ref": r.get("hasRef", {}).get("value") == "true"}
        k = (row["item"], row["prop"], row["name"], row["lang"], a, b)
        if k not in seen and row["name"]:
            seen.add(k)
            out.append(row)
    return out


# ---------------------------------------------------------------------------------------------------- step 3: plan
def kind_of(st, country):
    """native for a native label, official for an official name; a plain «name» in the country's own language is the
    name it has since lost (when it ended) or an official one, and in any other language is how another people said it."""
    if st["prop"] == "P1705":
        return "native"
    if st["prop"] == "P1448":
        return "official"
    own = LANGS.get(country, [])
    if st["lang"] and st["lang"].split("-")[0] not in {l.split("-")[0] for l in own}:
        return "exonym"
    return "historic" if st["to"] is not None else "official"


def overlap(a1, b1, a2, b2):
    lo1, hi1 = (a1 if a1 is not None else -10**6), (b1 if b1 is not None else 10**6)
    lo2, hi2 = (a2 if a2 is not None else -10**6), (b2 if b2 is not None else 10**6)
    return lo1 <= hi2 and lo2 <= hi1


def plan_rows(place, q, statements, held, fk):
    """The names to add for a joined place, and the ones left out with a reason. `held` is the catalogue's names for the
    place; `fk` is the catalogue's form_key."""
    cur = fk(place["name"])
    take, skip, mine = [], collections.Counter(), []
    for st in sorted(statements, key=lambda s: (s["from"] if s["from"] is not None else -9999, fk(s["name"]))):
        key = fk(st["name"])
        if key == cur:
            skip["is the current name"] += 1
            continue
        if any(fk(n["name"]) == key and n.get("status") == "attested" and overlap(n.get("from"), n.get("to"), st["from"], st["to"]) for n in held):
            skip["already held, same period"] += 1
            continue
        if any(fk(m["name"]) == key and overlap(m["from"], m["to"], st["from"], st["to"]) for m in mine):
            skip["same name twice in Wikidata"] += 1
            continue
        mine.append(st)
        take.append(dict(st, kind=kind_of(st, place["country"])))
    return take, skip


# ---------------------------------------------------------------------------------------------------- commands
def load_pn():
    spec = importlib.util.spec_from_file_location("place_names", os.path.join(ROOT, "scripts", "place_names.py"))
    mod = importlib.util.module_from_spec(spec)
    sys.path.insert(0, os.path.join(ROOT, "scripts"))
    spec.loader.exec_module(mod)
    return mod


def read_places():
    with open(os.path.join(ROOT, "data", "places.json"), encoding="utf-8") as fh:
        return json.load(fh)["places"]


def stored_ids():
    try:
        with open(os.path.join(ROOT, "data", "place-ids.json"), encoding="utf-8") as fh:
            return {k: v["wikidata"] for k, v in json.load(fh)["ids"].items()}
    except OSError:
        return {}


def pick_countries(places, wanted):
    have = {p["country"] for p in places}
    if wanted:
        return [c for c in wanted if c in have]
    return [c for c in PRIORITY if c in have] + sorted(have - set(PRIORITY))


def join_all(client, places, countries, offline_ok=False):
    classes = {"settlement": closure(client, "Q486972"), "admin": closure(client, "Q56061"),
               "level": {k: set().union(*(closure(client, r) for r in roots)) for k, roots in LEVEL_ROOTS.items()}}
    items = {}
    batches = label_queries(places, set(countries))
    print(f"label join: {len(batches)} queries for {len(countries)} countries")
    for i, lits in enumerate(batches, 1):
        for q, it in items_from_rows(run_label_batch(client, lits)).items():
            m = items.setdefault(q, {"labels": set(), "cc": set(), "pts": set(), "types": set()})
            for k in m:
                m[k] |= it[k]
        if i % 10 == 0:
            print(f"  {i}/{len(batches)}  live={client.live}", flush=True)
    sid = {k: v for k, v in stored_ids().items() if k in {p["id"] for p in places if p["country"] in countries}}
    need = sorted(set(sid.values()) - set(items))
    for i in range(0, len(need), BATCH_ITEMS):
        for q, it in items_from_rows(run_batch(client, need[i:i + BATCH_ITEMS], info_query_text)).items():
            items[q] = it
    joined, left, ambiguous = {}, collections.Counter(), {}
    for p in places:
        if p["country"] not in countries:
            continue
        q, d, why = join_place(p, items, classes, sid.get(p["id"]))
        if q:
            joined[p["id"]] = {"item": q, "km": d, "country": p["country"]}
        else:
            left[why] += 1
            if why == "ambiguous":
                ambiguous[p["id"]] = {"items": d, "country": p["country"]}
    return joined, left, ambiguous


def cmd_harvest(a):
    client = Client(a.cache)
    places = read_places()
    countries = pick_countries(places, a.countries)
    try:
        joined, left, ambiguous = join_all(client, places, countries)
        print(f"joined {len(joined)} places to a Wikidata item; left alone: {dict(left)}")
        qs = sorted({v["item"] for v in joined.values()})
        sts, amb_sts = [], []
        for i in range(0, len(qs), BATCH_ITEMS):
            sts += statements_from_rows(run_statement_batch(client, qs[i:i + BATCH_ITEMS]))
        print(f"{len(qs)} items asked; {len(sts)} dated name statements")
        aq = sorted({q for v in ambiguous.values() for q in v["items"]} - set(qs))
        for i in range(0, len(aq), BATCH_ITEMS):    # read only to say how much the ambiguity costs: never written
            amb_sts += statements_from_rows(run_statement_batch(client, aq[i:i + BATCH_ITEMS]))
        print(f"{len(ambiguous)} ambiguous places, {len(aq)} candidate items, {len(amb_sts)} dated statements among them (not used)")
    except BotGate as e:
        sys.exit(f"STOPPED: {e}")
    plan = {"read": datetime.date.today().isoformat(), "countries": countries, "joined": joined, "statements": sts,
            "ambiguous": ambiguous, "ambiguousStatements": amb_sts}
    with open(os.path.join(a.cache, "plan.json"), "w", encoding="utf-8") as fh:
        json.dump(plan, fh, ensure_ascii=False, indent=1, sort_keys=True)
    print("cache:", a.cache)


def source_for(st):
    title = f"Wikidata {st['item']}" + (f" ({st['label']})" if st["label"] else "") + f": {PROPS[st['prop']]} statement with start/end time"
    return f"{title}|https://www.wikidata.org/wiki/{st['item']}"


def cmd_apply(a):
    with open(os.path.join(a.cache, "plan.json"), encoding="utf-8") as fh:
        plan = json.load(fh)
    pn = load_pn()
    fk = pn.sv.form_key
    cat = pn.load()
    held = {p["id"]: p["names"] for p in cat["places"]}
    places = {p["id"]: p for p in read_places()}
    by_item = collections.defaultdict(list)
    for st in plan["statements"]:
        by_item[st["item"]].append(st)
    todo, skipped = [], collections.Counter()
    for pid, j in sorted(plan["joined"].items()):
        if a.countries and j["country"] not in a.countries:
            continue
        take, skip = plan_rows(places[pid], j["item"], by_item.get(j["item"], []), held.get(pid, []), fk)
        skipped.update(skip)
        todo += [(pid, j["country"], t) for t in take]
    print(f"{len(todo)} names to add; skipped before the tool: {dict(skipped)}")
    if a.dry_run:
        return
    refused, added = collections.Counter(), []
    before = {p["id"] for p in cat["places"]}
    for pid, cc, t in todo:
        ns = argparse.Namespace(place=pid, name=t["name"], from_=t["from"], to=t["to"], lang=t["lang"], kind=t["kind"],
                                regime=None, source=source_for(t))
        try:
            with pn.sv.locked(pn.CAT):
                pn._add(ns)
            added.append((pid, cc, t))
        except SystemExit as e:           # the tool refused: counted, never forced
            refused[str(e)[:90]] += 1
    log = {"added": [{"place": p, "country": c, **{k: t[k] for k in ("name", "lang", "kind", "from", "to", "item", "prop", "ref")}} for p, c, t in added],
           "refused": dict(refused), "skipped": dict(skipped), "newPlaces": sorted({p for p, _, _ in added} - before)}
    with open(os.path.join(a.cache, "applied.json"), "w", encoding="utf-8") as fh:
        json.dump(log, fh, ensure_ascii=False, indent=1, sort_keys=True)
    print(f"added {len(added)} names for {len(log['newPlaces'])} places new to the catalogue; the tool refused {sum(refused.values())}: {dict(refused)}")


def cmd_report(a):
    with open(os.path.join(a.cache, "applied.json"), encoding="utf-8") as fh:
        log = json.load(fh)
    for key, f in (("country", lambda r: r["country"]), ("language", lambda r: r["lang"] or "-"), ("kind", lambda r: r["kind"])):
        print(key, collections.Counter(f(r) for r in log["added"]).most_common())
    print("referenced on Wikidata:", sum(1 for r in log["added"] if r["ref"]), "of", len(log["added"]))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    default_cache = os.environ.get("PLACE_NAMES_WD_CACHE") or os.path.join(ROOT, ".tmp", "cache-place-names-wikidata")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name, fn in (("harvest", cmd_harvest), ("apply", cmd_apply), ("report", cmd_report)):
        p = sub.add_parser(name)
        p.add_argument("--cache", default=default_cache)
        p.add_argument("--countries", nargs="*")
        if name == "apply":
            p.add_argument("--dry-run", action="store_true")
        p.set_defaults(fn=fn)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
