#!/usr/bin/env python3
"""Given-name forms from Wikidata (CC0), written into the one catalogue through its own rules.

    python3 scripts/harvest-given-names-wikidata.py fetch   --cache DIR        # WDQS, one query at a time, 5 s apart; resumable
    python3 scripts/harvest-given-names-wikidata.py plan    --cache DIR --out plan.json
    python3 scripts/harvest-given-names-wikidata.py confirm --plan plan.json --pages wikt-pages.json   # English Wiktionary, second witness
    python3 scripts/harvest-given-names-wikidata.py apply   --plan plan.json [--dry-run]
    python3 scripts/harvest-given-names-wikidata.py selftest                    # the fixture test (tests/atlas/test_given_names_wikidata.py)

WHICH WIKIDATA PATTERN GIVES EQUIVALENT FORMS (read from the data, 11 Dec 2026). A given name is an item (instance of male
given name Q12308941, female Q11879590, unisex Q3409032 or given name Q202444) in ONE language (P407) and script (P1705 native
label). The items for one name in different languages are tied by P460 "said to be the same as": 94,090 statements on male
given names, 90,654 on female ones. P460 is written from both ends and its clusters are near-cliques (the Michael item has 156
neighbours, of which every one sampled points back), so a P460 neighbourhood is the Ivan = Johann = Giovanni = Zuane = Joannes
pattern. It is also loose: it ties Micah to Michael, a diminutive to its name, a calque (Bogumil = Gottlieb) to its model. So no
cluster is trusted whole. Counts for the other properties: P2440 transliteration 2,350 on male names (Cyrillic/Greek forms; the
catalogue holds Latin script only, so it is not used); P1533 "identical to this surname" and P1560 "the same name for the other
sex" say a name is RELATED, not the same, and are not used as variants; P5278 is empty on given names (0 statements).

WHAT IS USED. Only Latin-script, one-word forms in a language the catalogue's readers meet (Cyrillic, Greek, CJK, Arabic forms and
compounds such as Johann-Heinrich are left out; items with no language, or "multiple languages", are left out). A form is added
when it is mutual-P460 with forms the catalogue already holds, in the same language the catalogue gives them (that agreement keeps
Boris the Slavic name apart from Boris the Hungarian pet form of Borbala):
  - to an EXISTING family, when two or more of its held forms are mutual neighbours, all in that one family (or 90% of them, at
    least three), or when ONE held form is, and English Wiktionary's entry for the new form, in its own language section, links
    to a form of the family (two independent sources). One held form alone is left: sampled, about one in five was wrong.
  - as a NEW family, when a mutual-edge component of items nobody holds is nearly a clique (density 0.6), with at least three
    forms in three languages.
  - Latin case forms (-us: i, o, um; -a: ae, am) for every Latin nominative the catalogue holds, as `rule` / `latin-case`,
    citing Wiktionary's declension appendix. -us is Latin wherever it was read; -a only where an archive met it on a record
    (earlier sources filed Romanian and Czech names under Latin); Greek-type endings (-as, -es) are not guessed.

STATUS. `lead`, kind `source`, ref `wikidata:Qxxxx`: a fact about the language, never a record, so it never licenses a data row.
NOTHING ABOUT A PERSON goes in: an item's label and language, never a bearer. `apply` writes in one pass under the catalogue's
lock, validates with the catalogue's own gate and writes nothing if it refuses; running it twice adds nothing the second time.
It does NOT publish (`given_name_variants.py publish` is the coordinator's).

Standard library only. User-Agent as the corpus brief requires; no address in any request. WDQS licence: Wikidata is CC0.
"""
import argparse, collections, datetime, json, os, re, sys, time, unicodedata, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
os.environ["NAME_CATALOGUE"] = "given"
import surname_variants as sv  # noqa: E402

UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
WDQS = "https://query.wikidata.org/sparql"
CLASSES = ["Q12308941", "Q11879590", "Q3409032", "Q202444"]
SUFFIXES = [f"{k:02d}" for k in range(100)]   # the item's last two digits: SPARQL has no modulo, and one query must stay under 60 s
SLEEP = 5


# ----------------------------------------------------------------- fetching

def wdqs(sparql, tries=4):
    url = WDQS + "?format=json&query=" + urllib.parse.quote(sparql)
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
            with urllib.request.urlopen(req, timeout=170) as f:
                return json.loads(f.read().decode("utf-8"), strict=False)["results"]["bindings"]
        except Exception as e:  # 429/5xx/timeouts: back off, never hurry
            print("  retry", i, e, file=sys.stderr)
            time.sleep(20 * (i + 1))
    raise SystemExit("WDQS failed; nothing written for this chunk")


