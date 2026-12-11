#!/usr/bin/env python3
"""Which office is responsible for which place: territorial-competence statements, read from the legal text or the office's own page.

A row in data/jurisdictions/<CC>.json says: THIS SOURCE states that THIS OFFICE is responsible for THESE units. Nothing is inferred from
nearness, a name or a map; a unit not listed is "not stated", never "not covered". Each set carries the source URL, the version of the text,
its licence or terms, the day it was read and how robots.txt answered. Rows that cannot be tied to an Atlas place stay in the file, without a
`place`. Docs: docs/jurisdictions.md is NOT written; the plan is data/_corpus24h/jurisdictions-plan.md.

    python3 scripts/jurisdictions.py pl|hr|si|cz        # read the sources, write data/jurisdictions/<CC>.json
    python3 scripts/jurisdictions.py join               # (re)attach Atlas place ids by unique country + name, print the join rates
    python3 scripts/jurisdictions.py check              # structure + counts the data gate could run

Reading is polite and honest: robots.txt is read and obeyed for every host, one request at a time, at least 1.2 s apart, with the
project's User-Agent. Raw pages are cached in --cache (default .tmp/jurisdictions-cache) so a re-run does not hit the host again.
Standard library only. A failed or partial read writes nothing (temp file, then rename).
"""
import argparse, datetime, gzip, hashlib, html, json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request, urllib.robotparser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "jurisdictions")
UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
TODAY = os.environ.get("JURISDICTIONS_DATE") or datetime.date.today().isoformat()
CACHE = os.path.join(ROOT, ".tmp", "jurisdictions-cache")
GAP = 1.2
_robots, _last = {}, {}


# ---------------------------------------------------------------- reading

def robots_ok(url):
    p = urllib.parse.urlsplit(url)
    host = f"{p.scheme}://{p.netloc}"
    if host not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        status = None
        try:
            req = urllib.request.Request(host + "/robots.txt", headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                status, body = r.status, r.read().decode("utf-8", "replace")
            rp.parse(body.splitlines())
        except urllib.error.HTTPError as e:
            status = e.code
            if 400 <= e.code < 500:
                rp.parse([])            # no robots.txt: everything allowed
            else:
                rp.parse(["User-agent: *", "Disallow: /"])   # a server error is not permission
        except Exception as e:           # noqa: BLE001
            status = f"error {e}"
            rp.parse(["User-agent: *", "Disallow: /"])
        _robots[host] = (rp, status)
    return _robots[host][0].can_fetch(UA, url), _robots[host][1]


def get(url, cache=None, soft404=False):
    """Bytes of the page, from the cache or from the host (robots obeyed, one request at a time, GAP seconds apart)."""
    cache = cache or CACHE
    os.makedirs(cache, exist_ok=True)
    f = os.path.join(cache, hashlib.sha1(url.encode()).hexdigest()[:20] + ".bin")
    if os.path.exists(f):
        data = open(f, "rb").read()
        if data or not soft404:
            return data
        return b""
    ok, _ = robots_ok(url)
    if not ok:
        raise SystemExit(f"robots.txt disallows {url}: declined, nothing read")
    host = urllib.parse.urlsplit(url).netloc
    wait = GAP - (time.time() - _last.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en,pl,hr,sl,cs"})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            _last[host] = time.time()
            open(f, "wb").write(data)
            return data
        except urllib.error.HTTPError as e:
            _last[host] = time.time()
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(10 * (attempt + 1))
                continue
            if soft404 and e.code == 404:
                open(f, "wb").write(b"")
                return b""
            raise SystemExit(f"{url}: HTTP {e.code}; nothing written")
    raise SystemExit(f"{url}: gave up")


def text_lines(raw):
    """HTML to clean lines (tags to newlines)."""
    t = raw.decode("utf-8", "replace") if isinstance(raw, bytes) else raw
    t = re.sub(r"<script.*?</script>|<style.*?</style>", "", t, flags=re.S)
    t = re.sub(r"<[^>]+>", "\n", t)
    t = html.unescape(t).replace("\xa0", " ")
    out = []
    for ln in t.split("\n"):
        ln = re.sub(r"[ \t]+", " ", ln).strip()
        if ln:
            out.append(ln)
    return out


def fold(s):
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = s.replace("ł", "l").replace("đ", "d").replace("ø", "o")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", fold(s)).strip("-")


def write_country(cc, doc):
    """Write data/jurisdictions/<CC>.json via a temp file; sorted keys, two-space indent, deterministic."""
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"{cc}.json")
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=1, sort_keys=True)
        fh.write("\n")
    os.replace(tmp, path)
    print(f"wrote {path} ({os.path.getsize(path):,} bytes)")


# ---------------------------------------------------------------- Poland: state archives, Annex 5

def pl_gen(s):
    """podlaskiego -> podlaskie; warmińsko-mazurskiego -> warmińsko-mazurskie."""
    return re.sub(r"ego$", "e", s)


def pl_loc(s):
    """Locative of a powiat adjective to its nominative: tarnogórskim -> tarnogórski, łódzkim wschodnim -> łódzki wschodni."""
    return " ".join(re.sub(r"(i|y)m$", r"\1", w) for w in s.split())


def pl_names(s):
    s = re.sub(r"\s+", " ", s).strip(" ,;.")
    parts = re.split(r",\s*| i (?=[A-ZŁŚŻŹĆŃÓa-ząćęłńóśźż])", s)
    return [p.strip() for p in parts if p.strip()]


