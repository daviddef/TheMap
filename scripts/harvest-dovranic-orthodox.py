#!/usr/bin/env python3
"""The Orthodox parishes of Šibenik-Knin County, from Ivan Dovranić's 2002 list of register books.

THE SOURCE. I. Dovranić, «Popis matičnih knjiga s područja Šibensko-kninske županije», Arhivski
vjesnik 45 (2002), pp. 161-190, open access on Hrčak. It lists the known and surviving birth,
marriage and death registers of the county parish by parish, with the years each book covers and
where it is kept today. The parishes are in two parts: Catholic first, then «Pravoslavne župe»
(Orthodox parishes). Only the Orthodox part is read here. Pass the article's text
(`pdftotext -layout`) as the one argument; the PDF is not kept in this repository.

READING THE SCAN. The text is OCR of a scan, and a few digits come out as «]» (1826-] 829). A range with such a
mark does not match the pattern and is not read, never guessed; the script counts how many books are lost that way.

WHAT IS CLAIMED. One claim for each parish and holder the article names: the Zadar State
Archives («DAZ») and the Šibenik archive («AŠ», then a branch of Zadar's, now the Šibenik State
Archives). Books the article places in a registry office («MU») are left out: those offices are
not holders in the Atlas. A parish that already has an Orthodox claim from the same holder (the
two inventories read earlier) is left out, so nothing is said twice. Counts of records are not
published, so `records` is 0, which means not published, not none. Lines that list «parice» (duplicate transcripts) are not books and are not read. A year range the article prints
back to front (1868-1862) or past 1948 is not trusted and is not used, and the script says so.
"""
import json, os, re, sys, glob

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(_ROOT, "data", "coverage-claims-dovranic-orthodox.json")
SRC_URL = "https://hrcak.srce.hr/file/13896"
HOLDER = {"DAZ": ("dazd", "Zadar State Archives", "https://www.dazd.hr/hr"), "AŠ": ("dasi", "Šibenik archive", "https://www.dasi.hr/")}
HEAD = re.compile(r"^\s*(\d{1,2})\s*\.\s*([A-ZŠĐČĆŽ][^\d:(]*?)\s*(?:\([^)]*\))?\s*$")
OCR_NAME = {"Šffienik - Grad": "Šibenik", "Kjstanje": "Kistanje"}  # the scan reads «ŠIBENIK - Grad» as «ŠffiENIK - Grad» and «KISTANJE» as «KJSTANJE»
RANGE = re.compile(r"(\d{4})\s*-\s*(\d{4})(?:\s*\+\s*(\d{4})\s*-\s*(\d{4}))?\s*\(([^)]{1,6})\)")
TYPE = re.compile(r"^\s*(MKR|MKV|MKU|ZAJEDNIČKE MATIČNE KNJIGE|SD)\s*:")
KIND = {"MKR": "births", "MKV": "marriages", "MKU": "deaths", "ZAJEDNIČKE MATIČNE KNJIGE": "combined"}
MIN, MAX = 1700, 1948


def parishes(path):
    lines = open(path, encoding="utf-8", errors="replace").read().split("\n")
    i = next(k for k, l in enumerate(lines) if l.strip().startswith("Pravoslavne župe"))
    cur, kind, out = None, None, {}
    for l in lines[i + 1:]:
        if re.match(r"^\s*(I\. Dovranić|županije, Arh)", l) or not l.strip():
            continue
        m = HEAD.match(l)
        if m and not TYPE.match(l):
            raw = " ".join(w.capitalize() for w in m.group(2).split())
            cur = OCR_NAME.get(raw, raw); out.setdefault(cur, []); kind = None
            continue
        t = TYPE.match(l)
        if t:
            kind = t.group(1)
        if cur is None or kind in (None, "SD"):
            continue
        if "parice" in l.lower():
            continue  # «parice» are duplicate transcripts sent to the bishop's office, not the parish's own books
        for a, b, a2, b2, code in RANGE.findall(l):
            out[cur].append((KIND[kind], int(a), int(b), code.strip()))
            if a2:
                out[cur].append((KIND[kind], int(a2), int(b2), code.strip()))
    return out


