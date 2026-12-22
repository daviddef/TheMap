#!/usr/bin/env python3
"""The Šibenik State Archives' Orthodox register books, as coverage claims.

THE SOURCE. «Popis matične knjige u Državnom arhivu u Šibeniku», HR DAŠI 191, by Ivan
Dovranić (2005): the archive's own list of the register books it holds. It is divided by
confession, «A. RIMOKATOLICI» and «B. PRAVOSLAVNI», and inside each by book type, so unlike
the Zadar inventory (see harvest-dazd-orthodox.py) it says outright which books are Orthodox.
Only section B is read here. Pass the list's text (`pdftotext -layout`) as the one argument;
the PDF is not kept in this repository.

WHAT IS CLAIMED. One claim per place that has an Orthodox book: the book types (births,
marriages, deaths) and the earliest and latest year the list prints for it. Counts are not
published, so `records` is 0, which means not published, not none.
"""
import json, os, re, sys

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(_ROOT, "data", "coverage-claims-dasi-orthodox.json")
SRC_URL = "https://exyugenealogy.net/wp-content/uploads/2012/12/popis-dasi-2005.pdf"
LINE = re.compile(r"^\s*\d{1,3}\.\s*(?P<n>[A-ZŠĐČĆŽ][A-ZŠĐČĆŽ \-]+?)\s*(?:\([^)]*\))?\s{2,}(?P<a>\d{4})\.?\s*-\s*(?P<b>\d{4})\.?\s*$")
SECTION = {"I": "births", "II": "marriages", "III": "deaths", "IV": "other"}


def main(path):
    lines = open(path, encoding="utf-8", errors="replace").read().split("\n")
    i = next(k for k, l in enumerate(lines) if re.match(r"^\s*B\.\s*PRAVOSLAVNI", l))
    typ, per = None, {}
    for l in lines[i + 1:]:
        m = re.match(r"^\s*(I{1,3}|IV)\.\s+MATIČNE KNJIGE", l)
        if m:
            typ = SECTION[m.group(1)]
            continue
        m = LINE.match(l)
        if m and typ:
            name = " ".join(w.capitalize() for w in m.group("n").split())
            e = per.setdefault(name, {"types": set(), "years": [], "books": 0})
            e["types"].add(typ)
            e["years"] += [int(m.group("a")), int(m.group("b"))]
            e["books"] += 1
    out = []
    for name in sorted(per):
        e = per[name]
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("đ", "d").replace("š", "s").replace("č", "c")
                      .replace("ć", "c").replace("ž", "z")).strip("-")
        out.append({
            "id": f"dasi-191-pravoslavni-{slug}", "provider": "dasi",
            "title": f"Matične knjige (HR DAŠI 191), Šibenik State Archives, Orthodox section: {name}",
            "url": "https://www.dasi.hr/", "from": min(e["years"]), "to": max(e["years"]),
            "records": 0, "images": 0, "kind": "CHURCH_RECORD", "countries": ["HR"],
            "filedUnder": [], "crosses": [], "confession": "Orthodox",
            "bookTypes": sorted(e["types"]), "books": e["books"],
            "places": [{"name": name, "short": name, "type": "PARISH", "lat": None, "lon": None}],
        })
    doc = {
        "source": "Državni arhiv u Šibeniku (Šibenik State Archives), Popis matičnih knjiga, HR DAŠI 191 (Ivan Dovranić, 2005), section B: Pravoslavni",
        "endpoint": SRC_URL,
        "licence": ("No licence stated — place names, book types and years read from the archive's own published list. "
                    "These are facts about what the archive holds, not the records themselves, and the archive states no terms for them."),
        "harvested": "2026-12-22",
        "note": ("Coverage claims, not volumes: one per place with an Orthodox book in the archive's list. «from»/«to» are the "
                 "earliest and latest year printed for that place's Orthodox books, the span of the books and not a promise of every year."),
        "counts": {"claims": len(out), "books": sum(r["books"] for r in out), "records": 0,
                   "recordsNote": "zero means NOT PUBLISHED, not none"},
        "collections": out,
    }
    json.dump(doc, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(out)} claims, {doc['counts']['books']} books -> {os.path.relpath(OUT, _ROOT)}")
    for r in out:
        print(f"  {r['places'][0]['short']:<14} {r['from']}-{r['to']} {','.join(r['bookTypes']):<24} {r['books']} books")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