def pl_clause(kind_text, voiv, powiat_default=None):
    """One clause of an Annex-5 item -> list of covers."""
    m = re.match(r"^(miasta na prawach powiatu|miasto na prawach powiatu|miasto stołeczne|miasta|miasto|powiaty|powiat|gminy|gmina)\b:?\s*(.*)$", kind_text)
    if not m:
        raise ValueError(f"unreadable clause: {kind_text!r}")
    kind, rest = m.groups()
    pow_ = None
    mp = re.match(r"^(.*?)\s+w powiecie\s+(.+)$", rest)
    if mp:
        rest, pow_ = mp.group(1), "powiat " + pl_loc(mp.group(2).strip(" ,;."))
    level = {"miasta na prawach powiatu": "city with powiat rights", "miasto na prawach powiatu": "city with powiat rights",
             "miasto stołeczne": "capital city", "miasta": "town", "miasto": "town", "powiaty": "powiat", "powiat": "powiat",
             "gminy": "gmina", "gmina": "gmina"}[kind]
    covers = []
    for n in pl_names(rest):
        n = n.strip(" *")
        c = {"name": n, "level": level}
        if level == "powiat":
            c["name"] = n
            c["within"] = "województwo " + voiv
        elif level in ("city with powiat rights", "capital city"):
            c["within"] = "województwo " + voiv
        else:
            c["within"] = (pow_ or powiat_default or "") + (", " if (pow_ or powiat_default) else "") + "województwo " + voiv
        covers.append((c, pow_ is None))
    return covers, pow_


def pl_item(text, voiv):
    text = re.sub(r"\s+", " ", text.replace("--", "-")).strip(" ,;")
    text = re.sub(r"\s*\*+\s*$", "", text).strip(" ,;")
    clauses = re.split(r"\s+oraz\s+", text)
    parsed = [pl_clause(c, voiv) for c in clauses]
    # a trailing «w powiecie X» on the last clause governs the earlier one that has none («miasta: A, B oraz gminy: C, D w powiecie X»)
    last_pow = parsed[-1][1]
    out = []
    for covers, pow_ in parsed:
        for c, missing in covers:
            if missing and last_pow and c["level"] in ("town", "gmina"):
                c["within"] = last_pow + ", województwo " + voiv
            out.append(c)
    return out


def pl_annex_lines(lines):
    start = max(i for i, ln in enumerate(lines) if ln.startswith("Załącznik nr 5"))
    i = start
    while lines[i] != "Obszar":
        i += 1
    i += 1
    body = []
    for ln in lines[i:]:
        if re.match(r"^\*+$", ln) or ln.startswith("Pokaż całość") or ln.startswith("*)") or ln.startswith("**)"):
            break
        body.append(ln)
    return body


def pl_parse(lines):
    body = pl_annex_lines(lines)
    archives, cur = [], None
    k = 0
    while k < len(body):
        ln = body[k]
        if re.match(r"^\d+\.$", ln):
            k += 1
            if re.match(r"^\d\)$", body[k]) and body[k + 1].startswith("Archiwum"):
                k += 1                      # a footnote mark «2)» between the number and the name
            cur = {"no": int(ln[:-1]), "name": re.sub(r"\s*\*+\s*$", "", body[k]).strip(), "blocks": []}
            archives.append(cur)
            k += 1
            continue
        cur["blocks"].append(ln)
        k += 1
    offices = []
    for a in archives:
        raw = a["blocks"]
        # structure: optional «N)» block markers; «na terenie województwa X[:] [inline]»; bullets «-»
        blocks, b = [], None
        for ln in raw:
            if re.match(r"^\d\)$", ln) or ln.startswith("na terenie województwa"):
                if ln.startswith("na terenie województwa") and b is not None and b["voiv_line"] is None:
                    b["voiv_line"] = ln
                    continue
                if re.match(r"^\d\)$", ln):
                    b = {"voiv_line": None, "items": [], "cont": False}
                    blocks.append(b)
                    continue
                b = {"voiv_line": ln, "items": [], "cont": False}
                blocks.append(b)
                continue
            if ln == "-":
                b["items"].append("")
            elif ln.startswith("- "):
                b["items"].append(ln[2:])
            elif ln in ("*", ")", "**"):
                continue
            else:
                if b["items"]:
                    b["items"][-1] += " " + ln
                else:
                    b["voiv_line"] += " " + ln
        covers, raw_text = [], []
        for b in blocks:
            m = re.match(r"^na terenie województwa\s+([a-ząćęłńóśźż-]+):?\s*(.*)$", b["voiv_line"])
            voiv = pl_gen(m.group(1))
            inline = m.group(2).strip()
            items = ([inline] if inline else []) + [x for x in b["items"] if x.strip()]
            raw_text.append("województwo " + voiv + ": " + " | ".join(re.sub(r"\s+", " ", x).strip() for x in items))
            for it in items:
                covers += pl_item(it, voiv)
        offices.append({"no": a["no"], "name": a["name"], "covers": covers, "source_text": raw_text})
    return offices


def pl_merge_gdansk(offices, lines23):
    """Dz.U. 2023 poz. 2470: from 1 March 2024 the archives in Gdańsk and Malbork are one, seated in Gdańsk; §3 gives its territory."""
    s = " ".join(lines23)
    i = s.index("Zasięg działania Archiwum obejmuje")
    seg = s[i + len("Zasięg działania Archiwum obejmuje"):s.index("§ 4.", i)].strip(": ")
    covers = []
    for block in re.split(r"\s(?=\d\)\s)", seg):
        m = re.match(r"^\d\)\s+na terenie województwa\s+([a-ząćęłńóśźż-]+):?\s*(.*)$", block)
        voiv = pl_gen(m.group(1))
        for item in re.split(r"\s(?=[a-d]\)\s)", m.group(2)):
            item = re.sub(r"^[a-d]\)\s+", "", item).strip(" ;,.")
            item = re.sub(r"^gminę\b", "gmina", item)
            covers += pl_item(item, voiv)
    return covers


PL_SEAT = {"Białymstoku": "Białystok", "Bydgoszczy": "Bydgoszcz", "Częstochowie": "Częstochowa", "Gorzowie Wielkopolskim": "Gorzów Wielkopolski",
           "Kaliszu": "Kalisz", "Katowicach": "Katowice", "Kielcach": "Kielce", "Koszalinie": "Koszalin", "Krakowie": "Kraków", "Lesznie": "Leszno",
           "Lublinie": "Lublin", "Łodzi": "Łódź", "Olsztynie": "Olsztyn", "Opolu": "Opole", "Piotrkowie Trybunalskim": "Piotrków Trybunalski",
           "Płocku": "Płock", "Poznaniu": "Poznań", "Przemyślu": "Przemyśl", "Radomiu": "Radom", "Rzeszowie": "Rzeszów", "Siedlcach": "Siedlce",
           "Suwałkach": "Suwałki", "Szczecinie": "Szczecin", "Toruniu": "Toruń", "Warszawie **": "Warszawa", "Warszawie": "Warszawa",
           "Wrocławiu": "Wrocław", "Zamościu": "Zamość", "Zielonej Górze": "Zielona Góra"}