def q_edges(cls, d):
    # one class and one last digit per query: with all four classes and a check on the far end it ran past WDQS's 60 s
    return f"""SELECT ?i ?j WHERE {{ ?i wdt:P31 wd:{cls} ; wdt:P460 ?j . FILTER(STRENDS(STR(?i),"{d}")) }}"""


def q_nodes(k):
    cl = " ".join("wd:" + c for c in CLASSES)
    return f"""SELECT ?i ?nat ?lang ?langL ?lab ?c ?tr ?nl WHERE {{
  VALUES ?c {{ {cl} }} ?i wdt:P31 ?c .
  FILTER(STRENDS(STR(?i),"{k}"))
  ?i wdt:P460 [] .
  OPTIONAL {{ ?i wdt:P1705 ?nat }}
  OPTIONAL {{ ?i wdt:P407 ?lang . OPTIONAL {{ ?lang rdfs:label ?langL FILTER(LANG(?langL)="en") }} }}
  OPTIONAL {{ ?i rdfs:label ?lab FILTER(LANG(?lab)="en") }}
  OPTIONAL {{ ?i wdt:P2440 ?tr }}
}}"""


def cell(r, k):
    return r[k]["value"] if k in r else None


def save_chunk(cache, name, out):
    fn = os.path.join(cache, name)
    tmp = fn + ".part"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False)
    os.replace(tmp, fn)


def fetch(cache):
    os.makedirs(cache, exist_ok=True)
    for cls in CLASSES:
        for d in "0123456789":
            name = f"edges-{cls}-{d}.json"
            if os.path.exists(os.path.join(cache, name)):
                continue
            t = time.time()
            rows = wdqs(q_edges(cls, d))
            save_chunk(cache, name, [[cell(r, "i").rsplit("/", 1)[1], cell(r, "j").rsplit("/", 1)[1]] for r in rows])
            print(f"edges {cls} ...{d}: {len(rows)} rows in {time.time() - t:.0f}s", flush=True)
            time.sleep(SLEEP)
    for k in SUFFIXES:
        name = f"nodes-{k}.json"
        if os.path.exists(os.path.join(cache, name)):
            continue
        t = time.time()
        rows = wdqs(q_nodes(k))
        out = []
        for r in rows:
            nat = r.get("nat", {})
            out.append({"i": cell(r, "i").rsplit("/", 1)[1], "nat": nat.get("value"), "natLang": nat.get("xml:lang"),
                        "lang": (cell(r, "lang") or "").rsplit("/", 1)[-1] or None, "langL": cell(r, "langL"),
                        "lab": cell(r, "lab"), "c": (cell(r, "c") or "").rsplit("/", 1)[-1], "tr": cell(r, "tr")})
        save_chunk(cache, name, out)
        print(f"nodes ...{k}: {len(out)} rows in {time.time() - t:.0f}s", flush=True)
        time.sleep(SLEEP)


# ----------------------------------------------------------------- reading the cache into a graph

def load_graph(cache):
    nodes, edges = {}, collections.defaultdict(set)
    for fn in sorted(os.listdir(cache)):
        if fn.startswith("edges-") and fn.endswith(".json"):
            for i, j in json.load(open(os.path.join(cache, fn), encoding="utf-8")):
                edges[i].add(j)
    for k in SUFFIXES:
        for r in json.load(open(os.path.join(cache, f"nodes-{k}.json"), encoding="utf-8")):
            n = nodes.setdefault(r["i"], {"nat": set(), "langs": {}, "lab": r["lab"], "classes": set(), "tr": set()})
            if r["nat"]:
                n["nat"].add((r["nat"], r["natLang"]))
            if r["lang"]:
                n["langs"][r["lang"]] = r["langL"] or r["lang"]
            n["classes"].add(r["c"])
            if r["tr"]:
                n["tr"].add(r["tr"])
    return nodes, edges


# ----------------------------------------------------------------- reading a node

