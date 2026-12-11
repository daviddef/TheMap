#!/usr/bin/env python3
"""Contacts from France's «Annuaire de l'administration» (Service-Public.gouv.fr / DILA): every mairie, every Archives départementales and
every bibliothèque départementale de prêt the register lists, with e-mail, telephone, postal address, position and, for archives and
libraries, the opening times it states. Into data/contacts/fr-annuaire/FR.json.gz.

LICENCE. Licence Ouverte 2.0 (Etalab), as stated on the dataset's own page
    https://www.data.gouv.fr/datasets/service-public-gouv-fr-annuaire-de-ladministration-base-de-donnees-locales
«Les données sont réutilisables gratuitement sous licence ouverte v2.0 ... Les réutilisateurs s'obligent à mentionner la paternité des données
(Service-Public.gouv.fr / DILA), l'url d'accès longue de téléchargement, le nom du fichier téléchargé ainsi que la date du fichier.»
Only records DILA publishes under its own copyright are kept: a record a partner supplied (`partenaire`, with another `copyright`) is left out.

POLITE. One export request per kind of office (three in all, 3 s apart) to the Opendatasoft API that DILA itself names as the way to read
the register (https://api-lannuaire.service-public.gouv.fr, robots.txt: «User-agent: * » with nothing disallowed).

    python3 scripts/contacts/harvest_fr_annuaire.py
    python3 scripts/contacts/harvest_fr_annuaire.py --from-json mairie=saved-mairie.json ad=saved-ad.json bibli=saved-bibli.json   # no network
"""
import argparse
import json
import os
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

API = "https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/exports/json"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
FIELDS = "id,nom,pivot,adresse,telephone,adresse_courriel,site_internet,plage_ouverture,formulaire_contact,url_service_public,partenaire,copyright,version_type"
KIND = {"mairie": "town-hall", "ad": "archive", "bibli": "library"}
EXPECT = {"mairie": 30000, "ad": 90, "bibli": 80}   # fewer than this and the answer was cut short: nothing is written
OWN = "Direction de l'information légale et administrative (Premier ministre)"
DAYS = {"Lundi": "lun", "Mardi": "mar", "Mercredi": "mer", "Jeudi": "jeu", "Vendredi": "ven", "Samedi": "sam", "Dimanche": "dim"}


def loads(value):
    """The register stores lists as JSON text inside a field."""
    if not value:
        return []
    if isinstance(value, list):
        return value
    try:
        out = json.loads(value)
    except ValueError:
        return []
    return out if isinstance(out, list) else []


def hours_text(value):
    out = []
    for p in loads(value):
        a, b = DAYS.get(p.get("nom_jour_debut"), ""), DAYS.get(p.get("nom_jour_fin"), "")
        if not a:
            continue
        day = a if a == b or not b else f"{a}-{b}"
        spans = [f"{p[f'valeur_heure_debut_{i}'][:5]}-{p[f'valeur_heure_fin_{i}'][:5]}" for i in (1, 2)
                 if p.get(f"valeur_heure_debut_{i}") and p.get(f"valeur_heure_fin_{i}")]
        note = (p.get("commentaire") or "").strip()
        if spans or note:
            out.append(f"{day} {' '.join(spans)}{(' (' + note + ')') if note else ''}".strip())
    return "; ".join(out)


def position_and_post(addresses):
    """The visiting address with a position, and its text. A postal-only address (a Cedex) has no position and is not the place."""
    for a in addresses:
        try:
            y, x = float(a.get("latitude")), float(a.get("longitude"))
        except (TypeError, ValueError):
            continue
        if (y == 0 and x == 0) or abs(y) > 90 or abs(x) > 180:
            continue
        line = ", ".join(p.strip() for p in (a.get("complement1"), a.get("complement2"), a.get("numero_voie")) if p and p.strip())
        town = " ".join(p for p in (a.get("code_postal"), a.get("nom_commune")) if p)
        return y, x, ", ".join(p for p in (line, town) if p)
    return None, None, ""


def row_from(rec):
    if rec.get("version_type") not in (None, "Publiable") or rec.get("partenaire") or (rec.get("copyright") or OWN) != OWN:
        return None
    pivot = loads(rec.get("pivot"))
    typ = pivot[0].get("type_service_local") if pivot else None
    kind = KIND.get(typ)
    y, x, post = position_and_post(loads(rec.get("adresse")))
    if not kind or y is None:
        return None
    forms = [f.strip() for f in (rec.get("formulaire_contact") or "").split(";") if f.strip().startswith("https://")]
    return core.make_row({
        "id": f"fr-annuaire:{rec['id']}", "kind": kind, "name": rec.get("nom"), "y": y, "x": x, "cc": "FR", "ids": [f"fr-annuaire:{rec['id']}"],
        "email": [e for e in (rec.get("adresse_courriel") or "").replace(",", ";").split(";") if e.strip()],
        "tel": [t.get("valeur", "") for t in loads(rec.get("telephone"))], "web": [w.get("valeur", "") for w in loads(rec.get("site_internet"))],
        "post": post, "form": forms[0] if forms else "", "hours": hours_text(rec.get("plage_ouverture")) if kind != "town-hall" else "",
        "url": rec.get("url_service_public")})


def rows_from(records):
    rows = {}
    for rec in records:
        row = row_from(rec)
        if row:
            rows[row["id"]] = row
    return list(rows.values())


def ask(typ):
    query = urllib.parse.urlencode({"where": f'pivot like "\\"type_service_local\\": \\"{typ}\\""', "select": FIELDS})
    req = urllib.request.Request(f"{API}?{query}", headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=600) as fh:
                return json.load(fh)
        except Exception as e:
            if attempt == 2:
                raise
            print(f"  {typ}: retrying after {e}")
            time.sleep(30 * (attempt + 1))


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest the French Annuaire de l'administration (mairies, archives départementales, BDP).")
    ap.add_argument("--from-json", nargs="*", metavar="TYPE=FILE", help="saved exports instead of asking, one per type")
    args = ap.parse_args(argv)
    saved = dict(a.split("=", 1) for a in args.from_json or [])
    rows, seen = [], {}
    try:
        for i, typ in enumerate(KIND):
            if typ in saved:
                with open(saved[typ], encoding="utf-8") as fh:
                    records = json.load(fh)
            else:
                if i:
                    time.sleep(3)
                records = ask(typ)
            if len(records) < EXPECT[typ] and not args.from_json:
                raise RuntimeError(f"{typ}: only {len(records)} records, expected at least {EXPECT[typ]}")
            got = rows_from(records)
            seen[typ] = (len(records), len(got))
            rows += got
    except Exception as e:
        sys.exit(f"FR not harvested ({e}); nothing written")
    if not rows:
        sys.exit("FR: no rows, so nothing is written")
    path = core.write_source("fr-annuaire", "FR", rows, time.strftime("%Y-%m-%d"))
    print(seen, core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
