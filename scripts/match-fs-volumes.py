#!/usr/bin/env python3
"""Put the harvested volumes onto places this map already knows.

scripts/harvest-fs-waypoints.py brings back books with the path that led to
them — ["Betanzos", "Betanzos"] labelled ["City or Municipality", "Parish"].
A book is only useful here once it sits on a dot, so this joins that path to
the atlas's own places.

DEEPEST FIRST, AND ONLY INSIDE THE COLLECTION'S OWN COUNTRIES. A parish is a
better answer than the municipality containing it, and "Betanzos" must not
be allowed to match a Betanzos somewhere else in the world. Every candidate
is tried against the folded name and every former name a place answers to,
which is the whole point of the gazetteer: a book filed under Gallignana
belongs on Gračišće.

WHAT DOES NOT MATCH IS REPORTED, NOT DISCARDED QUIETLY. The names that fail
are the map's next places — they are real settlements FamilySearch has books
for and this atlas has never heard of — so they are written out in
descending order of how many books are waiting on them.

    python3 scripts/match-fs-volumes.py
"""
import math, collections, gzip, hashlib, json, os, re, sys, time, unicodedata
import gazetteer as _gazetteer
import fs_book_places  # data/fs-book-places.json: books their own pages put elsewhere

THIS_YEAR = time.gmtime().tm_year

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
SRC = "data/fs-waypoints.json"
# GZIPPED, BECAUSE THIS OUTGROWS GITHUB OTHERWISE. At 171 collections of
# 3,504 the matched volumes were already 13.4 MB and heading for roughly
# 275 MB; GitHub warns at 50 MB and refuses at 100. JSON of this shape
# compresses about sixteen to one, so gzip keeps the whole harvest well
# inside the limit and CI can still read it.
OUT = "data/fs-volumes-world.json.gz"
GAPS = "data/fs-volumes-unplaced.json"
PROMOTE = "data/fs-volumes-promote.json"


def dump(obj, path, lines_key=None):
    """Write, then rename — never leave a half-written file in place.

    A build read fs-volumes-promote.json while a second matcher run was
    still writing it and died on a truncated document. A partial JSON is
    indistinguishable from a whole one until something parses it, so the
    file is written beside its destination and moved into place, which is
    atomic on one filesystem.

    ONE LINE PER PLACE, BECAUSE NODE CANNOT HOLD THE WHOLE FILE AS A STRING.

    This used to be a single `json.dump`, which writes the document on one
    line. Python reads that back without caring, and six scripts here do. But
    site/src/lib/surname-volumes.js reads it too, and V8 refuses any string
    longer than 0x1fffffe8 bytes — 512 MB. When the gazetteer gained the
    thirty missing per-country files the placed corpus went to 539 MB
    decompressed, and `gunzipSync(raw).toString("utf8")` threw
    «Cannot create a string longer than 0x1fffffe8 characters» two thirds of
    the way through a nineteen-minute build, on the first surname page.

    So `lines_key` — "byPlace" — is written with a newline after every entry.
    This is still ONE valid JSON document, because a newline between members
    is just whitespace: every Python reader is unaffected and none of them
    needed changing. The JS reader splits on newlines and parses one place at
    a time, so the largest string it ever builds is a single place's books
    rather than the whole corpus. JSON escapes a literal newline as \n, so a
    raw 0x0A can only ever be one this writer put there — splitting on it
    cannot land inside a title.
    """
    tmp = path + ".partial"
    if path.endswith(".gz"):
        with gzip.open(tmp, "wt", encoding="utf-8") as f:
            big = obj.get(lines_key) if lines_key else None
            if not isinstance(big, dict):
                json.dump(obj, f, ensure_ascii=False)
            else:
                f.write("{\n")
                for k, v in obj.items():
                    if k == lines_key:
                        continue
                    f.write(json.dumps(k, ensure_ascii=False) + ":"
                            + json.dumps(v, ensure_ascii=False) + ",\n")
                f.write(json.dumps(lines_key, ensure_ascii=False) + ":{\n")
                for n, (k, v) in enumerate(big.items()):
                    if n:
                        f.write(",\n")
                    f.write(json.dumps(k, ensure_ascii=False) + ":"
                            + json.dumps(v, ensure_ascii=False))
                f.write("\n}}\n")
    else:
        with open(tmp, "w") as f:
            json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def slug(name):
    """An id fragment that is never empty, even for a name with no Latin in it.

    `fold` strips accents and lowercases; it does not transliterate. So a name
    written in Cyrillic, Greek, Hebrew, Arabic or a CJK script survives fold
    untouched and is then deleted entirely by the [^a-z0-9] filter, leaving an
    id like «p--ru» — and the SECOND such name in the same country would land
    on that same id and the two places would silently become one dot.

    Caught with exactly one occurrence, «Качевицы» in Russia, so nothing has
    collided yet. It was about to get much worse: the Wikipedia resolver's
    country table just grew from 36 countries to 156 and now asks the Japanese,
    Chinese, Greek, Hebrew, Arabic, Korean and Thai editions, whose titles are
    mostly not Latin at all.

    A name with no Latin characters gets a short digest of itself instead.
    That is opaque, and an opaque id that is unique is worth more than a
    readable one that is shared — the name is on the row either way.
    """
    out = re.sub(r"[^a-z0-9]+", "-", fold(name or "")).strip("-")[:48]
    if out:
        return out
    return "x" + hashlib.sha1((name or "").encode("utf-8")).hexdigest()[:10]


def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower().strip()


# NOT EVERY LEVEL OF THE TREE IS A PLACE, and treating them all as one is a
# way to put books in the wrong country. Croatia's tree opens on RELIGION —
# Civil, Evangelical, Greek Catholic, Jewish, Military, Orthodox, Roman
# Catholic — and other collections branch on record type or on an archive.
# Matching "Military" or "Index" against a gazetteer of 45,985 settlements
# will eventually hit something, and the hit will be nonsense.
#
# So levels are read by their LABEL, which FamilySearch supplies. Anything
# named here is never treated as a place; everything else may be.
NOT_A_PLACE = re.compile(
    # `event` ANCHORED, BECAUSE «Event City» IS A CITY. A bare `event` caught
    # «Event City» (1,364 volume rows) along with «Event» and «Event Type»,
    # and a level that names the city an event happened in is exactly the
    # level this matcher wants. «Event County» and «Event Country-State» are
    # not lost by the narrowing — they fall through to IS_AREA on their own
    # words, which is where they belong.
    r"religion|denomination|record type|^event$|event type|type and years|"
    r"volume|film|"
    # A NEWSPAPER IS NOT A PLACE, and it is named after one. «British
    # Newspaper Archives, Obituaries» files under ["Ireland", "Cork", "Cork",
    # "The Cork Examiner"] with the last level labelled «Newspaper», and that
    # title went into the path as ground. The masthead almost always carries
    # the town — the Cork Examiner, the Limerick Leader — so this is not a
    # harmless stray: it is a second vote for a town the path has already
    # named, cast by something that is not a place at all.
    #
    # ANCHORED, FOR THE SAME REASON «event» IS ANCHORED TWELVE LINES UP, and
    # it cost 72,350 volumes to learn it twice. A bare `publication` matches
    # «State of Publication», which holds «Alabama» — the state a paper was
    # printed in, which is exactly the level this matcher wants — and a bare
    # `newspaper` matches «Locality/Newspaper/Collection», whose first word
    # is Locality. Both were excluded, matching fell by 6,993 volumes and the
    # unplaced list GREW. «State or Territory (NARA Publication Number)» is
    # the same trap on 9,163 more.
    #
    # So the title of a publication, never the place of one.
    r"^newspaper$|publication title|title of paper|periodical|"
    r"language|collection|series|archive|repository|source|category|"
    # GROUP AND RANGE ARE FILING BUCKETS, NOT GROUND. A level labelled
    # "Group" holds "Group 1, Group 2"; one labelled "Range" holds
    # "Aabol - Bakic", which is an alphabetical span of surnames in an
    # index. Between them 11,956 volumes were being offered to a gazetteer
    # of 45,985 settlements, where "Aabol" or "Bice" will eventually hit
    # something and the hit will be nonsense.
    r"^group$|^range$|^box$|^reel$|^item$|^bundle$|^batch$|^part$|"
    # AND A SURNAME INITIAL IS NOT A PLACE. "First Letter of Surname" holds
    # values like "S" and "B"; 503 volumes sat under "S". A single letter
    # offered to a gazetteer of 45,985 settlements is a coin toss.
    r"letter|initial|alphabet|"
    # AND NEITHER IS A DOCKET, A SURNAME, A PORT, A ROLL OR AN INSTITUTION.
    # Counted off FamilySearch's OWN labels for the levels this matcher was
    # reporting as «the map's next places»:
    #   Docket Number            5,856 volumes — a court file number
    #   Principal's surname      3,244 — a person, filed by name
    #   Arrival port or destination 2,772 — a route, not a parish
    #   Tribal membership roll   2,372 — a roll of people
    #   Soldier Home / Institution     — a building, and the town it stands
    #                                    in is not what the level names
    #   Civil registration office      — «17. Wiesbaden» is an office number
    # Every one was being offered to a gazetteer of 1.7 million settlements,
    # where a surname or a docket number will eventually hit something and
    # the hit will be nonsense. The work list exists to say what ground is
    # missing; a docket number has never been ground.
    # WORD BOUNDARIES, BECAUSE «ship» IS INSIDE «Township». The first draft of
    # this list wrote a bare `ship|vessel` and swallowed «Township»,
    # «Township or other division of County» and
    # «Township/City/Town/Village/Ward» — three genuine American settlement
    # levels — into «not a place». Checked against all 248 labels the harvest
    # actually carries before it was kept; that check is the only reason it
    # was caught.
    r"docket|surname|given name|\bport\b|\broll\b|membership|"
    r"\bhome\b|institution|asylum|hospital|prison|\bcourt\b|regiment|"
    r"\bship\b|vessel|"
    # NOT the registration offices. A level LABELLED «Civil registration
    # office» holds VALUES that name a town with a number stuck on —
    # «17. Wiesbaden», «Frankfurt I», «3. Offenbach am Main» — and the
    # records really are from Wiesbaden, Frankfurt and Offenbach. Excluding
    # the level took 23,309 German volumes out of the work list without
    # placing one of them: they stopped being listed, which is worse than
    # being listed as missing. The label is not the test; what its values
    # NAME is. «Soldier Home» holds «Orting Home», an institution, and is
    # excluded. «Docket Number» holds numbers, and is excluded. This holds
    # towns, so the ordinal comes off in readings() instead.
    r"number$|^no\.|certificate|application|claim", re.I)

# The same labels tell us the CONFESSION for free, which is the one thing the
# browser walk had that this was assumed not to: "Roman Catholic" beside a
# book, not inferred from its title.
IS_RELIGION = re.compile(r"religion|denomination", re.I)

# A LEVEL THAT IS AN ADMINISTRATIVE AREA MAY VOUCH FOR A COUNTRY BUT MUST NOT
# BE THE ANSWER.
#
# "Pola › Materada (Frazione di Umago) › Beata Vergine della Neve" is a book
# from Materada, a frazione of Umag in Croatia. Neither Materada nor the
# church resolved, so the matcher fell back to the province — and "Pola" is
# an alternate name of Polla in Campania, 600km away and conveniently in the
# same country as the collection. Four books landed there, confidently.
#
# A province is not where a register was kept. It is useful for deciding
# WHICH country a path is talking about and useless for deciding which town,
# so it votes and never wins. Where the settlement levels resolve to nothing,
# the honest answer is that the place is unknown.
IS_AREA = re.compile(r"province|state|region|county|district|department|"
                     r"prefecture|governorate|oblast|canton|diocese|deanery|"
                     r"archdiocese|country|"
                     # ADDED FROM THE LABELS THE PILE ACTUALLY CARRIES.
                     # «Тверь» is labelled Province and held 2,730 volumes of
                     # unmatched villages beneath it; Hungarian trees label
                     # their top level County and Comitat; «uyezd», «okres»,
                     # «powiat», «voivodeship», «amt» and «län» are the same
                     # thing in other languages. A level that names an area
                     # may still vouch for the country — that is what `areas`
                     # is for — it just must not be reported as the missing
                     # settlement, because the settlement is the level below.
                     r"uyezd|uezd|okres|okr\u00e1g|powiat|voivod|gubern|"
                     r"comitat|v\u00e1rmegye|megye|amt$|l\u00e4n|herred|"
                     r"municipality of|arrondissement|circondario|"
                     r"subdistrict|sub-district|borough|shire", re.I)


