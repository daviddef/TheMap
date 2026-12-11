#!/usr/bin/env python3
"""Which office holds the records for a place: `held_by` on a place's detail file (corpus-24h, 11 Dec 2026).

The data is data/jurisdictions/<CC>.json (scripts/jurisdictions.py): official texts that say which office covers which area. Each cover row
there that was joined to an Atlas place (country AND administrative unit agree, never a name alone) carries the place's id in `places`. This
module turns those joins into, for each place, a short list:

    {office, kind, what, area, source, url, read, note[, via][, provider][, contact]}

and the place page says «Records for this place are held by <office> (stated by <source>, read <date>)». Never «nearest».

  HR  the matični ured (civil register office) whose matično područje is the place's općina or grad (Uredba, NN 97/2023, art. 3).
  SI  the upravna enota whose page lists the place's občina (gov.si), and, through that upravna enota, the regional archive whose founding
      act lists the upravna enota. The second hop is a join of two official lists on the unit's name; a unit that does not match exactly one
      archive cover is left without an archive line, never guessed.
  PL, CZ  not wired: the Atlas holds almost no PL or CZ places and none carries a TERYT or RUIAN code (see docs in the report).

`provider` is an explicit link to the office's own row in providers.json, written in data/jurisdictions/_links.json with the reason; a
`contact` is the id of a row in the contacts layer whose `ids` carry `provider:<that id>` and which can be written to or rung. Nothing is
linked by a name that merely looks alike.

    python3 scripts/held_by.py check      # the rules the data gate runs, and the counts the floors stand on
    python3 scripts/held_by.py PLACE_ID   # what the build would put on that place
"""
import json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, "data", "jurisdictions")
WIRED = ("HR", "SI")   # PL and CZ stay unwired until places carry TERYT / RUIAN codes

# What each set says, and does not say, in the words the page uses. They paraphrase the `limits` of the set in the data file; the test keeps
# every set that is wired in this table.
KIND = {"hr-matični-uredi": "register office", "si-upravne-enote-obcine-naselja": "administrative unit", "si-archives-upravne-enote": "regional archive"}
WHAT = {
    "hr-matični-uredi": "keeps the state registers of births, marriages and deaths for this općina or grad",
    "si-upravne-enote-obcine-naselja": "the administrative unit whose page lists this občina; by the law on the central register the upravne enote keep the civil "
                                       "registers (the law says so, the page does not)",
    "si-archives-upravne-enote": "the regional archive whose founding act covers this upravna enota",
}
NOTE = {
    "hr-matični-uredi": "Present-day area, in force since 1 January 2024. Older books may have moved to the state archive.",
    "si-upravne-enote-obcine-naselja": "Names the unit and its občine; whether a given old register is still there is not stated.",
    "si-archives-upravne-enote": "Names the archive's area; whether it holds a given register is not stated.",
}


def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = s.replace("ł", "l").replace("đ", "d").replace("ø", "o")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def load_docs(folder=DIR):
    docs = {}
    for cc in WIRED:
        path = os.path.join(folder, cc + ".json")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as fh:
                docs[cc] = json.load(fh)
    return docs


def load_links(folder=DIR):
    path = os.path.join(folder, "_links.json")
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)["links"]


def contact_ids(rows):
    """{provider id: id of a contact row that can be written to or rung}, from the contacts layer's rows (core.REACH)."""
    out = {}
    for r in rows:
        if any(r.get(k) for k in ("email", "tel", "post", "form")):
            for i in r.get("ids") or []:
                if i.startswith("provider:"):
                    out.setdefault(i[9:], r["id"])
    return out


def _entry(office, set_, doc, area, **extra):
    e = {"office": office["name"], "kind": KIND[set_["id"]], "what": WHAT[set_["id"]], "area": area,
         "source": set_["source"]["title"], "url": office["source_url"], "read": doc["read"], "note": NOTE[set_["id"]]}
    e.update({k: v for k, v in extra.items() if v})
    return e