# Wikidata's English language label -> the word the catalogue uses (read from the cache's own language list, see `languages`).
# Only languages a register reader in Europe or the Americas meets, or the catalogue already holds, are taken.
LANG_BY_LABEL = {
    "Latin": "latin", "Italian": "italian", "Venetian": "venetian", "German": "german", "Hungarian": "hungarian",
    "Croatian": "croatian", "Serbian": "serbian", "Bosnian": "bosnian", "Slovene": "slovene",
    "Slovenian": "slovene", "Polish": "polish", "Czech": "czech", "Slovak": "slovak", "Spanish": "spanish",
    "Portuguese": "portuguese", "Hebrew": "hebrew", "Yiddish": "yiddish", "French": "french", "Dutch": "dutch",
    "English": "english", "Swedish": "swedish", "Danish": "danish", "Norwegian": "norwegian", "Norwegian Bokmal": "norwegian",
    "Norwegian Bokm\u00e5l": "norwegian", "Norwegian Nynorsk": "norwegian", "Finnish": "finnish", "Estonian": "estonian",
    "Lithuanian": "lithuanian", "Latvian": "latvian", "Russian": "russian", "Ukrainian": "ukrainian", "Belarusian": "belarusian",
    "Bulgarian": "bulgarian", "Romanian": "romanian", "Greek": "greek", "Modern Greek": "greek", "Catalan": "catalan",
    "Basque": "basque", "Galician": "galician", "Irish": "irish", "Welsh": "welsh", "Albanian": "albanian",
    "Maltese": "maltese", "Icelandic": "icelandic", "Occitan": "occitan", "Breton": "breton", "Sardinian": "sardinian",
    "Afrikaans": "afrikaans", "Luxembourgish": "luxembourgish", "Sicilian": "sicilian", "Friulian": "friulian",
    "Romansh": "romansh", "Scottish Gaelic": "gaelic", "Macedonian": "macedonian", "Rusyn": "rusyn",
    "Brazilian Portuguese": "portuguese", "Aragonese": "aragonese", "Asturian": "asturian", "West Frisian": "frisian",
    "Lower Sorbian": "sorbian", "Upper Sorbian": "sorbian", "Neapolitan": "neapolitan", "Ladino": "ladino",
}
LATIN_LETTERS = re.compile(r"^[^\W\d_]+(?:['’][^\W\d_]+)?$", re.U)   # one word: a compound (Johann-Heinrich, Maria Carmela) is two names, and Wikidata ties them loosely


def latin_script(s):
    """True for a name written in Latin letters only (the catalogue holds Latin-script forms; Cyrillic and Greek are
    transliterated by its own sources and are not taken from here)."""
    if not s or not LATIN_LETTERS.match(s):
        return False
    return all(unicodedata.name(c, "?").startswith("LATIN") for c in s if c.isalpha())


def node_forms(n):
    """The forms one item gives: its native labels (P1705) in Latin letters, else its English label."""
    out = []
    for t, _lang in sorted(n["nat"]):
        t = (t or "").strip()
        if latin_script(t) and t not in out:
            out.append(t)
    if not out and n.get("lab") and latin_script(n["lab"].strip()):
        out.append(n["lab"].strip())
    return out


def node_langs(n):
    """The catalogue words for the languages an item says it is a name in (P407). Unknown languages are dropped."""
    out = []
    for q in sorted(n["langs"]):
        w = LANG_BY_LABEL.get(n["langs"][q])
        if w and w not in out:
            out.append(w)
    return out


# ----------------------------------------------------------------- planning

def mutual(edges):
    """P460 edges both ways. A one-way edge is one editor's say-so; a mutual one has been written from both ends."""
    adj = collections.defaultdict(set)
    for i, js in edges.items():
        for j in js:
            if i in edges.get(j, ()):
                adj[i].add(j)
    return adj


def catalogue_index(cat):
    """form_key -> (family id, the languages the catalogue gives that form)."""
    ix = {}
    for f in cat["families"]:
        for m in f["members"]:
            langs = {m["lang"]} if m.get("lang") else set()
            langs |= {a["lang"] for a in m.get("also") or []}
            ix.setdefault(sv.form_key(m["form"]), (f["id"], langs, m["form"]))
        for m in f.get("notSame", []) + f.get("slips", []):
            ix.setdefault(sv.form_key(m["form"]), (f["id"], None, m["form"]))
    return ix