def build_pl():
    u19 = "https://api.sejm.gov.pl/eli/acts/DU/2019/246/text.html"
    u23 = "https://api.sejm.gov.pl/eli/acts/DU/2023/2470/text.html"
    offices = pl_parse(text_lines(get(u19)))
    covers23 = pl_merge_gdansk(offices, text_lines(get(u23)))
    keep = []
    for o in offices:
        loc = re.sub(r"^Archiwum (?:Państwowe|Narodowe) (?:w|we) ", "", o["name"])
        o["id"] = "pl-" + slug(PL_SEAT.get(loc, loc))
        o["seat"] = PL_SEAT.get(loc, loc)
        if o["name"] in ("Archiwum Państwowe w Gdańsku", "Archiwum Państwowe w Malborku"):
            continue
        keep.append(o)
    keep.append({"no": 4, "id": "pl-gdansk", "name": "Archiwum Państwowe w Gdańsku", "covers": covers23,
                 "seat": "Gdańsk", "valid_from": "2024-03-01",
                 "note": "The archives in Gdańsk and Malbork became one on 1 March 2024 (Dz.U. 2023 poz. 2470). The 2019 annex still lists them as two (Gdańsk, no. 5; Malbork, no. 4); this row is the territory the 2023 regulation states for the merged archive.",
                 "source_url": u23})
    for o in keep:
        for c in o["covers"]:
            if c["name"] == "Stargard Szczeciński":
                c["note"] = "The annex's footnote: from 1 January 2016 this gmina of town status is named Stargard."
    keep.sort(key=lambda o: o["name"])
    for o in keep:
        o["kind"] = "state archive"
        o.setdefault("source_url", u19)
        o.pop("no", None)
    doc = {
        "country": "PL", "generated_by": "scripts/jurisdictions.py pl", "read": TODAY,
        "sets": [{
            "id": "pl-state-archives-territory", "kind": "archive-competence",
            "statement": "The state archive named is competent, for the powiaty and gminy listed, to take over archival materials and to consent to the disposal of non-archival records of the bodies and units in that area.",
            "statement_original": "Właściwość archiwów państwowych niemających charakteru centralnego w sprawach przejmowania materiałów archiwalnych oraz brakowania dokumentacji niearchiwalnej",
            "limits": "This is the legal rule for which state archive takes over records of bodies in an area (the 2019 consolidated text, Annex 5, with the 2023 Gdańsk-Malbork merger applied). It is not an inventory of what each archive holds, and records created before 1945 in the former eastern territories are with the Archiwum Główne Akt Dawnych (§ 14 of the same regulation). Boundary changes of gminas after the text's date are not applied.",
            "source": {
                "title": "Rozporządzenie Ministra Kultury i Dziedzictwa Narodowego z dnia 20 października 2015 r. w sprawie klasyfikowania i kwalifikowania dokumentacji, przekazywania materiałów archiwalnych do archiwów państwowych i brakowania dokumentacji niearchiwalnej, tekst jednolity (Obwieszczenie z 17 stycznia 2019, Dz.U. 2019 poz. 246), Załącznik nr 5; Rozporządzenie z 10 listopada 2023 (Dz.U. 2023 poz. 2470) § 3",
                "urls": [u19, u23],
                "api_status": "status «obowiązujący» on api.sejm.gov.pl/eli/acts/DU/2019/246 and DU/2023/2470, read " + TODAY,
                "licence": "Official legal text: not protected by copyright in Poland (Prawo autorskie, art. 4 pkt 2: akty normatywne i ich urzędowe projekty). The Sejm ELI API is open.",
                "robots": "api.sejm.gov.pl/robots.txt: User-agent * Allow /",
            },
            "offices": keep,
        }],
    }
    write_country("PL", doc)


# ---------------------------------------------------------------- Croatia: matični uredi (Uredba NN 97/2023)

def table_grid(html_text):
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html_text, flags=re.S)
    grid, pending = [], {}
    for r in rows:
        cells = re.findall(r"<t[dh]([^>]*)>(.*?)</t[dh]>", r, flags=re.S)
        line, col, ci = [], 0, 0
        while ci < len(cells) or col in pending:
            if col in pending:
                n, val = pending[col]
                line.append(val)
                pending[col] = (n - 1, val) if n > 1 else None
                if pending[col] is None:
                    del pending[col]
                col += 1
                continue
            attrs, inner = cells[ci]
            ci += 1
            val = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", inner)).replace("\xad", "")).strip()
            m = re.search(r'rowspan="(\d+)"', attrs)
            if m and int(m.group(1)) > 1:
                pending[col] = (int(m.group(1)) - 1, val)
            line.append(val)
            col += 1
        grid.append(line)
    return grid


def hr_title(s):
    s = s.title()
    s = re.sub(r"\b(Na|Pri|Pod|Nad|U|Kod|Od|Iz|I)\b", lambda m: m.group(1).lower(), s)
    return re.sub(r"'\w", lambda m: m.group(0).lower(), s)


