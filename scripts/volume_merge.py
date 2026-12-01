"""One book, one row, when two walks of FamilySearch meet on a place.

The browser walk (data/fs-volumes.json) calls a book «9R24-ZNY». The records
API (data/fs-volumes-world.json.gz) calls the same book
«9R24-ZNY:tree,parish,book». The part before the colon is the book.

Matching on the whole id never matched, and matching on title and years missed
every book whose two rows computed different years: the browser walk's parser
did not then read the word «Baptisms», so «Births 1800-1817 Baptisms 1773-1825»
came out as 1800-1817 from one walk and 1773-1825 from the other, and Pula
listed the book twice.

THE KEPT ROW IS THE WALKED ONE (film number, direct image link, checked by a
person) AND IT CARRIES THE WIDEST YEARS OF THE TWO: the earlier «from» and the
later «to». Either row alone can be the narrow one, and a year filter must not
lose years the title states.
"""
import re

from fs_book_places import base  # «9R24-ZNY:391644801,…» names the book «9R24-ZNY»


def _title_key(r):
    t = re.sub(r"\s+", " ", (r.get("t") or "")).strip().lower()
    return (t, r.get("from"), r.get("to"))


def _widest(row, other):
    """`row`, with a copy made only if `other` knows an earlier or later year."""
    lo = [y for y in (row.get("from"), other.get("from")) if y is not None]
    hi = [y for y in (row.get("to"), other.get("to")) if y is not None]
    years = {}
    if lo and min(lo) != row.get("from"):
        years["from"] = min(lo)
    if hi and max(hi) != row.get("to"):
        years["to"] = max(hi)
    return {**row, **years} if years else row


def unseen(existing, harvested):
    """The harvested rows (keyed «wp») that one place does not already hold.

    `existing` is the place's list so far (keyed «waypoint»). Where a harvested
    row is a book already in it, that entry is replaced in the list by one with
    the widest years; the dicts themselves are never altered. Two harvested rows
    for one book (a parish move can bring them together) become one the same way.

    TITLE AND YEARS STILL COUNT TOO, for the rows that have no waypoint (the
    Italian state registers, the newspapers) and for a book listed under two ids.
    """
    held = {}
    for i, r in enumerate(existing):
        b = base(r.get("waypoint"))
        if b:
            held.setdefault(b, (existing, i))
    # Taken before any year is widened: this is what was there to begin with.
    titles = {_title_key(r) for r in existing}
    fresh = []
    for r in harvested:
        b = base(r.get("wp"))
        if b and b in held:
            rows, i = held[b]
            rows[i] = _widest(rows[i], r)
            continue
        if _title_key(r) in titles:
            continue
        if b:
            held[b] = (fresh, len(fresh))
        fresh.append(r)
    return fresh
