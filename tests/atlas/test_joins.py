#!/usr/bin/env python3
"""Referential-integrity suite for the Record Atlas data model. Read-only. Python 3 standard library only.

Usage:
  python3 tests/atlas/test_joins.py ATLAS_CLONE [--asset fs-volumes-world.json.gz] [--strict] [--write-floors]

Every check is one join (or one uniqueness rule) and returns: rows tested, rows bad, up to five example KEYS (ids only).
A check PASSES when   bad <= floors[check].max_bad   AND   tested >= floors[check].min_tested.
  max_bad     the ceiling of broken rows. 0 for every join that is clean today; today's measured count for the known defects,
              so the suite goes red the moment a known defect GROWS or a clean join breaks (a ratchet, never a waiver).
  min_tested  a floor on the rows examined (90% of today's), so a check that silently tests nothing cannot pass.
A check with no floor FAILS (a gate that has no floor has not passed). --strict asks for max_bad = 0 everywhere and so
lists the known defects as failures. --write-floors writes floors.json from this run (use once, on a reviewed state).
Checks that need the release asset are reported SKIPPED (and the run exits 2) when --asset is not given: a skipped check has
not passed. Exit code: 0 all pass, 1 any fail, 2 none failed but some skipped."""
import sys, os, json, gzip, glob, re, collections, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[1:]
strict, write = "--strict" in argv, "--write-floors" in argv
asset = os.path.abspath(argv[argv.index("--asset") + 1]) if "--asset" in argv else None
root = [a for a in argv if not a.startswith("--") and (asset is None or os.path.abspath(a) != asset)][0]
os.chdir(root)


def L(p):
    with (gzip.open(p, "rt", encoding="utf-8") if p.endswith(".gz") else open(p, encoding="utf-8")) as fh:
        return json.load(fh)


def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower().strip()


RESULTS = []          # (id, kind, tested, bad, examples, needs_asset_and_skipped)


def check(cid, kind, tested, bad_items):
    bad_items = list(bad_items)
    RESULTS.append((cid, kind, tested, len(bad_items), sorted({str(b) for b in bad_items})[:5], False))


def skip(cid, kind):
    RESULTS.append((cid, kind, 0, 0, [], True))


def dup(cid, ids):
    ids = list(ids)
    c = collections.Counter(ids)
    check(cid, "unique", len(ids), [k for k, n in c.items() if n > 1])
    return set(c)


def join(cid, refs, target):
    refs = list(refs)
    check(cid, "join", len(refs), [r for r in refs if r not in target])


# ------------------------------------------------------------------ entities
places = L("data/places.json")["places"]
promo = L("data/fs-volumes-promote.json")["places"]
ant = L("data/antenati-volumes.json")
providers = L("data/providers.json")["providers"]
regdoc = L("data/regions.json")
regions, regimes = regdoc["regions"], regdoc["regimes"]
colls = L("data/collections.json")["collections"]

pid = dup("place.shelf.id.unique", [p["id"] for p in places])
prid = dup("place.promoted.id.unique", [p["id"] for p in promo])
cov_promote = set()
for f in sorted(glob.glob("data/coverage-claims*.json")):
    cov_promote |= {p["id"] for p in L(f).get("promote", [])}