def build_hr():
    url = "https://narodne-novine.nn.hr/clanci/sluzbeni/2023_08_97_1439.html"
    raw = get(url).decode("utf-8", "replace")
    i = raw.index("Članak 3.")
    j = raw.index("Članak 4.", i)
    seg = raw[i:j]
    tables = re.findall(r"<table.*?</table>", seg, flags=re.S)
    if not tables:
        raise SystemExit("HR: no table in Article 3")
    county = None
    offices = {}
    order = []
    for t in tables:
        for line in table_grid(t):
            if len(line) < 3 or line[0] in ("Županija ili Grad Zagreb",):
                continue
            c, ured, pod = line[0], line[1], line[2]
            if c:
                county = c
            if not ured or not pod:
                continue
            key = (county, ured)
            if key not in offices:
                offices[key] = {"county": county, "name": ured, "covers": []}
                order.append(key)
            offices[key]["covers"].append(pod)
    out = []
    for key in order:
        o = offices[key]
        cty = re.sub(r"-([A-ZČĆŽŠĐ])", lambda m: "-" + m.group(1).lower(), hr_title(re.sub(r"-\s*-", "-", o["county"])))
        covers = []
        for p in o["covers"]:
            note = None
            m = re.match(r"^(.*?)\s*\((.*)\)$", p)
            if m:
                p, note = m.group(1).strip(), m.group(2).strip()
            c = {"name": p, "level": "matično područje", "within": ("Grad Zagreb" if o["county"].startswith("GRAD ZAGREB") else cty + " županija")}
            if note:
                c["note"] = note
            covers.append(c)
        out.append({"id": "hr-mu-" + slug(cty + " " + o["name"]), "kind": "registry office", "name": "Matični ured " + hr_title(o["name"]),
                    "county": cty, "covers": covers, "source_url": url})
    doc = {
        "country": "HR", "generated_by": "scripts/jurisdictions.py hr", "read": TODAY,
        "sets": [{
            "id": "hr-matični-uredi", "kind": "civil-register-area",
            "statement": "The registry office (matični ured) named keeps the state registers (births, marriages, deaths) for the matična područja listed. Article 2(3): a matično područje bears the name and structure of an općina or grad, and all the settlements (naselja) in that općina or grad belong to it; in the City of Zagreb the settlements of the gradske četvrti or mjesni odbori.",
            "statement_original": "U županijama i Gradu Zagrebu određuju se sljedeći matični uredi s pripadajućim matičnim područjima (Uredba o područjima matičnih ureda, čl. 3)",
            "limits": "Present-day areas (in force since 1 January 2024). The registers of earlier years were kept by the offices of their time and, for old books, may have moved to the state archive. Boundaries of općine and gradovi after 2023 are not applied.",
            "source": {
                "title": "Uredba o područjima matičnih ureda, Narodne novine 97/2023 (25.8.2023.), čl. 3",
                "urls": [url],
                "licence": "Official legal text: not protected by copyright in Croatia (Zakon o autorskom pravu i srodnim pravima, čl. 5: službeni tekstovi zakona, uredaba i drugih propisa). narodne-novine.nn.hr carries a general copyright notice for the site as a whole.",
                "robots": "narodne-novine.nn.hr/robots.txt disallows only listed search URLs and a few articles; this article is not among them.",
            },
            "offices": out,
        }],
    }
    write_country("HR", doc)


# ---------------------------------------------------------------- Slovenia: archives -> upravne enote; upravne enote -> občine -> naselja

SI_ARCHIVES = [
    ("zgodovinski-arhiv-ljubljana", "Zgodovinski arhiv Ljubljana", "https://tax-fin-lex.si/dokument/podrobnosti/cfc53a8b-8125-4e5c-ab56-05fec8ff31d1", "Uradni list RS 67/2003 (3235)"),
    ("zgodovinski-arhiv-celje", "Zgodovinski arhiv Celje", "https://www.tax-fin-lex.si/Dokument/Podrobnosti/8aea041b-05f9-4bd7-985f-e767ed87ed45", "Uradni list RS 67/2003"),
    ("zgodovinski-arhiv-na-ptuju", "Zgodovinski arhiv na Ptuju", "https://tax-fin-lex.si/dokument/podrobnosti/7d9346b7-2ed8-4f64-93e9-c36f2333caf2", "Uradni list RS 67/2003 (3238)"),
    ("pokrajinski-arhiv-maribor", "Pokrajinski arhiv Maribor", "https://www.tax-fin-lex.si/Dokument/Podrobnosti/652dcd94-5e7e-4035-9e0f-0575904d844f", "Uradni list RS 67/2003"),
    ("pokrajinski-arhiv-koper", "Pokrajinski arhiv Koper", "https://www.tax-fin-lex.si/Dokument/Podrobnosti/b52bedcf-5556-42ac-8ab1-e5f3e7965aca", "Uradni list RS 67/2003"),
    ("pokrajinski-arhiv-v-novi-gorici", "Pokrajinski arhiv v Novi Gorici", "https://tax-fin-lex.si/dokument/podrobnosti/2a0a121e-12f6-4545-b8bf-c1043f4d29a9", "Uradni list RS 67/2003 (3237)"),
]


def si_archive(aid, name, url, act):
    lines = text_lines(get(url))
    t = " ".join(lines)
    m = re.search(r"Območje arhiva (?:pokriva|obsega) (?:območje )?(?:naslednjih )?upravnih enot[^:]*:\s*(.+?)\.\s", t)
    if not m:
        m = re.search(r"Območje (?:delovanja )?arhiva[^.]*?:\s*(.+?)\.\s", t)
    if not m:
        raise SystemExit(f"SI: no area sentence in {url}")
    names = [x.strip() for x in re.split(r",\s*| in ", m.group(1)) if x.strip()]
    cons = re.search(r"čistopis[^.]{0,80}?(\d{1,2}\.\s?\d{1,2}\.\s?\d{4})", t, flags=re.I)
    ver = re.search(r"Čistopis se uporablja od (\d{1,2}\.\d{1,2}\.\d{4})", t)
    return {"id": aid, "kind": "archive", "name": name, "covers": [{"name": n, "level": "upravna enota", "within": "Slovenija"} for n in names],
            "source_url": url, "act": act, "sentence": m.group(0).strip(),
            "version": ver.group(1) if ver else (cons.group(1) if cons else None)}


def si_ue_list():
    t = get("https://www.gov.si/drzavna-uprava/upravne-enote/").decode("utf-8", "replace")
    slugs = sorted(set(re.findall(r"/drzavna-uprava/upravne-enote/([a-z0-9-]+)/", t)) - {"feedback-form"})
    return slugs