# A DIVISION THAT ALREADY SAYS WHAT IT IS DOES NOT NEED TELLING.
# The first cut appended "(province)" to every adm2, which produced «Kings
# County (province)» — a US county is not a province, and 103,480 volumes
# were sitting under that label. Two thirds of these names disclose their
# own kind already: County, Borough, Municipality, Census Area, Provincia,
# Bezirk. Those are left exactly as they are.
# Where a name says nothing — «Udine», «Napoli» — it gets "(area)", which
# is neutral and true of a province, a county and a canton alike. The point
# of the suffix is only that a book placed on a division must not read like
# a book placed on a parish.
SELF_NAMING = re.compile(
    r"\b(county|counties|province|provincia|provincie|region|regione|"
    r"district|distrito|parish|shire|borough|municipality|municipio|"
    r"d[ée]partement|departamento|bezirk|kreis|landkreis|oblast|okrug|"
    r"voivodeship|prefecture|census area|city and borough|governorate|"
    r"canton|comarca|condado|amt|fylke|l[äa]n|megye|zupanija|\u017eupanija)\b",
    re.I)


def division_label(name):
    """The division's name, made honest about being a division."""
    return name if SELF_NAMING.search(name) else f"{name} (area)"


def haversine(a_lat, a_lon, b_lat, b_lon):
    """Kilometres between two points. Good enough to tell one town from two."""
    R, t = 6371.0, math.pi / 180
    dlat, dlon = (b_lat - a_lat) * t, (b_lon - a_lon) * t
    h = (math.sin(dlat / 2) ** 2
         + math.cos(a_lat * t) * math.cos(b_lat * t) * math.sin(dlon / 2) ** 2)
    return 2 * R * math.asin(math.sqrt(h))


def bare(s):
    """«Albanasi (Zadar)» -> «Albanasi». The bracket disambiguates for a
       human and gets in the way of a join."""
    return re.sub(r"\s*\([^)]*\)\s*$", "", s or "").strip()


# THE WORD FOR WHAT A DIVISION IS, WHICH IS NOT PART OF ITS NAME.
#
# Chosen from the data rather than guessed, and the guessing is the danger:
# the commonest last words in data/admin-divisions.json include «Sul»,
# «Norte», «Grande», «Minas» and «Piauí», which are Brazilian place names, not
# kinds. Stripping those would turn «Rio Grande do Sul» into «Rio Grande do»
# and «Cruzeiro do Sul» into «Cruzeiro do». Only words that name a KIND of
# division are here. «City» is deliberately left out: 30 rows, and «Kansas
# City» is the shape of mistake it invites.
DIVISION_KIND = {
    "county", "parish", "district", "province", "region", "department",
    "municipality", "raion", "rayon", "oblast", "okrug", "kommun", "kommune",
    "shi", "gun", "ilcesi", "i̇lçesi", "İlçesi", "barrio-pueblo", "megye",
    "jaras", "járás", "powiat", "gmina", "voivodeship", "prefecture",
    "borough", "shire", "township", "governorate", "krai", "ken", "fu",
}


def _bare_division(name):
    """«Vas County» -> «Vas». The kind, when GeoNames wrote it into the name."""
    parts = (name or "").strip().split()
    if len(parts) < 2:
        return None
    if parts[-1].lower().strip(".") in DIVISION_KIND:
        return " ".join(parts[:-1]).strip(" ,-")
    return None


# Church-dedication prefixes that are never the place. "Sv. Stošija" is a
# patron saint, not a settlement.
US_STATE_NAMES = {
    "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
    "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho",
    "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine",
    "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi",
    "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
    "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio",
    "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina",
    "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia",
    "Washington", "West Virginia", "Wisconsin", "Wyoming",
    "District of Columbia", "Puerto Rico",
}

ABBREV = {"sv", "st", "ss", "sta", "sto", "san", "sankt", "hl"}


# A VALUE THAT MEANS "WE DO NOT KNOW" IS NOT A PLACE NAME.
# 不明 is Japanese for "unknown" and carried 2,516 volumes at the top of the
# unplaced list, where it will sit forever because no gazetteer contains it.
# Offering it to a fuzzy match is worse than leaving it: it is exactly the
# kind of token that eventually hits something and the hit is nonsense.
# ---- A SHELF MARK IS NOT A YEAR, AND IT IS USUALLY IN BRACKETS -----------
# The waypoint harvester takes every four-digit number in a volume's title
# and calls the smallest one the start year. For «Matrimoni 1862 (Registro
# 1486)» — an 1862 marriage register, register number 1486 — that produced
# a book running from 1486 to 1862, and 33,748 volumes carried a start year
# that is somebody's shelf number.
#
# That is not a cosmetic error. The year control is the reason this atlas
# exists: set it to 1500 and it promises the books that can answer for
# 1500. Nineteen thousand Italian civil registers answering for the
# fifteenth century is the map lying about the one thing it is for.
#
# Two rules, and the second is what makes the first safe:
#   1. Numbers introduced by a shelf word — Registro, Busta, Pasta, Box,
#      File, д., оп. — are not years.
#   2. If striking them out leaves NO year at all, keep what was there.
#      A title whose only date sits behind «Libro» is more likely a year
#      than nothing, and this rule must never empty a book's span.
# 29,222 spans come back to the right century. The 4,526 that stay long
# are mostly genuine — «Index, Begraven 1573-1808» really does cover 235
# years — which is the point of fixing the cause rather than capping the
# span.
SHELF_MARK = re.compile(
    r"(?:registro|registre|register|pasta|busta|fasc(?:icolo)?\.?|filza|"
    r"legajo|libro|livro|vol(?:ume)?\.?|bd\.?|sign\.?|ms\.?|inv\.?|"
    r"box|file|folder|carton|bundle|item|piece|"
    r"\u0444\.|\u043e\u043f\.|\u043e\.|\u0434\.|\u0441\u0432\.)"
    r"\s*\u2116?\s*\d+(?:[.\-/]\d+)*", re.I)
TITLE_YEARS = re.compile(r"\b(1[5-9][0-9]{2}|14[5-9][0-9]|20[0-2][0-9])\b")


def years_in_title(t, ceiling):
    """(from, to) for a volume title, ignoring numbers that are shelf marks."""
    if not t:
        return None, None
    every = [int(y) for y in TITLE_YEARS.findall(t) if int(y) <= ceiling]
    if not every:
        return None, None
    kept = [int(y) for y in TITLE_YEARS.findall(SHELF_MARK.sub(" ", t))
            if int(y) <= ceiling]
    ys = kept or every
    return min(ys), max(ys)

# A FILING BUCKET IS NOT A PLACE EITHER, and it had been going into the list
# of towns somebody should go and find. «Case file» held 809 volumes,
# «Miscellaneous» 538, «All parishes» 409 — and «All parishes» in a Barbadian
# collection means all eleven of them, which is the country, not a gap in it.
# Nobody can walk to Case file. Counted as unplaceable, under what they are,
# so the work list stays a list of work.
UNKNOWN_VALUE = re.compile(
    r"^(不明|不詳|未詳|unknown|unspecified|not ?stated|no ?place|none|n/?a|"
    r"desconocid[oa]|sin ?lugar|sconosciut[oa]|ignoto|onbekend|inconnu|"
    r"nieznane|neznám[éy]|nepoznato|ukjent|okänd|tuntematon|"
    r"case ?files?|miscellaneous|misc\.?|various|varios|diversos|"
    r"all (?:parishes|provinces|counties|districts|states|regions)|"
    r"unassigned|uncategori[sz]ed|"
    r"\?+|-+|\.+)$", re.I)

# NAMES A RESEARCHER READ AND DECIDED ARE NOT ONE PLACE («Various towns», «Statewide», a list of several counties), with the reason, in
# data/unplaced-placed-3.json `refused` (scripts/merge-unplaced-decisions.py). Like UNKNOWN_VALUE they are counted as what they are, not
# offered again as a town somebody should go and find.
DECIDED_NOT_PLACES = set()
try:
    for _r in json.load(open("data/unplaced-placed-3.json", encoding="utf-8")).get("refused", []):
        DECIDED_NOT_PLACES.add(fold(_r["n"]))
except (FileNotFoundError, ValueError, KeyError):
    pass

# ADMINISTRATIVE WRAPPERS AROUND A PLACE THAT IS RIGHT THERE IN THE STRING.
# «Zona de reclutamiento de Madrid» is 5,718 volumes of Madrid conscription
# records, and the town is the last two words. «Auckland Court» and
# «Christchurch Court» are 1,000 volumes each of court records sitting in a
# city this atlas has drawn. Stripping the wrapper is a READING, not a
# replacement — the whole string is still tried first, so a place genuinely
# called "X Court" is unharmed.
WRAPPERS = [
    # A REGISTRY NUMBER IN FRONT OF A TOWN, OR A ROMAN NUMERAL BEHIND ONE.
    # German civil registration files by office, and the office is the town
    # with its number: «17. Wiesbaden», «3. Offenbach am Main»,
    # «925. Wiesbaden, Stadt», «Frankfurt I», «Frankfurt II». That is 23,309
    # volumes whose town is sitting in plain sight behind an ordinal.
    #
    # The numeral is only stripped when a town survives it, so «I» or «17.»
    # alone never becomes a lookup, and the stripped form is tried LAST —
    # after the whole name — so a real place called «Frankfurt I» would still
    # win on its own name if one existed.
    re.compile(r"^\d{1,4}\.\s*(.+)$"),
    re.compile(r"^(.+?),?\s+(?:Stadt|Land)$", re.I),
    re.compile(r"^(.+?)\s+(?:I{1,3}|IV|V|VI{0,3}|IX|X)$"),
    re.compile(r"^zona de reclutamiento de\s+(.+)$", re.I),
    re.compile(r"^(?:distrito|partido|juzgado|registro) de\s+(.+)$", re.I),
    re.compile(r"^(.+?)\s+(?:district|magistrate'?s|registration)?\s*court$", re.I),
    re.compile(r"^(?:tribunal|cour) de\s+(.+)$", re.I),
    # «Ciudad de Buenos Aires» is 1,408 volumes of Buenos Aires with the
    # word "city" in front of it.
    # THE CONNECTOR IS REQUIRED. Written with "de" optional this also
    # matched «Ciudad Real», which is a city in Castile and not a wrapper
    # around a place called Real. Only "Ciudad DE X" is the city of X.
    re.compile(r"^(?:ciudad|cidade|citt[àa]|ville) (?:de |di |d')\s*(.+)$", re.I),
    # Swedish parishes name the church and then the town it is in:
    # «Stockholms domkyrkoförsamling» is Stockholm's cathedral parish, 735
    # volumes. The genitive -s goes with the suffix.
    re.compile(r"^(.+?)s? (?:domkyrko)?f[öo]rsamling$", re.I),
    # And the same shape in German and Italian.
    re.compile(r"^(?:pfarrei|pfarre|kirchspiel) (.+)$", re.I),
    re.compile(r"^parrocchia di\s+(.+)$", re.I),
]

