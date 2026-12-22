#!/usr/bin/env python3
"""The Zadar State Archives' register books that its own inventory marks as Orthodox, as coverage claims.

WHY. A pasted family story from the Zadar hinterland (Serbs, Orthodox, Obrovac/Kruševo)
got Catholic suggestions only. FamilySearch's Orthodox volumes were already on the map,
but nothing said that the ORIGINALS sit in Zadar, which books, or for which years.

THE SOURCE. «Analitički inventar: Inventar matičnih knjiga XVI-XX. stoljeće, HR-DAZD-378»
(Ivan Fantina and Ante Strgačić, Državni arhiv u Zadru, 2006), the archive's own analytic
inventory of its register books. It is a PDF: pass its text (`pdftotext -layout`) as the
one argument. The PDF is not kept in this repository and is not published here; only the
facts the inventory states are written out (place, book type, years, inventory numbers).

WHAT COUNTS AS A CLAIM, and what is refused:
  * A place whose HEADING in the inventory carries «(pravoslavni)» or «(pravosl.)» is
    labelled Orthodox by the archive. That is the only label the inventory gives, and it
    gives it to a handful of parishes.
  * A place whose book descriptions note Cyrillic script («P ... ćir.», pismo = script)
    is claimed as «Cyrillic noted», NOT as Orthodox. Cyrillic is the commonest sign of an
    Orthodox register in Dalmatia, but a heading that does not say so is not evidence that
    it was; the page says what the inventory says and no more.
  * A place with neither mark gets no claim here, however likely it looks. Obrovac is the
    case in point: its books (683-687) note Cyrillic script and FamilySearch labels its
    volumes Orthodox, but the inventory never uses the word, so this file says «Cyrillic».

NO COUNTS. The inventory gives leaves (list), not records. `records` is 0, which means
not published.

  python3 scripts/harvest-dazd-orthodox.py path/to/inventar.txt
"""
import json, os, re, sys

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(_ROOT, "data", "coverage-claims-dazd-orthodox.json")
SRC_URL = "https://exyugenealogy.net/wp-content/uploads/2012/12/inventar-dazd-2006.pdf"
HOLDER_URL = "https://www.dazd.hr/hr/knjige/maticne-knjige"


def decode(s, upper=False):
    """pdftotext maps č, ć, đ to !, #, " in this PDF's font; undo it."""
    return s.replace("!", "Č" if upper else "č").replace("#", "Ć" if upper else "ć").replace('"', "Đ" if upper else "đ")


# A place heading: capitals (spaced letters allowed), an optional « - Sv. Ilija» saint, an
# optional bracket. «(pravosl.)» / «(pravoslavni)» is the archive's own Orthodox label.
HEAD = re.compile(r"^\s{20,}(?P<n>[A-ZŠĐČĆŽ!#\"][A-ZŠĐČĆŽ!#\" \-\.,]*?)"
                  r"(?P<s>\s+-\s+Sv\.\s+[A-Za-zŠšĐđČčĆćŽž!#\"]+)?\s*(?P<b>\([^)]*\))?\s*$")
BOOK = re.compile(r"^\s*(?:(?P<t>RVM|[RVMA])\s+k\s+)?(?P<inv>\d{1,4})(?:/\d)?(?:\s+[A-Za-z]{1,2})?\s{2,}(?P<rest>.*)$")
YEAR = re.compile(r"\b(1[5-9]\d\d)\b")
CYR = re.compile(r"[#!]ir\b|ćir\b")


def collapse(h):
    """«C E R A NJ E» is spaced letters; «Z A D A R - Sv. Ilija» keeps its saint."""
    h = re.sub(r"\s+", " ", decode(h, upper=True).strip())
    toks = h.split(" ")
    if len(toks) > 2 and sum(len(t) <= 2 for t in toks) >= len(toks) - 1:
        h = "".join(toks)
    return h


# Headings printed as spaced single letters cannot be split back into words by rule.
# These three were read off the page and are the only ones that need it.
NAMES = {"GDINJIBOGOMOMLJE": "Gdinj i Bogomolje", "GLAVINADONJA": "Glavina Donja",
         "KULAATLAGIĆ": "Kula Atlagić"}
TYPES = {"R": "births", "V": "marriages", "M": "deaths", "A": "census (anagraf)"}


def title_case(h):
    h = NAMES.get(h.upper().replace(" ", ""), h)
    return " ".join(w.capitalize() if w.isupper() else w for w in h.split(" "))