def plan(cat, nodes, edges, want, min_new_forms=3, min_density=0.6, min_support=2, min_langs=3):
    """What to add, as plain data. Pure: the catalogue, the graph, the languages wanted.

    1. A node is ANCHORED when one of its forms is already a member of a family in a language the node also names
       (the language agreement is what keeps Boris the Slavic name apart from Boris the Hungarian pet form).
    2. An unanchored node whose mutual P460 neighbours that are anchored all sit in ONE family (or 90% do, and at least
       three) joins that family.
    3. What is left, in a mutual-edge component of unanchored nodes that is nearly a clique, with at least three new forms
       in two languages, becomes a new family; nothing else does.
    Every decision it declines is counted, so the report can say where Wikidata and the catalogue disagree."""
    adj = mutual(edges)
    ix = catalogue_index(cat)
    stats = collections.Counter()
    info = {}
    for q, n in nodes.items():
        fm, lg = node_forms(n), [l for l in node_langs(n) if l in want]
        if fm and lg:
            info[q] = {"forms": fm, "langs": lg}
        else:
            stats["node skipped: no Latin-script form or no wanted language"] += 1
    anchor = {}
    for q, v in info.items():
        fams = set()
        for f in v["forms"]:
            hit = ix.get(sv.form_key(f))
            if hit and hit[1] is not None and (set(v["langs"]) & hit[1]):
                fams.add(hit[0])
        if len(fams) == 1:
            anchor[q] = next(iter(fams))
        elif len(fams) > 1:
            stats["node anchors in two families: dropped"] += 1
    adds, seen = [], set()
    pending = []
    for q, v in sorted(info.items()):
        if q in anchor:
            continue
        near = collections.Counter(anchor[j] for j in adj.get(q, ()) if j in anchor)
        if not near:
            pending.append(q)
            continue
        fam, k = near.most_common(1)[0]
        total = sum(near.values())
        if k < min_support:
            stats["candidate tied to one held form only: left"] += 1
            continue
        if len(near) > 1 and not (k / total >= 0.9 and k >= 3):
            stats["candidate tied to several families: dropped"] += 1
            continue
        ref = next(j for j in sorted(adj[q]) if anchor.get(j) == fam)
        for f in v["forms"]:
            key = sv.form_key(f)
            hit = ix.get(key)
            if hit:
                stats["form already held (another family or language): left" if hit[0] != fam else
                      "form already held in the family under another language: left"] += 1
                continue
            if key in seen:
                continue
            seen.add(key)
            adds.append({"family": fam, "form": f, "lang": v["langs"][0], "also": v["langs"][1:], "qid": q, "anchor": ref,
                         "anchorForm": info[ref]["forms"][0], "anchorLang": info[ref]["langs"][0], "support": k,
                         "of": total, "new": False})
    # new families from what is left
    pend = set(pending)
    comp, done = [], set()
    for q in sorted(pend):
        if q in done:
            continue
        stack, c = [q], []
        done.add(q)
        while stack:
            x = stack.pop()
            c.append(x)
            for y in adj.get(x, ()):
                if y in pend and y not in done:
                    done.add(y)
                    stack.append(y)
        comp.append(c)
    ids = {f["id"] for f in cat["families"]}
    newfams = []
    for c in comp:
        if len(c) < 3:
            stats["new family: component under 3 items"] += 1
            continue
        edges_in = sum(len(adj[x] & set(c)) for x in c) / 2
        dens = edges_in / (len(c) * (len(c) - 1) / 2)
        if dens < min_density:
            stats["new family: component not clique-like: dropped"] += 1
            continue
        rows = []
        for x in c:
            for f in info[x]["forms"]:
                key = sv.form_key(f)
                if key in ix or key in seen:
                    stats["form already held (another family or language): left"] += 1
                    continue
                rows.append((x, f))
        if len({sv.form_key(f) for _, f in rows}) < min_new_forms or len({info[x]["langs"][0] for x, _ in rows}) < min_langs:
            stats["new family: under three new forms or under three languages: dropped"] += 1
            continue
        deg = {x: len(adj[x] & set(c)) for x in c}
        def prefer(r):
            x, f = r
            l = info[x]["langs"]
            return (-deg[x], 0 if "latin" in l else 1 if "english" in l else 2, f)
        head = sorted(rows, key=prefer)[0]
        fid = sv.search_key(head[1])
        if not re.fullmatch(r"[a-z0-9]+", fid or "") or fid in ids:
            stats["new family: id taken or empty: dropped"] += 1
            continue
        ids.add(fid)
        newfams.append(fid)
        used = set()
        for x, f in rows:
            if sv.form_key(f) in used:
                continue
            used.add(sv.form_key(f))
            seen.add(sv.form_key(f))
            adds.append({"family": fid, "headline": head[1], "form": f, "lang": info[x]["langs"][0], "also": info[x]["langs"][1:],
                         "qid": x, "anchor": head[0], "anchorForm": head[1], "anchorLang": info[head[0]]["langs"][0],
                         "support": deg[x], "of": len(c) - 1, "new": True})
    return {"adds": adds, "stats": dict(stats), "newFamilies": newfams}