# A RECORD TYPE IS NOT A PLACE, even when it is the deepest label in the
# tree. Paraguay files «Nueva Encuadernación» — new binding — and
# «Propiedades y Testamentos» — properties and wills — as though they were
# towns, a thousand volumes each. They will never match a gazetteer, and a
# long Spanish phrase offered to a fuzzy match is exactly the kind of token
# that eventually hits something by accident.
RECORD_TYPE = re.compile(
    r"^(?:nueva |nuevo )?(?:encuadernaci[óo]n|propiedades y testamentos|"
    r"protocolos?|testamentos?|[íi]ndices?|varios|sin clasificar|"
    r"documentos? (?:varios|sueltos)|legajos?|expedientes?|"
    r"registro civil|libros? de .*|actas? de .*)$", re.I)


def readings(name, label=None):
    """Every reading of one waypoint name, most specific first.

    FamilySearch names a parish by its church inside its town — "Zadar, Sv.
    Stošija", "Split, Sv. Dujma" — and those were the two commonest names
    this matcher could not place, 59 and 40 books apiece. The town is on the
    shelf; only the dedication was in the way. So the whole name is tried
    first, because a parish is the better answer when we hold it, and the
    segments only after that.
    """
    # A LABEL NAMING TWO LEVELS MEANS THE VALUE HOLDS TWO PLACES.
    # Benin files under "Commune - Arrondissement", whose values read
    # "Sakété - Yoko" — the commune and the arrondissement inside it. The
    # dash is only splittable when the LABEL says so: "Aabol - Bakic" under
    # a "Range" label is an alphabetical span and splitting it would offer
    # "Aabol" to the gazetteer as a town.
    if name and (UNKNOWN_VALUE.match(name.strip())
                 or RECORD_TYPE.match(name.strip())
                 or fold(name) in DECIDED_NOT_PLACES):
        return []
    extra = []
    if label and " - " in label and " - " in (name or ""):
        extra = [x.strip() for x in name.split(" - ")]
    # The wrapper readings go AFTER the whole name, never before it — and
    # putting them in `extra` did exactly the opposite, because `extra` is
    # tried first. «Hampton Court» resolved to Hampton, which is a different
    # place three miles away. They belong at the end, where they are the
    # last thing tried rather than the first.
    # UNWRAPPED REPEATEDLY, BECAUSE A NAME CAN WEAR TWO WRAPPERS.
    # «925. Wiesbaden, Stadt» carries a registry number in front AND the word
    # Stadt behind. One pass gives «Wiesbaden, Stadt» and «925. Wiesbaden»
    # and neither is the town; a second pass over those reaches «Wiesbaden».
    # Bounded at three rounds and guarded against a wrapper that returns its
    # own input, so this can never spin.
    unwrapped, frontier, rounds = [], [(name or "").strip()], 0
    while frontier and rounds < 3:
        nxt = []
        for cand in frontier:
            for w in WRAPPERS:
                m = w.match(cand)
                if not m:
                    continue
                inner = m.group(1).strip()
                if inner and inner != cand and inner not in unwrapped:
                    unwrapped.append(inner)
                    nxt.append(inner)
        frontier, rounds = nxt, rounds + 1
    out, seen = [], set()
    for cand in extra + [name, bare(name)] + \
                [x.strip() for x in re.split(r"\s*,\s*", name or "")] + \
                [bare(x.strip()) for x in re.split(r"\s*,\s*", name or "")] + \
                unwrapped:
        c = (cand or "").strip()
        # "Sv." must not be offered as a place name; Pag, Krk and Rab must.
        # The first cut used a length test for this and threw away three real
        # Croatian towns — 109 books between them — to exclude one
        # abbreviation. Test for the abbreviation instead.
        if c.endswith(".") or c.lower().rstrip(".") in ABBREV:
            continue
        if len(c) >= 3 and c.lower() not in seen:
            seen.add(c.lower())
            out.append(c)
    return out


# The identity of one matcher run, stamped into every file it writes. Not a
# timestamp alone: two runs a second apart over different data would collide,
# and a rebuild over identical inputs SHOULD collide rather than force a
# pointless re-upload. So it is the clock plus the process, written once.
RUN_STAMP = time.strftime("%Y-%m-%dT%H:%M:%S") + "-" + str(os.getpid())


