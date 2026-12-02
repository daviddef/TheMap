"""Apply data/place-fixes.json to a list of places: corrections with evidence, places added by hand, and rows merged. Idempotent."""
import json, os

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "place-fixes.json")


def apply(places, path=PATH):
    doc = json.load(open(path, encoding="utf-8"))
    by = {p["id"]: p for p in places}
    for f in doc["fixes"]:
        p = by.get(f["id"])
        if p is None:
            continue
        # `drop`: a name this place was given that is not its own, such as a neighbour's
        if f.get("drop") and p.get("names"):
            p["names"] = [n for n in p["names"] if n["n"] not in f["drop"]]
        for k, v in f["set"].items():
            if k == "names":
                have = p.setdefault("names", [])
                have.extend(n for n in v if n["n"] not in {h["n"] for h in have})
            else:
                p[k] = v
        for k in f.get("unset", []):
            p.pop(k, None)
        if "names" in p and not p["names"]:
            del p["names"]
        # an admin unit worked out from a wrong point is wrong with it
        if "lat" in f["set"]:
            p.pop("admin", None)
    places.extend(dict(a) for a in doc["add"] if a["id"] not in by)
    for m in doc.get("merge", []):
        merge(places, m["from"], m["into"])
    return places


def merge(places, source, target):
    """Move one row's books, names and confessions into another and drop it: one place filed twice."""
    by = {p["id"]: p for p in places}
    a, b = by.get(source), by.get(target)
    if a is None or b is None:
        return
    seen = {(c.get("url"), c.get("title")) for c in b.get("collections", [])}
    b.setdefault("collections", []).extend(
        c for c in a.get("collections", []) if (c.get("url"), c.get("title")) not in seen)
    have = {n["n"] for n in b.get("names", [])} | {b["name"]}
    for n in [{"n": a["name"], "kind": "older"}] + a.get("names", []):
        if n["n"] not in have:
            b.setdefault("names", []).append(n)
            have.add(n["n"])
    denoms = sorted(set(a.get("denoms", [])) | set(b.get("denoms", [])))
    if denoms:
        b["denoms"] = denoms
    places.remove(a)