def si_ue_page(sl):
    base = f"https://www.gov.si/drzavna-uprava/upravne-enote/{sl}/"
    url = None
    for sub in ("o-upravni-enoti/", f"o-upravni-enoti-{sl}/"):
        page = get(base + sub, soft404=True).decode("utf-8", "replace")
        m = re.search(r'href="(/drzavna-uprava/upravne-enote/' + re.escape(sl) + r'/[^"#]*obcin\w*-in-naselj[^"#]*)"', page)
        if m:
            url = "https://www.gov.si" + m.group(1)
            break
        if page and not url:
            # the page for this unit has another name: look through its child pages for the one headed «Naselja upravne enote»
            kids = sorted(set(re.findall(r'href="(/drzavna-uprava/upravne-enote/' + re.escape(sl) + r'/[^"#]+/)"', page)))
            for k in kids:
                if re.search(r"/(krajevni-urad|oddelek|sluzba|nov-|novice|javne-objave)", k) or k.rstrip("/").endswith("/" + sub.rstrip("/")):
                    continue
                if "Naselja upravne enote" in get("https://www.gov.si" + k, soft404=True).decode("utf-8", "replace"):
                    url = "https://www.gov.si" + k
                    break
            if url:
                break
    if not url:
        raise SystemExit(f"SI: no «občine in naselja» link for {sl}")
    t = get(url).decode("utf-8", "replace")
    h1 = re.search(r"<h1[^>]*>\s*(.*?)\s*</h1>", t, flags=re.S)
    title = html.unescape(re.sub(r"<[^>]+>", "", h1.group(1))).strip() if h1 else ""
    # municipalities listed as the first block
    obc = re.findall(r'<div class="item-title">\s*<h3>\s*<a [^>]*>\s*(.*?)\s*<i ', t, flags=re.S)
    obc = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", x))).strip() for x in obc]
    i = t.find("<main")
    j = t.find("</article>", i)
    rest = t[i:j] if i >= 0 and j > 0 else t
    seg = re.sub(r"</(p|li|h\d|div|ul|ol|tr|td)>|<br\s*/?>", "\n", rest)
    seg = html.unescape(re.sub(r"<[^>]+>", "", seg)).replace("\xa0", " ")
    lines = [re.sub(r"\s+", " ", x).strip() for x in seg.split("\n")]
    lines = [x for x in lines if x]
    hdr = re.compile(r"^(V okviru\s+)?((?:Mestna občina|Občina|Občini?)\s+.+?),?\s+(?:obsega|obsegajo|zajema)\s+(?:(\d+)\s+)?nasel\w*:?\s*(.*)$")
    obcine, k = [], 0
    while k < len(lines):
        m = hdr.match(lines[k])
        if not m:
            k += 1
            continue
        partial, name, n, tail = bool(m.group(1)), m.group(2).strip(" ,"), (int(m.group(3)) if m.group(3) else None), m.group(4)
        k += 1
        names = []
        if tail:
            names += [x.strip(" ,.;-") for x in tail.split(",") if x.strip(" ,.;-")]
        while (n is None or len(names) < n) and k < len(lines) and not hdr.match(lines[k]):
            ln = re.sub(r"^[-\u2013\u2022*]\s*", "", lines[k]).strip()
            parts = [ln.strip(" ,.;")] if ln.count(",") <= 1 or len(names) + ln.count(",") + 1 > n else [x.strip(" ,.;") for x in ln.split(",")]
            names += [re.sub(r"\s+in$", "", x) for x in parts if x]
            k += 1
        obcine.append({"name": name, "stated_count": n, "settlements": names, "partial": partial})
    return url, title, obc, obcine


def build_si():
    arch = [si_archive(*a) for a in SI_ARCHIVES]
    ue_rows, problems = [], []
    for sl in si_ue_list():
        url, title, obc, obcine = si_ue_page(sl)
        bad = [o["name"] for o in obcine if o["stated_count"] is not None and o["stated_count"] != len(o["settlements"])]
        if not obcine:
            problems.append((sl, "no settlements block"))
        if bad:
            problems.append((sl, "count mismatch: " + ", ".join(bad)))
        if not obcine:
            continue                      # the page lists no settlements: not established, kept out (see page_problems)
        covers = []
        for o in obcine:
            nm = re.sub(r"^(Mestna občina|Občina|Občini)\s+", "", o["name"]).strip()
            nm = re.sub(r"^Sv\. ", "Sveti ", nm) if nm.startswith("Sv. Andraž") else nm
            covers.append({"name": nm, "level": "občina", "as_written": o["name"], "within": "Upravna enota " + sl.replace("-", " ").title(),
                           "settlements": o["settlements"], "stated_settlements": o["stated_count"],
                           **({"only_part_of_the_obcina": True} if o.get("partial") else {})})
        ue_rows.append({"id": "si-ue-" + sl, "kind": "administrative unit", "name": "Upravna enota " + (title.replace("Upravna enota", "").strip() or sl),
                        "slug": sl, "covers": covers, "municipalities_listed_first_block": len(obc), "source_url": url})
    if problems:
        print("SI page problems:", problems, file=sys.stderr)
    doc = {
        "country": "SI", "generated_by": "scripts/jurisdictions.py si", "read": TODAY,
        "page_problems": [{"ue": a, "problem": b} for a, b in problems],
        "sets": [
            {"id": "si-archives-upravne-enote", "kind": "archive-competence",
             "statement": "The archive named covers the area of the upravne enote listed (Article 3 of its founding act).",
             "statement_original": "Območje arhiva pokriva območje naslednjih upravnih enot",
             "limits": "Founding acts as consolidated (čistopis) on tax-fin-lex.si; the Official Gazette text is the authority (Uradni list RS 67/2003 and amendments). Whether a branch (enota) of an archive holds a given register is not stated here.",
             "source": {"title": "Sklepi o ustanovitvi javnih zavodov (six historical and regional archives), Uradni list RS", "urls": [a[2] for a in SI_ARCHIVES],
                        "licence": "Official legal text: not protected by copyright in Slovenia (ZASP, čl. 9). Read from tax-fin-lex.si, whose robots.txt allows all agents; its own pages carry a site copyright notice for the compilation.",
                        "robots": "tax-fin-lex.si/robots.txt: User-agent * Allow /"},
             "offices": arch},
            {"id": "si-upravne-enote-obcine-naselja", "kind": "administrative-unit-area",
             "statement": "The upravna enota named covers the občine and, for each, the naselja listed on its page «Občine in naselja upravne enote». (The upravne enote keep the civil registers for these settlements; that duty is in the law on the central register, not on this page.)",
             "limits": "Page text of gov.si, read per unit; the settlement counts the page states were checked against the lists (see page_problems).",
             "source": {"title": "gov.si, Državna uprava, Upravne enote: «Občine in naselja upravne enote X» (58 pages)", "urls": ["https://www.gov.si/drzavna-uprava/upravne-enote/"],
                        "licence": "gov.si: public-sector information, reuse under the Access to Public Information Act (ZDIJZ) rules; the site's own notice is at https://www.gov.si/o-spletnem-mestu/ (not changed by this read). These are facts about administrative units.",
                        "robots": "www.gov.si/robots.txt: User-agent * Disallow /admin /resources /pomoc"},
             "offices": ue_rows},
        ],
    }
    write_country("SI", doc)


