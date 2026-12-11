#!/usr/bin/env python3
"""Contacts for the Netherlands' municipalities, the offices that keep the civil registers (burgerlijke stand) and, for recent years, the
population register, from the Register van Overheidsorganisaties. One download, then ONE position lookup per municipality, into
data/contacts/nl-oo/NL.json.gz.

SOURCE. Register van Overheidsorganisaties, Logius (Ministerie van Binnenlandse Zaken en Koninkrijksrelaties); the municipalities' export:
    https://organisaties.overheid.nl/archive/exportOO_gemeenten.xml          (about 17 MB; robots.txt there only closes the correction form)
LICENCE. CC0 1.0 ("Licentie CC-0 (1.0)"), read on its own page on 11 December 2026:
    https://data.overheid.nl/dataset/overheidsorganisaties-xml
THE POSITION. The register has addresses and no coordinates, and a stored row needs one. It is looked up in the BAG (Basisregistratie Adressen
en Gebouwen, Kadaster, CC0), served by PDOK's WFS at service.pdok.nl (its robots.txt allows everything), by the visiting address's EXACT postcode
and house number: an attribute filter on the register's own address, not a search by name or by nearness. The Locatieserver (api.pdok.nl) is NOT
used: its robots.txt disallows it. One request a second. A municipality whose address finds no building is not stored.

WHAT IS TAKEN. Only the organisation's own contact block: the general telephone number, the general mailboxes, the website, the visiting address.
The register also names mayors, councillors and staff; none of that is read. `afspraak` (the page and number for making an appointment at the
counter) is not stored, because the row has no field for it (see the report). Municipalities with an end date (merged away) are not stored.

    python3 scripts/contacts/harvest_nl_oo.py
    python3 scripts/contacts/harvest_nl_oo.py --from-file exportOO_gemeenten.xml --geocache nl-geo.json
"""
import argparse
import json
import os
import re
import shutil
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

SOURCE = "nl-oo"
URL = "https://organisaties.overheid.nl/archive/exportOO_gemeenten.xml"
WFS = "https://service.pdok.nl/lv/bag/wfs/v2_0"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
P = "{https://organisaties.overheid.nl/static/schema/oo/export/2.6.13}"
BOX = (50.7, 53.7, 3.3, 7.3)   # s, n, w, e: the European Netherlands


def text(el, path):
    found = el.find(path) if el is not None else None
    return " ".join((found.text or "").split()) if found is not None and found.text else ""


def visiting_address(org):
    """(street, number, postcode, town, 'street number, postcode town') of the Bezoekadres, or None."""
    best = None
    for a in org.findall(f"{P}adressen/{P}adres"):
        if text(a, f"{P}adresType") == "Bezoekadres" and text(a, f"{P}openbareRuimte") and text(a, f"{P}huisnummer"):
            best = a
            break
    if best is None:
        return None
    number = text(best, f"{P}huisnummer")
    letter, extra = text(best, f"{P}huisletter"), text(best, f"{P}toevoeging")
    postcode = text(best, f"{P}postcode")
    town = text(best, f"{P}woonplaats")
    # Another address of the same entry spells the town in lower case («Gieten»); the Bezoekadres has it in capitals.
    for a in org.findall(f"{P}adressen/{P}adres"):
        t = text(a, f"{P}woonplaats")
        if t and t.lower() == town.lower() and not t.isupper():
            town = t
            break
    street = f"{text(best, f'{P}openbareRuimte')} {number}{letter}{('-' + extra) if extra else ''}"
    return street, number, postcode.replace(" ", ""), town, f"{street}, {postcode} {town}"


def short_number(v):
    """The municipalities' shared «14 + area code» numbers are written four ways in the register («140517», «(014) 0529», «14 0592»); one way here."""
    m = re.fullmatch(r"\(?0?14\)?\s*(0\d{3})", v)
    return f"14 {m.group(1)}" if m else v


def contact_of(org):
    """The organisation's own contact block (a direct child), never the staff blocks nested in `functies`."""
    c = org.find(f"{P}contact")
    tel = [short_number(text(t, f"{P}nummer")) for t in c.findall(f"{P}telefoonnummers/{P}telefoonnummer")] if c is not None else []
    mail = [(text(e, f"{P}label"), text(e, f"{P}email")) for e in c.findall(f"{P}emailadressen/{P}emailadres")] if c is not None else []
    web = [text(u, f"{P}url") for u in c.findall(f"{P}internetadressen/{P}internetadres")] if c is not None else []
    general = [m for label, m in mail if label.lower() in ("algemeen", "")]
    return tel[:1], general or [m for _, m in mail], web[:1]


