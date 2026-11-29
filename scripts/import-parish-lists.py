#!/usr/bin/env python3
"""Turn six harvested lists of parish books into one compact file per holder: data/parish-lists/<id>.json.

    python3 scripts/import-parish-lists.py /path/to/harvest

The harvest folder holds one coverage-claims-<name>.json per list (one claim per book or archive unit). A claim per book would put
thousands of rows against every place in a country, so the claims are NOT loaded as coverage claims. Here they become one row per
parish: its name as the source writes it, what tells it apart from a namesake (province, confession, district), the first and last
year stated, how many entries the source's list has for it, the kinds of record those entries name, and the address of the list.
Nothing is guessed: a year the source does not give is left out, no parish is given coordinates or a present-day country, and a
record kind that is not recognised is counted as «other parish papers». No person's name is read or written.
"""
import collections, json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "parish-lists")

# the order a reader meets them in, and the words each language uses
KINDS = [
    ("births and baptisms", r"syntyn|kastet|родивш|urodz|chrzt|\bur\.|battesim|\bnati\b|\bnascit"),
    ("marriages", r"vihit|kuulut|avioli|бракосоч|ślub|śłub|śl\.|małż|zaślub|zapowied|matrimon"),
    ("deaths and burials", r"kuol|haudat|умерш|zgon|zg\.|pogrzeb|zmarł|\bmort|defunt"),
    ("household and communion books", r"rippikirj|lastenkirj|kinkerikirj|ripitet|ehtoollisella|v[aä]kiluku|v[aä]estöluettelo|perheluettelo|ikäkirja|anime|animarum|anagraf|komunik|spowiad"),
    ("confirmations", r"rippilap|konfirm|cresim|bierzm"),
    ("moves in and out", r"muutt"),
    ("indexes", r"indeks|skorowidz|indic[ei]\b|repertor|rubric|hakemist|aakkosel"),
    ("church registers, kind not stated", r"^метрические книги$|^metrikka$"),
]
OTHER = "other parish papers"

PROVINCE = {"ahvenanmaa": "Åland", "etela-karjala": "South Karelia", "etela-pohjanmaa": "South Ostrobothnia", "etela-savo": "South Savo",
            "inkeri": "Ingria", "ita-uusimaa": "Eastern Uusimaa", "kainuu": "Kainuu", "kanta-hame": "Tavastia Proper", "keski-pohjanmaa": "Central Ostrobothnia",
            "keski-suomi": "Central Finland", "kymenlaakso": "Kymenlaakso", "lappi": "Lapland", "luovutettu": "Ceded territory", "muut": "Other",
            "ortodoksiset": "Orthodox", "paijat-hame": "Päijänne Tavastia", "pirkanmaa": "Pirkanmaa", "pohjanmaa": "Ostrobothnia",
            "pohjois-karjala": "North Karelia", "pohjois-pohjanmaa": "North Ostrobothnia", "pohjois-savo": "North Savo", "satakunta": "Satakunta",
            "uusimaa": "Uusimaa", "varsinais-suomi": "Southwest Finland"}


def kinds_of(ledger):
    low = ledger.lower().strip()
    return [k for k, rx in KINDS if re.search(rx, low)] or [OTHER]


def fold(s):
    s = s.lower().replace("ł", "l")
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def sshy(c):
    return c["places"][0]["name"], PROVINCE.get(c.get("province"), c.get("province") or ""), c.get("parishPage") or c["url"]


def agad(c):
    name, *rest = c["places"][0]["name"].split(" - ")
    return name, " · ".join(rest), c.get("catalogue") or c["url"]


def belarus(c):
    full, short = c["places"][0]["name"], c["places"][0]["short"]
    where = full[len(short):].lstrip(" ,") if full.startswith(short) else ""
    name = short if where else full
    return name, " · ".join(x for x in (where, c.get("confession", "")) if x), c["url"]


def szczecin(c):
    name, *rest = c["places"][0]["name"].split(" - ")
    return re.sub(r"\s*/\s*", " / ", name), " · ".join(rest), c["url"]


def pordenone(c):
    full, short = c["places"][0]["name"], c["places"][0]["short"]
    return short, full[len(short):].strip(" ()"), c["url"]


def venice(c):
    return c["places"][0]["short"], "", c["url"]