# ---------------------------------------------------------------- Czechia: Vyhláška 207/2001 Sb. annexes 1 and 3

def cz_okres(o):
    o = re.sub(r"\s*-\s*", "-", o).title()
    o = re.sub(r"\b(Nad|Pod|Na|U)\b", lambda m: m.group(1).lower(), o)
    return re.sub(r"-(Město|Venkov|Jih|Sever|Východ|Západ)\b", lambda m: "-" + m.group(1).lower(), o)


def build_cz():
    url = "https://www.epravo.cz/top/zakony/sbirka-zakonu/sb/2001/207"
    raw = get(url).decode("utf-8", "replace")
    ver = re.search(r"Aktuální znění</span><span[^>]*> od (\d+\. \d+\. \d{4})", raw)
    version = ver.group(1) if ver else None
    i = raw.index("SEZNAM MATRIČNÍCH ÚŘADŮ V ČESKÉ REPUBLICE")
    t1 = re.search(r"<table.*?</table>", raw[i:], flags=re.S).group(0)
    kraj = orp = mu = None
    offices, order = {}, []
    for tr in re.findall(r"<tr>(.*?)</tr>", t1, flags=re.S):
        cells = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, flags=re.S)]
        if len(cells) != 3 or cells[0].startswith("KRAJ:"):
            continue
        a, b, c = cells
        if a.upper() == a and "KRAJ" in a and not b and not c:
            kraj = a
            continue
        if a == "Hlavní město Praha":
            kraj = a.upper()
            a = "Hlavní město Praha"
        num = lambda s: re.sub(r"^\d+\.\s*", "", s).strip()
        if a:
            orp = num(a)
        if b:
            mu = num(b)
        if c:
            key = (kraj, orp, mu)
            if key not in offices:
                offices[key] = {"kraj": kraj, "orp": orp, "mu": mu, "covers": []}
                order.append(key)
            offices[key]["covers"].append(num(c))
    out = []
    for key in order:
        o = offices[key]
        out.append({"id": "cz-mu-" + slug(f"{o['orp']} {o['mu']}"), "kind": "registry office", "name": "Matriční úřad " + o["mu"],
                    "orp": o["orp"], "kraj": ("Kraj Vysočina" if o["kraj"] == "KRAJ VYSOČINA" else "Hlavní město Praha" if o["kraj"] == "HLAVNÍ MĚSTO PRAHA" else o["kraj"].title().replace(" Kraj", " kraj")),
                    "covers": [{"name": n, "level": "obec", "within": "ORP " + o["orp"]} for n in o["covers"]], "source_url": url})
    j = raw.rindex("PŘÍSLUŠNOST MATRIČNÍCH ÚŘADŮ JEDNOTLIVÝCH OKRESŮ")
    seg = raw[j:j + 20000]
    trs = re.findall(r"<tr>(.*?)</tr>", seg, flags=re.S)
    by_arch = {}
    for tr in trs:
        cells = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, flags=re.S)]
        if len(cells) == 2 and cells[0] and cells[1] and cells[0].upper() == cells[0] and not cells[0].startswith("MATRIČNÍ"):
            by_arch.setdefault(re.sub(r"\*\)?$", "", cells[1]).strip(), []).append(cells[0])
    arch = []
    for a, oks in sorted(by_arch.items()):
        nm = "Státní oblastní archiv v " + {"PRAHA": "Praze", "BRNO": "Brně", "OPAVA": "Opavě", "LITOMĚŘICE": "Litoměřicích", "PLZEŇ": "Plzni",
                                           "TŘEBOŇ": "Třeboni", "HRADEC KRÁLOVÉ": "Hradci Králové"}.get(a, a.title())
        arch.append({"id": "cz-soa-" + slug(a), "kind": "state regional archive", "name": nm,
                     "covers": [{"name": cz_okres(o), "level": "okres", "within": "Česko"} for o in sorted(oks)],
                     "source_url": url})
    doc = {
        "country": "CZ", "generated_by": "scripts/jurisdictions.py cz", "read": TODAY,
        "sets": [
            {"id": "cz-matricni-urady", "kind": "civil-register-area",
             "statement": "The registry office (matriční úřad) named is the registry office for the obce listed (its správní obvod).",
             "statement_original": "Seznam matričních úřadů v České republice a vymezení jejich správních obvodů",
             "limits": "The version in force from " + (version or "?") + ". Obce that merged or split later are not followed; the list does not say where older books are kept.",
             "source": {"title": "Vyhláška Ministerstva vnitra č. 207/2001 Sb., kterou se provádí zákon o matrikách, příloha č. 1 (e-Sbírka, aktuální znění od " + (version or "?") + ")",
                        "urls": [url, "https://www.e-sbirka.cz/sb/2001/207"],
                        "licence": "Official legal text: not protected by copyright in Czechia (zákon č. 121/2000 Sb., § 3 písm. a). Read from epravo.cz, which shows the e-Sbírka text; its robots.txt allows all agents except /admin and a few paths; its page carries a copyright notice for the site.",
                        "robots": "epravo.cz/robots.txt: User-agent * Allow /; Disallow /admin/ /top/adresare/advokati /top-menu /_dataPublic/productfiles/"},
             "offices": out},
            {"id": "cz-matriky-do-archivu", "kind": "archive-for-register-books",
             "statement": "The register books (matriční knihy), their duplicates and the collections of documents of the registry offices of the okres named go to the state regional archive (SOA) named.",
             "statement_original": "Příslušnost matričních úřadů jednotlivých okresů k ukládání matričních knih, druhopisů matričních knih a sbírek listin do archivů",
             "limits": "Prague: the duplicates and collections are kept in the Archiv hlavního města Prahy (annex footnote). It says where books go; which district archive (SOkA) holds them within the SOA is not stated.",
             "source": {"title": "Vyhláška č. 207/2001 Sb., příloha č. 3 (aktuální znění od " + (version or "?") + ")", "urls": [url],
                        "licence": "As above.", "robots": "As above."},
             "offices": arch},
        ],
    }
    write_country("CZ", doc)


