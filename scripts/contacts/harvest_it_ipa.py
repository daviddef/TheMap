#!/usr/bin/env python3
"""Contacts from IndicePA (IPA), Italy's register of public administrations (AgID): every comune's ordinary (non-PEC) e-mail, website and
address, and the telephone of its organisational area (AOO), plus the public universities. Into data/contacts/it-ipa/IT.json.gz.

LICENCE. Creative Commons Attribution 4.0 (CC-BY-4.0), stated by the register's own dataset pages and API (`license_id: CC-BY-4.0`):
    https://indicepa.gov.it/ipa-dati/dataset/enti      https://indicepa.gov.it/ipa-dati/dataset/aoo
IPA carries no position. A comune's point is computed from ISTAT's official boundary of the comune, joined on the six-digit ISTAT code
(`PRO_COM_T` in the shapefile = `Codice_comune_ISTAT` in IPA), never on a name. Licence: ISTAT states on its legal notes page
(https://www.istat.it/note-legali/) «Salvo diversa indicazione, tutti i contenuti pubblicati su questo sito sono soggetti alla licenza Creative
Commons – Attribuzione – versione 4.0»; the boundary page (https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/,
"Confini delle unità amministrative a fini statistici", generalised version, 1 January 2026) gives no other indication. The point is the
area-weighted centroid of the comune's largest part (holes taken off), worked out in the shapefile's own projection (WGS 84 / UTM 32N) and
turned back into latitude and longitude; where that centroid falls outside the comune (a crescent, a long thin comune) the midpoint of the
longest stretch of the comune along that parallel is used instead. It is the comune's centre, not the town hall's door; the row says nothing finer.
(Earlier versions took the point from GeoNames; its robots.txt disallows every automated reader, so that route is gone.)

WHAT IS NOT KEPT. The register names each ente's responsabile (mayor, headteacher): no name or address of a person is read into a row. PEC
(certified mail) addresses are not stored as `email`: an ordinary message to them is usually refused, and the row shape has no place for
the difference. The number of comuni that publish only a PEC is printed.

POLITE. Two API calls and two downloads from indicepa.gov.it and one from www.istat.it (3 s apart). Both robots.txt were read in code first
(www.istat.it allows the paths; indicepa.gov.it/robots.txt now answers 200 with the portal's HTML page, that is, no rules; it answered 503 on
the first run). The CKAN API and the download links are the register's published open-data route.

    python3 scripts/contacts/harvest_it_ipa.py
    python3 scripts/contacts/harvest_it_ipa.py --from-files enti.xlsx aoo.txt Limiti01012026_g.zip      # saved copies; no network
"""
import argparse
import collections
import csv
import io
import json
import os
import math
import re
import struct
import sys
import time
import urllib.request
import zipfile
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402

CKAN = "https://indicepa.gov.it/ipa-dati/api/3/action/package_show?id="
ISTAT_YEAR = 2026
ISTAT_ZIP = f"https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/{ISTAT_YEAR}/Limiti0101{ISTAT_YEAR}_g.zip"
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
COMUNE = re.compile(r"^(Comune|Citt[àa']|Municipio)\b", re.I)
MIN_COMUNI = 7500


def get(url, wait=0):
    time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=180) as fh:
                return fh.read()
        except Exception:
            if attempt == 2:
                raise
            time.sleep(20 * (attempt + 1))


def resource(dataset, fmt):
    pkg = json.loads(get(CKAN + dataset, 3))["result"]
    assert pkg.get("license_id") == "CC-BY-4.0", f"{dataset}: licence is now {pkg.get('license_id')}"
    return next(r["url"] for r in pkg["resources"] if r["format"] == fmt)


def xlsx_rows(data):
    """The first sheet of an .xlsx as dicts keyed by its header row; the standard library only."""
    z = zipfile.ZipFile(io.BytesIO(data))
    strings = ["".join(t.text or "" for t in si.iter(NS + "t")) for si in ET.parse(z.open("xl/sharedStrings.xml")).getroot()]
    rows = []
    for _, el in ET.iterparse(z.open("xl/worksheets/sheet1.xml")):
        if el.tag == NS + "row":
            row = {}
            for c in el:
                letters = "".join(ch for ch in c.get("r") if ch.isalpha())
                v = c.find(NS + "v")
                if v is not None:
                    row[letters] = strings[int(v.text)] if c.get("t") == "s" else v.text
            rows.append(row)
            el.clear()
    head = rows[0]
    return [{head[k]: v for k, v in r.items() if k in head} for r in rows[1:]]


# ---- ISTAT boundaries: a shapefile read with the standard library, one point per comune --------------------------------------------------