# id, harvest file, provider in data/providers.json, countries whose page should offer the list, how a row is read, and the words
LISTS = [
    ("finland-sshy", "nordic-baltic/coverage-claims-sshy.json", "sukuhistoria-fi", ["FI", "RU", "SE"], sshy, {
        "title": "Finland: church books online, by parish", "holder": "Finnish Family History Association (SSHY)", "lang": "fi",
        "licence": "Free to use with credit",
        "terms": "The association says its publicly available material may be used, copied and linked freely if the source is named.",
        "termsUrl": "https://www.sukuhistoria.fi/sshy/sivut_eng/ukk.htm",
        "credit": "Source: Suomen Sukuhistoriallinen Yhdistys ry, the Finnish Family History Association (sukuhistoria.fi).",
        "what": "Church books the association shows on its public parish pages. Members' pages are not included.",
        "unit": "books"}),
    ("agad-warsaw", "poland-east/coverage-claims-agad.json", "agad", ["PL", "UA"], agad, {
        "title": "Former eastern Poland: parish and community registers at AGAD, Warsaw", "holder": "Archiwum Główne Akt Dawnych (AGAD)", "lang": "pl",
        "licence": "No licence stated",
        "terms": "No licence is stated. The inventories say property rights belong to the State Treasury. These are facts about which units the archive holds.",
        "what": "Units listed in eleven of the archive's inventories of metrical books, mostly from parishes now outside Poland.",
        "unit": "units"}),
    ("belarus-archives", "poland-east/coverage-claims-belarus.json", "belarus-archives-department", ["BY", "LT", "PL"], belarus, {
        "title": "Belarus: church registers held in Minsk and Grodno, by church", "holder": "Department for Archives and Records Management, Belarus", "lang": "ru",
        "licence": "No licence stated",
        "terms": "No licence is stated and the site carries a copyright notice. These are facts about which registers the archives hold.",
        "what": "The department's published lists of Orthodox, Greek Catholic and Roman Catholic registers, in Russian. Some churches are now in Lithuania or Poland, and some Grodno entries may repeat one another.",
        "unit": "list entries"}),
    ("szczecin-archive", "poland-east/coverage-claims-szczecin.json", "pl-archiwum-panstwowe-w-szczecinie", ["PL"], szczecin, {
        "title": "Western Pomerania: parish and civil registers at the State Archive in Szczecin", "holder": "Archiwum Państwowe w Szczecinie", "lang": "pl",
        "licence": "No licence stated",
        "terms": "No licence is stated. These are facts about which registers the archive holds.",
        "what": "The archive's lists of 2011: registers, duplicates and civil registry books. Later additions are not in them.",
        "unit": "list entries"}),
    ("venice-patriarchate", "adriatic/coverage-claims-aspv.json", "it-archivio-storico-del-patriarcato-di-venezia", ["IT"], venice, {
        "title": "Venice: parish registers copied for the Patriarchate archive's study room", "holder": "Archivio storico del Patriarcato di Venezia", "lang": "it",
        "licence": "No licence stated",
        "terms": "No licence was found. These are facts about which register series exist as copies.",
        "what": "Parishes whose register series are listed as reproduced digitally, to be read in the archive's study room. The list gives no overall years.",
        "unit": "list entries"}),
    ("concordia-pordenone", "adriatic/coverage-claims-asdpn.json", "it-concordia-pordenone-archivio-storico-diocesano", ["IT"], pordenone, {
        "title": "Friuli: parish archives held by the diocese of Concordia-Pordenone", "holder": "Archivio storico diocesano di Concordia-Pordenone", "lang": "it",
        "licence": "No licence stated",
        "terms": "No licence is stated. These are facts about which parish archives the diocesan archive holds.",
        "what": "Parishes whose archives are deposited with the diocese, which issues certificates from them on request, for a fee. The page gives no years.",
        "unit": "list entries"}),
]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    os.makedirs(OUT, exist_ok=True)
    for lid, path, provider, countries, read, words in LISTS:
        src = json.load(open(os.path.join(sys.argv[1], path), encoding="utf-8"))
        bag = {}
        for c in src["collections"]:
            name, qual, url = read(c)
            name, qual = " ".join(name.split()), " ".join(qual.split())
            p = bag.setdefault((name, qual), {"n": name, "q": qual, "from": None, "to": None, "count": 0, "kinds": collections.Counter(), "urls": collections.Counter()})
            p["count"] += 1
            p["urls"][url] += 1
            if c.get("from"):
                p["from"] = min(p["from"] or c["from"], c["from"])
            if c.get("to"):
                p["to"] = max(p["to"] or c["to"], c["to"])
            for k in {k for led in c.get("ledgers") or [] for k in kinds_of(led)}:
                p["kinds"][k] += 1
        order = [k for k, _ in KINDS] + [OTHER]
        rows = []
        for key in sorted(bag, key=lambda k: (fold(k[0]), fold(k[1]))):
            p = bag[key]
            urls = [u for u, _ in sorted(p["urls"].items(), key=lambda x: (-x[1], x[0]))]
            row = {"n": p["n"]}
            if p["q"]:
                row["q"] = p["q"]
            if p["from"]:
                row["from"] = p["from"]
            if p["to"]:
                row["to"] = p["to"]
            row["count"] = p["count"]
            row["kinds"] = [k for k in order if p["kinds"][k]]
            row["url"] = urls[0]
            if len(urls) > 1:
                row["more"] = urls[1:6]
            rows.append(row)
        doc = {"id": lid, "provider": provider, "countries": countries, "source": src["source"], "endpoint": src["endpoint"], "harvested": src["harvested"],
               **words, "counts": {"parishes": len(rows), "entries": len(src["collections"])}, "parishes": rows}
        with open(os.path.join(OUT, lid + ".json"), "w", encoding="utf-8") as f:
            json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
            f.write("\n")
        other = sum(1 for r in rows if OTHER in r["kinds"])
        print(f"{lid:22} {len(src['collections']):>6} entries -> {len(rows):>5} parishes; {other} with other papers; "
              f"{os.path.getsize(os.path.join(OUT, lid + '.json')) // 1024} KB")


if __name__ == "__main__":
    main()
