"""The Zadar archive's register books (HR-DAZD-378) on the place pages they belong to.

data/dazd-378-registers.json is the archive's inventory, one row per book under a parish heading (scripts/import-dazd-378.py writes it).
data/dazd-378-places.json says, heading by heading, which places those books belong on, and is kept by hand: a heading is joined to a place
only where something settles which settlement it means, and the rest are listed there with the reason. scripts/build.py reads the join from
here and scripts/check-data.py the rules for it, so the two cannot key a heading differently.
"""
import json

REGISTERS = "data/dazd-378-registers.json"
PLACES = "data/dazd-378-places.json"

# What a place page prints of a book. Language and script stay in the data file.
BOOK_FIELDS = ("book", "k", "from", "to", "yearsAsPrinted", "parts", "alsoListedUnder", "doubt")


def key(row):
    """A heading is its parish name and the note printed with it: «Barbat» is two headings, «na Rabu» and «na Pagu»."""
    return (row.get("parish"), row.get("note"))


def load():
    with open(REGISTERS, encoding="utf-8") as fh:
        registers = json.load(fh)
    with open(PLACES, encoding="utf-8") as fh:
        join = json.load(fh)
    return registers, join


def by_place(registers, join):
    """{place id: what its page shows}, headings in the inventory's own order."""
    where = {key(r): r["places"] for r in join["matched"]}
    out = {}
    for parish in registers["parishes"]:
        for pid in where.get(key(parish), []):
            shown = out.setdefault(pid, {"provider": registers["provider"], "source": registers["source"], "headings": []})
            heading = {k: parish[k] for k in ("parish", "note", "uncertain") if parish.get(k)}
            heading["books"] = [{k: b[k] for k in BOOK_FIELDS if k in b} for b in parish["books"]]
            shown["headings"].append(heading)
    return out


def problems(registers, join, countries):
    """What is wrong with the join, as sentences. `countries` is {place id: country} for every place the build draws."""
    out = []
    headings = [key(p) for p in registers["parishes"]]
    if len(set(headings)) != len(headings):
        out.append("two headings of the inventory share a name and a note, so the join cannot tell them apart")
    seen = {}
    for part in ("matched", "unmatched"):
        for row in join.get(part, []):
            k = key(row)
            if k in seen:
                out.append(f"{k} is listed twice ({seen[k]} and {part})")
            seen[k] = part
            if k not in set(headings):
                out.append(f"{k} is not a heading of {REGISTERS}")
    for k in headings:
        if k not in seen:
            out.append(f"heading {k} is in neither matched nor unmatched: say which place it belongs to, or why that is not settled")
    for row in join.get("matched", []):
        k = key(row)
        if not row.get("places"):
            out.append(f"{k} is matched to no place")
        if row.get("by") not in join.get("by", {}):
            out.append(f"{k}: «by» must be one of the reasons the file defines, not {row.get('by')!r}")
        for pid in row.get("places", []):
            if countries.get(pid) != "HR":
                out.append(f"{k}: {pid!r} is not a Croatian place the atlas draws")
    for row in join.get("unmatched", []):
        if not row.get("why"):
            out.append(f"{key(row)} is unmatched with no reason")
        for pid in row.get("candidates", []):
            if pid not in countries:
                out.append(f"{key(row)}: candidate {pid!r} is not a place the atlas draws")
    counts = {"headings": len(headings), "matched": len(join.get("matched", [])), "unmatched": len(join.get("unmatched", []))}
    if join.get("counts") != counts:
        out.append(f"counts say {join.get('counts')} and the rows are {counts}")
    return out