# ----------------------------------------------------------------- the Latin of the register: a mechanical rule

FIRST = "https://en.wiktionary.org/wiki/Appendix:Latin_first_declension"
SECOND = "https://en.wiktionary.org/wiki/Appendix:Latin_second_declension"


def latin_case_forms(nominative):
    """The cases a clerk wrote of a Latin name of the first (-a) or second (-us) declension: genitive, dative or ablative,
    accusative. Greek-type names (Andreas, Joannes, Nicolaus' -as/-es) are NOT guessed: their endings are not one rule.
    Returns [(form, case, appendix url)]."""
    n = nominative
    if len(n) < 4:
        return []
    if n.endswith("us"):
        st = n[:-2]
        return [(st + "i", "genitive", SECOND), (st + "o", "dative and ablative", SECOND), (st + "um", "accusative", SECOND)]
    if n.endswith("a") and not n.endswith(("ea", "ua")):
        st = n[:-1]
        return [(st + "ae", "genitive and dative", FIRST), (st + "am", "accusative", FIRST)]
    return []


def plan_latin(cat):
    """Case forms for every Latin nominative the catalogue holds, where the form is not already held by any family."""
    ix = catalogue_index(cat)
    out, seen = [], set()
    for f in cat["families"]:
        for m in f["members"]:
            if m.get("lang") != "latin" or m["status"] == "rule":
                continue
            # -us is Latin wherever it was read; -a is also the ending of Romanian, Czech and Portuguese names that earlier
            # sources filed under Latin, so it counts only where an archive met it on a record
            if not m["form"].endswith("us") and not any(e.get("kind") in ("archive", "record", "index") for e in m["evidence"]):
                continue
            for form, case, ref in latin_case_forms(m["form"]):
                key = sv.form_key(form)
                if key in ix or key in seen:
                    continue
                seen.add(key)
                out.append({"family": f["id"], "form": form, "nominative": m["form"], "case": case, "ref": ref})
    return out


# ----------------------------------------------------------------- a second, independent witness: English Wiktionary

WIKT_SECTIONS = {"croatian": ["Serbo-Croatian", "Croatian"], "serbian": ["Serbo-Croatian", "Serbian"],
                 "norwegian": ["Norwegian", "Norwegian Bokm\u00e5l", "Norwegian Nynorsk"], "slovene": ["Slovene"]}


def wikt_pages(titles, cache_file):
    """The wikitext of English Wiktionary pages (CC BY-SA; read, never copied), 40 titles a request, one request at a time."""
    have = json.load(open(cache_file, encoding="utf-8")) if os.path.exists(cache_file) else {}
    need = [t for t in sorted(set(titles)) if t not in have]
    for i in range(0, len(need), 40):
        url = "https://en.wiktionary.org/w/api.php?" + urllib.parse.urlencode(
            {"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main", "format": "json", "formatversion": 2,
             "redirects": 1, "titles": "|".join(need[i:i + 40])})
        d = None
        for t in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as f:
                    d = json.loads(f.read().decode("utf-8"), strict=False)
                break
            except Exception as e:
                print("  retry", t, e, file=sys.stderr)
                time.sleep(10 * (t + 1))
        if d is None:
            raise SystemExit("Wiktionary unreachable; nothing confirmed")
        redirected = {r["to"]: r["from"] for r in d["query"].get("redirects", [])}
        for pg in d["query"]["pages"]:
            txt = pg["revisions"][0]["slots"]["main"]["content"] if "revisions" in pg else None
            have[pg["title"]] = txt
            if pg["title"] in redirected:
                have[redirected[pg["title"]]] = txt
        time.sleep(1.5)
    with open(cache_file, "w", encoding="utf-8") as fh:
        json.dump(have, fh, ensure_ascii=False)
    return have


def wikt_link(text, lang, form, family_forms):
    """Does the form's own Wiktionary entry, in the language's own section, name another form of the family? Returns that form."""
    if not text:
        return None
    body = None
    for sec in WIKT_SECTIONS.get(lang, [lang.capitalize()]):
        m = re.search(r"^==\s*" + re.escape(sec) + r"\s*==\s*$(.*?)(?=^==[^=]|\Z)", text, re.S | re.M)
        if m:
            body = m.group(1)
            break
    if body is None:
        return None
    low = body.lower()
    if "given name" not in low and "given-name" not in low:
        return None
    # the other form must be a LINK or a template argument ({{l|en|X}}, [[X]], {{m|..|X}}), not a word met in a quotation
    for f in family_forms:
        if f.lower() != form.lower() and re.search(r"(?<=[|\[])\s*" + re.escape(f.lower()) + r"\s*(?=[|\]}#])", low):
            return f
    return None