def existing_orthodox():
    seen = set()
    for f in glob.glob(os.path.join(_ROOT, "data", "coverage-claims-*.json")):
        if f == OUT:
            continue
        for c in json.load(open(f, encoding="utf-8")).get("collections", []):
            if c.get("confession") == "Orthodox":
                for p in c.get("places", []):
                    seen.add((c.get("provider"), p["name"]))
    return seen


def main(path):
    per, dropped, skipped = {}, [], {"MU": 0, "other": 0, "already": 0}
    have = existing_orthodox()
    for name, rows in parishes(path).items():
        for kind, a, b, code in rows:
            if code not in HOLDER:
                skipped["MU" if code == "MU" else "other"] += 1
                continue
            if not (MIN <= a <= b <= MAX):
                dropped.append((name, kind, a, b, code))
                continue
            prov = HOLDER[code][0]
            if (prov, name) in have:
                skipped["already"] += 1
                continue
            e = per.setdefault((name, prov), {"types": set(), "years": [], "books": 0})
            e["types"].add(kind); e["years"] += [a, b]; e["books"] += 1
    out = []
    for (name, prov) in sorted(per):
        e = per[(name, prov)]
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("đ", "d").replace("š", "s").replace("č", "c").replace("ć", "c").replace("ž", "z")).strip("-")
        code, label, url = next(v for v in HOLDER.values() if v[0] == prov)
        out.append({
            "id": f"dovranic-2002-pravoslavne-{prov}-{slug}", "provider": prov,
            "title": f"Matične knjige, {label}, Orthodox parish list of Šibenik-Knin County (Dovranić 2002): {name}",
            "url": url, "from": min(e["years"]), "to": max(e["years"]),
            "records": 0, "images": 0, "kind": "CHURCH_RECORD", "countries": ["HR"],
            "filedUnder": [], "crosses": [], "confession": "Orthodox",
            "bookTypes": sorted(e["types"]), "books": e["books"],
            "places": [{"name": name, "short": name, "type": "PARISH", "lat": None, "lon": None}],
        })
    doc = {
        "source": "Ivan Dovranić, Popis matičnih knjiga s područja Šibensko-kninske županije, Arhivski vjesnik 45 (2002), pp. 161-190: the part headed «Pravoslavne župe»",
        "endpoint": SRC_URL,
        "licence": ("No licence stated — place names, book types, years and the holder each book is placed with, read from a list "
                    "published in an open-access article. These are facts about where books are kept, not the records themselves."),
        "harvested": "2026-12-22",
        "note": ("Coverage claims, not volumes: one per Orthodox parish and holder (the Zadar State Archives or the Šibenik archive) that the "
                 "article names and the two archives' own inventories have not already claimed as Orthodox. «from»/«to» are the earliest and latest year "
                 "printed for those books, the span and not a promise of every year. The article is of 2002; where a book is kept may have changed since. "
                 "Books it places in a registry office (matični ured) are not claimed: those offices are not holders the Atlas lists."),
        "counts": {"claims": len(out), "books": sum(c["books"] for c in out), "records": 0, "recordsNote": "zero means NOT PUBLISHED, not none",
                   "leftOut": {"registryOffice": skipped["MU"], "otherHolder": skipped["other"], "alreadyClaimed": skipped["already"], "untrustedYears": len(dropped)}},
        "collections": out,
    }
    json.dump(doc, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    open(OUT, "a").write("\n")
    print(f"{len(out)} claims, {doc['counts']['books']} books; left out: {doc['counts']['leftOut']}")
    for d in dropped:
        print("  years not trusted:", d)


if __name__ == "__main__":
    main(sys.argv[1])