def organisations(xml_path):
    """[(tooi, name, visiting-address tuple, tel, mail, web)] of the municipalities that still exist."""
    out = []
    for _, el in ET.iterparse(xml_path, events=("end",)):
        if el.tag != P + "organisatie":
            continue
        if el.find(f"{P}eindDatum") is None and "Gemeente" in [t.text for t in el.findall(f"{P}types/{P}type")]:
            tooi = (el.get(P + "resourceIdentifierTOOI") or "").rsplit("/", 1)[-1]
            addr = visiting_address(el)
            if re.fullmatch(r"gm\d{4}", tooi) and addr:
                out.append((tooi, text(el, f"{P}naam"), addr, *contact_of(el)))
        el.clear()
    return out


def lookup(postcode, number):
    """Coordinates (lat, lon) of a building in the BAG at this exact postcode and house number; the office-use building first."""
    flt = ('<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0"><fes:And><fes:PropertyIsEqualTo><fes:ValueReference>postcode</fes:ValueReference>'
           f'<fes:Literal>{postcode}</fes:Literal></fes:PropertyIsEqualTo><fes:PropertyIsEqualTo><fes:ValueReference>huisnummer</fes:ValueReference>'
           f'<fes:Literal>{int(re.match(r"[0-9]+", number).group())}</fes:Literal></fes:PropertyIsEqualTo></fes:And></fes:Filter>')
    q = urllib.parse.urlencode({"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": "bag:verblijfsobject",
                                "outputFormat": "application/json", "srsName": "EPSG:4326", "count": "20", "filter": flt})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(WFS + "?" + q, headers={"User-Agent": UA}), timeout=60) as fh:
                feats = json.load(fh)["features"]
            break
        except Exception:
            if attempt == 2:
                return None
            time.sleep(5 * (attempt + 1))
    feats.sort(key=lambda f: ("kantoor" not in (f["properties"].get("gebruiksdoel") or ""), f["properties"].get("toevoeging") or ""))
    if not feats:
        return None
    lon, lat = feats[0]["geometry"]["coordinates"][:2]
    return lat, lon


def rows_from(orgs, geo):
    rows, missing = [], []
    for tooi, name, (street, number, postcode, town, post), tel, mail, web in orgs:
        pos = geo.get(tooi)
        if not pos or not (BOX[0] <= pos[0] <= BOX[1] and BOX[2] <= pos[1] <= BOX[3]):
            missing.append(tooi)
            continue
        row = core.make_row({"id": f"tooi:{tooi}", "kind": "town-hall", "name": name, "y": pos[0], "x": pos[1], "cc": "NL", "ids": [f"tooi:{tooi}"],
                             "email": mail, "tel": tel, "web": web, "post": post,
                             "url": f"https://identifier.overheid.nl/tooi/id/gemeente/{tooi}"})
        if row:
            rows.append(row)
    return rows, missing


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest Dutch municipalities' contacts from the Register van Overheidsorganisaties (CC0).")
    ap.add_argument("--from-file", help="a saved exportOO_gemeenten.xml instead of downloading")
    ap.add_argument("--geocache", help="a JSON file of {tooi: [lat, lon]} looked up before; read first, extended, written back")
    args = ap.parse_args(argv)
    tmp = tempfile.mkdtemp()
    try:
        path = args.from_file
        if not path:
            path = os.path.join(tmp, "oo.xml")
            with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": UA}), timeout=180) as fh, open(path, "wb") as out:
                shutil.copyfileobj(fh, out)
        orgs = organisations(path)
        geo = {}
        if args.geocache and os.path.exists(args.geocache):
            with open(args.geocache, encoding="utf-8") as fh:
                geo = json.load(fh)
        for i, (tooi, _, (_, number, postcode, _, _), *_) in enumerate(orgs):
            if tooi not in geo and re.match(r"[0-9]+", number):
                time.sleep(1.0)
                found = lookup(postcode, number)
                if found:
                    geo[tooi] = list(found)
                if args.geocache and i % 25 == 24:   # a long run that dies keeps what it has looked up
                    with open(args.geocache, "w", encoding="utf-8") as fh:
                        json.dump(geo, fh, sort_keys=True)
        if args.geocache:
            with open(args.geocache, "w", encoding="utf-8") as fh:
                json.dump(geo, fh, sort_keys=True)
        rows, missing = rows_from(orgs, geo)
        if len(rows) < 0.9 * len(orgs) or len(rows) < 200:
            sys.exit(f"only {len(rows)} of {len(orgs)} municipalities have a position: nothing is written")
        written = core.write_source(SOURCE, "NL", rows, time.strftime("%Y-%m-%d"), tmp)
        os.makedirs(os.path.join(core.STORE, SOURCE), exist_ok=True)
        shutil.move(written, os.path.join(core.STORE, SOURCE, "NL.json.gz"))
        print(core.read_file(os.path.join(core.STORE, SOURCE, "NL.json.gz"))["counts"], "without a position:", missing)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