def cmd_confirm(a):
    pl = json.load(open(a.plan, encoding="utf-8"))
    cat = sv.load()
    forms = {f["id"]: [m["form"] for m in f["members"]] for f in cat["families"]}
    for x in pl["adds"]:
        forms.setdefault(x["family"], []).append(x["form"])
    pages = wikt_pages([x["form"] for x in pl["adds"]], a.pages)
    n = 0
    for x in pl["adds"]:
        hit = wikt_link(pages.get(x["form"]), x["lang"], x["form"], forms[x["family"]])
        x["wikt"] = hit
        n += bool(hit)
    json.dump(pl, open(a.plan, "w", encoding="utf-8"), ensure_ascii=False, indent=1, sort_keys=True)
    print(f"{n} of {len(pl['adds'])} forms have an English Wiktionary entry, in the language's own section, that names another form of the family")


def select(pl, min_support=2):
    """Two witnesses, or one strong one: a form goes in when Wikidata ties it to two or more forms the family already holds
    (or it is in a new family, which asked for a near-clique), or when English Wiktionary independently names a form of the family."""
    out = [x for x in pl["adds"] if x["new"] or x["support"] >= min_support or x.get("wikt")]
    new = {x["family"] for x in out if x["new"]}
    return {**pl, "adds": out, "newFamilies": sorted(new)}


# ----------------------------------------------------------------- writing, through the catalogue's own rules

def wikidata_member(a, today):
    what = (f"Wikidata item {a['qid']} is {a['form']}, a {a['lang']} given name, said to be the same as {a['anchorForm']} "
            f"({a['anchorLang']}) and {max(a['support'] - 1, 0)} other forms {'of this cluster' if a['new'] else 'this family already holds'}.")
    m = {"form": a["form"], "status": "lead", "lang": a["lang"],
         "evidence": [{"kind": "source", "what": what, "ref": "wikidata:" + a["qid"], "added": today}]}
    if a.get("wikt"):
        m["evidence"].append({"kind": "source", "added": today,
                              "what": f"English Wiktionary's entry for {a['form']} (its {a['lang']} section) names {a['wikt']}, a form of this name.",
                              "ref": "https://en.wiktionary.org/wiki/" + urllib.parse.quote(a["form"])})
    if a.get("also"):
        m["also"] = [{"lang": l, "evidence": [{"what": f"Wikidata item {a['qid']} names {l} among the languages of {a['form']}.",
                                               "ref": "https://www.wikidata.org/wiki/" + a["qid"]}]} for l in a["also"]]
    return m


def latin_member(r, today):
    return {"form": r["form"], "status": "rule", "lang": "latin",
            "evidence": [{"kind": "rule", "rule": "latin-case", "added": today, "ref": r["ref"],
                          "what": f"The {r['case']} of the Latin name {r['nominative']}, as a register declines it to suit the sentence."}]}


def apply(pl, dry=False):
    pl = select(pl)
    today = datetime.date.today().isoformat()
    with sv.locked(sv.CAT):
        cat = sv.load()
        before = sv.counts(cat)
        thin_before = sum(1 for f in cat["families"] if len(f["members"]) <= 2)
        fams = {f["id"]: f for f in cat["families"]}
        ix = {k: v for k, v in catalogue_index(cat).items()}
        added, touched, bylang, refused = 0, set(), collections.Counter(), collections.Counter()
        new_fams = set()
        for a in pl["adds"]:
            if sv.form_key(a["form"]) in ix:
                refused["already held"] += 1
                continue
            fam = fams.get(a["family"])
            if not fam:
                fam = {"id": a["family"], "name": a["headline"], "note": "", "archives": [], "members": [], "notSame": []}
                cat["families"].append(fam)
                fams[fam["id"]] = fam
                new_fams.add(fam["id"])
            fam["members"].append(wikidata_member(a, today))
            ix[sv.form_key(a["form"])] = (fam["id"], {a["lang"]}, a["form"])
            added += 1
            touched.add(fam["id"])
            bylang[a["lang"]] += 1
        rules = 0
        for r in pl.get("latin", []):
            fam = fams.get(r["family"])
            if not fam or sv.form_key(r["form"]) in ix:
                refused["already held"] += 1
                continue
            fam["members"].append(latin_member(r, today))
            ix[sv.form_key(r["form"])] = (fam["id"], {"latin"}, r["form"])
            rules += 1
            touched.add(fam["id"])
            bylang["latin (rule)"] += 1
        errs = sv.validate(cat, sv.known_countries())
        if errs:
            for e in errs[:20]:
                print("REFUSED:", e)
            raise SystemExit(f"{len(errs)} problems; nothing written")
        thin_after = sum(1 for f in cat["families"] if len(f["members"]) <= 2)
        out = {"forms added": added, "latin rule forms": rules, "families touched": len(touched), "new families": len(new_fams),
               "by language": dict(bylang.most_common()), "refused": dict(refused), "two forms or fewer before/after":
               [thin_before, thin_after], "forms before/after": [before["forms"], sv.counts(cat)["forms"]]}
        if dry:
            print("DRY RUN, nothing written")
        else:
            sv.save(cat)
        print(json.dumps(out, ensure_ascii=False, indent=1))
        return out