def build(docs, place_ids, links=None, contacts=None):
    """{place id: [entries]}. `place_ids` is the set of places the atlas has: a join naming a place that is gone is an error, not a skip."""
    links, contacts = links or {}, contacts or {}
    got, gone = {}, []

    def put(pid, e):
        if pid not in place_ids:
            gone.append(pid)
            return
        lst = got.setdefault(pid, [])
        if not any(x["office"] == e["office"] for x in lst):
            lst.append(e)

    def provider_of(office):
        pid = links.get(office["id"], {}).get("provider")
        return {"provider": pid, "contact": contacts.get(pid)} if pid else {}

    if "HR" in docs:
        d = docs["HR"]
        for s in d["sets"]:
            for o in s["offices"]:
                for c in o["covers"]:
                    for pid in c.get("places") or []:
                        put(pid, _entry(o, s, d, f"matično područje {c['name']}", **provider_of(o)))
    if "SI" in docs:
        d = docs["SI"]
        ue_set = next(s for s in d["sets"] if s["id"] == "si-upravne-enote-obcine-naselja")
        ar_set = next(s for s in d["sets"] if s["id"] == "si-archives-upravne-enote")
        archive_of = {}   # folded unit name -> [(the unit's name as the act writes it, archive office)]
        for a in ar_set["offices"]:
            for c in a["covers"]:
                if c["level"] == "upravna enota":
                    archive_of.setdefault(fold(c["name"]), []).append((c["name"], a))
        for o in ue_set["offices"]:
            # THE HEADING THE HARVEST KEPT IS NOT A NAME («Občini in naselja Upravne enote Ajdovščina», nine variants), but the page's address is:
            # .../upravne-enote/<slug>/. The unit is named as the founding act names it, and matched to it through the slug.
            found = archive_of.get(fold(o["slug"].replace("-", " ")), [])
            if len(found) != 1:
                continue   # a unit the act does not name exactly once: no line, rather than a guessed name
            unit, a = found[0]
            ue = {**o, "name": f"Upravna enota {unit}"}
            for c in o["covers"]:
                for pid in c.get("places") or []:
                    put(pid, _entry(ue, ue_set, d, f"občina {c['name']}",
                                    source=f"gov.si, Upravne enote: «Občine in naselja upravne enote {unit}»"))
                    put(pid, _entry(a, ar_set, d, f"upravna enota {unit}", via=ue["name"], **provider_of(a),
                                    source=f"founding act of {a['name']}, {a['act']}"))
    if gone:
        raise SystemExit(f"data/jurisdictions names places the atlas does not have: {sorted(set(gone))[:10]}")
    return got


def problems(docs, got, places_by_id=None, providers=None, links=None):
    bad = []
    for pid, lst in got.items():
        for e in lst:
            for k in ("office", "kind", "what", "area", "source", "url", "read", "note"):
                if not e.get(k):
                    bad.append(f"{pid}: {k} is empty")
            if not e["url"].startswith("https://"):
                bad.append(f"{pid}: url is not https")
            if "nearest" in json.dumps(e).lower():
                bad.append(f"{pid}: says nearest")
    for oid, l in (links or {}).items():
        if not l.get("reason"):
            bad.append(f"link {oid}: no reason")
        if providers is not None and l["provider"] not in providers:
            bad.append(f"link {oid}: provider {l['provider']} is not in providers.json")
    return bad


def main(argv):
    docs, links = load_docs(), load_links()
    places = json.load(open(os.path.join(ROOT, "data", "places.json"), encoding="utf-8"))["places"]
    by_id = {p["id"]: p for p in places}
    provs = {p["id"] for p in json.load(open(os.path.join(ROOT, "data", "providers.json"), encoding="utf-8"))["providers"]}
    got = build(docs, set(by_id), links)
    if argv[1:] == ["check"]:
        bad = problems(docs, got, by_id, provs, links)
        n = place_counts(got, by_id)
        print(json.dumps(n))
        if bad:
            print("\n".join(bad[:20]))
            return 1
        print("ok")
        return 0
    print(json.dumps(got.get(argv[1]), ensure_ascii=False, indent=1))
    return 0


def place_counts(got, by_id):
    """{CC: {places: how many places gain a line, archive: how many gain an archive line}} for the floors."""
    n = {}
    for pid, lst in got.items():
        cc = by_id[pid]["country"]
        r = n.setdefault(cc, {"places": 0, "archive": 0})
        r["places"] += 1
        if any(e["kind"] == "regional archive" for e in lst):
            r["archive"] += 1
    return n


if __name__ == "__main__":
    sys.exit(main(sys.argv))
