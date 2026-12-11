#!/usr/bin/env python3
"""Contacts for Spain's town halls (ayuntamientos) from DIR3, the Directorio Común de Unidades Orgánicas y Oficinas of the Agencia Estatal de
Administración Digital (AGE): the department mailbox each of the 8,132 ayuntamientos has registered. Into data/contacts/es-dir3/ES.json.gz.

LICENCE (DIR3). The AGE's general conditions for the reuse of public-sector information, at https://administracionelectronica.gob.es/aviso-legal :
«Las presentes condiciones generales permiten la reutilización de los documentos sometidos a ellas para fines comerciales y no comerciales.»
Conditions: do not distort the meaning; cite «Origen de los datos: Agencia Estatal de Administración Digital del Ministerio para la
Transformación Digital y de la Función Pública»; give the date of the last update where the document has one; do not suggest the AGE
sponsors the reuse. The page is read again at every run and the run stops if the sentence is no longer there.

POSITION. DIR3 carries no coordinates. The ID that joins it to a position is the INE municipality code inside the unit's own code
(L01 + province 2 digits + municipality 3 digits + 1 check digit: L01010014 is municipality 01001, Alegría-Dulantzi). It is joined to the
Instituto Geográfico Nacional's NGMEP (Nomenclátor Geográfico de Municipios y Entidades de Población), published as the OGC API
`nuc` and `opob` collections at api-features.ign.es, whose `codine` begins with the same five digits. In the NGMEP the «capital de municipio»
is, in the IGN's words, the «entidad en la que está ubicado el Ayuntamiento», flagged in the fourth character of `capital`. The row's point is
that entity's centre. A municipality whose capital the IGN does not name exactly once is NOT placed (nothing is guessed, no name is matched).
The IGN's licence (https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf, Orden FOM/2807/2015): free and gratuitous use under
CC-BY 4.0 with the attribution «Obra derivada de <product> <date> CC-BY 4.0 ign.es»; the collection's own `license` link is checked at each run.

WHAT IS NOT KEPT. A mailbox that reads as a person's (an initial and a surname, a given name) is dropped by scripts/provider_contact_rules.py,
and a one-word mailbox is kept only where it is a desk's name or the town's own (alcaldia@, secretaria@, ayuntamiento@, udala@, the municipality's name).
The register has only mailboxes; the units below the ayuntamiento (departments) and the Registro Civil / archive units of the Ministry of Justice
list carry no address, telephone or position and are not read.

DROP LIST. A mailbox whose host is a company that is plainly not a council's mail host is not kept: DIR3 lists info@pelayo.com for El Payo,
and Pelayo is an insurer. COMMERCIAL_HOSTS (below) is the one place this is written: an explicit, short list judged by the host's name
alone, each with its reason; the review is in data/_corpus24h/es-dir3-review.md. The adapter applies it on every run (mailboxes()), and
`--filter-stored` applies it to the stored file without the network, giving the bytes a re-run would. Internet providers, provincial
councils' hosts, savings banks that ran a mail programme for small councils (cajarural.com) and the town's own domains are NOT on it.

POLITE. Two pages of administracionelectronica.gob.es and the workbook (3 s apart); api-features.ign.es: one metadata call, then the flagged
entities only (about a dozen calls, 1.5 s apart). Neither site has a robots.txt rule against these paths (administracionelectronica.gob.es disallows
only /resultado-de-busqueda and the language-prefixed paths; api-features.ign.es answers 404 for robots.txt).

    python3 scripts/contacts/harvest_es_dir3.py
    python3 scripts/contacts/harvest_es_dir3.py --from-files units.xlsx capital_pages.json      # saved copies; no network
"""
import argparse
import collections
import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
import zipfile
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402
import provider_contact_rules as rules  # noqa: E402

UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
AGE = "https://administracionelectronica.gob.es"
DOWNLOADS = AGE + "/ctt/dir3/descargas"
LEGAL = AGE + "/aviso-legal"
UNITS_FALLBACK = AGE + "/ctt/resources/Soluciones/238/Descargas/Listado%20Unidades%20EELL.xlsx?idIniciativa=238&idElemento=2744"
IGN = "https://api-features.ign.es"
LICENCE_SENTENCE = "para fines comerciales y no comerciales"
IGN_LICENCE_LINK = "Condiciones_licenciaUso_IGN.pdf"
# The values of the NGMEP `capital` flag whose fourth character is 1: «capital de municipio» (the others also mark an entity's or a district's capital).
CAPITAL_FLAGS = ("000100", "000110", "001100", "010100", "011100", "011110", "111100")
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
RELNS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
MIN_TOWN_HALLS = 8000
# A host (or any subdomain of it) that is not a council's mail host. By the host's name alone; add a line only with its reason.
COMMERCIAL_HOSTS = {
    "pelayo.com": "an insurance company (DIR3 gives info@pelayo.com for El Payo, a town)",
    "laley-actualidad.es": "a legal publisher (Wolters Kluwer, La Ley)",
    "laley.net": "a legal publisher (Wolters Kluwer, La Ley)",
    "aranzadi.es": "a legal publisher (Thomson Reuters Aranzadi); one mailbox is given for two towns",
    "elconsultor.es": "a publisher of council manuals (El Consultor de los Ayuntamientos)",
    "gemail.com": "a look-alike of gmail.com, not a mail provider a council is known to use",
    "qmail.com": "a look-alike of gmail.com, not a mail provider a council is known to use",
    "outlokk.com": "a look-alike of outlook.com, not a mail provider a council is known to use",
}
# Spanish places are filed with the article last: «Brull, El», «Castell de L'Areny».
ARTICLE_LAST = re.compile(r"^(Ayuntamiento de) (.+), (El|La|Los|Las|L'|Els|Les|O|A|Os|As|Es|Sa|Ses|Lo|Los)$")
# A mailbox of a single word is a desk's or the town's own; two or more words go through rules.why_not.
DESK_START = ("alcald", "secretar", "ayuntamiento", "ayto", "aytto", "ajuntament", "concello", "concejo", "udal", "alkatetza", "idazkari", "registro", "info",
              "oficina", "atencion", "administracion", "contacto", "correo", "buzon", "padron", "urbanismo", "estadistica", "tesoreria", "intervencion",
              "contabilidad", "cultura", "turismo", "juzgado", "notific", "casaconsistorial", "municipio", "gabinete", "presidencia", "comunicacion",
              "obras", "servicios", "policia", "biblioteca", "archivo", "mancomunidad", "tablon", "sede", "general", "ayunt", "casadelavilla")
DESK_EXACT = frozenset(("sac", "oac", "oam", "cmi", "personal", "ayto", "gestion", "tributos", "multas", "sanciones"))
DESK_PREFERRED = re.compile(r"padron|registro|secretar|alcald|^info|ayuntamiento|ayto|ajuntament|concello|udal|archivo|^oac|^sac|atencion")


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


def fold(s):
    s = (s or "").lower().replace("ł", "l").replace("ß", "ss")
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def xlsx_sheet(data, sheet_name):
    """The named sheet of an .xlsx as a list of dicts keyed by the header row's column labels (the first label wins where one repeats);
    the standard library only."""
    z = zipfile.ZipFile(io.BytesIO(data))
    strings = []
    if "xl/sharedStrings.xml" in z.namelist():
        strings = ["".join(t.text or "" for t in si.iter(NS + "t")) for si in ET.parse(z.open("xl/sharedStrings.xml")).getroot()]
    book = ET.parse(z.open("xl/workbook.xml")).getroot()
    rid = next(s.get(RELNS + "id") for s in book.iter(NS + "sheet") if s.get("name").strip() == sheet_name)
    rels = ET.parse(z.open("xl/_rels/workbook.xml.rels")).getroot()
    target = next(r.get("Target") for r in rels if r.get("Id") == rid)
    path = "xl/" + target.lstrip("/").replace("xl/", "", 1)
    rows = []
    for _, el in ET.iterparse(z.open(path)):
        if el.tag == NS + "row":
            row = {}
            for c in el:
                letters = "".join(ch for ch in c.get("r") if ch.isalpha())
                v = c.find(NS + "v")
                if c.get("t") == "inlineStr":
                    row[letters] = "".join(t.text or "" for t in c.iter(NS + "t"))
                elif v is not None:
                    row[letters] = strings[int(v.text)] if c.get("t") == "s" else v.text
            rows.append(row)
            el.clear()
    head = {}
    for letters, label in rows[0].items():
        head.setdefault(label, letters)
    return [{label: r.get(letters, "") for label, letters in head.items()} for r in rows[1:]]


def ine_code(dir3_code):
    """L01 + province(2) + municipality(3) + check digit -> the five-digit INE municipality code; None for any other unit."""
    m = re.fullmatch(r"L01(\d{2})(\d{3})\d", dir3_code or "")
    return m.group(1) + m.group(2) if m else None