# ----------------------------------------------------------------- a fixture, so the method is tested without the network

def fixture():
    def N(nat, lang_q, lang_l, cls="Q12308941"):
        return {"nat": {(nat, "mul")}, "langs": {lang_q: lang_l}, "lab": nat, "classes": {cls}, "tr": set()}
    nodes = {
        "Q1": N("Giovanni", "Q652", "Italian"), "Q2": N("Joannes", "Q397", "Latin"), "Q3": N("Zuane", "Q32724", "Venetian"),
        "Q4": N("Ivan", "Q7737", "Russian"), "Q5": N("Johann", "Q188", "German"), "Q6": N("Janez", "Q9063", "Slovene"),
        "Q7": N("Boris", "Q9067", "Hungarian"), "Q8": N("Borbala", "Q9067", "Hungarian"),
        "Q9": N("Иван", "Q7737", "Russian"), "Q10": N("Nane", "Q32724", "Venetian"), "Q11": N("Yohanan", "Q9288", "Hebrew"),
        "Q20": N("Alfa", "Q652", "Italian"), "Q21": N("Alpha", "Q188", "German"), "Q22": N("Alfe", "Q9058", "Slovak"),
        "Q23": N("Alfo", "Q9056", "Czech"), "Q30": N("Beta", "Q652", "Italian"), "Q31": N("Betta", "Q188", "German"),
    }
    pairs = [("Q1", "Q2"), ("Q1", "Q3"), ("Q1", "Q5"), ("Q2", "Q3"), ("Q2", "Q5"), ("Q3", "Q5"), ("Q1", "Q6"), ("Q2", "Q6"),
             ("Q3", "Q6"), ("Q5", "Q6"), ("Q1", "Q10"), ("Q3", "Q10"), ("Q2", "Q10"), ("Q5", "Q10"), ("Q6", "Q10"),
             ("Q1", "Q11"), ("Q2", "Q11"), ("Q3", "Q11"), ("Q5", "Q11"), ("Q6", "Q11"), ("Q10", "Q11"),
             ("Q7", "Q8"),                       # Boris is a pet form of Borbala in Hungarian: not the Slavic name
             ("Q20", "Q21"), ("Q20", "Q22"), ("Q20", "Q23"), ("Q21", "Q22"), ("Q21", "Q23"), ("Q22", "Q23"),
             ("Q30", "Q31")]
    edges = collections.defaultdict(set)
    for a, b in pairs:
        edges[a].add(b)
        edges[b].add(a)
    edges["Q4"].add("Q1")   # one-way only: Q1 does not say it back
    def M(form, lang, status="lead"):
        return {"form": form, "status": status, "lang": lang, "evidence": [{"kind": "source", "what": "x", "ref": "x"}]}
    cat = {"families": [
        {"id": "giovanni", "name": "Giovanni", "note": "", "archives": [], "members": [M("Giovanni", "italian"), M("Johann", "german")], "notSame": []},
        {"id": "boris", "name": "Boris", "note": "", "archives": [], "members": [M("Boris", "croatian")], "notSame": []},
    ]}
    want = {"italian", "latin", "venetian", "german", "slovene", "hungarian", "hebrew", "czech", "slovak", "russian", "croatian"}
    return cat, nodes, edges, want


