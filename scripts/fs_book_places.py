"""Which place a FamilySearch book belongs on, where its own pages have settled it.

THE CATALOGUE NAMES A PARISH, AND A NAME IS NOT A PLACE. FamilySearch files three books under «Lešće (na Dobri)»;
two of them are Ličko Lešće's, 60 km away by Otočac, which the filming cards and the entries show. Both importers
place books by that name, so a correction made in the data alone is undone by the next run. It is made here instead:
data/fs-book-places.json, keyed by waypoint, read by import-fs-catalogue.py, match-fs-volumes.py, build.py and
import-defranceski.py.

NOT data/parish-places.json. That moves a whole FamilySearch parish, by its number. All three Lešće books carry one
number (392417101), so only the book can be moved. A pin here is applied after a parish move, as the narrower claim.
"""
import json, os, re

PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                    "data", "fs-book-places.json")


def load(path=None):
    with open(path or PATH, encoding="utf-8") as fh:
        return json.load(fh)["books"]


def base(waypoint):
    """The book's own id. The browser walk writes «9R2F-82S», the API «9R2F-82S:391644801,…»."""
    return (waypoint or "").split(":")[0]


def place_for(books, waypoint, otherwise, known):
    """The pinned place, if there is one and this atlas draws it; else `otherwise`."""
    pin = books.get(base(waypoint), {}).get("place")
    return pin if pin in known else otherwise


def rehome(by_place, key, books, known):
    """Move pinned rows of a {place id: [rows]} map onto their place. `key` is the rows' waypoint field."""
    moved = []
    for pid in list(by_place):
        stay = []
        for row in by_place[pid]:
            to = place_for(books, row.get(key), pid, known)
            if to == pid:
                stay.append(row)
            else:
                moved.append((to, row))
        if stay:
            by_place[pid] = stay
        else:
            del by_place[pid]
    for to, row in moved:
        by_place.setdefault(to, []).append(row)
    return len(moved)


def reshelve(places, books):
    """Move a pinned book's shelf link (data/places.json `collections`) onto its place. Returns how many moved."""
    by = {p["id"]: p for p in places}
    moved = []
    for p in places:
        stay = []
        for c in p.get("collections") or []:
            m = re.search(r"[?&]wc=([A-Z0-9-]+)", c.get("url") or "")
            to = place_for(books, m.group(1) if m else None, p["id"], by)
            if to == p["id"]:
                stay.append(c)
            else:
                moved.append((to, c))
        if len(stay) != len(p.get("collections") or []):
            p["collections"] = stay
    for to, c in moved:
        by[to].setdefault("collections", []).append(c)
    return len(moved)