def utm32n_to_lonlat(e, n):
    """WGS 84 / UTM zone 32N (central meridian 9 E, k0 0.9996) to (lat, lon) in degrees: Kruger's series, good to well under a millimetre."""
    a, f, k0 = 6378137.0, 1 / 298.257223563, 0.9996
    q = f / (2 - f)
    big_a = a / (1 + q) * (1 + q ** 2 / 4 + q ** 4 / 64)
    beta = (q / 2 - 2 * q ** 2 / 3 + 37 * q ** 3 / 96 - q ** 4 / 360, q ** 2 / 48 + q ** 3 / 15 - 437 * q ** 4 / 1440,
            17 * q ** 3 / 480 - 37 * q ** 4 / 840, 4397 * q ** 4 / 161280)
    delta = (2 * q - 2 * q ** 2 / 3 - 2 * q ** 3 + 116 * q ** 4 / 45, 7 * q ** 2 / 3 - 8 * q ** 3 / 5 - 227 * q ** 4 / 45,
             56 * q ** 3 / 15 - 136 * q ** 4 / 35, 4279 * q ** 4 / 630)
    xi, eta = n / (k0 * big_a), (e - 500000.0) / (k0 * big_a)
    xi2 = xi - sum(b * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, b in enumerate(beta, 1))
    eta2 = eta - sum(b * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, b in enumerate(beta, 1))
    chi = math.asin(math.sin(xi2) / math.cosh(eta2))
    lat = chi + sum(d * math.sin(2 * j * chi) for j, d in enumerate(delta, 1))
    lon = math.radians(9.0) + math.atan2(math.sinh(eta2), math.cos(xi2))
    return math.degrees(lat), math.degrees(lon)


def read_shp(data):
    """The polygon records of a .shp as lists of rings (each a list of (x, y)), in file order."""
    out, pos = [], 100
    while pos + 8 <= len(data):
        length = struct.unpack(">i", data[pos + 4:pos + 8])[0] * 2
        rec = data[pos + 8:pos + 8 + length]
        pos += 8 + length
        kind = struct.unpack("<i", rec[:4])[0]
        if kind == 0:
            out.append([])
            continue
        assert kind in (5, 15, 25), f"shape type {kind} is not a polygon"
        nparts, npoints = struct.unpack("<ii", rec[36:44])
        parts = list(struct.unpack(f"<{nparts}i", rec[44:44 + 4 * nparts])) + [npoints]
        off = 44 + 4 * nparts
        pts = struct.unpack(f"<{2 * npoints}d", rec[off:off + 16 * npoints])
        pts = list(zip(pts[0::2], pts[1::2]))
        out.append([pts[parts[i]:parts[i + 1]] for i in range(nparts)])
    return out


def read_dbf(data):
    """The records of a .dbf as dicts of stripped text (UTF-8)."""
    n, hl, rl = struct.unpack("<xxxxIHH", data[:12])
    fields, pos = [], 32
    while data[pos] != 0x0D:
        fields.append((data[pos:pos + 11].split(b"\0")[0].decode(), data[pos + 16]))
        pos += 32
    rows = []
    for i in range(n):
        rec, off, row = data[hl + i * rl:hl + (i + 1) * rl], 1, {}
        for name, size in fields:
            row[name] = rec[off:off + size].decode("utf-8", "replace").strip()
            off += size
        rows.append(row)
    return rows


def _ring(pts):
    """(signed area, cx, cy) of a closed ring; the area is positive when the ring runs counter-clockwise."""
    a = cx = cy = 0.0
    x0, y0 = pts[0]
    for (x1, y1), (x2, y2) in zip(pts[:-1], pts[1:]):
        c = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        a += c
        cx += (x1 + x2 - 2 * x0) * c
        cy += (y1 + y2 - 2 * y0) * c
    if a == 0:
        return 0.0, x0, y0
    return a / 2, x0 + cx / (3 * a), y0 + cy / (3 * a)