def tidy_name(name):
    name = " ".join((name or "").split())
    m = ARTICLE_LAST.match(name)
    if m:
        return f"{m.group(1)} {m.group(3)}{'' if m.group(3).endswith(chr(39)) else ' '}{m.group(2)}"
    return name


def is_subsequence(small, big):
    it = iter(big)
    return all(ch in it for ch in small)


def names_town(token, town_words, squashed):
    """A mailbox word that is the town's own name, whole or shortened («fuentesnava» for Fuentes de Nava)."""
    if len(token) < 3:
        return False
    if any(token == w or (len(w) >= 4 and w in token) for w in town_words):
        return True
    return len(token) >= 5 and is_subsequence(token, squashed) and any(token[:3] == w[:3] for w in town_words)


def commercial_host(address):
    """The reason this mailbox's host is on COMMERCIAL_HOSTS, or None."""
    host = address.rsplit("@", 1)[-1].strip().lower().rstrip(".")
    for h, why in COMMERCIAL_HOSTS.items():
        if host == h or host.endswith("." + h):
            return why
    return None


def mailboxes(raw, name):
    """The mailboxes of a unit that may be kept, best desk first, at most three. The shared rules decide first; then a one-word mailbox must be a desk's or the
    town's own, and a desk word followed by the town («ayto-fuentesnava», «concello.pol») is kept where the rules would call it a person's."""
    town = fold(re.sub(r"^Ayuntamiento de ", "", name))
    town_words = [w for w in re.split(r"[^a-z]+", town) if len(w) >= 3 and w not in ("del", "los", "las", "els", "les")]
    squashed = re.sub(r"[^a-z]", "", town)
    out = []
    for a in re.split(r"[,;\s]+", raw or ""):
        a = a.strip().strip("<>.")
        if "@" not in a or commercial_host(a):
            continue
        local = fold(a.split("@")[0])
        parts = [p for p in re.split(r"[._-]+", local) if p]
        if rules.why_not(a, name) is None:
            if len(parts) == 1 and not (local in DESK_EXACT or local.startswith(DESK_START) or names_town(local, town_words, squashed)):
                continue
        elif rules.ADDRESS.fullmatch(a) and len(parts) == 2 and parts[0].startswith(DESK_START) and names_town(parts[1], town_words, squashed) \
                and a.split("@")[1].lower() not in ("gmail.com", "hotmail.com", "yahoo.es", "yahoo.com", "hotmail.es", "outlook.com", "outlook.es") and not rules.FREE_MAIL.fullmatch(a.split("@")[1].lower()):
            pass
        else:
            continue
        out.append(a)
    uniq = {}
    for a in out:
        uniq.setdefault(a.lower(), a)
    return sorted(uniq.values(), key=lambda a: (not DESK_PREFERRED.search(fold(a.split("@")[0])), len(a), a))[:3]


def capital_points(pages):
    """INE municipality code -> (name, lat, lon, entity code) where the IGN names exactly ONE capital for it; and the codes it names twice or not at all.
    `pages`: the feature properties of every NGMEP entity whose `capital` flag marks a municipal capital."""
    found = collections.defaultdict(dict)
    for p in pages:
        flag = str(p.get("capital") or "")
        if len(flag) == 6 and flag[3] == "1" and p.get("latitud") is not None and p.get("longitud") is not None and re.fullmatch(r"\d{11}", str(p.get("codine") or "")):
            found[p["codine"][:5]][p["enidpob"]] = (p.get("nombre") or "", float(p["latitud"]), float(p["longitud"]), p["codine"])
    unique = {m: next(iter(v.values())) for m, v in found.items() if len(v) == 1}
    return unique, sorted(m for m, v in found.items() if len(v) > 1)


def rows_from(units, capitals):
    """(rows, counts). Pure: the units (DIR3 rows keyed by header) and the capital points are parsed already."""
    rows, counts = {}, collections.Counter()
    for u in units:
        code = u.get("C_ID_UD_ORGANICA", "")
        ine = ine_code(code)
        if not ine or u.get("C_ID_TIPO_ENT_PUBLICA") != "AY" or u.get("C_ID_ESTADO") not in ("V", ""):
            continue
        counts["town-hall"] += 1
        place = capitals.get(ine)
        if not place:
            counts["no unique capital"] += 1
            continue
        name = tidy_name(u.get("C_DNM_UD_ORGANICA"))
        mails = mailboxes(u.get("CONTACTOS"), name)
        if u.get("CONTACTOS") and not mails:
            counts["mailbox dropped"] += 1
        row = core.make_row({
            "id": f"dir3:{code}", "kind": "town-hall", "name": name, "y": place[1], "x": place[2], "cc": "ES", "ids": [f"dir3:{code}", f"es-ine:{ine}"],
            "email": mails, "url": DOWNLOADS})
        if row:
            rows[row["id"]] = row
        else:
            counts["nothing to contact"] += 1
    return list(rows.values()), counts


