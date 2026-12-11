#!/usr/bin/env python3
"""Contacts for the Italian state archives (Archivi di Stato) that the Atlas lists under their Antenati page, from IndicePA, the register
of public administrations (AgID): the address, the main telephone and the office's own ordinary mailbox, of each Archivio di Stato.
Into data/contacts/it-ipa-archivi/IT.json.gz. Source id `it-ipa-archivi`.

WHY THIS AND NOT THE ARCHIVES' OWN SITES. The route asked for was Wikidata P856 (the official website) through the Wikidata API, then each
site's contact page. On 12 December 2026 https://www.wikidata.org/robots.txt said `Disallow: /w/` to every agent (`/w/api.php` is not among the
few paths it allows), so harvest_site.wikidata_official_sites() declines before one API request and nothing was read from Wikidata. The
archives' own sites (*.cultura.gov.it) and the Ministry's list of them did not answer from this network (TCP timeout, twice), and
antenati.cultura.gov.it answers 403 to an identified reader. None of those is worked round. IndicePA is a different, open source.

LICENCE. CC-BY-4.0, read from the register's own dataset record (`license_id`, asserted in code before anything is stored):
    https://indicepa.gov.it/ipa-dati/dataset/aoo        robots.txt of indicepa.gov.it is read in code first (no rules; the portal's HTML).

CHECKED AGAINST OTHER PAGES (20 random rows, 12 December 2026, by web search over the archives' own and the Ministry's pages): 17 agree in every field;
Padova's postal code is 35142 in the register, 35143 on the other pages; Siracusa's address is Via Turchia 4/S in the register and an older site, Via
G. Panico 3 on the archive's newer contact page; Ascoli Piceno's telephone is cut short in the register (07362645 for 0736264599). Hence the three
rules below: a telephone must have 9 or 10 digits (the six that do not, Ancona, Ascoli Piceno, Biella, Messina, Reggio Calabria and Sondrio, are
left out); no fax is kept (the register's fax of Caltanissetta has a wrong area code); and DISPUTED providers keep no postal address.

WHAT IS KEPT. For each AOO (area organizzativa omogenea) named «Archivio di Stato di X» of the Ministero della Cultura (`cod_amm` m_bac):
the street address with its postal code and town; `Tel`; and ONE ordinary mailbox, only where it is the office's own: a mailbox of
the form `as-XX@cultura.gov.it` whose local part is the very one the same record gives as its PEC (`as-XX@pec.cultura.gov.it`). The record's
«responsabile» fields (a named person, and that person's own mailbox and telephone) are NEVER read: a mailbox that is not the office's is
dropped. PEC addresses are not stored as `email`, as in harvest_it_ipa.py. The register carries no website and no position: the position is the
provider row's own.

JOINED to a provider row (`asd-*`, a url on antenati.cultura.gov.it, nothing yet held to write to or ring) only where the register's name equals
the provider's name (folded: accents, case, punctuation, «e» between two provinces) AND the register's comune is the town of the provider's
own `at.place`. The register has no row for a «sezione» (Imola, Barletta, Assisi...): a section's address is not the main archive's, so those
providers get nothing and are listed as not established.

    python3 scripts/contacts/harvest_it_ipa_archivi.py                      # download aoo.txt (CKAN, 3 s apart) and write the rows
    python3 scripts/contacts/harvest_it_ipa_archivi.py --from-file aoo.txt  # a saved copy; no network
"""
import argparse
import csv
import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core, harvest_site as hs  # noqa: E402

SOURCE = "it-ipa-archivi"
CKAN = "https://indicepa.gov.it/ipa-dati/api/3/action/package_show?id=aoo"
PAGE = "https://indicepa.gov.it/ipa-dati/dataset/aoo"
UA = hs.UA
# A register name that differs from the provider's by more than punctuation, with the register's comune that must also agree.
# Providers whose address the register gives and another page of the archive contradicts: no address is kept, the rest of the record is.
DISPUTED = {"asd-siracusa": "the archive's newer contact page gives another street (Via G. Panico 3)",
            "asd-padova-2": "the register's postal code (35142) differs from every other page (35143)"}
ALIASES = {"asd-udine": "archivio di stato di udine", "asd-forli-cesena": "archivio di stato di forli e cesena"}


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]+", " ", s).strip()


def provider_key(p):
    return ALIASES.get(p["id"]) or fold(re.sub(r"\s+[—-]\s+on Antenati$", "", p["name"]))


STOP = {"di", "nell", "nel", "dell", "del", "d", "e"}


def town_agrees(comune, place):
    """The register's comune is the first word(s) of the provider's own `at.place` town («Forli Cesena» for Forlì, «Reggio Calabria» for
    «Reggio di Calabria»): compared word by word, the little words «di», «nell», «e» left out."""
    town = [w for w in fold(place.split(",")[0]).split() if w not in STOP]
    c = [w for w in fold(comune).split() if w not in STOP]
    return bool(c) and (town == c or town[:len(c)] == c or c[:len(town)] == town and bool(town))


def clean_street(s):
    s = " ".join(str(s or "").split()).strip(" ,")
    return re.sub(r"\b(Piazza|Via|Corso|Viale|Largo)\s+\1\b", r"\1", s)


def office_mail(rec):
    """The office's own ordinary mailbox: `as-XX@cultura.gov.it` where the record's PEC is `as-XX@pec.cultura.gov.it`; otherwise nothing."""
    pecs = {rec[k].strip().lower() for k, t in (("mail1", "tipo_mail1"), ("mail2", "tipo_mail2"), ("mail3", "tipo_mail3"))
            if rec.get(t, "").strip().lower() == "pec" and rec.get(k)}
    plain = (rec.get("mail_resp") or "").strip().lower()
    m = re.fullmatch(r"(as-[a-z]{2,3})@cultura\.gov\.it", plain)
    if m and f"{m.group(1)}@pec.cultura.gov.it" in pecs:
        return plain
    return None