def _inside(x, y, ring):
    c = False
    for (x1, y1), (x2, y2) in zip(ring[:-1], ring[1:]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            c = not c
    return c


def polygon_point(rings):
    """(x, y, moved). The comune's centre: area-weighted centroid of its largest outer ring less the holes inside it. `moved` is True when
    that centroid lay outside the comune and the midpoint of the longest stretch of the comune along its parallel was used."""
    outers = [r for r in rings if len(r) > 3 and _ring(r)[0] < 0]  # shapefile outer rings run clockwise
    if not outers:
        outers = [r for r in rings if len(r) > 3]
    big = max(outers, key=lambda r: abs(_ring(r)[0]))
    holes = [r for r in rings if r is not big and len(r) > 3 and _ring(r)[0] > 0 and _inside(*r[0], big)]
    a, cx, cy = _ring(big)
    a_net, mx, my = abs(a), abs(a) * cx, abs(a) * cy
    for h in holes:
        ha, hx, hy = _ring(h)
        a_net -= abs(ha)
        mx -= abs(ha) * hx
        my -= abs(ha) * hy
    x, y = mx / a_net, my / a_net
    if _inside(x, y, big) and not any(_inside(x, y, h) for h in holes):
        return x, y, False
    cuts = sorted(xc for ring in [big] + holes for (x1, y1), (x2, y2) in zip(ring[:-1], ring[1:])
                  if (y1 > y) != (y2 > y) for xc in [x1 + (y - y1) * (x2 - x1) / (y2 - y1)])
    spans = list(zip(cuts[0::2], cuts[1::2]))
    lo, hi = max(spans, key=lambda s: s[1] - s[0])
    return (lo + hi) / 2, y, True


def istat_comuni(data):
    """ISTAT code (PRO_COM_T) -> (name, lat, lon, moved), one centre per comune, from the Com*_WGS84 shapefile in ISTAT's zip."""
    z = zipfile.ZipFile(io.BytesIO(data))
    stem = next(n[:-4] for n in z.namelist() if re.fullmatch(r"(.*/)?Com\d+(_g)?_WGS84\.shp", n))
    shapes, rows = read_shp(z.read(stem + ".shp")), read_dbf(z.read(stem + ".dbf"))
    assert len(shapes) == len(rows), "shapefile and table disagree"
    out = {}
    for rings, r in zip(shapes, rows):
        code = r["PRO_COM_T"]
        if rings and re.fullmatch(r"\d{6}", code):
            x, y, moved = polygon_point(rings)
            lat, lon = utm32n_to_lonlat(x, y)
            out[code] = (r["COMUNE"], round(lat, 5), round(lon, 5), moved)
    return out


# A comune may list a dozen mailboxes and a row keeps three: the desks a family-history enquiry goes to come first.
DESK = re.compile(r"anagraf|demograf|statocivile|stato\.?civile|protocollo|segreteria|urp|^info|^comune|municipio|affarigenerali|affari\.generali")


def best_mails(values, name):
    from provider_contact_rules import emails_in
    ok = emails_in(values, name)
    return sorted(ok, key=lambda a: (not DESK.search(a.split("@")[0].lower()), len(a), a))[:3]


def web_of(v):
    v = (v or "").strip()
    return v if not v or re.match(r"https?://", v, re.I) else "https://" + v


def rows_from(enti, aoo_text, places):
    """(rows, counts). Pure: the three inputs are parsed already."""
    tel = collections.defaultdict(list)
    for a in csv.DictReader(io.StringIO(aoo_text.lstrip("﻿")), delimiter="\t"):
        t = (a.get("Tel") or "").strip()
        if t and t != "null":
            tel[a["cod_amm"]].append((a.get("Comune", "").strip().lower(), t))
    rows, counts = {}, collections.Counter()
    for e in enti:
        name = (e.get("Denominazione_ente") or "").strip()
        if e.get("Codice_Categoria") == "L6" and COMUNE.match(name):
            kind = "town-hall"
        elif e.get("Codice_Categoria") == "L17" and re.match(r"^Universit", name, re.I):
            kind = "university"
        else:
            continue
        counts[kind] += 1
        place = places.get(e.get("Codice_comune_ISTAT", ""))
        if not place:
            counts["no position"] += 1
            continue
        mails = [e.get(f"Mail{i}", "") for i in range(1, 6) if e.get(f"Mail{i}") and (e.get(f"Tipo_Mail{i}") or "").strip().lower() != "pec"]
        if not mails and any(e.get(f"Mail{i}") for i in range(1, 6)):
            counts["only a PEC"] += 1
        here = {part.strip() for part in place[0].lower().split("/")}
        phones = [t for c, t in tel.get(e["Codice_IPA"], []) if c in here] or [t for _, t in tel.get(e["Codice_IPA"], [])][:1]
        street = (e.get("Indirizzo") or "").strip()
        town = " ".join(p for p in ((e.get("CAP") or "").strip(), place[0]) if p)
        row = core.make_row({
            "id": f"ipa:{e['Codice_IPA']}", "kind": kind, "name": name, "y": place[1], "x": place[2], "cc": "IT", "ids": [f"ipa:{e['Codice_IPA']}"],
            "email": best_mails(mails, name), "tel": phones, "web": [web_of(e.get("Sito_istituzionale"))], "post": f"{street}, {town}" if street else "",
            "url": "https://indicepa.gov.it/ipa-dati/dataset/enti"})
        if row:
            rows[row["id"]] = row
    return list(rows.values()), counts


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest IndicePA: comuni and public universities.")
    ap.add_argument("--from-files", nargs=3, metavar=("ENTI_XLSX", "AOO_TXT", "ISTAT_COMUNI_ZIP"))
    args = ap.parse_args(argv)
    try:
        if args.from_files:
            blobs = [open(p, "rb").read() for p in args.from_files]
        else:
            blobs = [get(resource("enti", "XLSX"), 3), get(resource("aoo", "TXT"), 3), get(ISTAT_ZIP, 3)]
        rows, counts = rows_from(xlsx_rows(blobs[0]), blobs[1].decode("utf-8"), istat_comuni(blobs[2]))
        if counts["town-hall"] < MIN_COMUNI and not args.from_files:
            raise RuntimeError(f"only {counts['town-hall']} comuni in the register, expected at least {MIN_COMUNI}")
    except Exception as e:
        sys.exit(f"IT not harvested ({e}); nothing written")
    if not rows:
        sys.exit("IT: no rows, so nothing is written")
    path = core.write_source("it-ipa", "IT", rows, time.strftime("%Y-%m-%d"))
    print(dict(counts), core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