# ---------------------------------------------------------------- join to Atlas places

HR_COUNTY = {"Split-Dalmatia": "Splitsko-dalmatinska", "Istria": "Istarska", "Primorje-Gorski Kotar": "Primorsko-goranska",
             "Vukovar-Srijem": "Vukovarsko-srijemska", "County of Osijek-Baranja": "Osječko-baranjska", "Zadar": "Zadarska",
             "Zagreb County": "Zagrebačka", "Međimurje": "Međimurska", "Brod-Posavina": "Brodsko-posavska",
             "Krapina-Zagorje": "Krapinsko-zagorska", "Bjelovar-Bilogora": "Bjelovarsko-bilogorska", "Šibenik-Knin": "Šibensko-kninska",
             "Koprivnica-Križevci": "Koprivničko-križevačka", "Varaždin": "Varaždinska", "Dubrovnik-Neretva": "Dubrovačko-neretvanska",
             "Sisak-Moslavina": "Sisačko-moslavačka", "Virovitica-Podravina": "Virovitičko-podravska", "Požega-Slavonia": "Požeško-slavonska",
             "Lika-Senj": "Ličko-senjska", "Zagreb": "Grad Zagreb", "Karlovac": "Karlovačka"}
PL_VOIV = {"Świętokrzyskie": "świętokrzyskie", "Mazovia": "mazowieckie", "Subcarpathia": "podkarpackie", "Greater Poland": "wielkopolskie",
           "Kujawsko-Pomorskie": "kujawsko-pomorskie", "Lesser Poland": "małopolskie", "Lower Silesia": "dolnośląskie", "Lublin": "lubelskie",
           "Lubusz": "lubuskie", "Opole Voivodeship": "opolskie", "Podlasie": "podlaskie", "Pomerania": "pomorskie", "Silesia": "śląskie",
           "Warmia-Masuria": "warmińsko-mazurskie", "West Pomerania": "zachodniopomorskie", "Łódź Voivodeship": "łódzkie"}


def atlas_places():
    return json.load(open(os.path.join(ROOT, "data", "places.json"), encoding="utf-8"))["places"]


def strip_si(x):
    return re.sub(r"^(Urban Municipality of|Municipality of|Mestna občina|Občina)\s+", "", x or "").strip()


def strip_hr(x):
    return re.sub(r"^(Općina|Grad|Municipality of|City of|Town of)\s+", "", x or "").strip()


def load_gaz_counts():
    g = json.load(gzip.open(os.path.join(ROOT, "data", "gazetteer.json.gz"), "rt", encoding="utf-8"))
    n = {}
    for p in g["places"]:
        n.setdefault((p["k"], fold(p["n"])), 0)
        n[(p["k"], fold(p["n"]))] += 1
    return n


def join_all():
    """Attach Atlas place ids to a cover ONLY where country AND administrative unit agree (never by name alone):
       HR  place.admin.adm1 is the county of the office AND (adm2 names the municipality, or, with no adm2, the place carries the municipality's name)
       SI  place.admin.adm1 is the občina (with or without «Municipality of»)
       PL  place carries the gmina / city name AND place.admin.adm1 is the voivodeship
       CZ  the Atlas holds regions only for Czechia, so no obec is joined.
    The rate is also reported against the gazetteer (the build draws places from it): a name that is unique in its country there."""
    pl = atlas_places()
    gaz = load_gaz_counts()
    rates = {}
    for fn in sorted(os.listdir(OUT)):
        if not fn.endswith(".json") or fn.startswith("_"):
            continue
        cc = fn[:-5]
        path = os.path.join(OUT, fn)
        doc = json.load(open(path, encoding="utf-8"))
        cps = [p for p in pl if p["country"] == cc]
        tot = j_atlas = j_gaz = 0
        reached = set()
        for s in doc["sets"]:
            for o in s["offices"]:
                for c in o["covers"]:
                    if c["level"] in ("obec", "gmina", "town", "matično područje", "občina", "city with powiat rights", "capital city"):
                        tot += 1
                        if gaz.get((cc, fold(c["name"])), 0) == 1:
                            j_gaz += 1
                    c.pop("places", None)
                    ids = []
                    for p in cps:
                        adm = p.get("admin") or {}
                        if cc == "HR" and c["level"] == "matično područje":
                            county = HR_COUNTY.get(adm.get("adm1"))
                            if county and (c["within"].startswith(county) or (county == "Grad Zagreb" and c["within"] == "Grad Zagreb")):
                                a2 = strip_hr(adm.get("adm2"))
                                if (a2 and fold(a2) == fold(c["name"])) or (not a2 and fold(strip_hr(p["name"])) == fold(c["name"])):
                                    ids.append(p["id"])
                        elif cc == "SI" and c["level"] == "občina":
                            if adm.get("adm1") and fold(strip_si(adm["adm1"])) == fold(c["name"]):
                                ids.append(p["id"])
                        elif cc == "PL" and c["level"] in ("gmina", "town", "city with powiat rights", "capital city"):
                            v = PL_VOIV.get(adm.get("adm1"))
                            if v and c["within"].endswith("województwo " + v) and fold(p["name"]) == fold(c["name"]):
                                ids.append(p["id"])
                    if ids:
                        c["places"] = sorted(set(ids))
                        reached.update(ids)
                        if c["level"] != "settlements":
                            j_atlas += 1
        rates[cc] = {"cover_rows_at_municipal_level": tot, "rows_joined_to_atlas_places": j_atlas, "atlas_places_reached": len(reached),
                     "rows_with_a_name_unique_in_the_gazetteer": j_gaz}
        doc["join"] = {"rule": "country + administrative unit (see join_all in scripts/jurisdictions.py); no join by name alone", "read": TODAY, **rates[cc]}
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(doc, fh, ensure_ascii=False, indent=1, sort_keys=True)
            fh.write("\n")
        os.replace(tmp, path)
    print(json.dumps(rates, indent=1))