def aoo_records(text):
    rd = csv.DictReader(io.StringIO(text.lstrip("﻿")), delimiter="\t")
    return [r for r in rd if r.get("cod_amm") == "m_bac" and fold(r.get("des_aoo", "")).startswith("archivio di stato")]


def build_rows(providers, records, held):
    """-> (rows, skipped) ; rows are core.make_row output, skipped is [(provider id, reason)]."""
    by_name = {}
    for r in records:
        by_name.setdefault(fold(r["des_aoo"]), []).append(r)
    rows, skipped = [], []
    for p in providers:
        host = urllib.parse.urlsplit(p.get("url") or "").netloc.lower()
        if not p["id"].startswith("asd-") or host != "antenati.cultura.gov.it" or "IT" not in (p.get("countries") or []):
            continue
        if f"provider:{p['id']}" in held or (p.get("wikidata") and f"wd:{p['wikidata']}" in held):
            skipped.append((p["id"], "already holds a way to write or ring"))
            continue
        hits = by_name.get(provider_key(p), [])
        if len(hits) != 1:
            skipped.append((p["id"], "no single register entry under this exact name" + (" (a section: its address is not the main archive's)" if "sezione" in p["name"].lower() else "")))
            continue
        rec = hits[0]
        at = p.get("at") or {}
        if not town_agrees(rec.get("Comune"), at.get("place") or ""):
            skipped.append((p["id"], f"register's comune {rec.get('Comune')!r} is not the town of {at.get('place')!r}"))
            continue
        street, cap, comune = clean_street(rec.get("Indirizzo")), (rec.get("Cap") or "").strip(), " ".join((rec.get("Comune") or "").split())
        post = f"{street}, {cap} {comune}" if street and re.fullmatch(r"\d{5}", cap) and comune else None
        if p["id"] in DISPUTED:
            post = None
        tel = (rec.get("Tel") or "").strip()
        tel = tel if re.fullmatch(r"0\d{8,9}", tel) else ""      # 9 or 10 digits with the area code: a shorter or longer one is a typing slip
        raw = {"id": f"ipa:{rec['cod_aoo']}", "kind": "archive", "name": p["name"], "cc": "IT", "ids": [f"ipa:{rec['cod_aoo']}", f"provider:{p['id']}"],
               "email": [office_mail(rec)] if office_mail(rec) else [], "tel": [tel] if tel else [], "post": post, "url": PAGE}
        if at.get("lat") is not None:
            raw["y"], raw["x"] = at["lat"], at["lon"]
        row = core.make_row(raw)
        if row and "y" in row and any(k in row for k in core.REACH):
            rows.append(row)
        else:
            skipped.append((p["id"], "the register entry gives nothing to write to or ring, or the provider has no position"))
    return rows, skipped


def held_ids():
    """Provider and Wikidata ids for which some OTHER source already gives a way to write or ring (this source's own rows do not count)."""
    from contacts import build
    held = set()
    for source, row in build.all_rows()[1]:
        if source not in (SOURCE, hs.SOURCE) and any(k in row for k in core.REACH):
            held.update(row.get("ids", []))
    return held


def main(argv=None):
    ap = argparse.ArgumentParser(description="Archivi di Stato contacts from IndicePA (CC-BY-4.0).")
    ap.add_argument("--from-file", help="a saved aoo.txt; no network")
    ap.add_argument("--dry-run", action="store_true", help="show the rows; write nothing")
    args = ap.parse_args(argv)
    providers = hs.load("data/providers.json")["providers"]
    harvested = time.strftime("%Y-%m-%d")
    if args.from_file:
        with open(args.from_file, encoding="utf-8") as fh:
            text = fh.read()
        requests = 0
    else:
        reader = hs.Reader(hs.Fetcher())
        rb = reader._robots("https://indicepa.gov.it")
        if isinstance(rb, Exception):
            raise SystemExit(f"indicepa.gov.it: {rb}")
        if not (rb.allows("/ipa-dati/api/3/action/package_show") and rb.allows("/ipa-dati/dataset/")):
            raise SystemExit("indicepa.gov.it robots.txt disallows the dataset paths: declined")
        status, headers, body = reader.fetcher.get(CKAN)
        pkg = json.loads(body.decode("utf-8", "replace"))["result"]
        assert pkg.get("license_id") == "CC-BY-4.0", f"aoo: licence is now {pkg.get('license_id')}"
        url = next(r["url"] for r in pkg["resources"] if r["format"] == "TXT")
        hs.MAX_BYTES = 40_000_000     # the AOO file is about 9 MB; the site reader's 1.5 MB page cap would cut it short
        status, headers, body = reader.fetcher.get(url)
        assert status == 200, f"aoo.txt: HTTP {status}"
        assert not headers.get("content-length") or int(headers["content-length"]) == len(body), "aoo.txt: the download is incomplete"
        text = body.decode("utf-8", "replace")
        requests = reader.fetcher.requests
    records = aoo_records(text)
    rows, skipped = build_rows(providers, records, held_ids())
    print(f"{len(records)} Archivio di Stato entries in the register; {len(rows)} rows; {len(skipped)} providers skipped ({requests} requests)")
    for pid, why in skipped:
        print("  skipped", pid, "-", why)
    if args.dry_run or not rows:
        return
    path = core.write_source(SOURCE, "IT", rows, harvested)
    print(path, core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