def drop_commercial(rows):
    """(rows, number of mailboxes dropped, number of rows dropped) after the drop list: a row left with no way to write is not kept. The stored
    rows' other fields are untouched, so this is what a re-run's rows_from() gives for the same register."""
    out, mailboxes_dropped, rows_dropped = [], 0, 0
    for r in rows:
        keep = [a for a in r.get("email", []) if not commercial_host(a)]
        mailboxes_dropped += len(r.get("email", [])) - len(keep)
        if len(keep) == len(r.get("email", [])):
            out.append(r)
            continue
        row = core.make_row({**r, "email": keep})
        if row:
            out.append(row)
        else:
            rows_dropped += 1
    return out, mailboxes_dropped, rows_dropped


def check_legal(html):
    if LICENCE_SENTENCE not in " ".join(re.sub(r"<[^>]+>", " ", html).split()):
        raise RuntimeError("the AGE reuse conditions no longer say reuse is allowed for commercial and non-commercial ends")


def fetch_units():
    page = get(DOWNLOADS, 3).decode("utf-8", "replace")
    m = re.search(r'href="([^"]*Listado%20Unidades%20EELL\.xlsx[^"]*)"', page)
    url = urllib.parse.urljoin(AGE, m.group(1).replace("&amp;", "&")) if m else UNITS_FALLBACK
    return get(url, 3)


def fetch_capitals():
    """Every NGMEP entity (nuc, opob) whose capital flag marks a municipal capital, geometry skipped."""
    meta = json.loads(get(f"{IGN}/collections/nuc?f=json", 1.5))
    if not any(IGN_LICENCE_LINK in (link.get("href") or "") for link in meta.get("links", []) if link.get("rel") == "license"):
        raise RuntimeError("the IGN collection no longer links its CC-BY 4.0 licence")
    out = []
    for coll in ("nuc", "opob"):
        for flag in CAPITAL_FLAGS:
            offset = 0
            while True:
                url = f"{IGN}/collections/{coll}/items?f=json&skipGeometry=true&limit=1000&offset={offset}&capital={flag}"
                doc = json.loads(get(url, 1.5))
                out += [f["properties"] for f in doc.get("features", [])]
                offset += len(doc.get("features", []))
                if not doc.get("features") or offset >= doc.get("numberMatched", 0):
                    break
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="Harvest DIR3 ayuntamientos, placed by the IGN's municipal capitals.")
    ap.add_argument("--from-files", nargs=2, metavar=("UNITS_XLSX", "CAPITAL_ENTITIES_JSON"))
    ap.add_argument("--filter-stored", action="store_true", help="apply COMMERCIAL_HOSTS to the stored file; no network, nothing else changes")
    args = ap.parse_args(argv)
    if args.filter_stored:
        path = os.path.join(core.STORE, "es-dir3", "ES.json.gz")
        doc = core.read_file(path)
        rows, n_mail, n_rows = drop_commercial(doc["rows"])
        core.write_source("es-dir3", "ES", rows, doc["harvested"])
        print(f"dropped {n_mail} mailboxes, {n_rows} rows; {len(rows)} rows kept")
        return
    try:
        if args.from_files:
            units = xlsx_sheet(open(args.from_files[0], "rb").read(), "Unidades EELL")
            entities = json.load(open(args.from_files[1], encoding="utf-8"))
        else:
            check_legal(get(LEGAL, 3).decode("utf-8", "replace"))
            units = xlsx_sheet(fetch_units(), "Unidades EELL")
            entities = fetch_capitals()
        capitals, ambiguous = capital_points(entities)
        rows, counts = rows_from(units, capitals)
        if counts["town-hall"] < MIN_TOWN_HALLS and not args.from_files:
            raise RuntimeError(f"only {counts['town-hall']} ayuntamientos in the register, expected at least {MIN_TOWN_HALLS}")
    except Exception as e:
        sys.exit(f"ES not harvested ({e}); nothing written")
    if not rows:
        sys.exit("ES: no rows, so nothing is written")
    path = core.write_source("es-dir3", "ES", rows, time.strftime("%Y-%m-%d"))
    print(dict(counts), f"named twice by the IGN: {len(ambiguous)}", core.read_file(path)["counts"])


if __name__ == "__main__":
    main()