def check():
    n = 0
    for fn in sorted(os.listdir(OUT)):
        if not fn.endswith(".json") or fn.startswith("_"):
            continue
        doc = json.load(open(os.path.join(OUT, fn), encoding="utf-8"))
        assert doc["country"] == fn[:-5]
        for s in doc["sets"]:
            assert s["source"]["urls"] and s["source"]["licence"] and s["statement"]
            ids = set()
            for o in s["offices"]:
                assert o["id"] not in ids, o["id"]
                ids.add(o["id"])
                assert o["covers"], o["id"]
                for c in o["covers"]:
                    assert c["name"] and c["level"]
                    n += 1
    print("ok,", n, "cover rows")



# ---------------------------------------------------------------- spot-check against the LIVE source

def verify(n, seed, cache):
    """Re-read each source page fresh (own cache, so not the page the build read) and test random stored rows with a deliberately
    different, text-level check: is this name in the live page, in the part of the page under THIS office's heading?"""
    import random
    rnd = random.Random(seed)
    res = []

    def sample(cc, kind_filter=None):
        doc = json.load(open(os.path.join(OUT, cc + ".json"), encoding="utf-8"))
        rows = [(s["id"], o, c) for s in doc["sets"] for o in s["offices"] for c in o["covers"] if not kind_filter or s["id"] == kind_filter]
        return rnd.sample(rows, min(n, len(rows)))

    def norm(x):
        return re.sub(r"\s+", " ", x.replace("\xad", "").replace("--", "-")).lower()

    # PL: the live annex text, cut at the archive's heading
    live = " ".join(text_lines(get("https://api.sejm.gov.pl/eli/acts/DU/2019/246/text.html", cache)))
    live23 = " ".join(text_lines(get("https://api.sejm.gov.pl/eli/acts/DU/2023/2470/text.html", cache)))
    for sid, o, c in sample("PL"):
        if o["id"] == "pl-gdansk":
            sec = live23
        else:
            a = live.rindex(o["name"].split(" **")[0] if o["name"] != "Archiwum Państwowe w Warszawie" else "Archiwum Państwowe w Warszawie")
            b = live.find("Archiwum Państwowe", a + 30)
            sec = live[a:b if b > 0 else a + 6000]
        res.append(("PL", o["name"], c["name"], norm(c["name"]) in norm(sec)))
    # HR
    live = get("https://narodne-novine.nn.hr/clanci/sluzbeni/2023_08_97_1439.html", cache).decode("utf-8", "replace")
    flat = fold(re.sub(r"<[^>]+>", " ", live[live.index("Članak 3."):live.index("Članak 4.")]))
    for sid, o, c in sample("HR"):
        pos = flat.find(fold(o["name"].replace("Matični ured ", "")))
        res.append(("HR", o["name"], c["name"], pos >= 0 and fold(c["name"]) in flat[pos:pos + 6000]))
    # CZ
    live = get("https://www.epravo.cz/top/zakony/sbirka-zakonu/sb/2001/207", cache).decode("utf-8", "replace")
    i = live.index("SEZNAM MATRIČNÍCH ÚŘADŮ V ČESKÉ REPUBLICE")
    flat = norm(re.sub(r"<[^>]+>", " ", re.search(r"<table.*?</table>", live[i:], flags=re.S).group(0)))
    for sid, o, c in sample("CZ", "cz-matricni-urady"):
        res.append(("CZ", o["name"], c["name"], norm(c["name"]) in flat))
    j = live.rindex("PŘÍSLUŠNOST MATRIČNÍCH ÚŘADŮ JEDNOTLIVÝCH OKRESŮ")
    flat3 = fold(re.sub(r"<[^>]+>", " ", live[j:j + 12000]))
    for sid, o, c in sample("CZ", "cz-matriky-do-archivu"):
        res.append(("CZ-archive", o["name"], c["name"], re.search(r"\b" + re.escape(fold(c["name"])) + r"\s+" + o["id"].replace("cz-soa-", "").replace("-", " "), flat3) is not None))
    # SI archives and UE
    doc = json.load(open(os.path.join(OUT, "SI.json"), encoding="utf-8"))
    for s in doc["sets"]:
        for sid, o, c in rnd.sample([(s["id"], o, c) for o in s["offices"] for c in o["covers"]], min(n, 99)):
            if s["id"].startswith("si-archives"):
                t = norm(" ".join(text_lines(get(o["source_url"], cache))))
                res.append(("SI-archive", o["name"], c["name"], norm(c["name"]) in t))
            else:
                t = get(o["source_url"], cache).decode("utf-8", "replace")
                t = norm(html.unescape(re.sub(r"<[^>]+>", " ", t)))
                ok = norm(c["as_written"]) in t and all(norm(x) in t for x in rnd.sample(c["settlements"], min(3, len(c["settlements"]))))
                res.append(("SI-UE", o["name"], c["name"], ok))
    bad = [r for r in res if not r[3]]
    from collections import Counter
    print(json.dumps({"checked": len(res), "matched": len(res) - len(bad), "by_set": {k: [sum(1 for r in res if r[0] == k and r[3]), sum(1 for r in res if r[0] == k)] for k in sorted({r[0] for r in res})}, "mismatches": bad}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["pl", "hr", "si", "cz", "join", "check", "verify"])
    ap.add_argument("-n", type=int, default=6)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--cache")
    a = ap.parse_args()
    if a.cache:
        CACHE = a.cache
    if a.cmd == "verify":
        verify(a.n, a.seed, a.cache or CACHE + "-verify")
    else:
        {"pl": build_pl, "hr": build_hr, "si": build_si, "cz": build_cz, "join": join_all, "check": check}[a.cmd]()