def selftest():
    cat, nodes, edges, want = fixture()
    pl = plan(cat, nodes, edges, want)
    got = {(a["family"], a["form"], a["lang"]) for a in pl["adds"]}
    # joins the family it is anchored in, in the form's own language
    for exp in [("giovanni", "Joannes", "latin"), ("giovanni", "Zuane", "venetian"), ("giovanni", "Janez", "slovene"),
                ("giovanni", "Nane", "venetian"), ("giovanni", "Yohanan", "hebrew")]:
        assert exp in got, ("missing", exp, got)
    # Hungarian Boris is not the Slavic name: no anchor (language differs), and Borbala is not pulled in by it
    assert not any(a["form"] in ("Borbala",) for a in pl["adds"]), got
    # one-way edge and a Cyrillic label are not used
    assert not any(a["form"] in ("Ivan", "Иван") for a in pl["adds"]), got
    # a clique of four unanchored items in four languages is a new family; a pair is not
    assert {a["form"] for a in pl["adds"] if a["new"]} == {"Alfa", "Alpha", "Alfe", "Alfo"}, got
    assert not any(a["form"] in ("Beta", "Betta") for a in pl["adds"]), got
    # latin rule: -us gives three cases, a form already held is not added
    assert [f for f, _, _ in latin_case_forms("Antonius")] == ["Antonii", "Antonio", "Antonium"]
    assert [f for f, _, _ in latin_case_forms("Maria")] == ["Mariae", "Mariam"]
    assert latin_case_forms("Joannes") == [] and latin_case_forms("Andreas") == []
    assert latin_script("Mícheál") and not latin_script("Иван") and not latin_script("Michael2") and not latin_script("")
    # what is written passes the catalogue's own gate, and carries no person
    cat2 = json.loads(json.dumps(cat))
    today = "2026-12-11"
    fams = {f["id"]: f for f in cat2["families"]}
    for a in pl["adds"]:
        f = fams.setdefault(a["family"], None) or {"id": a["family"], "name": a.get("headline"), "note": "", "archives": [], "members": [], "notSame": []}
        if f not in cat2["families"]:
            cat2["families"].append(f)
            fams[f["id"]] = f
        f["members"].append(wikidata_member(a, today))
    errs = sv.validate(cat2)
    assert not errs, errs
    print("selftest ok:", len(pl["adds"]), "forms planned,", pl["stats"])


# ----------------------------------------------------------------- command line

def languages(cache):
    """Which languages the cache holds, with counts, so LANG_BY_LABEL can be read against the data and not from memory."""
    nodes, _ = load_graph(cache)
    c = collections.Counter()
    for n in nodes.values():
        for q, l in n["langs"].items():
            c[(q, l)] += 1
    for (q, l), k in c.most_common():
        print(f"{k:6d} {q:12s} {l}  -> {LANG_BY_LABEL.get(l, '')}")


def cmd_plan(a):
    nodes, edges = load_graph(a.cache)
    cat = sv.load()
    want = set(LANG_BY_LABEL.values())
    if a.langs:
        want = {x for x in a.langs.split(",") if x}
    pl = plan(cat, nodes, edges, want, min_support=1)
    pl["latin"] = plan_latin(cat)
    pl["built"] = datetime.date.today().isoformat()
    with open(a.out, "w", encoding="utf-8") as fh:
        json.dump(pl, fh, ensure_ascii=False, indent=1, sort_keys=True)
    print(len(pl["adds"]), "forms,", len(pl["newFamilies"]), "new families,", len(pl["latin"]), "latin rule forms")
    for k, v in sorted(pl["stats"].items()):
        print(f"  {v:7d} {k}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("fetch"); p.add_argument("--cache", required=True)
    p = sub.add_parser("languages"); p.add_argument("--cache", required=True)
    p = sub.add_parser("plan"); p.add_argument("--cache", required=True); p.add_argument("--out", required=True)
    p.add_argument("--langs", default="")
    p = sub.add_parser("confirm"); p.add_argument("--plan", required=True); p.add_argument("--pages", required=True)
    p = sub.add_parser("apply"); p.add_argument("--plan", required=True); p.add_argument("--dry-run", action="store_true")
    sub.add_parser("selftest")
    a = ap.parse_args()
    if a.cmd == "fetch":
        fetch(a.cache)
    elif a.cmd == "languages":
        languages(a.cache)
    elif a.cmd == "plan":
        cmd_plan(a)
    elif a.cmd == "confirm":
        cmd_confirm(a)
    elif a.cmd == "apply":
        apply(json.load(open(a.plan, encoding="utf-8")), a.dry_run)
    elif a.cmd == "selftest":
        selftest()


if __name__ == "__main__":
    main()