def blocks(lines):
    cur, buf = None, []
    for l in lines:
        m = HEAD.match(l)
        if (m and not re.search(r"\d", l) and "MATI" not in l and "arhinet" not in l
                and len(m.group("n").replace(" ", "")) >= 3):
            if cur:
                yield cur, buf
            br = (m.group("b") or "").lower()
            name = collapse(m.group("n")) + (decode(m.group("s")) if m.group("s") else "")
            cur, buf = (name, "pravosl" in br), []
        elif cur:
            buf.append(l)
    if cur:
        yield cur, buf


def books(buf):
    """(type, inventory number, years) for each book line of one place."""
    t, out = None, []
    for l in buf:
        m = BOOK.match(l)
        if not m:
            continue
        if m.group("t"):
            t = m.group("t")
        rest = re.split(r"\s-\s[JP]\b|\(", m.group("rest"))[0]
        yrs = [int(y) for y in YEAR.findall(rest)]
        inv = int(m.group("inv"))
        if t and yrs and inv <= 2200:
            out.append((t, inv, yrs))
    return out


def main(path):
    lines = open(path, encoding="utf-8", errors="replace").read().split("\n")
    out, seen = [], {}
    for (name, orth), buf in blocks(lines):
        text = "\n".join(buf)
        cyr = bool(CYR.search(text))
        if not (orth or cyr):
            continue
        bk = books(buf)
        if not bk:
            continue
        yrs = [y for _, _, ys in bk for y in ys]
        types = sorted({t for t, _, _ in bk})
        invs = sorted({i for _, i, _ in bk})
        base = re.sub(r"\s*\(.*?\)", "", name).strip()
        place = title_case(base)
        n = seen.get(place, 0)
        seen[place] = n + 1
        slug = re.sub(r"[^a-z0-9]+", "-", place.lower().replace("đ", "d").replace("š", "s")
                      .replace("č", "c").replace("ć", "c").replace("ž", "z")).strip("-")
        label = "labelled Orthodox (pravoslavni) in the inventory" if orth else "Cyrillic script noted in the inventory"
        out.append({
            "id": f"dazd-378-{slug}" + (f"-{n+1}" if n else ""),
            "provider": "dazd",
            "title": f"Matične knjige (HR-DAZD-378), Zadar State Archives, {label}: {place}",
            "url": HOLDER_URL,
            "from": min(yrs), "to": max(yrs),
            "records": 0, "images": 0,
            "kind": "CHURCH_RECORD",
            "countries": ["HR"],
            "filedUnder": [],
            "crosses": [],
            "bookTypes": [TYPES[t] for t in types if t in TYPES],
            "inventoryNumbers": invs[:40],
            "confession": "Orthodox" if orth else None,
            "cyrillicNoted": cyr,
            "places": [{"name": place, "short": place, "type": "PARISH", "lat": None, "lon": None}],
        })
    doc = {
        "source": "Državni arhiv u Zadru (Zadar State Archives), Analitički inventar matičnih knjiga, HR-DAZD-378 (2006)",
        "endpoint": SRC_URL,
        "licence": ("No licence stated — place names, book types, years and inventory numbers read from the archive's "
                    "own published inventory. These are facts about what the archive holds, not the records "
                    "themselves, and the archive states no terms for them."),
        "harvested": "2026-12-22",
        "note": ("Coverage claims, not volumes: one per place whose inventory entry is marked Orthodox (heading "
                 "«pravoslavni») or notes Cyrillic script. «from»/«to» are the earliest and latest year the inventory "
                 "prints for that place's books, which is the span of the books and not a promise of every year in it. "
                 "Cyrillic is not Orthodox; see the module docstring."),
        "counts": {"claims": len(out), "orthodoxLabelled": sum(1 for r in out if r["confession"]),
                   "cyrillicOnly": sum(1 for r in out if not r["confession"]),
                   "records": 0, "recordsNote": "zero means NOT PUBLISHED, not none"},
        "collections": out,
    }
    json.dump(doc, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(out)} claims -> {os.path.relpath(OUT, _ROOT)}")
    for r in out:
        print(f"  {r['places'][0]['short']:<24} {r['from']}-{r['to']}  {'ORTH' if r['confession'] else 'cyr '}  {''.join(r['bookTypes']):<6} inv {r['inventoryNumbers'][:6]}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