def main():
    if not os.path.exists(SRC):
        sys.exit(f"{SRC} is not there — run harvest-fs-waypoints.py first.")
    # THE HARVEST IS WRITING THIS FILE WHILE WE READ IT.
    # fs-waypoints.json is over a gigabyte and the waypoint harvest rewrites
    # it whole at every checkpoint. That write is atomic in the current
    # script — temp file, then rename — but the harvest running right now
    # was started before that fix and truncates in place, so a reader can
    # catch it half-written. This matcher died on exactly that, at char
    # 885,953,526, after eight minutes of work.
    #
    # The file was perfectly valid thirty seconds later. So: read it again
    # rather than fall over, and only give up if it stays broken, which
    # would mean genuine corruption rather than a race.
    wp = None
    for _try in range(5):
        try:
            wp = json.load(open(SRC))
            break
        except json.JSONDecodeError as _e:
            if _try == 4:
                sys.exit(f"{SRC} will not parse after five attempts over two "
                         f"minutes — this is corruption, not the harvest "
                         f"writing: {_e}")
            print(f"  {SRC} caught mid-write ({_e}); waiting 30s and rereading",
                  flush=True)
            time.sleep(30)
    places = json.load(open("data/places.json"))["places"]

    # THE COUNTRIES COME FROM collections.json, NOT FROM THE WAYPOINT FILE.
    #
    # The harvester stamps each collection's countries into its output at the
    # moment it walks it. That is a derived value with a long life: when the
    # ISO lookup was later corrected, 30 collections gained a country they
    # had never had — Isle of Man, Benin, Micronesia, Lesotho, the Cook
    # Islands — but their waypoint rows still carried the empty list from
    # before. A collection with no country cannot be scoped, so every one of
    # their books stayed unplaceable, and it looked like a matching problem
    # rather than a stale copy.
    #
    # So the live list wins and the stamped value is only a fallback.
    live_cc = {}
    try:
        import re as _re
        for c in json.load(open("data/collections.json"))["collections"]:
            m = _re.search(r"/collection/(\d+)", c.get("url") or "")
            if m:
                live_cc[m.group(1)] = c.get("countries") or []
    except FileNotFoundError:
        pass

    # (country, folded name) -> places. Scoped by country from the start,
    # because an unscoped index of 7,391 places puts Santa Maria in nine
    # countries and the first one wins, silently and wrongly.
    idx = collections.defaultdict(list)
    for p in places:
        cc = p.get("country")
        if not cc:
            continue
        forms = {p["name"]}
        for n in p.get("names", []):
            v = n.get("n", "")
            forms.add(v)
            # Names arrive hierarchical — "A Coruña, Galicia, Spain" — and a
            # waypoint says only "A Coruña", so index the leading segment too.
            if "," in v:
                forms.add(v.split(",")[0])
        own = {fold(p["name"]), fold(bare(p["name"]))}
        for f in forms:
            for cand in {fold(f), fold(bare(f))}:
                if len(cand) > 2:
                    # RANKED, BECAUSE A NAME CAN REACH SEVERAL PLACES AND THE
                    # FIRST ONE IS NOT THE RIGHT ONE. "Albanasi (Zadar)" and
                    # "Bolnica (Zadar)" both carry Zadar's own former names
                    # among their variants, so (HR, "zadar") resolved to
                    # albanasi, bolnica, zadar — in that order — and Zadar
                    # itself, with 59 books, came third and never won. A
                    # place whose OWN name is the one being matched outranks
                    # a place that merely inherited it from a parent.
                    idx[(cc, cand)].append((0 if cand in own else 1, p))

    # SECOND CHANCE, FROM THE GAZETTEER. A parish FamilySearch has books for
    # is very often a real settlement this atlas simply has not drawn yet —
    # 45,985 of them are sitting in the gazetteer with coordinates and every
    # name they answer to. Matching against those turns an unplaced book into
    # a new dot instead of a line in a report nobody actions.
    #
    # It is a SECOND pass, never a competing one: a place already on the
    # shelf wins, because it has been through the checks the gazetteer has
    # not. And population breaks ties — where a country has four villages of
    # the same name, the largest is the likeliest subject of a record
    # collection, and the alternative is picking whichever came first in the
    # file.
    # THE ADMINISTRATIVE DIVISIONS, which are the safe way to read an area.
    # 360,259 volumes — 10.7% of everything harvested — fail because the only
    # level they carry is an area: 124,201 name a province the gazetteer
    # knows and this shelf does not draw, and 236,058 carry no town name at
    # all, so a province is the only answer they can ever have.
    # The shelf-only rule exists to avoid the Polla trap: «Pola» the Istrian
    # province matching Polla the town in Campania. Matching an area against
    # DIVISIONS cannot do that — Polla is a town and is not in this file,
    # while Udine is, as adm2 at 46.06,13.19. It is the settlement gazetteer
    # that was never safe for an area name, not the idea of reading one.
    adm_idx, adm_bare = {}, {}
    try:
        _adm = json.load(open("data/admin-divisions.json"))
        _rows = _adm if isinstance(_adm, list) else _adm.get(
            "divisions", _adm.get("rows", list(_adm.values())))
        # A LIST, NOT THE FIRST ONE FOUND. County names repeat: there are
        # Wayne Counties in Michigan, New York, Ohio and a dozen more states,
        # and keeping only the first would put a North Carolina register in
        # Michigan without hesitating. The path almost always carries the
        # state — ["North Carolina", "Gates County"], labels ["State",
        # "County"] — so the parent is there to disambiguate with.
        for _r in _rows:
            if isinstance(_r, dict) and _r.get("name") and _r.get("lat") is not None:
                adm_idx.setdefault((_r.get("cc"), fold(_r["name"])), []).append(_r)
                # AND UNDER THE NAME WITHOUT ITS KIND, IN A SEPARATE INDEX.
                #
                # GeoNames writes the kind into the name — «Vas County»,
                # «Hefei Shi», «Zvenihorodka Raion» — and FamilySearch does
                # not: it files the Hungarian civil registers under path
                # ["Vas", "Acsád"] with labels ["County", "Town or
                # Registration District"]. The kind is in the LABEL there,
                # which is why the two never met, and 142,713 volumes sat
                # unplaced naming a division this file already held.
                #
                # A SECOND INDEX, NOT MORE KEYS IN THE FIRST, because merging
                # them can only make matching worse: a real division named
                # «Vas» and another named «Vas County» would collide into one
                # ambiguous entry and division_for would start refusing a name
                # it answers correctly today. Tried only after the exact index
                # has nothing, so nothing that works now can break.
                _b = _bare_division(_r["name"])
                if _b and fold(_b) != fold(_r["name"]) and len(fold(_b)) > 2:
                    adm_bare.setdefault((_r.get("cc"), fold(_b)), []).append(_r)
        _amb = sum(1 for v in adm_idx.values() if len(v) > 1)
        print(f"admin divisions  {len(adm_idx):,} keyed, for reading an area "
              f"when no town survives; {_amb:,} names are shared by more than "
              f"one division and need their parent to tell them apart")
        print(f"                 {len(adm_bare):,} also keyed without their kind "
              f"«Vas County» -> «Vas», tried only when the exact name misses")
    except Exception as _e:
        print(f"admin divisions  unavailable ({_e})")

    # AND UNDER THE NAME THE ARCHIVE USES, WHICH IS NOT ENGLISH.
    #
    # Every row in admin-divisions.json carries GeoNames' name for the
    # division, and GeoNames names the world in English: «Tuscany», never
    # «Toscana». «Vienna», never «Wien». «Prague», never «Praha». But
    # FamilySearch's tree names a province the way the archive holding the
    # books names it, so 1,001 Tuscan volumes asked for a region this file
    # already held and were told it does not exist. The kind-stripped index
    # above could not help: the kind was never the problem, the LANGUAGE was.
    #
    # Hungary is the clearest case and the largest. Every county in the file
    # is «Szabolcs-Szatmár-Bereg»; every Hungarian register is filed under
    # «Szabolcs-Szatmár-Bereg vármegye», and vármegye is the word the kingdom
    # used before 1950. Six Hungarian counties head the unplaced list for
    # this one reason.
    #
    # Into the EXACT index, not the bare one, because an alias is a name this
    # division genuinely answers to rather than a guess made by removing a
    # word — see scripts/harvest-admin-names.py for how each one is proved to
    # belong to the division it is filed against.
    try:
        _an = json.load(open("data/admin-names.json"))
        _bykey = {}
        for _r in _rows:
            if isinstance(_r, dict) and _r.get("name"):
                _bykey[_r.get("key")] = _r
        # AN ALIAS MAY NOT MAKE A KEY AMBIGUOUS. The exact index answers a
        # name today by holding exactly one division under it; a second
        # division arriving under the same key makes division_for refuse the
        # name instead, so a key that already works would stop working and the
        # gain would be paid for out of the existing matches. «Luxembourg» is
        # the shape of it — a province of Belgium and a country, and whichever
        # alias arrived second would have silenced the other. Skipped and
        # counted, so the cost of the rule is visible rather than assumed.
        _added = _withname = _collided = 0
        for _k, _forms in (_an.get("aliases") or {}).items():
            _r = _bykey.get(_k)
            if not _r or _r.get("lat") is None:
                continue
            _withname += 1
            for _f in _forms:
                _ff = fold(_f)
                if len(_ff) < 3:
                    continue
                _at = adm_idx.get((_r.get("cc"), _ff))
                if _at is None:
                    adm_idx[(_r.get("cc"), _ff)] = [_r]
                    _added += 1
                elif _r in _at:
                    continue
                else:
                    _collided += 1
        print(f"                 {_added:,} names in the language of the "
              f"archive, for {_withname:,} divisions GeoNames holds only in "
              f"English «Tuscany» -> «Toscana»"
              + (f"; {_collided:,} refused for naming a division this file "
                 f"already answers differently" if _collided else ""))
    except FileNotFoundError:
        print("                 no data/admin-names.json — divisions are "
              "keyed in English only (run scripts/harvest-admin-names.py)")
    except Exception as _e:
        print(f"                 admin names unavailable ({_e})")

    gaz_idx = collections.defaultdict(list)
    try:
        gaz = _gazetteer.places()
    except FileNotFoundError:
        gaz = []
    for g in gaz:
        cc = g.get("k")
        if not cc:
            continue
        for f in {g.get("n", "")} | set(g.get("a") or []):
            cand = fold(f)
            if len(cand) > 2:
                gaz_idx[(cc, cand)].append(g)
    for key in gaz_idx:
        gaz_idx[key].sort(key=lambda g: -(g.get("p") or 0))

    # THE COUNTRY SCOPE HAS TO BEND, OR THE CROSS-BORDER CASE CAN NEVER FIRE.
    #
    # Scoping every lookup to the collection's own countries is what stops
    # "Santa Maria" matching nine countries at once. But it also guarantees
    # that "Italy, Pola and Trieste, Catholic Church Records" — whose tree
    # names Pola, which is Pula in Croatia — can only ever match Italian
    # places. That collection is the reason this atlas exists, and a scope
    # that excludes it defeats the product to avoid a bug.
    #
    # So: the collection's own countries first, always. Only if nothing
    # matches there does it look at the rest of the continent, and then only
    # accepts a name that is UNIQUE across it. "Pola" resolves to exactly one
    # place in Europe and is taken; a name shared by four villages is left
    # unplaced, because a wrong dot is worse than a missing one.
    # WHERE RECORDS ACTUALLY CROSSED, WHICH IS HISTORY AND NOT GEOGRAPHY.
    #
    # Continent was the wrong model. It let a Brazilian collection reach
    # Dominica and a Bolivian one reach the United States, because Latin
    # America shares hundreds of place names — Santa Cruz, Buenavista, La
    # Paz, Concepción, Belém, Colorado, Florida, California — and any two of
    # them agreeing looked like corroboration. Three hundred books went to
    # the wrong country before this.
    #
    # A register crosses a modern border for ONE reason: the jurisdiction
    # that kept it moved. That is a knowable, finite thing, so it is written
    # down rather than inferred. Each group is a filing system whose paper
    # genuinely interleaves across today's borders.
    #
    # THIS LIST IS DELIBERATELY SHORT AND SHOULD GROW ONLY ON EVIDENCE. Latin
    # America is absent not because its borders never moved but because
    # nothing here has yet shown a collection whose books genuinely belong
    # over one — and the cost of guessing wrong is a book on the wrong
    # continent.
    FILING_GROUPS = [
        # Habsburg lands: an Istrian baptism is Croatian in 1863 and filed
        # under Italy, Pola and Trieste in 1915. The case this atlas is for.
        set("AT HU CZ SK SI HR BA RO PL UA IT RS ME".split()),
        # Yugoslavia, which kept parish registers centrally for decades.
        set("HR SI BA RS ME MK".split()),
        # Prussia, Silesia, Pomerania, East Prussia.
        set("DE PL RU LT CZ DK".split()),
        # The Russian Empire and the Soviet Union.
        set("RU UA BY LT LV EE PL MD GE AM AZ KZ FI".split()),
        # Ottoman Europe.
        set("TR GR BG RS MK AL BA RO ME CY".split()),
        # The Nordic union states.
        set("SE NO DK FI IS".split()),
        # The Low Countries and the Rhine.
        set("NL BE LU FR DE".split()),
        # Iberia.
        set("ES PT".split()),
        # These islands, whose civil registration genuinely interleaves.
        set("GB IE IM".split()),
        # The Alpine borderlands.
        set("FR IT CH AT DE".split()),
    ]

    CONTINENT = {}
    for _c, _set in {
        "EU": "AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GI GR HU IS IE IT LV "
              "LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB",
        "AM": "AG AR AW BS BB BZ BM BO BR CA KY CL CO CR CU CW DM DO EC SV GL GD GP "
              "GT GY HT HN JM MQ MX MS NI PA PY PE PR KN LC VC SR TT TC US UY VE",
        "AF": "DZ AO BJ BW BF BI CV CM CF TD KM CD CG CI DJ EG GQ ER SZ ET GA GM GH "
              "GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RE RW ST SN SC SL SO "
              "ZA SS SD TZ TG TN UG ZM ZW",
        "AS": "AF AM AZ BH BD BT KH CN GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO "
              "MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE "
              "UZ VN YE",
        "OC": "AS AU CK FJ PF GU KI MH FM NR NC NZ NU PW PG WS SB TO TV VU",
    }.items():
        for _cc in _set.split():
            CONTINENT.setdefault(_cc, _c)

    def neighbours(ccs):
        """Countries whose records genuinely interleave with these.

        Not the continent — the filing system. A collection filed in a
        country that appears in none of the groups can never cross, which is
        the right default: most national registries are exactly that.
        """
        out = set()
        for g in FILING_GROUPS:
            if g & set(ccs):
                out |= g
        return sorted(out - set(ccs))

    # ONE DOT PER TOWN. Four separate places in this file promote a new dot
    # from the gazetteer or the exonym index, and each was minting an id
    # from the name without asking whether this atlas already draws that
    # town. It already drew 36 of them: Genoa ended up with 1,245 volumes
    # on a new dot and 0 on the old one, 0.0 km away, so whichever a reader
    # clicked first was as likely as not to show an empty page. Agrigento
    # split 716 against 250, Castellammare 1,052 against 57.
    #
    # Name and country alone are not enough — there are two Fultons in the
    # United States a thousand kilometres apart, and they are two towns.
    # The same name, the same country AND within 25 km is one town written
    # down twice.
    # Coordinates of every drawn place, by id — so a name match can be
    # checked against where the two actually are.
    _place_xy = {p["id"]: (p["lat"], p["lon"]) for p in places
                 if p.get("lat") is not None}
    pins = fs_book_places.load()
    existing_by_name = collections.defaultdict(list)
    for _p in places:
        if _p.get("lat") is not None:
            existing_by_name[(_p.get("country"), fold(_p["name"]))].append(_p)

    def already_drawn(name, cc, lat, lon, limit_km=25.0):
        """The id of a place this atlas already draws here, or None."""
        for _p in existing_by_name.get((cc, fold(name)), ()):
            if haversine(lat, lon, _p["lat"], _p["lon"]) <= limit_km:
                return _p["id"]
        return None

    def rough_xy(name, ccs):
        """Roughly where a name is, by any route, or None.

        Only used to sanity-check a match against its own parents, so a
        rough answer is enough and being wrong here costs nothing: it can
        only decline to veto.
        """
        for cand in readings(name):
            fc = fold(cand)
            for cc in ccs:
                g = (gaz_idx.get((cc, fc)) or [None])[0]
                if g and g.get("y") is not None:
                    return (g["y"], g["x"])
                e = exonym_idx.get((cc, fc))
                if e and e.get("y") is not None:
                    return (e["y"], e["x"])
                got = idx.get((cc, fc))
                if got:
                    xy = _place_xy.get(min(got, key=lambda r: r[0])[1].get("id"))
                    if xy:
                        return xy
                # AND THE ADMINISTRATIVE DIVISIONS, WHICH THIS NEVER ASKED.
                #
                # An area level that no settlement answers to — «Forsyth
                # County», «Chittenden County», «Massachusetts», «England» —
                # left this returning None, so parent_anchor found nothing and
                # the 400 km check never ran at all. Those books were not
                # placed carefully; they were placed UNCHECKED, which reads
                # the same in the counts and is not the same thing.
                #
                # 416,699 volumes across 764 area names sit in that gap, and
                # data/admin-divisions.json has held a defensible centre for
                # every one of them the whole time — the file is already open
                # four lines up, for a different purpose.
                #
                # ONLY WHEN THE NAME MEANS ONE DIVISION. Taking the first of
                # several is precisely the fault that made «Alabama» anchor on
                # a village in New York, and an anchor exists to veto: a wrong
                # one refuses a correct book. Where a name is shared, this
                # declines, exactly as division_for does when no parent
                # disambiguates it.
                for _i in (adm_idx, adm_bare):
                    _d = _i.get((cc, fc)) or []
                    if len(_d) == 1 and _d[0].get("lat") is not None:
                        return (_d[0]["lat"], _d[0]["lon"])
        return None

    # Memoised on the path, because the same tree repeats across thousands
    # of volumes and this would otherwise run per book.
    _parent_xy = {}

    def parent_anchor(path, areas, ccs):
        key = tuple(n for n, _ in list(path) + list(areas))
        if key in _parent_xy:
            return _parent_xy[key]
        xy = None
        # Shallowest first: the province or city, not the parish.
        #
        # AND NEVER THE LEVEL THAT PRODUCED THE MATCH. `path[:-1]` already
        # drops the deepest path level for exactly that reason — a name
        # cannot vouch for itself — but when the path is empty the match came
        # from an AREA, and this then anchored on the very area it was
        # checking. The result was a name vetoed against itself:
        #
        #   «Alabama» matched the state and anchored on Alabama, NEW YORK,
        #   1,334 km away, and was refused. «Kent» in a British collection
        #   anchored on Kent, ONTARIO, 5,792 km from Kent in England.
        #   «California» anchored on California, MARYLAND. «Alaska» on
        #   Alaska, WEST VIRGINIA.
        #
        # Measured over 4,000 sampled refusals: 24% were this.
        #
        # Dropping the deepest area when there is no path makes the two
        # halves symmetric, and leaves every other veto exactly as it was —
        # «Архангельское» under Казань › Чистополь still anchors on Казань,
        # because its path is not empty and Казань is not what matched.
        levels = list(areas) + list(path)[:-1] if path else list(areas)[:-1]
        for name, _lab in levels:
            xy = rough_xy(name, ccs)
            if xy:
                break
        _parent_xy[key] = xy
        return xy

    def division_for(cand, cc, areas):
        """The division that `cand` means in `cc`, or None if it is unclear.

        Where a name belongs to one division, that is the answer. Where it
        belongs to several — Wayne County, and a dozen others — the path's
        other area levels are the tiebreak: a book filed under ["North
        Carolina", "Gates County"] names its state one level up. With no
        parent to go on, this refuses rather than guesses, because the
        states are a thousand miles apart and the wrong one is not a near
        miss.
        """
        parents = {fold(n) for n, _l in areas} | {fold(bare(n)) for n, _l in areas}

        def _pick(got):
            if len(got) == 1:
                return got[0]
            if not got:
                return None
            near = [g for g in got if fold(g.get("adm1") or "") in parents]
            if len(near) == 1:
                return near[0]
            # AND THEN THE COLLECTION'S OWN TITLE, WHICH NAMES THE STATE.
            #
            # «Baldwin» is a county in Georgia and one in Alabama, and the
            # path says only «Baldwin» — but the collection is titled
            # «Georgia, County Marriages, 1785-1950», and a book in a Georgia
            # collection filed under Baldwin is in Baldwin County, Georgia.
            # Same for «Kings» in «Canada, Nova Scotia, Marriages» and
            # «Queens» in «Canada, New Brunswick County Deed Registry».
            #
            # This is not a looser standard, it is the standard this file
            # already sets twenty lines further down, where a collection
            # filed under both GE and US is read as American because its
            # title begins «Georgia»: «the title is the corroboration, which
            # is the rule everywhere else in this project».
            #
            # Measured before writing it: 471 of the 472 still-unplaced names
            # that match several divisions get exactly one parent this way.
            # The path's own area levels are tried FIRST and win, because a
            # parent one level up in the same book is better evidence than a
            # word in the title of a collection holding thousands.
            #
            # Whole words only, and never a short one: a two-letter adm1
            # would match inside some other word in every title it met.
            title = cur_title[0]
            if title:
                named = [g for g in got
                         if len(fold(g.get("adm1") or "")) > 3
                         and re.search(r"\b" + re.escape(fold(g["adm1"])) + r"\b",
                                       title)]
                if len(named) == 1:
                    return named[0]
            return None

        # The exact name first, always, so this answers today exactly as it
        # did. Only when GeoNames' spelling of the name does not appear at all
        # is the kind-stripped index consulted — «Vas» for «Vas County» — and
        # it refuses ambiguity by the same rule rather than a looser one.
        exact = adm_idx.get((cc, fold(cand))) or []
        if exact:
            # AMBIGUOUS AND UNRESOLVED STAYS REFUSED. Falling through to the
            # kind-stripped index here would be worse than useless: an exact
            # name matching several divisions means several of that name
            # exist, and picking one out of a different index while ignoring
            # that is how a Vermont register lands in Massachusetts. The
            # second index answers a name the first has never heard of, and
            # nothing else.
            return _pick(exact)
        return _pick(adm_bare.get((cc, fold(cand))) or [])

    def look_in(index, cand, ccs):
        for cc in ccs:
            got = index.get((cc, cand))
            if got:
                return min(got, key=lambda r: r[0])[1], cc
        return None, None

    def is_exonym(place, cand):
        """Did this name match the place under a name that is NOT its own?

        The Istrian crossings are all exonyms: Verteneglio IS Brtonigla,
        Pola IS Pula, Isola d'Istria IS Izola. A collection filed in one
        country naming a place by the other country's word for it is exactly
        the historical filing this atlas exists to expose.

        A crossing earned by an EXACT name match is a different thing
        entirely, and in Latin America it is almost always a coincidence:
        Brazil, Bolivia, Argentina and Uruguay share Santa Cruz, Buenavista,
        La Paz, Concepción, Belém, Colorado and hundreds more. Those put 300
        books onto the wrong continent's states before this test.
        """
        own = {fold(place.get("name") or place.get("n") or "")}
        own.add(fold(bare(place.get("name") or place.get("n") or "")))
        return cand not in own

    def look_abroad(index, cand, wider):
        """Every country on the continent where this name exists.

        Returns {cc: place}. Uniqueness is NOT demanded here — that belongs
        to the decision, not to the evidence. Requiring each level to be
        unique across Europe AND requiring two levels to agree was two
        safeguards multiplied together, and between them they threw away the
        Istrian case they were written to protect: Pola and Buie both name
        more than one European place, so neither could corroborate anything
        and IT->HR collapsed from nine books to one.
        """
        out = {}
        for cc in wider:
            got = index.get((cc, cand))
            if got:
                out[cc] = min(got, key=lambda r: r[0])[1]
        return out

    # THE NAMES A PLACE ANSWERS TO IN ANOTHER LANGUAGE.
    #
    # FamilySearch files Belgian records under Antwerpen and Brussel; the
    # shelf and the gazetteer hold Antwerp and Brussels. A thousand books
    # each were failing on a naming convention rather than a missing place —
    # the same failure this whole atlas exists to fix, happening inside the
    # matcher. scripts/harvest-exonyms.py resolves the forms that actually
    # cost books, and they are consulted at home, before anything foreign.
    try:
        _exo = json.load(open("data/exonyms.json"))["forms"]
    except FileNotFoundError:
        _exo = {}
    exonym_idx = {}
    for _k, _v in _exo.items():
        _cc, _f = _k.split("|", 1)
        exonym_idx[(_cc, _f)] = _v

    def home_exonym(levels, ccs):
        """A local-language form of a place we hold under another name."""
        for name, lab in reversed(levels):
            for cand in readings(name, lab):
                for cc in ccs:
                    e = exonym_idx.get((cc, fold(cand)))
                    if not e:
                        continue
                    # THE COUNTRY OF THE PLACE, NOT OF THE COLLECTION.
                    # The index is keyed by the country a book is FILED
                    # under, because that is all the book tells us. The
                    # record it returns carries the country the place was
                    # actually found in, which for a cross-border hit is a
                    # different country — that is the entire point of
                    # searching the filing group.
                    # Writing the key's country onto the promoted place put
                    # 424 places in the wrong country: 277 Estonian towns
                    # filed as Belarusian, because the collection is
                    # Belarusian, plus Polish, Swiss, Slovak and Czech ones.
                    # Their coordinates were right the whole time, which is
                    # why nothing looked wrong on the map — only the country
                    # pages, the country counts and every "places in X"
                    # figure were.
                    true_cc = e.get("cc") or cc
                    # PREFER THE DOT ALREADY DRAWN — BUT ONLY IF IT IS THE
                    # SAME PLACE. This matched on name alone and threw the
                    # exonym's own coordinates away.
                    #
                    # «Архангельская» is a village in Tatarstan: 193 books
                    # from «Russia, Tatarstan, Church Books», filed under
                    # Казань › Чистополь. The exonym resolved it correctly,
                    # to a settlement, with coordinates. Then this step
                    # looked up the name on the shelf, found Arkhangelskaya
                    # the first-level REGION at 63.71,41.17, and put all 193
                    # on it — fifteen hundred kilometres north, in a
                    # different republic.
                    #
                    # The exonym knows where it means. An existing dot is
                    # only the same place if it is near it.
                    got = idx.get((true_cc, fold(e["n"]))) or idx.get((cc, fold(e["n"])))
                    if got and e.get("y") is not None:
                        near = [g for g in got
                                if _place_xy.get(g[1].get("id")) and
                                haversine(e["y"], e["x"],
                                          *_place_xy[g[1]["id"]]) <= 25.0]
                        got = near or None
                    if got:
                        return min(got, key=lambda r: r[0])[1], true_cc
                    if e.get("y") is None:
                        continue
                    drawn = already_drawn(e["n"], true_cc, e["y"], e["x"])
                    if drawn:
                        return {"id": drawn}, true_cc
                    pid = ("g-" + re.sub(r"[^a-z0-9]+", "-",
                                         fold(e["n"])).strip("-")[:48]
                           + "-" + true_cc.lower())
                    promote.setdefault(pid, {
                        "id": pid, "name": e["n"], "country": true_cc,
                        "lat": e["y"], "lon": e["x"], "from": "wikidata-exonym"})
                    return {"id": pid}, true_cc
        return None, None

    def home_gaz(levels, ccs):
        """The collection's own country, in the gazetteer rather than the shelf.

        A settlement this atlas has not drawn is still a settlement, and the
        gazetteer knows 45,985 of them with coordinates. Searching it at home
        BEFORE looking abroad is the difference between promoting a Czech
        town and inventing a Croatian one.
        """
        for name, lab in reversed(levels):
            for cand in readings(name, lab):
                for cc in ccs:
                    g = (gaz_idx.get((cc, fold(cand))) or [None])[0]
                    if not g:
                        continue
                    drawn = already_drawn(g["n"], cc, g["y"], g["x"])
                    if drawn:
                        return {"id": drawn}, cc
                    pid = ("g-" + re.sub(r"[^a-z0-9]+", "-",
                                         fold(g["n"])).strip("-")[:48]
                           + "-" + cc.lower())
                    promote.setdefault(pid, {
                        "id": pid, "name": g["n"], "country": cc,
                        "lat": g["y"], "lon": g["x"], "from": "gazetteer"})
                    return {"id": pid}, cc
        return None, None

    def resolve_path(index, path, ccs, wider, areas=()):
        """TWO PASSES OVER THE WHOLE PATH, AND THE ORDER IS THE POINT.

        The first cut asked, for each level deepest-first, "in country, then
        abroad" — so the deepest level got its shot abroad before a shallower
        level was tried at home. In "Italy, Pola and Trieste" the deepest
        level is the PARISH CHURCH: Sant'Antonio Taumaturgo, San Giorgio,
        San Martino Vescovo. A church dedication that happens to be the
        unique name of some village elsewhere in Europe would have won
        against Trieste sitting one level up in Italy.

        So: everything at home first, deepest to shallowest. Only when the
        whole path has failed at home does anything look across a border.
        """
        for name, lab in reversed(path):
            for cand in readings(name, lab):
                hit, cc = look_in(index, fold(cand), ccs)
                if hit:
                    return hit, cc, False
        # AND THE GAZETTEER AT HOME, STILL BEFORE ANYTHING FOREIGN. Teplice,
        # Osek, Karlín and Lipová are Czech towns this atlas has not drawn;
        # searching abroad before the home gazetteer sent 39 books to
        # Croatia and 3 to Poland on a namesake. Slavic names repeat right
        # across the Habsburg group, which is why that group may cross at
        # all — so home has to be exhausted first.
        hit, cc = home_gaz(path, ccs)
        if hit:
            return hit, cc, False
        hit, cc = home_exonym(path, ccs)
        if hit:
            return hit, cc, False

        # CROSSING A BORDER NEEDS TWO WITNESSES.
        #
        # A single name matching abroad is not evidence, it is a coincidence
        # waiting to happen. Davor, Bale, Čabar and Borojevići are Croatian
        # villages this shelf has not drawn; each is also the name of a real
        # village in Bosnia, Montenegro, Slovenia. With only the parish level
        # to go on, the Croatian church books landed 79 books in Bosnia and
        # 22 in Montenegro — confidently, uniquely, and wrongly. A wrong dot
        # is worse than a missing one.
        #
        # The true crossing looks different. "Pola › Verteneglio › San Zenone
        # Martire" has TWO levels pointing at Croatia: Pola is Pula, and
        # Verteneglio is Brtonigla. So a crossing is accepted only when at
        # least two distinct levels of the path independently resolve to the
        # same foreign country. That keeps Istria, which is the case this
        # atlas was built for, and refuses the coincidences.
        # EVIDENCE FROM EVERYTHING WE KNOW; DESTINATION FROM THE SHELF.
        #
        # The shelf holds 7,391 places and is thin on exonyms — it does not
        # know Pula answers to "Pola". The gazetteer holds 45,985 and does.
        # Corroboration should draw on both, because the question "does this
        # level also point at Croatia" is about knowledge, not about what we
        # happen to have drawn. Restricting the witnesses to the shelf is
        # what left the Istrian case with one vote and no crossing.
        votes = collections.Counter()
        best, gbest, depth = {}, {}, {}
        levels_abroad = 0
        witnessed, exonym = set(), set()
        # Settlements decide; areas only vouch, so they come last and their
        # places are never taken as the answer.
        ladder = list(reversed(path)) + list(reversed(areas))
        area_from = len(path)
        for lvl, (name, lab) in enumerate(ladder):    # 0 is the deepest
            shits, ghits = {}, {}            # place found per cc is the
            for cand in readings(name):      # most specific one
                shits = look_abroad(index, fold(cand), wider)
                ghits = {cc: g for cc, g in
                         ((cc, (gaz_idx.get((cc, fold(cand))) or [None])[0])
                          for cc in wider) if g}
                if shits or ghits:
                    break
            # TWO LEVELS WITH THE SAME NAME ARE ONE WITNESS, NOT TWO.
            #
            # Brazil has municipalities called Califórnia, Colorado, Flórida,
            # Belém and Buenos Aires, and FamilySearch files a parish under a
            # municipality of the same name — "Califórnia › Califórnia". Both
            # levels matched California in the United States, counted as two
            # independent witnesses, and 141 Bolivian and 239 Brazilian books
            # crossed onto American states and Argentine provinces.
            #
            # Corroboration means two DIFFERENT names agreeing, which is what
            # made Istria trustworthy: Pola is Pula and Verteneglio is
            # Brtonigla, two distinct names both landing in Croatia. The same
            # word twice is one piece of evidence written down twice.
            if (shits or ghits) and fold(name) not in witnessed:
                witnessed.add(fold(name))
                levels_abroad += 1
                for cc, pl in list(shits.items()) + list(ghits.items()):
                    if is_exonym(pl, fold(readings(name)[0] if readings(name) else name)):
                        exonym.add(cc)
            for cc in set(shits) | set(ghits):
                votes[cc] += 1
                depth.setdefault(cc, lvl)
                if lvl >= area_from:
                    continue        # an area voted; it does not get to win
                if cc in shits:
                    best.setdefault(cc, shits[cc])
                if cc in ghits:
                    gbest.setdefault(cc, ghits[cc])
        # TWO LEVELS MUST POINT ABROAD — THEN THE DEEPEST ONE DECIDES.
        #
        # Counting votes per COUNTRY was the wrong shape. "Pola › Isola
        # d'Istria" gives one vote to Croatia (Pola is Pula) and one to
        # Slovenia (Isola d'Istria is Izola): a tie under that rule, refused,
        # eleven real books lost. But the right answer is obvious — the book
        # is FROM the comune and merely FILED under the province.
        #
        # What actually separates that from the false positives is not which
        # country wins, it is how much of the path is foreign at all. Davor,
        # Bale and Čabar are single-level paths whose one name happens to
        # exist in a neighbouring country; nothing else about them points
        # outside Croatia. The Istrian paths are foreign from the province
        # down. So: at least two levels must resolve abroad, and then the
        # DEEPEST of them names the place, because it is the most specific
        # claim in the path.
        # DISTINCT LEVELS, NOT TOTAL VOTES. Summing votes across countries
        # let a SINGLE level clear the bar by matching two countries at once
        # — "Bale" exists in Croatia and Montenegro, so one name counted as
        # two witnesses and put eight Istrian books in Montenegro. The test
        # is how much of the PATH is foreign, so it has to count levels.
        # AND AT LEAST ONE OF THE WITNESSES MUST BE AN EXONYM. Two distinct
        # names agreeing was still not enough where names repeat: Santa Cruz
        # and Buenavista are both real in half of South America. A crossing
        # has to be earned by a place being called something else, which is
        # what a border moving actually leaves behind.
        # TWO WITNESSES MUST AGREE ON THE SAME COUNTRY.
        #
        # This counted levels that matched anywhere abroad, which is not
        # corroboration — it is two independent coincidences. "Catholic ›
        # Teplice › Osek" is a Bohemian parish: Osek resolves to Osijek in
        # Croatia and Teplice to Cieplice in Poland, one vote each, and 39
        # books went to Croatia on the strength of a Polish coincidence
        # agreeing with nothing.
        #
        # Requiring two votes for the WINNING country refuses that, and
        # keeps Brtonigla and Buje, where Verteneglio and the province Pola
        # both point at Croatia.
        #
        # IT ALSO REFUSES IZOLA, and that is the right trade. "Pola › Isola
        # d'Istria" has the province pointing at Croatia and the comune at
        # Slovenia — the evidence genuinely conflicts, because Istria is
        # split between them. Izola is the true answer and this rule cannot
        # prove it, so those 16 books go to the unplaced list rather than
        # onto a dot this matcher guessed. A wrong dot is worse than a
        # missing one, and that principle does not get suspended when the
        # guess would have been right.
        if levels_abroad >= 2 and exonym and votes and max(votes.values()) >= 2:
            top = sorted(votes.items(), key=lambda kv: (depth[kv[0]], -kv[1]))
            if True:
                cc = top[0][0]
                if cc not in exonym:
                    return None, None, False
                if cc not in best and cc not in gbest:
                    return None, None, False     # only an area vouched for it
                if cc in best:
                    return best[cc], cc, True
                g = gbest.get(cc)
                if g:
                    drawn = already_drawn(g["n"], cc, g["y"], g["x"])
                    if drawn:
                        return {"id": drawn}, cc, True
                    pid = ("g-" + re.sub(r"[^a-z0-9]+", "-", fold(g["n"])).strip("-")[:48]
                           + "-" + cc.lower())
                    promote.setdefault(pid, {"id": pid, "name": g["n"],
                                             "country": cc, "lat": g["y"],
                                             "lon": g["x"], "from": "gazetteer"})
                    return {"id": pid}, cc, True

        # LAST OF ALL, THE DISTRICT — AT HOME ONLY, AND ONLY NOW.
        #
        # A district is not where a register was kept, so it must never beat
        # a town. But it beats the WRONG COUNTRY, and that was the choice
        # actually being made: the Czech church books file under
        # Religion > District > Place, and where the place is undrawn only
        # the district remains.
        #
        # It has to come AFTER the crossing test, not before. Placed first
        # it reintroduced the trap it was meant to avoid — "Pola" is an
        # alternate name of Polla in Campania, so the Istrian books would go
        # to Italy instead of crossing to Brtonigla and Izola. The crossing
        # test is strict, two distinct levels with one an exonym, so when it
        # fires it is the better evidence. When it does not, Osek in the
        # district of Teplice is in Bohemia whatever else is true.
        # THE SHELF ONLY, NEVER THE GAZETTEER, for an area.
        #
        # An area name matching a place this atlas has already drawn is
        # sound: that place is a province or a district and the book really
        # is inside it. An area name matching a gazetteer SETTLEMENT is the
        # Polla trap — "Pola" the Istrian province against Polla the town in
        # Campania — and promoting a new dot from a province name is
        # inventing a location, not recording one. Where only the district
        # is left and it is not drawn, unplaced is the honest answer.
        for name, lab in reversed(areas):
            for cand in readings(name, lab):
                hit, cc = look_in(index, fold(cand), ccs)
                if hit:
                    return hit, cc, False
        # THE DIVISION, WHERE THE SHELF HAS NO TOWN AND NEVER WILL.
        # Placed on the province, and SAID so: the dot is named "Udine
        # (province)", because a book placed to a province must not look
        # like a book placed to a parish. The name carries the disclosure
        # into the tooltip, the panel, the page title and the search.
        # AND THE SAME FOR A LEVEL THE LABEL CALLED A TOWN, because the label
        # is not reliable and this was measured, not assumed. 1,001 volumes
        # name «Toscana» under the label «Comune or Frazione» — FamilySearch
        # filing a whole region at the level where a frazione goes. A further
        # 1,664 name Toscana under «Province», and those the area branch above
        # answers perfectly; the 1,001 went to the unplaced list and sat there
        # because a settlement label kept them out of the only index that
        # holds their answer.
        #
        # THIS IS NOT THE POLLA TRAP IN REVERSE. That trap is an AREA name
        # matched against a gazetteer of SETTLEMENTS, which invents a dot:
        # «Pola» the Istrian province landing on Polla the town in Campania.
        # This is the opposite direction — a name matched against the
        # DIVISIONS, which can only ever land on an area this atlas already
        # draws, and the dot it makes says «(province)» on its face.
        #
        # And it is tried LAST, after the shelf and the gazetteer have both
        # missed. A level that names a real town the atlas knows has already
        # matched as a town; only a level nothing else could answer reaches
        # here. So a town sharing a province's name cannot be intercepted —
        # it was answered three branches ago.
        # A DECIDED PLACEMENT ON THE DEEPEST LEVEL BEATS AN AREA ABOVE IT.
        # Fifteen Tver villages (Солодомля, Стерж, Крева ...) were placed by
        # Wikipedia and stood on their own dots until «Тверская губерния» was
        # decided as an area: this loop walks the areas first, found the
        # governorate and returned it, and the placement branch below never
        # ran. The villages' books moved to the governorate and the 15 place
        # pages went. The guard just below only stepped aside for a decided
        # name at the SAME level; a decided name beneath the area it is
        # filed under has to step aside for it as well.
        _deepest = path[0][0] if path else ""
        _deep_decided = bool(_deepest) and any(
            placement_for(_c, _deepest) for _c in ccs)
        for name, lab in ([] if _deep_decided else
                          list(reversed(areas)) + list(reversed(path))):
            for cand in readings(name, lab):
                for _cc in ccs:
                    # A RESEARCHED COUNTY SEAT BEATS A DERIVED CENTRE.
                    #
                    # «A placement never outranks the shelf or the gazetteer»
                    # is the rule, and it is right, because those are evidence
                    # and a placement is a judgement. This branch is neither:
                    # it is a population-weighted average of the towns in a
                    # division, which is a fallback for when NO town in the
                    # path survived. A decided placement is a town that
                    # survived — somebody worked out that King County's
                    # registers are at Seattle, Etowah's at Gadsden, Choctaw's
                    # at Hugo — and letting an average overwrite that trades a
                    # named real town for a point in a field.
                    #
                    # Measured when the kind-stripped index went in and this
                    # guard had not: 101 of 283 decided placements were
                    # intercepted, Seattle among them. The division answer is
                    # still there for every name nobody has decided.
                    if placement_for(_cc, cand):
                        continue
                    # WIKIDATA'S POINT FOR THE ACTUAL PROVINCE BEATS AN
                    # AVERAGE OF ITS TOWNS. Both land on an area and both say
                    # «(area)» on the dot, so this is not a question of
                    # disclosure — it is which point. division_for falls back
                    # to a population-weighted centre of the towns in a
                    # division, which is a fair guess when nothing better
                    # exists; P625 on the province's own item is the province's
                    # own coordinate. And it answers names GeoNames cannot
                    # hold at all, because they no longer exist: Bute County
                    # was dissolved in 1779 and holds 148 books.
                    _ap = None
                    for _r in area_points.get((_cc, fold(cand)), []):
                        _u = _r.get("under")
                        if not _u or any(fold(x) in cur_title[0] for x in _u):
                            _ap = _r
                            break
                    if _ap:
                        _acc = (_ap.get("placeCountry") or _cc).upper()
                        _an = division_label(_ap.get("name") or cand)
                        _dr = already_drawn(_an, _acc, _ap["lat"], _ap["lon"])
                        if _dr:
                            return {"id": _dr}, _acc, False
                        _aid = ("a-" + re.sub(r"[^a-z0-9]+", "-",
                                              fold(_ap.get("name") or cand)
                                              ).strip("-")[:44]
                                + "-" + _acc.lower())
                        promote.setdefault(_aid, {
                            "id": _aid, "name": _an, "country": _acc,
                            "lat": _ap["lat"], "lon": _ap["lon"],
                            "from": "wikidata-area",
                            "why": _ap.get("is", "")})
                        area_placed[0] += 1
                        return {"id": _aid}, _acc, False
                    a = division_for(cand, _cc, areas)
                    if not a:
                        continue
                    pname = division_label(a["name"])
                    drawn = already_drawn(pname, _cc, a["lat"], a["lon"])
                    if drawn:
                        return {"id": drawn}, _cc, False
                    pid = ("a-" + re.sub(r"[^a-z0-9]+", "-",
                                         fold(a["name"])).strip("-")[:44]
                           + "-" + _cc.lower())
                    promote.setdefault(pid, {
                        "id": pid, "name": pname, "country": _cc,
                        "lat": a["lat"], "lon": a["lon"],
                        "from": "admin-division"})
                    area_placed[0] += 1
                    return {"id": pid}, _cc, False

        # MEASURE WHAT THE SHELF-ONLY RULE IS COSTING.
        # «Santo Stefano» under an Austrian Küstenland collection has the
        # path ["Udine", "Santo Stefano"] and the labels ["Province",
        # "Comune or Frazione"]. Udine is the area, and Udine is not drawn on
        # this map — though the gazetteer knows it perfectly well. The rule
        # above refuses to promote a dot from an area name on purpose, to
        # avoid the Polla trap, and the cost of that refusal has never been
        # counted. Counting it here decides whether provincial capitals are
        # worth drawing; it does not place anything.
        for name, lab in reversed(areas):
            for cand in readings(name, lab):
                for _cc in ccs:
                    if gaz_idx.get((_cc, fold(cand))):
                        area_in_gaz[0] += 1
                        return None, None, False
        return None, None, False

    # Counter only — see the note in resolve_path.
    area_in_gaz = [0]
    area_placed = [0]
    far_from_parent = [0]
    reyeared = [0]
    col_titles = {}
    # The title of the collection being walked, folded, for division_for's
    # last disambiguation. A holder rather than an argument because
    # resolve_path sits between the two and has no business carrying it.
    cur_title = [""]
    by_place = collections.defaultdict(list)
    # THIRD CHANCE: THE PLACEMENTS A HUMAN OR A RESEARCH PASS DECIDED.
    #
    # The gazetteer below resolves a name it already holds. It cannot resolve
    # «Kings County» to Brooklyn, «Forsyth County» to Winston-Salem, or any of
    # the other names that are administrative areas rather than settlements —
    # data/gazetteer.json is GeoNames cities5000 and holds no US counties at
    # all. Those names have been sitting in fs-volumes-unplaced.json, 45,668
    # of them holding 1,181,581 volumes, described in that file's own note as
    # «the map's next places» and actioned by nobody.
    #
    # data/unplaced-placed*.json are the decisions: name -> a real point, each
    # with the collection title that corroborates it and a `why` saying how it
    # was decided. They are read here rather than in build.py because this is
    # where a name becomes a place id; wiring them in later would mean
    # inventing a place the matcher never matched.
    #
    # A placement never outranks the shelf or the gazetteer. It is the last
    # thing tried, on names nothing else could answer.
    placements = {}
    # data/unplaced-placed.json is GITIGNORED, so a fresh clone does not have it.
    # Run from a clone without it, the matcher silently dropped 25 decided
    # places (Brooklyn, The Bronx, Terrebonne, Spokane ...) and their pages went
    # 404 once the world file was published. Refuse to run rather than do that.
    if not os.path.exists("data/unplaced-placed.json"):
        sys.exit("data/unplaced-placed.json is missing (it is gitignored: copy it from the "
                 "live Record Atlas folder). Without it 25 decided places vanish from the world file.")
    # AND THE NAMES RESOLVED THROUGH THE NAME A PLACE USED TO HAVE.
    # scripts/match-via-wikipedia.py asks each country's own Wikipedia for the
    # names left in the gaps file and follows its redirects: «Caccavone»
    # redirects to «Poggio Sannita», which is the encyclopaedia's own statement
    # that they are one place rather than a resemblance. Every coordinate it
    # keeps has been put through geo.country_of and agrees with the country the
    # volumes are filed under. Its rows carry `gazetteer`, so the dot that
    # appears is the MODERN place — the old name is a way in, not a second dot.
    for _pf in ("data/unplaced-placed.json", "data/unplaced-placed-2.json",
                "data/unplaced-placed-3.json", "data/fs-volumes-wikipedia.json"):
        if not os.path.exists(_pf):
            continue
        _d = json.load(open(_pf, encoding="utf-8"))
        _rows = _d.get("placed") if isinstance(_d, dict) else _d
        if not isinstance(_rows, list):
            _rows = next((v for v in _d.values() if isinstance(v, list)), [])
        for _r in _rows:
            _n, _cc = _r.get("n"), (_r.get("cc") or "").upper()
            if not _n or _r.get("lat") is None or _r.get("lon") is None:
                continue
            placements.setdefault((_cc, fold(_n)), []).append(_r)
    # A NAME THAT IS TWO PLACES CAN STILL BE PLACED, BOOK BY BOOK. «Ruvo» sits under Bari and under Potenza: Ruvo di Puglia and Ruvo del
    # Monte. A row may carry `under`, a list of words that must appear in the title of the collection the book is in («bari»), and
    # one name may then hold several rows, one per place. A row with no `under` answers every book; the qualified rows are tried
    # first. A book that no row answers stays unplaced, so a half-decided name keeps only the part that is still unknown.
    for _k in placements:
        placements[_k].sort(key=lambda r: 0 if r.get("under") else 1)
    def placement_for(_cc, _name):
        _rows = placements.get((_cc, fold(_name)))
        if not _rows:
            return None
        _t = cur_title[0]
        for _r in _rows:
            _u = _r.get("under")
            if not _u or any(fold(x) in _t for x in _u):
                return _r
        return None
    if placements:
        print(f"placements      {len(placements)} names with a decided point")

    # AND THE AREAS, WHICH ARE NOT PLACEMENTS AND MUST NOT BE MISTAKEN FOR
    # THEM. A placement is a town somebody researched — King County's
    # registers are at Seattle. These are provinces, counties and comarques
    # that Wikidata identified as such: «Toscana», «Abaúj-Torna», 110
    # Philippine provinces, «Bute County, North Carolina» which was dissolved
    # in 1779. They go through division_label like every other area, so the
    # dot says «(area)» and nobody reads a county as a parish.
    #
    # A SEPARATE DICT, because the division branch deliberately steps aside
    # for a decided placement and must NOT step aside for one of these — they
    # are the thing it is for.
    area_points = {}
    try:
        _ad = json.load(open("data/fs-volumes-areas.json", encoding="utf-8"))
        for _r in _ad.get("areas") or []:
            if _r.get("lat") is None or _r.get("lon") is None:
                continue
            area_points.setdefault(((_r.get("cc") or "").upper(),
                                    fold(_r["n"])), []).append(_r)
        for _k in area_points:
            area_points[_k].sort(key=lambda r: 0 if r.get("under") else 1)
        print(f"areas           {len(area_points)} names Wikidata calls a "
              f"province or a county, with the point it holds for them")
    except FileNotFoundError:
        pass

    promote = {}
    crossed = collections.Counter()
    placed_by_decision = 0
    unplaced = collections.Counter()
    unplaced_cc = {}
    unplaced_ccw = {}      # name -> Counter of country -> volumes
    # NOT EVERY NAME WE FAIL TO PLACE IS A GAP IN THE MAP. «不明» is
    # Japanese for unknown and «Propiedades y Testamentos» is a bundle of
    # wills: readings() refuses both, correctly, and yet they were being
    # written into the unplaced list as though somebody should go and find
    # them. 不明 sat at the top of "most wanted" with 2,516 volumes after
    # the very change that made it unmatchable.
    # That list is not decoration — the exonym harvest is demand-driven off
    # it, so every one of these was spending Wikidata queries on a name
    # nothing will ever match. Counted separately, under what they are.
    unplaceable = collections.Counter()
    matched = miss = noname = 0
    seen = set()

    for cid, col in (wp.get("byCollection") or {}).items():
        ccs = [x for x in (live_cc.get(cid) or col.get("cc") or []) if x != "*"]
        # A US STATE IS NOT THE COUNTRY OF THE SAME NAME.
        # 36 collections titled «Georgia, Probate Records», «Georgia, Death
        # Index» and their like are filed under BOTH GE and US, and ccs[0]
        # took GE — so every unplaced name out of them was reported as
        # Georgian: «Greene GE» with 2,180 volumes, «Wayne GE» with 1,910,
        # both of them counties in Alabama. The books were never Georgian and
        # the collection's own title says so in its first word.
        # The title is the corroboration, which is the rule everywhere else
        # in this project: where it names a US state and the collection also
        # claims the US, the US comes first.
        if len(ccs) > 1 and "US" in ccs:
            _t0 = (col.get("title") or col.get("name") or "").split(",")[0].strip()
            if _t0 in US_STATE_NAMES:
                ccs = ["US"] + [x for x in ccs if x != "US"]
        cur_title[0] = fold(col.get("title") or col.get("name") or "")
        for v in col.get("volumes", []):
            raw = v.get("path") or []
            labels = v.get("labels") or []
            conf = None
            path, areas = [], []
            for i, name in enumerate(raw):
                if not name:
                    continue
                lab = labels[i] if i < len(labels) else None
                if lab and IS_RELIGION.search(lab):
                    conf = name
                    continue
                if lab and NOT_A_PLACE.search(lab):
                    continue
                if lab and IS_AREA.search(lab):
                    areas.append((name, lab))   # may vouch, may not win
                    continue
                path.append((name, lab))
            if not path and not areas:
                # NOTHING USABLE AT ALL — no town, no province, no county.
                #
                # This used to read `if not path`, which sent every volume
                # whose only level was an AREA straight into the "no place
                # at all" counter without ever calling resolve_path. That is
                # where the division lookup lives, and its first loop simply
                # does nothing on an empty path, so those books could have
                # been read all along. 626,860 of them were falling past it.
                #
                # The measurement that proved this is what it replaced: a
                # counter that split "nothing at all" from "an area and no
                # town". Its whole purpose was to decide whether reading an
                # area was worth building, the answer was 626,860 volumes,
                # and it has now been built. A counter that can only report
                # zero is worse than no counter, so it is gone.
                noname += 1
                continue
            wider = neighbours(ccs)
            hit, hit_cc, abroad = resolve_path(idx, path, ccs, wider, areas)
            if not hit:
                # Try the gazetteer before giving up on it.
                for name, lab in reversed(path):
                    for cand in readings(name, lab):
                        for cc in list(ccs):
                            got = gaz_idx.get((cc, fold(cand)))
                            if got:
                                g = got[0]
                                drawn = already_drawn(g["n"], cc, g["y"], g["x"])
                                if drawn:
                                    hit = {"id": drawn}
                                    break
                                pid = "g-" + re.sub(r"[^a-z0-9]+", "-",
                                                    fold(g["n"])).strip("-")[:48] \
                                      + "-" + cc.lower()
                                hit = {"id": pid}
                                promote.setdefault(pid, {
                                    "id": pid, "name": g["n"], "country": cc,
                                    "lat": g["y"], "lon": g["x"],
                                    "from": "gazetteer"})
                                break
                        if hit:
                            break
                    if hit:
                        break
            if not hit:
                # The decided placements, keyed on the same «deepest» name
                # that would otherwise be reported as unplaced.
                _deep = (path[0][0] if path else (areas[0][0] if areas else ""))
                for _cc in list(ccs):
                    _pl = placement_for(_cc, _deep) if _deep else None
                    if not _pl:
                        continue
                    _drawn = already_drawn(_pl.get("gazetteer") or _deep, _cc,
                                           _pl["lat"], _pl["lon"])
                    if _drawn:
                        hit = {"id": _drawn}
                    else:
                        # THE DOT GOES WHERE THE GROUND IS, NOT WHERE THE BOOK
                        # IS FILED. Normally those agree. They do not for a
                        # parish in County Londonderry that FamilySearch files
                        # under Ireland, or a Luxembourg commune filed under
                        # France, or San Michele di Postumia, which was Italian
                        # when its register was written and has been Slovene
                        # since 1947. A placement may therefore name the country
                        # its POINT is in, and that is the one the place is
                        # filed under — which is geo.py's rule, not an exception
                        # to it. The volume still reaches the dot, because the
                        # lookup above is keyed on the name as the book is filed.
                        _pcc = (_pl.get("placeCountry") or _cc).upper()
                        _pid = ("p-" + slug(_pl.get("gazetteer") or _deep)
                                + "-" + _pcc.lower())
                        hit = {"id": _pid}
                        promote.setdefault(_pid, {
                            "id": _pid, "name": _pl.get("gazetteer") or _deep,
                            "country": _pcc, "lat": _pl["lat"], "lon": _pl["lon"],
                            "from": "placement", "why": _pl.get("why", "")})
                    placed_by_decision += 1
                    break

            if not hit:
                miss += 1
                # REPORT THE TOWN, NOT THE CHURCH. Counting the deepest
                # level put Inmaculada Concepción at the head of "the map's
                # next places" with 2,381 books — aggregating unrelated
                # parishes in dozens of towns under one saint, and naming
                # something nobody can add. The shallowest level is the
                # settlement, which makes the list a list of towns.
                deepest = (path[0][0] if path else
                           (areas[0][0] if areas else ""))
                if not deepest:
                    continue
                if not readings(deepest):
                    unplaceable[deepest] += 1
                else:
                    unplaced[deepest] += 1
                    # WHERE THE BOOKS ARE, NOT WHERE THE NAME FIRST MATCHED.
                    # This was setdefault(ccs[0]), so a name kept whichever
                    # country happened to be processed first and never
                    # reconsidered. «Bibb», «Baldwin» and «Blount» are
                    # counties in Alabama and were reported as Australian;
                    # «Essex» and «Warren» as Canadian. Counting instead, and
                    # taking the country holding the most volumes for that
                    # name, answers the question the field is actually for.
                    if ccs:
                        unplaced_ccw.setdefault(deepest, collections.Counter())[ccs[0]] += 1
                continue
            # A SHELF MARK IS NOT A YEAR, and the harvester's fix only helps
            # collections walked after it. These rows are already on disk:
            # "V. 3077-1-2027, 1937" is call number 3077-1-2027 for 1937, and
            # reading 2027 as a date gave three books ending after the
            # present. Drop a span that runs past this year rather than
            # publish a date that cannot be true.
            # AND A FLOOR, FOR THE SAME REASON AS THE CEILING ABOVE.
            # «д. 1000» is file 1000 and was being read as the year 1000,
            # so an 1901 register showed as «1000–1901». The harvester is
            # fixed, but these rows are already on disk and only a re-walk
            # would clear them. 1450 is below the earliest span this atlas
            # actually holds, Croatia's church books at 1516.
            # Re-derived from the title every pass, so the correction
            # reaches the 2.5 million rows already on disk instead of
            # waiting on a re-walk that would cost a week of API calls.
            _f, _t = years_in_title(v.get("t"), THIS_YEAR)
            if _f and (_f, _t) != (v.get("from"), v.get("to")):
                v = dict(v, **{"from": _f, "to": _t})
                reyeared[0] += 1
            if (v.get("to") or 0) > THIS_YEAR or (v.get("from") or 0) > THIS_YEAR \
               or (0 < (v.get("from") or 0) < 1450) or (0 < (v.get("to") or 0) < 1450):
                v = dict(v, **{"from": None, "to": None})
            # A BOOK MUST LAND NEAR ITS OWN PARENTS.
            # «Архангельская» is one of many Russian villages of that name.
            # Its path says Казань › Чистополь — Tatarstan — and the match
            # put 193 books on Arkhangelsk oblast, fifteen hundred
            # kilometres north, because the name matched and nothing
            # checked the geography. Correcting that one lookup only moved
            # them to a third Архангельская, in Krasnodar, because a name
            # alone cannot say which is meant.
            # The parents can. Where a shallower level of the same path
            # resolves to a rough position and the match sits more than
            # 400 km from it, this refuses: the book stays unplaced, which
            # is the honest answer, and a wrong dot is worse than a missing
            # one.
            anchor_xy = parent_anchor(path, areas, ccs)
            hit_xy = _place_xy.get(hit.get("id")) or (
                (promote[hit["id"]]["lat"], promote[hit["id"]]["lon"])
                if hit.get("id") in promote else None)
            if anchor_xy and hit_xy and haversine(*anchor_xy, *hit_xy) > 400:
                far_from_parent[0] += 1
                continue

            matched += 1
            if abroad and hit_cc:
                crossed[(ccs[0] if ccs else "?") + "\u2192" + hit_cc] += 1
            # A book whose own pages put it elsewhere goes there, whatever
            # its parish name matched (data/fs-book-places.json).
            pid = fs_book_places.place_for(pins, v.get("wp"), hit["id"],
                                           _place_xy)
            # One book can be reached by more than one route through the
            # tree; the waypoint id is the book, so dedupe on it.
            key = (pid, v.get("wp") or v["t"])
            if key in seen:
                continue
            seen.add(key)
            # WRITTEN LEAN, BECAUSE THIS FILE IS 60 MB AND GROWING.
            # GitHub warns above 50 MB and refuses above 100, and the harvest
            # is not finished. Three quarters of the fat was avoidable:
            #   `url`      26.7% of the file, and every one of 50,000 sampled
            #              was exactly the prefix plus `wp`. Derived on read.
            #   `colTitle` 14.9%, the same collection title written out on
            #              each of 2.8 million rows. Interned into one map.
            #   crossed / filedCc were written as null on every row to carry
            #              about two hundred crossings. Omitted when absent.
            by_place[pid].append({
                "t": v["t"], "from": v.get("from"), "to": v.get("to"),
                "wp": v.get("wp"),
                "col": cid,
                "conf": conf,
                # True when the book was found by looking outside the
                # countries its collection is filed under. This is the
                # finding, not an edge case.
                **({"crossed": True,
                    "filedCc": (ccs[0] if ccs else None)} if abroad else {}),
                "in": " › ".join(raw),
            })
            col_titles[cid] = col.get("title")

    total = matched + miss + noname
    dump({
        "source": "FamilySearch records waypoint API",
        # THE LICENCE, BECAUSE THE NOTE BELOW IS NOT ONE.
        # This file said "Titles are FamilySearch's" in prose and declared no
        # licence field, so check-data.py failed it — rightly: a licence stated
        # inside a sentence cannot be read by the page that has to tell a
        # reader what they are taking. Its two siblings, fs-volumes.json and
        # fs-waypoints.json, both carry this exact string; the world-scale one
        # was written later and missed it. Fixed here rather than only in the
        # file, because the file is gitignored and regenerated.
        "licence": "FamilySearch catalogue metadata (not an open licence)",
        "note": ("One row per book, on the place its waypoint path names. "
                 "Matched deepest-first and only within the collection's own "
                 "countries. Titles are FamilySearch's."),
        "harvested": wp.get("harvested"),
        # ONE STAMP ACROSS ALL THREE OUTPUTS OF THIS RUN, so that a stale one
        # can be SEEN rather than inferred from a headline looking wrong.
        #
        # data/fs-volumes-world.json.gz is gitignored and lives as a release
        # asset — 740 MB of waypoints are not in a checkout, so no runner can
        # rebuild it. Its two siblings, promote and unplaced, ARE committed.
        # Re-running the matcher locally and pushing therefore ships new
        # committed data against whatever artefact the release still holds,
        # and nothing says so: the 7 October deploy was green and put
        # «52,964 places · 2,780,922 record volumes» on the live site, every
        # new place present and its books missing, because the artefact was
        # nine days older than the promote file beside it. Lower than the
        # 2,893,805 it replaced, from a build that passed every gate.
        #
        # check-data.py compares this against the committed promote file and
        # stops the build, naming the one command that fixes it.
        "run": RUN_STAMP,
        "counts": {"places": len(by_place),
                   "volumes": sum(len(v) for v in by_place.values()),
                   "matched": matched, "unmatched": miss,
                   "noPathName": noname,
                   "unplacedButAreaIsInTheGazetteer": area_in_gaz[0],
                   "placedOnAnAdminDivision": area_placed[0],
                   "refusedAsFarFromItsParent": far_from_parent[0],
                   "spansRederivedFromTheTitle": reyeared[0]},
        # The collection titles, once each, instead of on 2.8 million rows.
        "colTitles": col_titles,
        "byPlace": {k: v for k, v in sorted(by_place.items())},
    }, OUT, lines_key="byPlace")

    dump({
        "note": ("Settlements FamilySearch has books for and this atlas has "
                 "never heard of — the map's next places, commonest first."),
        "run": RUN_STAMP,
        "counts": {"names": len(unplaced), "volumes": sum(unplaced.values()),
                   "unplaceable_names": len(unplaceable),
                   "unplaceable_volumes": sum(unplaceable.values())},
        # EVERY name, not the top 4,000. The exonym harvest is demand-driven
        # off this list, so a name missing from it can never be looked up: the
        # 27,530 names below the cut were carrying 200,641 books that nothing
        # was even trying to place. The file is a work list; it can be long.
        "names": [{"n": n,
                   "cc": (unplaced_ccw[n].most_common(1)[0][0]
                          if unplaced_ccw.get(n) else unplaced_cc.get(n, "")),
                   "volumes": c}
                  for n, c in unplaced.most_common()],
        "unplaceableNote": ("Values this matcher refuses on sight — «unknown» in "
                            "several languages, and record types like a binding or "
                            "a bundle of wills. They are not missing towns and "
                            "nothing should go looking for them."),
        "unplaceable": [{"n": n, "volumes": c} for n, c in unplaceable.most_common(200)],
    }, GAPS)

    dump({
        "note": ("Settlements the gazetteer knows, with coordinates, that "
                 "FamilySearch has books for and this shelf had not drawn. "
                 "Promoted to places so the books have somewhere to land."),
        "run": RUN_STAMP,
        "counts": {"places": len(promote)},
        "places": sorted(promote.values(), key=lambda x: x["id"]),
    }, PROMOTE)

    print(f"{total:,} volumes considered")
    print(f"  {matched:,} matched a place "
          f"({100*matched/max(total,1):.0f}%), of which "
          f"{len(promote):,} are new dots promoted from the gazetteer")
    if reyeared[0]:
        print(f"  {reyeared[0]:,} spans re-read from the title, where a shelf "
              f"number had been taken for a year")
    if far_from_parent[0]:
        print(f"  {far_from_parent[0]:,} refused for landing more than 400 km "
              f"from the province or city their own path names")
    if area_placed[0]:
        print(f"  {area_placed[0]:,} placed on a province or region, named as such, "
              f"because no town survived in their path")
    print(f"  {miss:,} named a place this atlas does not hold"
          + (f", and {area_in_gaz[0]:,} of those name an AREA the gazetteer "
             f"knows and this shelf does not draw (Udine, and its like)"
             if area_in_gaz[0] else ""))
    print(f"  {noname:,} had nothing usable in their path at all")
    print(f"\n{sum(len(v) for v in by_place.values()):,} distinct books on "
          f"{len(by_place):,} places -> {OUT}")
    if placed_by_decision:
        print(f"{placed_by_decision:,} volumes placed from the decided "
              f"placements that no gazetteer could answer")
    print(f"{len(unplaced):,} unknown place names -> {GAPS}")
    print(f"{len(promote):,} promoted places -> {PROMOTE}")
    if crossed:
        print("\n  books found across a border, where the collection is filed "
              "under one country and the book belongs to another:")
        for k, v in crossed.most_common(12):
            print(f"      {k}  {v}")
    if unplaced:
        print("  most wanted: " + ", ".join(
            f"{n} ({c})" for n, c in unplaced.most_common(6)))


if __name__ == "__main__":
    main()