allplaces = pid | prid | {p["id"] for p in ant.get("promote", [])} | cov_promote
check("place.promoted-vs-shelf.id.no-collision", "unique", len(promo), pid & prid)
check("place.id.shape", "shape", len(allplaces), [i for i in allplaces if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", i)])
check("place.coordinates.present-and-in-range", "shape", len(places) + len(promo),
      [p["id"] for p in places + promo if not (isinstance(p.get("lat"), (int, float)) and isinstance(p.get("lon"), (int, float)) and -90 <= p["lat"] <= 90 and -180 <= p["lon"] <= 180)])
prov = dup("provider.id.unique", [p["id"] for p in providers])
w = collections.Counter(p["wikidata"] for p in providers if p.get("wikidata"))
check("provider.wikidata.unique", "unique", sum(w.values()), [k for k, n in w.items() if n > 1])
u = collections.Counter((p.get("url") or "").rstrip("/").lower() for p in providers if p.get("url"))
check("provider.url.unique", "unique", sum(u.values()), [k for k, n in u.items() if n > 1])
provq = set(w)
rid = dup("region.id.unique", [r["id"] for r in regions])
ccset = dup("collection.cc.unique", [c["cc"] for c in colls])

# ------------------------------------------------------------------ place -> provider / collection
join("place.collections.provider->provider", [c.get("provider") for p in places for c in p.get("collections", [])], prov)
join("antenati-volumes.rows.provider->provider", [v.get("provider") for rows in ant["byPlace"].values() for v in rows], prov)
fsrefs = []
for p in places:
    for c in p.get("collections", []):
        m = re.search(r"/search/collection/(\d+)", c.get("url") or "") or re.search(r"[?&]cc=(\d+)", c.get("url") or "")
        if m:
            fsrefs.append(m.group(1))
join("place.collections.url->collection.cc", fsrefs, ccset)

# ------------------------------------------------------------------ region
join("region.eras.regime->regime", [e.get("regime") for r in regions for e in r.get("eras", [])], set(regimes))
join("region.eras.filedUnder->provider", [f for r in regions for e in r.get("eras", []) for f in e.get("filedUnder", [])], prov)
check("regime.used-by-an-era", "orphan", len(regimes), set(regimes) - {e.get("regime") for r in regions for e in r.get("eras", [])})
join("region-provenance->region", L("data/region-provenance.json")["regions"].keys(), rid)
join("region-detail->region", L("data/region-detail.json")["regions"].keys(), rid)
join("region-settlements.r->region", [s.get("r") for s in L("data/region-settlements.json")["settlements"]], rid)
check("region.has-provenance", "orphan", len(rid), rid - set(L("data/region-provenance.json")["regions"]))

# ------------------------------------------------------------------ X -> place
fsv = L("data/fs-volumes.json")["byPlace"]
join("fs-volumes.byPlace->place", fsv.keys(), allplaces)
join("antenati-volumes.byPlace->place", ant["byPlace"].keys(), allplaces)
join("place-ids->place.shelf", L("data/place-ids.json")["ids"].keys(), pid)
join("place-overrides->place", L("data/place-overrides.json")["overrides"].keys(), allplaces)
join("country-overrides->place", L("data/country-overrides.json")["overrides"].keys(), allplaces)
join("geocode-checked->place", L("data/geocode-checked.json")["checked"].keys(), allplaces)
join("parish-places.place->place.shelf", [v["place"] for v in L("data/parish-places.json")["parishes"].values()], pid)
join("fs-book-places.place->place.shelf", [v["place"] for v in L("data/fs-book-places.json")["books"].values()], pid)
join("place-fixes.id->place", [f["id"] for f in L("data/place-fixes.json")["fixes"]], allplaces)
pn = L("data/place-names.json")["places"]
dup("place-names.id.unique", [p["id"] for p in pn])
join("place-names.id->place", [p["id"] for p in pn], allplaces)
hist = L("data/_place-history.json")["places"]
join("place-history.keys->place", hist.keys(), allplaces)
check("place.has-history-row", "orphan", len(allplaces), allplaces - set(hist))
rem = [r["id"] for r in L("data/places-removed.json")["removed"]]
check("places-removed.id.not-a-place-again", "unique", len(rem), [r for r in rem if r in allplaces])

# ------------------------------------------------------------------ X -> provider
join("provider-added->provider", L("data/provider-added.json").keys(), prov)
check("provider.has-added-date", "orphan", len(prov), prov - set(L("data/provider-added.json")))
pe = L("data/provider-emails.json")
join("provider-emails.emails.providers->provider", [x for e in pe["emails"] for x in e.get("providers", [])], prov)
join("provider-emails.offices.providers->provider", [x for e in pe.get("offices", []) for x in e.get("providers", [])], prov)
join("provider-contacts.qid->provider.wikidata", L("data/provider-contacts.json")["contacts"].keys(), provq)
join("survey-verdicts.id->provider", [r["id"] for r in L("data/survey-verdicts.json")], prov)
join("crawl-policy.id->provider", [r["id"] for r in L("data/_crawl-policy.json")["providers"]], prov)
join("link-rot.id->provider", [r["id"] for r in L("data/_link-rot.json")["links"]], prov)
wp_ = L("data/_wikidata-proposals.json")
join("wikidata-proposals.id->provider", [r["id"] for r in wp_["proposals"] + wp_["ambiguous"]], prov)
claim_ids = []
for f in sorted(glob.glob("data/coverage-claims*.json")):
    d = L(f)
    claim_ids += [c.get("id") for c in d["collections"]]
    join(os.path.basename(f)[:-5] + ".provider->provider", [c.get("provider") for c in d["collections"]], prov)
dup("coverage-claims.id.unique-across-files", claim_ids)
join("parish-lists.provider->provider", [L(f).get("provider") for f in sorted(glob.glob("data/parish-lists/*.json"))], prov)
join("holdings-files.provider->provider", [L(f).get("provider") for f in ("data/dazd-378-registers.json", "data/hda883-holdings.json", "data/hda1448-holdings.json")], prov)
did = dup("directory.id.unique", [r["id"] for r in L("data/directory.json")["rows"]])
check("directory-vs-provider.id.no-collision", "unique", len(did), did & prov)

# ------------------------------------------------------------------ research marks
ri = L("record-atlas-research-import.json")
lines, marks, arch = ri["lines"], ri["marks"], ri["archives"]
pub = L("site/public/research-sessions.json")
check("research.root-file == site/public copy", "equal", 1, [] if pub == ri else ["record-atlas-research-import.json != site/public/research-sessions.json"])
join("research.marks.by->line", [k for m in marks.values() for k in m["by"]], set(lines))
join("research.lines.archive->archive", [a for l in lines.values() for a in l.get("archive", [])], set(arch))
join("research.active->line", [ri.get("active")], set(lines))
join("research.mark source:->provider", [k.split(":", 1)[1] for k in marks if k.startswith("source:")], prov)
join("research.marks.place->place", [m["place"] for m in marks.values() if m.get("place")], allplaces)
join("research.marks.where->place (every mark that has a where)", [m["where"] for m in marks.values() if m.get("where")], allplaces)
join("research.mark collection:->collection.url", [k.split(":", 1)[1] for k in marks if k.startswith("collection:")], {c["url"] for c in colls})
check("research.mark kinds known", "shape", len(marks), [k for k in marks if k.split(":")[0] not in ("antenati", "volume", "source", "film", "collection")])
# Antenati: a mark cites an ARK id; the register store has no id column at all, so nothing can join
ant_reg = L("data/antenati-registers.json")["volumes"]
ant_ids = {v.get("id") or v.get("ark") or v.get("ua") for v in ant_reg.values()} - {None}
join("research.mark antenati:->antenati-registers (by ARK id)", [k.split(":", 1)[1] for k in marks if k.startswith("antenati:")], ant_ids)
by_wp = collections.defaultdict(set)
for k, m in marks.items():
    kind = k.split(":")[0]
    if kind == "volume":
        by_wp[k.split(":", 1)[1]].add(k)
    elif kind == "film" and m.get("waypoint"):
        by_wp[m["waypoint"]].add(k)
check("research.one-book-one-mark-key (film: and volume: for one waypoint)", "unique", len(by_wp), [w_ for w_, ks in by_wp.items() if len(ks) > 1])
sf = L("data/surname-families.json")["families"]
forms_sf = {fold(m["form"]) for f in sf for m in f["members"]} | {fold(f["name"]) for f in sf}
join("research.lines.name->surname-family (any form)", [fold(l["name"]) for l in lines.values()], forms_sf)

# ------------------------------------------------------------------ name catalogues
for f, label in (("data/surname-families.json", "surname-families"), ("data/given-name-families.json", "given-name-families")):
    fam = L(f)["families"]
    dup(label + ".id.unique", [x["id"] for x in fam])
    c = collections.defaultdict(set)
    for x in fam:
        for m in x["members"]:
            c[m["form"]].add(x["id"])
    check(label + ".form.in-one-family", "unique", len(c), [k for k, v in c.items() if len(v) > 1])
    join(label + ".archives->archive slug", [a if isinstance(a, str) else a.get("id") for x in fam for a in x.get("archives", [])], set(arch))
    check(label + ".headline-is-a-member", "shape", len(fam), [x["id"] for x in fam if x.get("name") not in {m["form"] for m in x["members"]}])
dup("surname-clusters.id.unique", [c["id"] for c in L("data/surname-clusters.json")["clusters"]])

# ------------------------------------------------------------------ flags / eras / events
fe = L("data/flag-eras.json")["eras"]
feid = dup("flag-eras.slug|id.unique", [e["slug"] + "|" + e["id"] for e in fe])
slugs = {e["slug"] for e in fe}
ef = L("data/era-flags.json")["art"]
join("era-flags.slug->flag-eras", ef.keys(), slugs)
join("era-flags.slug|era->flag-eras", [s + "|" + e for s, v in ef.items() for e in v], feid)
join("flag-historical->flag-eras", L("data/flag-historical.json")["eras"].keys(), feid)
pages = {os.path.basename(p)[:-5] for p in glob.glob("site/src/flags-pages/*.html")}
join("flag-eras.slug->flags-pages file", slugs, pages)
join("flag-index.url->flags-pages file", [os.path.basename(c["url"])[:-5] for c in L("data/flag-index.json")["countries"]], pages)
dup("mass-death-events.id.unique", [e["id"] for e in L("data/mass-death-events.json")["events"]])
dup("voyages.id.unique", [v["id"] for v in L("data/voyages.json")["voyages"]])
dup("trove-newspapers.id.unique", [t["id"] for t in L("data/trove-newspapers.json")["titles"]])
dup("admin-divisions.key.unique", [d["key"] for d in L("data/admin-divisions.json")["divisions"]])
dup("polities-wikidata.q.unique", [p["q"] for p in L("data/polities-wikidata.json")["polities"]])
join("regime.wikidata->polities-wikidata", [v.get("wikidata") for v in regimes.values() if v.get("wikidata")], {p["q"] for p in L("data/polities-wikidata.json")["polities"]})

# ------------------------------------------------------------------ external-id coverage (floors that should only rise)
check("place.shelf.has-external-id (place-ids.json)", "coverage", len(pid), pid - set(L("data/place-ids.json")["ids"]))
check("provider.has-wikidata", "coverage", len(providers), [p["id"] for p in providers if not p.get("wikidata")])

# ------------------------------------------------------------------ the release asset: every volume on a real place
ASSET_CHECKS = ["asset.byPlace->place", "asset.volumes.col->colTitles", "asset.volumes.col->collection.cc", "asset.waypoint.on-one-place",
                "asset.counts == what the file holds", "place.promoted.has-a-volume (asset or fs-volumes or antenati)",
                "fs-volumes.waypoint->asset.waypoint", "research.mark volume:->waypoint (asset + fs-volumes)",
                "research.mark film:.waypoint->waypoint (asset + fs-volumes)"]
if not asset:
    for c in ASSET_CHECKS:
        skip(c, "join")
else:
    A = L(asset)
    bp = A["byPlace"]
    # As the build reads it: a parish in parish-places.json takes its books to its own row, so the asset's key for them
    # may name a promoted dot that is no longer drawn.
    ph = L("data/parish-places.json")
    homed = set()
    for k, rows in bp.items():
        for v in rows:
            tree = (v.get("wp") or "").partition(":")[2].split(",")
            home = ph["parishes"].get(tree[1]) if v.get("col") == ph["collection"] and len(tree) > 1 else None
            homed.add(home["place"] if home else k)
    join("asset.byPlace->place", homed, allplaces)
    cols = [v.get("col") for rows in bp.values() for v in rows]
    join("asset.volumes.col->colTitles", set(cols), set(A["colTitles"]))
    join("asset.volumes.col->collection.cc", set(cols), {str(c) for c in ccset})
    wp_place = collections.defaultdict(set)
    nvol = 0
    for k, rows in bp.items():
        for v in rows:
            nvol += 1
            if v.get("wp"):
                wp_place[v["wp"]].add(k)
    check("asset.waypoint.on-one-place", "unique", len(wp_place), [w_ for w_, ks in wp_place.items() if len(ks) > 1])
    check("asset.counts == what the file holds", "equal", 2, [x for x in (("places", A["counts"].get("places"), len(bp)), ("volumes", A["counts"].get("volumes"), nvol)) if x[1] != x[2]])
    has_vol = set(bp) | set(fsv) | set(ant["byPlace"])
    check("place.promoted.has-a-volume (asset or fs-volumes or antenati)", "orphan", len(prid), prid - has_vol)
    awp = {w_.split(":")[0] for w_ in wp_place}
    lwp = {re.sub(r"[^A-Z0-9-].*$", "", (r.get("waypoint") or "")) for rows in fsv.values() for r in rows}
    join("fs-volumes.waypoint->asset.waypoint", lwp, awp)
    join("research.mark volume:->waypoint (asset + fs-volumes)", [k.split(":", 1)[1] for k in marks if k.startswith("volume:")], awp | lwp)
    join("research.mark film:.waypoint->waypoint (asset + fs-volumes)", [m["waypoint"] for k, m in marks.items() if k.startswith("film:") and m.get("waypoint")], awp | lwp)

# ------------------------------------------------------------------ verdicts
fpath = os.path.join(HERE, "floors.json")
floors = json.load(open(fpath)) if os.path.exists(fpath) else {}
if write:
    new = {"_note": "max_bad = ceiling of broken rows (0 = must be clean; >0 = a KNOWN defect, measured on the date below, that may only shrink). "
                    "min_tested = 90% of the rows tested that day. Regenerate only on a reviewed state.",
           "_measured": {"commit": os.popen("git rev-parse --short HEAD").read().strip(), "asset": bool(asset)}}
    for cid, kind, tested, bad, ex, skipped in RESULTS:
        if not skipped:
            new[cid] = {"max_bad": bad, "min_tested": int(tested * 0.9)}
        elif cid in floors:
            new[cid] = floors[cid]
    json.dump(new, open(fpath, "w"), indent=1, ensure_ascii=False)
    floors = new
n = collections.Counter()
print(f"{'':7} {'check':72} {'tested':>10} {'bad':>8} {'ceiling':>8}  examples")
for cid, kind, tested, bad, ex, skipped in RESULTS:
    fl = floors.get(cid)
    if skipped:
        v = "SKIPPED"
    elif fl is None:
        v = "NOFLOOR"
    else:
        ceil = 0 if strict else fl["max_bad"]
        v = "PASS" if bad <= ceil and tested >= fl["min_tested"] else "FAIL"
        if v == "PASS" and bad > 0:
            v = "KNOWN"          # passes the ratchet, but is a real defect
    n[v] += 1
    print(f"{v:7} {cid:72} {tested:>10,} {bad:>8,} {(fl or {}).get('max_bad', '-'):>8}  {', '.join(ex) if v != 'PASS' else ''}")
print(f"\n{len(RESULTS)} checks: " + ", ".join(f"{k}={v}" for k, v in sorted(n.items())) + f" (commit {os.popen('git rev-parse --short HEAD').read().strip()}, asset {'given' if asset else 'NOT given'}, {'strict' if strict else 'ratchet'} mode)")
sys.exit(1 if n["FAIL"] or n["NOFLOOR"] else (2 if n["SKIPPED"] else 0))
